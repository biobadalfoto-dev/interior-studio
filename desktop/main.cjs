const { app, BrowserWindow, dialog, ipcMain, protocol, safeStorage, shell, nativeImage } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { StudioStore, decodeImage, detectImage, safeFilename, EXTENSIONS } = require('./store.cjs');
const gemini = require('./gemini.cjs');
const { defaultLocalRoot, localInfo, installLocal, installAdvanced, FLUX3_LICENSE } = require('./local-install.cjs');
const { editLocal, stopLocalJobs } = require('./local-ai.cjs');
const { analyzeLocal, describeLocalEdit, stopVisionJobs } = require('./local-vision.cjs');
const { decomposeLocal } = require('./local-layers.cjs');

app.setName('Студия Интерьера');
app.setAppUserModelId('com.interiorstudio.desktop');

const customProfile = app.commandLine.getSwitchValue('user-data-dir');
if (customProfile) {
  app.setPath('userData', path.resolve(customProfile));
  app.setPath('sessionData', path.resolve(customProfile));
}

protocol.registerSchemesAsPrivileged([{
  scheme: 'studio-media',
  privileges: { standard: true, secure: true, corsEnabled: true, supportFetchAPI: true },
}]);

let store;
let window;
let settings;
let apiKey = '';
let keyLoadError = null;
let localInstallation = null;
let localInstallController = null;
let preparedEdit = null;
const localRoot = defaultLocalRoot();
const exportFolders = new Map();
const MEDIA_FILTERS = [{ name: 'Изображения (PNG, JPEG, WebP)', extensions: ['png', 'jpg', 'jpeg', 'webp'] }];
const defaultSettings = { model: gemini.IMAGE_MODEL, resolution: '1K', encryptedKey: null, provider: 'gemini', localQuality: 'quality' };

function settingsInfo() {
  const local = localInfo(localRoot);
  return {
    model: settings.model,
    resolution: settings.resolution,
    provider: settings.provider,
    localQuality: settings.localQuality,
    hasKey: Boolean(apiKey),
    encrypted: Boolean(settings.encryptedKey && apiKey),
    keyError: keyLoadError,
    localReady: local.ready,
    localVisionReady: local.visionReady,
    localAdvancedReady: local.advancedReady,
    localAdvancedDownloaded: local.advancedDownloaded,
    localAdvancedTotal: local.advancedTotal,
    localDownloaded: local.downloaded,
    localTotal: local.total,
  };
}

function loadSettings() {
  let saved = {};
  try {
    saved = store.getState('gemini_settings') || {};
  } catch {}
  settings = {
    model: gemini.IMAGE_MODELS.has(saved.model) ? saved.model : defaultSettings.model,
    resolution: gemini.RESOLUTIONS.has(saved.resolution) ? saved.resolution : defaultSettings.resolution,
    encryptedKey: saved.encryptedKey || null,
    provider: saved.provider === 'local' || saved.provider === 'gemini' ? saved.provider : localInfo(localRoot).ready ? 'local' : 'gemini',
    localQuality: saved.localQuality === 'fast' || saved.localQuality === 'advanced' ? saved.localQuality : defaultSettings.localQuality,
  };
  if (!settings.encryptedKey) return;
  try {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage unavailable');
    apiKey = safeStorage.decryptString(Buffer.from(settings.encryptedKey, 'base64'));
  } catch {
    keyLoadError = 'Не удалось открыть сохранённый API-ключ в хранилище Windows. Введите ключ повторно.';
  }
}

function saveSettings({ model, resolution, key, removeKey, provider, localQuality }) {
  if (!gemini.IMAGE_MODELS.has(model) || !gemini.RESOLUTIONS.has(resolution)) {
    throw new Error('Проверьте выбранную модель и разрешение.');
  }
  const next = { ...settings, model, resolution, provider: provider === 'local' || provider === 'gemini' ? provider : settings.provider,
    localQuality: ['fast', 'quality', 'advanced'].includes(localQuality) ? localQuality : settings.localQuality };
  if (next.provider === 'local') {
    const local = localInfo(localRoot);
    if (!local.ready) throw new Error('Сначала подготовьте локальную модель.');
    if (next.localQuality === 'advanced' && !local.advancedReady) throw new Error('Сначала подготовьте FLUX 3 Image Klein.');
  }
  let nextKey = apiKey;
  if (removeKey) {
    nextKey = '';
    next.encryptedKey = null;
  } else if (typeof key === 'string' && key.trim()) {
    nextKey = key.trim();
    if (nextKey.length > 400 || /\s/.test(nextKey)) throw new Error('Проверьте формат API-ключа.');
    next.encryptedKey = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(nextKey).toString('base64')
      : null;
  }
  if (model === 'gemini-3.1-flash-lite-image') next.resolution = '1K';
  store.setState('gemini_settings', next);
  settings = next;
  apiKey = nextKey;
  if (removeKey || nextKey) keyLoadError = null;
  return settingsInfo();
}

