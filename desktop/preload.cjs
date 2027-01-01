const { contextBridge, ipcRenderer } = require('electron');

const invoke = async (channel, ...args) => {
  try {
    return await ipcRenderer.invoke(channel, ...args);
  } catch (error) {
    throw new Error(error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''));
  }
};

function sendSync(channel, ...args) {
  const response = ipcRenderer.sendSync(channel, ...args);
  if (!response?.ok) throw new Error(response?.error || 'Не удалось сохранить состояние.');
  return response.value;
}

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('studioDesktop', {
  storageGet: (key) => sendSync('studio:storage-get', key),
  storageSet: (key, data) => sendSync('studio:storage-set', key, data),
  selectMedia: (options) => invoke('studio:media-select', options),
  uploadMedia: (options) => invoke('studio:media-upload', options),
  mediaUrl: (options) => invoke('studio:media-url', options),
  mediaData: (options) => invoke('studio:media-data', options),
  download: (options) => invoke('studio:media-download', options),
  exportFolder: () => invoke('studio:export-folder'),
  finishExport: (token) => invoke('studio:export-finish', token),
  getSettings: () => invoke('studio:settings-get'),
  saveSettings: (options) => invoke('studio:settings-save', options),
  checkSettings: (options) => invoke('studio:settings-check', options),
  openKeyPage: () => invoke('studio:key-page'),
  openRateLimitPage: () => invoke('studio:rate-limit-page'),
  openBillingPage: () => invoke('studio:billing-page'),
  openFlux3License: () => invoke('studio:flux3-license'),
  installLocal: (advanced) => invoke('studio:local-install', advanced),
  cancelLocalInstall: () => invoke('studio:local-install-cancel'),
  onLocalInstallProgress: (callback) => subscribe('studio:local-install-progress', callback),
  onLocalGenerationProgress: (callback) => subscribe('studio:local-generation-progress', callback),
  generateImage: (options) => invoke('studio:generate-image', options),
  generateText: (prompt, options) => invoke('studio:generate-text', { prompt, ...options }),
  generateLayers: (options) => invoke('studio:generate-layers', options),
});
