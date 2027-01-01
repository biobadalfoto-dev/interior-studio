const { nativeImage } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomInt } = require('node:crypto');
const { defaultLocalRoot, localInfo, FLUX3_FILE } = require('./local-install.cjs');

let activeProcess = null;

function scaleImage(image, maxEdge) {
  const { width, height } = image.getSize();
  if (width < 1 || height < 1) throw new Error('Не удалось прочитать исходное изображение.');
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  if (scale === 1) return image;
  return image.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: 'best' });
}

function outputSize(aspectRatio, sourceSize, maxEdge = 1024, maxPixels = Infinity) {
  const ratio = aspectRatio === 'auto' ? sourceSize.width / sourceSize.height : (() => {
    const [width, height] = aspectRatio.split(':').map(Number);
    return width / height;
  })();
  if (!Number.isFinite(ratio) || ratio <= 0) throw new Error('Неверные пропорции изображения.');
  const align = (size) => Math.max(64, Math.round(size / 32) * 32);
  const edge = Math.min(maxEdge, Math.sqrt(maxPixels * Math.max(ratio, 1 / ratio)));
  return ratio >= 1 ? { width: align(edge), height: align(edge / ratio) } : { width: align(edge * ratio), height: align(edge) };
}

const editStrength = { texture: 0.82, object: 0.94, lighting: 0.85, zone: 0.9, enhance: 0.55, cleanup: 0.55 };

function sameAspectRatio(source, output) {
  return Math.abs(Math.log((source.width / source.height) / (output.width / output.height))) < 0.035;
}

function preserveOutsideSelection(source, generated, selection) {
  if (!selection || ![selection.x, selection.y, selection.w, selection.h].every(Number.isFinite) || selection.w <= 0 || selection.h <= 0) return generated;
  const { width, height } = generated.getSize();
  const left = Math.max(0, Math.floor(selection.x * width));
  const top = Math.max(0, Math.floor(selection.y * height));
  const right = Math.min(width, Math.ceil((selection.x + selection.w) * width));
  const bottom = Math.min(height, Math.ceil((selection.y + selection.h) * height));
  if (right <= left || bottom <= top) return generated;
  const pixels = source.resize({ width, height, quality: 'best' }).toBitmap();
  const edit = generated.toBitmap();
  const feather = Math.max(1, Math.min(16, Math.round(Math.min(right - left, bottom - top) * 0.025)));
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const distance = Math.min(left === 0 ? feather : x - left + 1, top === 0 ? feather : y - top + 1,
        right === width ? feather : right - x, bottom === height ? feather : bottom - y);
      const weight = Math.min(1, distance / feather);
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        pixels[offset + channel] = Math.round(pixels[offset + channel] * (1 - weight) + edit[offset + channel] * weight);
      }
    }
  }
  return nativeImage.createFromBitmap(pixels, { width, height, scaleFactor: 1 });
}

function runEditor(executable, args, cwd, onProgress) {
  return new Promise((resolve, reject) => {
    if (activeProcess) { reject(new Error('Локальная модель уже обрабатывает изображение.')); return; }
    const child = spawn(executable, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: `${path.dirname(executable)}${path.delimiter}${process.env.PATH || ''}` } });
    activeProcess = child;
    let output = '';
    let lastStage = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 25 * 60_000);
    const receive = (data) => {
      const chunk = String(data);
      output = (output + chunk).slice(-16000);
      const progress = chunk.match(/\b(\d+)\s*\/\s*(\d+)\s*\[/g)?.at(-1);
      let stage = '';
      if (progress) stage = `Обработка: ${progress.replace('[', '').trim()}`;
      else if (/loading.*(?:model|weights)|load(?:ing)? .*gguf/i.test(chunk)) stage = 'Загрузка локальной модели';
      else if (/sampling|denois/i.test(chunk)) stage = 'Генерация изображения';
      else if (/decod/i.test(chunk)) stage = 'Подготовка результата';
      if (stage && stage !== lastStage) { lastStage = stage; onProgress(stage); }
    };
    child.stdout.on('data', receive);
    child.stderr.on('data', receive);
    child.once('error', (error) => {
      clearTimeout(timer);
      if (activeProcess === child) activeProcess = null;
      reject(new Error(`Не удалось запустить локальную модель. ${error.message}`));
    });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      if (activeProcess === child) activeProcess = null;
      if (code === 0) { resolve(); return; }
      if (timedOut) { reject(new Error('Локальная генерация заняла слишком много времени. Уменьшите размер кадра или освободите видеопамять.')); return; }
      if (signal) { reject(new Error('Локальная генерация остановлена.')); return; }
      const error = new Error(/out of memory|cuda.*(?:alloc|memory)|failed to allocate/i.test(output)
        ? 'Локальной модели не хватило видеопамяти. Освободите часть видеопамяти или снизьте разрешение.'
        : `Локальная модель завершилась с ошибкой (код ${code}). ${output.split(/\r?\n/).filter((line) => /error|failed|fatal/i.test(line)).at(-1)?.slice(0, 250) || ''}`);
      error.isMemoryError = /out of memory|cuda.*(?:alloc|memory)|failed to allocate/i.test(output);
      reject(error);
    });
  });
}