function requireKey() {
  if (!apiKey) throw new Error('Откройте «Настройки ИИ» и укажите API-ключ Gemini.');
  return apiKey;
}

function validatedPrompt(prompt) {
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Добавьте описание изменения.');
  return prompt;
}

async function prepareAdvancedPrompt(prompt, media, report) {
  const key = JSON.stringify([prompt, media.map((item) => item.mediaId)]);
  if (preparedEdit?.key === key) return preparedEdit.prompt;
  report('Анализ интерьера и подготовка описания');
  try {
    const images = await Promise.all(media.slice(0, 3).map(async (item) => ({ base64: (await fs.readFile(item.file)).toString('base64'), mimeType: item.mimeType })));
    const caption = await describeLocalEdit(prompt, images, localRoot);
    const enriched = `${caption}\n${prompt}`;
    preparedEdit = { key, prompt: enriched };
    return enriched;
  } catch {
    report('Генерация по исходному описанию');
    return prompt;
  }
}

function storageKey(key) {
  if (key !== 'interior_studio.v18') throw new Error('Неизвестный проект.');
  return key;
}

async function openImages(maxCount) {
  const count = Math.max(1, Math.min(14, Number(maxCount) || 1));
  const result = await dialog.showOpenDialog(window, {
    title: 'Выберите изображения',
    filters: MEDIA_FILTERS,
    properties: count > 1 ? ['openFile', 'multiSelections'] : ['openFile'],
  });
  if (result.canceled) return [];
  const media = [];
  for (const filename of result.filePaths.slice(0, count)) {
    media.push(await store.importImage(filename));
  }
  return media;
}

async function saveExport({ base64, filename, folderToken }) {
  const data = decodeImage(base64);
  const mimeType = detectImage(data);
  const name = safeFilename(filename, mimeType);
  const folder = folderToken && exportFolders.get(folderToken);
  if (folder) {
    const extension = path.extname(name);
    const stem = path.basename(name, extension);
    for (let index = 0; index < 10000; index++) {
      const destination = path.join(folder, index ? `${stem}_${index + 1}${extension}` : name);
      try {
        await fs.writeFile(destination, data, { flag: 'wx' });
        return { saved: true };
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
    throw new Error('Не удалось подобрать свободное имя файла.');
  }
  if (folderToken) throw new Error('Папка экспорта недоступна.');
  const extension = EXTENSIONS[mimeType];
  const result = await dialog.showSaveDialog(window, {
    title: 'Сохранить изображение',
    defaultPath: name,
    filters: [{ name: mimeType === 'image/jpeg' ? 'JPEG' : mimeType === 'image/webp' ? 'WebP' : 'PNG', extensions: [extension.slice(1)] }],
  });
  if (result.canceled || !result.filePath) return { saved: false };
  const selectedExtension = path.extname(result.filePath).toLowerCase();
  const validExtension = selectedExtension === extension || (mimeType === 'image/jpeg' && selectedExtension === '.jpeg');
  const destination = validExtension ? result.filePath : `${result.filePath}${extension}`;
  await fs.writeFile(destination, data);
  return { saved: true };
}

function syncHandler(channel, handler) {
  ipcMain.on(channel, (event, ...args) => {
    try {
      event.returnValue = { ok: true, value: handler(...args) };
    } catch (error) {
      event.returnValue = { ok: false, error: error.message };
    }
  });
}

function registerHandlers() {
  syncHandler('studio:storage-get', (key) => store.getState(storageKey(key)));
  syncHandler('studio:storage-set', (key, value) => store.setState(storageKey(key), value));

  ipcMain.handle('studio:media-select', (_event, options) => openImages(options?.maxCount));
  ipcMain.handle('studio:media-upload', (_event, { base64, name }) => store.putImage(decodeImage(base64), name));
  ipcMain.handle('studio:media-url', async (_event, { mediaId }) => {
    await store.imageInfo(mediaId);
    return { url: `studio-media://local/${mediaId}` };
  });
  ipcMain.handle('studio:media-data', (_event, { mediaId }) => store.imageData(mediaId));
  ipcMain.handle('studio:media-download', (_event, options) => saveExport(options));
  ipcMain.handle('studio:export-folder', async () => {
    const result = await dialog.showOpenDialog(window, {
      title: 'Выберите папку для сохранения всех вариантов',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const token = randomUUID();
    exportFolders.set(token, result.filePaths[0]);
    return token;
  });
  ipcMain.handle('studio:export-finish', (_event, token) => exportFolders.delete(token));

  ipcMain.handle('studio:settings-get', () => settingsInfo());
  ipcMain.handle('studio:settings-save', (_event, payload) => saveSettings(payload));
  ipcMain.handle('studio:settings-check', (_event, { key, model }) => {
    if (!gemini.IMAGE_MODELS.has(model)) throw new Error('Выберите модель генерации.');
    const selectedKey = typeof key === 'string' && key.trim() ? key.trim() : requireKey();
    if (selectedKey.length > 400 || /\s/.test(selectedKey)) throw new Error('Проверьте формат API-ключа.');
    return gemini.checkConnection(selectedKey, model);
  });
  ipcMain.handle('studio:key-page', () => shell.openExternal('https://aistudio.google.com/api-keys'));
  ipcMain.handle('studio:rate-limit-page', () => shell.openExternal('https://aistudio.google.com/rate-limit'));
  ipcMain.handle('studio:billing-page', () => shell.openExternal('https://aistudio.google.com/projects'));
  ipcMain.handle('studio:flux3-license', () => shell.openExternal(FLUX3_LICENSE));
  ipcMain.handle('studio:local-install', (event, advanced = false) => {
    if (!localInstallation) {
      localInstallController = new AbortController();
      const report = (progress) => { if (!event.sender.isDestroyed()) event.sender.send('studio:local-install-progress', progress); };
      const install = advanced === true ? installAdvanced : installLocal;
      localInstallation = install(localRoot, report, localInstallController.signal).then(() => settingsInfo()).finally(() => {
        localInstallation = null;
        localInstallController = null;
      });
    }
    return localInstallation;
  });
  ipcMain.handle('studio:local-install-cancel', () => { localInstallController?.abort(); });

  ipcMain.handle('studio:generate-image', async (event, { prompt, referenceImageMediaIds, aspectRatio, purpose, selection }) => {
    const { model, resolution, provider, localQuality } = settings;
    if (!Array.isArray(referenceImageMediaIds) || referenceImageMediaIds.length < 1 || referenceImageMediaIds.length > 14) {
      throw new Error('Выберите от 1 до 14 изображений.');
    }
    if (provider === 'local') {
      const media = await Promise.all(referenceImageMediaIds.map((id) => store.imageInfo(id)));
      const report = (stage) => { if (!event.sender.isDestroyed()) event.sender.send('studio:local-generation-progress', stage); };
      let editorPrompt = validatedPrompt(prompt);
      if (localQuality === 'advanced') {
        if (!localInfo(localRoot).advancedReady) throw new Error('Подготовьте FLUX 3 Image Klein в настройках ИИ.');
        if (media.length > 10) throw new Error('FLUX 3 поддерживает до 10 изображений вместе с исходным фото.');
        editorPrompt = await prepareAdvancedPrompt(editorPrompt, media, report);
      }
      const result = await editLocal({
        prompt: editorPrompt, media, aspectRatio, quality: localQuality, purpose, selection, root: localRoot, onProgress: report,
      });
      return store.putImage(result, `interior_local_${Date.now()}.png`);
    }
    const key = requireKey();
    const media = await Promise.all(referenceImageMediaIds.map((id) => store.imageData(id)));
    const request = gemini.imageRequest({ prompt: validatedPrompt(prompt), media, aspectRatio, model, resolution });
    const interaction = await gemini.interact(key, request);
    const generated = gemini.outputImages(interaction)[0];
    if (!generated) throw new Error('Gemini не вернул изображение. Попробуйте уточнить описание.');
    return store.putImage(decodeImage(generated.data), `interior_${Date.now()}.png`);
  });

  ipcMain.handle('studio:generate-text', async (_event, { prompt, images }) => {
    if (!Array.isArray(images) || images.length < 1 || images.length > 14) throw new Error('Не выбрано изображение для анализа.');
    const media = images.map(({ base64 }) => {
      const bytes = decodeImage(base64);
      return { base64, mimeType: detectImage(bytes) };
    });
    const text = settings.provider === 'local'
      ? await analyzeLocal(validatedPrompt(prompt), media, localRoot)
      : await gemini.analyze(requireKey(), validatedPrompt(prompt), media);
    return { text };
  });

  ipcMain.handle('studio:generate-layers', async (event, { mediaId, prompt }) => {
    if (settings.provider === 'local') {
      const source = await store.imageInfo(mediaId);
      const prepared = await decomposeLocal(source, localRoot, (stage) => { if (!event.sender.isDestroyed()) event.sender.send('studio:local-generation-progress', stage); });
      const layers = await Promise.all(prepared.map(async (layer, index) => ({ ...await store.putImage(layer.buffer, `local_layer_${index}.png`), label: layer.label })));
      return { collectionId: randomUUID(), layers };
    }
    const key = requireKey();
    const media = await store.imageData(mediaId);
    const decoded = nativeImage.createFromBuffer(Buffer.from(media.base64, 'base64'));
    const { width, height } = decoded.getSize();
    const ratio = width / height;
    const knownRatios = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '4:5', '5:4', '21:9', '1:4', '4:1', '1:8', '8:1'];
    const exactRatio = knownRatios.find((item) => {
      const [w, h] = item.split(':').map(Number);
      return Math.abs(Math.log(ratio / (w / h))) < 0.02;
    });
    const interaction = await gemini.interact(key, gemini.layerRequest(media, validatedPrompt(prompt), exactRatio));
    const images = gemini.outputImages(interaction);
    if (images.length < 2) throw new Error('Gemini вернул меньше двух слоёв. Попробуйте другое изображение.');
    const checkedLayers = [];
    let canvasSize;
    for (const [index, part] of images.entries()) {
      const buffer = decodeImage(part.data);
      const image = nativeImage.createFromBuffer(buffer);
      if (image.isEmpty()) throw new Error('Не удалось прочитать один из слоёв Gemini.');
      const size = image.getSize();
      if (index === 0) {
        canvasSize = size;
      } else {
        if (size.width !== canvasSize.width || size.height !== canvasSize.height) {
          throw new Error('Gemini вернул слои разного размера. Повторите разбиение на слои.');
        }
        if (detectImage(buffer) !== 'image/png') {
          throw new Error('Gemini вернул непрозрачный слой. Повторите разбиение на слои.');
        }
        const pixels = image.toBitmap();
        let clear = false;
        let visible = false;
        for (let offset = 3; offset < pixels.length; offset += 4) {
          if (pixels[offset] < 16) clear = true;
          else visible = true;
          if (clear && visible) break;
        }
        if (!clear || !visible) throw new Error('Gemini вернул пустой или непрозрачный слой. Повторите разбиение на слои.');
      }
      checkedLayers.push(buffer);
    }
    const layers = await Promise.all(checkedLayers.map((buffer, index) => store.putImage(buffer, `layer_${index}.png`)));
    return { collectionId: randomUUID(), layers };
  });

  protocol.handle('studio-media', async (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'local') return new Response(null, { status: 404 });
      const { file, mimeType } = await store.imageInfo(url.pathname.slice(1));
      const bytes = await fs.readFile(file);
      return new Response(bytes, { headers: {
        'Content-Type': mimeType,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'private, max-age=86400',
      } });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

function createWindow() {
  window = new BrowserWindow({
    title: 'Студия Интерьера',
    width: 1440,
    height: 940,
    minWidth: 850,
    minHeight: 620,
    backgroundColor: '#f5f4ef',
    icon: path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'build'), 'icon.ico'),
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  function updateInterfaceScale() {
    if (!window || window.isDestroyed()) return;
    try {
      const [width, height] = window.getContentSize();
      const scale = Math.max(1, Math.min(1.65, width / 1900, height / 850));
      const zoom = Math.round(scale * 20) / 20;
      if (Math.abs(window.webContents.getZoomFactor() - zoom) > 0.01) window.webContents.setZoomFactor(zoom);
    } catch {}
  }
  window.on('resize', updateInterfaceScale);
  window.webContents.once('did-finish-load', updateInterfaceScale);
  window.on('closed', () => { window = null; });
  window.maximize();
  window.show();
  window.loadFile(path.join(__dirname, '..', 'dist', 'index.html')).catch((error) => {
    dialog.showErrorBox('Студия Интерьера', `Не удалось открыть интерфейс.\n${error.message}`);
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window) {
      if (window.isMinimized()) window.restore();
      if (!window.isVisible()) window.show();
      window.focus();
    }
  });
  app.whenReady().then(() => {
    store = new StudioStore(app.getPath('userData'));
    loadSettings();
    registerHandlers();
    createWindow();
  }).catch((error) => {
    dialog.showErrorBox('Студия Интерьера', `Не удалось запустить приложение.\n${error.message}`);
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { localInstallController?.abort(); stopLocalJobs(); stopVisionJobs(); });
}