async function editLocal({ prompt, media, aspectRatio, quality = 'fast', purpose, selection, root = defaultLocalRoot(), onProgress = () => {} }) {
  const info = localInfo(root);
  if (!info.ready) throw new Error('Подготовьте локальную модель FLUX.2 в настройках ИИ.');
  const advanced = quality === 'advanced';
  if (advanced && !info.advancedReady) throw new Error('Подготовьте FLUX 3 Image Klein в настройках ИИ.');
  if (advanced && media.length > 10) throw new Error('FLUX 3 поддерживает до 10 изображений вместе с исходным фото.');
  if (!media.length) throw new Error('Сначала загрузите фото интерьера.');
  const jobs = path.join(root, 'jobs');
  await fs.mkdir(jobs, { recursive: true });
  const job = await fs.mkdtemp(path.join(jobs, 'edit-'));
  try {
    const source = nativeImage.createFromBuffer(await fs.readFile(media[0].file));
    if (source.isEmpty()) throw new Error('Не удалось прочитать фотографию для локальной обработки.');
    const sourceSize = source.getSize();
    const detailed = quality === 'quality' || advanced;
    const output = path.join(job, 'result.png');
    const promptFile = path.join(job, 'prompt.txt');
    await fs.writeFile(promptFile, prompt, 'utf8');
    const seed = randomInt(0, 2 ** 31 - 1);
    async function execute(maxEdge) {
      const dimensions = outputSize(aspectRatio, sourceSize, maxEdge, detailed ? 2_100_000 : Infinity);
      const referenceImages = [];
      for (const [index, item] of media.entries()) {
        const image = index === 0 ? source : nativeImage.createFromBuffer(await fs.readFile(item.file));
        if (image.isEmpty()) throw new Error('Не удалось прочитать фотографию для локальной обработки.');
        const referenceEdge = index === 0 ? maxEdge : media.length > 4 ? 384 : 640;
        const reference = path.join(job, `reference-${index}.png`);
        await fs.writeFile(reference, scaleImage(image, referenceEdge).toPNG());
        referenceImages.push(reference);
      }
      const strength = Object.hasOwn(editStrength, purpose) ? editStrength[purpose] : null;
      const initImage = detailed && !advanced && strength && sameAspectRatio(sourceSize, dimensions)
        ? ['--init-img', referenceImages[0], '--strength', String(strength)] : [];
      const args = [
        '--diffusion-model', path.join(root, 'models', advanced ? FLUX3_FILE.file : 'flux-2-klein-4b-Q4_0.gguf'),
        '--llm', path.join(root, 'models', advanced ? 'Qwen3VL-4B-Instruct-Q4_K_M.gguf' : 'Qwen3-4B-Q4_K_M.gguf'),
        '--vae', path.join(root, 'models', 'flux2-vae.safetensors'),
        ...referenceImages.flatMap((filename) => ['-r', filename]),
        ...initImage,
        '--prompt-file', promptFile, '--width', String(dimensions.width), '--height', String(dimensions.height),
        '--cfg-scale', '1.0', '--sampling-method', 'euler', '--steps', advanced ? '16' : detailed ? '8' : '4', '--seed', String(seed),
        '--offload-to-cpu', '--mmap', '--attn-type', 'off,diffusion=flash', '--vae-tiling',
        ...(detailed ? ['--vae-tile-size', '512'] : []), '--disable-image-metadata', '-o', output,
      ];
      onProgress('Загрузка локальной модели');
      await runEditor(info.executable, args, path.dirname(info.executable), onProgress);
    }
    try { await execute(detailed ? 1920 : 1024); } catch (error) {
      if (!error.isMemoryError) throw error;
      onProgress('Повторная попытка с меньшим размером изображения');
      await execute(detailed ? 1024 : 768);
    }
    const result = await fs.readFile(output);
    const generated = nativeImage.createFromBuffer(result);
    if (generated.isEmpty()) throw new Error('Локальная модель не вернула изображение.');
    if (selection && sameAspectRatio(sourceSize, generated.getSize())) return preserveOutsideSelection(source, generated, selection).toPNG();
    return result;
  } finally {
    const parent = path.resolve(jobs) + path.sep;
    if (path.resolve(job).toLowerCase().startsWith(parent.toLowerCase())) await fs.rm(job, { recursive: true, force: true });
  }
}

function stopLocalJobs() {
  if (activeProcess) activeProcess.kill();
}

module.exports = { editLocal, stopLocalJobs, outputSize };
