const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const extractZip = require('extract-zip');

const RUNTIME_VERSION = 'master-1288-addada6';
const VISION_VERSION = 'b13642';
const RELEASE_URL = `https://github.com/leejet/stable-diffusion.cpp/releases/download/${RUNTIME_VERSION}`;
const FILES = [
  { file: 'sd-master-addada6-bin-win-cuda12-x64.zip', url: `${RELEASE_URL}/sd-master-addada6-bin-win-cuda12-x64.zip`, bytes: 450317594, sha256: 'dd6fa12bf31e89e6a4fb663f4626191d761faff46563eabad4dac5bbdd4a4a1e', archive: true },
  { file: 'cudart-sd-bin-win-cu12-x64.zip', url: `${RELEASE_URL}/cudart-sd-bin-win-cu12-x64.zip`, bytes: 563452046, sha256: 'fe20366827d357c00797eebb58244dddab7fd9a348d70090c3871004c320f38d', archive: true },
  { file: 'flux-2-klein-4b-Q4_0.gguf', url: 'https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF/resolve/3b1f5a9dc3abb32238b053aeb3d823c30afdacbd/flux-2-klein-4b-Q4_0.gguf', bytes: 2460378560, sha256: 'd1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4' },
  { file: 'Qwen3-4B-Q4_K_M.gguf', url: 'https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf', bytes: 2497281312, sha256: 'f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a' },
  { file: 'flux2-vae.safetensors', url: 'https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/resolve/5b3abca5c0dc1ecd4eaf3340868d09063fc1c965/split_files/vae/flux2-vae.safetensors', bytes: 336211292, sha256: '868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3' },
  { file: 'llama-b13642-bin-win-cpu-x64.zip', url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13642/llama-b13642-bin-win-cpu-x64.zip', bytes: 27765248, sha256: 'fc193cab4a3bc2b927936e15d541736d66e7b29946ce5e64304bf9ea42aaafb6', archive: true, vision: true },
  { file: 'Qwen3VL-4B-Instruct-Q4_K_M.gguf', url: 'https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/1cd86afb9a95c410a6038ab3b40d8b578c892266/Qwen3VL-4B-Instruct-Q4_K_M.gguf', bytes: 2497281664, sha256: '66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a', vision: true },
  { file: 'mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf', url: 'https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/1cd86afb9a95c410a6038ab3b40d8b578c892266/mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf', bytes: 453974304, sha256: '30ba2c7dd3127a4561b6cba9d13d0f711c91bdb38742e2f56d73c8cb596bd06d', vision: true },
  { file: 'slimsam-vision.onnx', url: 'https://huggingface.co/Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx/vision_encoder_quantized.onnx', bytes: 8882165, sha256: 'cce23c7b2e5d4f330932738fb67ba518e04b0d99ccdd1cccd22a7da4e01f2971', vision: true },
  { file: 'slimsam-mask.onnx', url: 'https://huggingface.co/Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx/prompt_encoder_mask_decoder_quantized.onnx', bytes: 4903810, sha256: 'cb90b279f549d2cab7fd6e20c38522438c65d84bdcca3d2a764cff7d857fdce2', vision: true },
];
const TOTAL_BYTES = FILES.reduce((sum, file) => sum + file.bytes, 0);
const MODELS = FILES.filter((file) => !file.archive && !file.vision);
const VISION_MODELS = FILES.filter((file) => !file.archive && file.vision);
const FLUX3_FILE = {
  file: 'flux3-image-klein-Q4_K.gguf',
  url: 'https://huggingface.co/leejet/flux-3-image-klein-GGUF/resolve/57dfa91df2284f4985a4107c399d05d12e0f9b63/flux3-image-klein-Q4_K.gguf',
  bytes: 3514023104,
  sha256: '19ddbfbed61da4bb16ebf169aaf48e9e5db43aba557be1ee537e9f00f586092e',
};
const FLUX3_LICENSE = 'https://huggingface.co/black-forest-labs/flux-3-image-klein/blob/main/LICENSE.md';

function defaultLocalRoot() {
  return path.join(process.env.LOCALAPPDATA || process.env.USERPROFILE, 'InteriorStudio', 'LocalAI');
}

function sizeOf(filename) {
  try { return fs.statSync(filename).size; } catch { return 0; }
}

function installedExecutable(runtimeRoot, version, name) {
  let marker;
  try { marker = JSON.parse(fs.readFileSync(path.join(runtimeRoot, 'ready.json'), 'utf8')); } catch {}
  const executable = marker?.version === version ? path.resolve(runtimeRoot, marker.executable || '') : '';
  return executable && executable.toLowerCase().startsWith(`${runtimeRoot.toLowerCase()}${path.sep}`) && path.basename(executable).toLowerCase() === name && fs.existsSync(executable) ? executable : null;
}

function localInfo(root = defaultLocalRoot()) {
  const executable = installedExecutable(path.resolve(root, 'runtime'), RUNTIME_VERSION, 'sd-cli.exe');
  const visionExecutable = installedExecutable(path.resolve(root, 'vision-runtime'), VISION_VERSION, 'llama-server.exe');
  const modelsReady = MODELS.every((file) => sizeOf(path.join(root, 'models', file.file)) === file.bytes);
  const visionModelsReady = VISION_MODELS.every((file) => sizeOf(path.join(root, 'models', file.file)) === file.bytes);
  const advancedPath = path.join(root, 'models', FLUX3_FILE.file);
  const downloaded = FILES.reduce((sum, file) => {
    if (file.archive && (file.vision ? visionExecutable : executable)) return sum + file.bytes;
    const directory = file.archive ? 'downloads' : 'models';
    const target = path.join(root, directory, file.file);
    return sum + Math.min(file.bytes, Math.max(sizeOf(target), sizeOf(`${target}.partial`)));
  }, 0);
  return { ready: Boolean(executable && modelsReady), visionReady: Boolean(visionExecutable && visionModelsReady),
    advancedReady: Boolean(executable && modelsReady && visionExecutable && visionModelsReady && sizeOf(advancedPath) === FLUX3_FILE.bytes),
    advancedDownloaded: Math.min(FLUX3_FILE.bytes, Math.max(sizeOf(advancedPath), sizeOf(`${advancedPath}.partial`))), advancedTotal: FLUX3_FILE.bytes,
    downloaded, total: TOTAL_BYTES, executable, visionExecutable, root };
}

async function sha256(filename) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(filename)) hash.update(chunk);
  return hash.digest('hex');
}

async function download(file, target, onProgress, signal) {
  const partial = `${target}.partial`;
  if (sizeOf(target) === file.bytes && await sha256(target) === file.sha256) {
    onProgress(file.bytes);
    return;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      let existing = sizeOf(partial);
      if (existing > file.bytes) { await fsp.unlink(partial); existing = 0; }
      if (existing < file.bytes) {
        const response = await fetch(file.url, { signal, headers: existing ? { Range: `bytes=${existing}-` } : undefined });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (!response.body) throw new Error('Сервер не вернул содержимое файла.');
        if (response.status !== 206) existing = 0;
        let written = existing;
        const stream = Readable.fromWeb(response.body);
        stream.on('data', (chunk) => { written += chunk.length; onProgress(Math.min(written, file.bytes)); });
        await pipeline(stream, fs.createWriteStream(partial, { flags: existing ? 'a' : 'w' }), { signal });
      }
      if (sizeOf(partial) !== file.bytes || await sha256(partial) !== file.sha256) {
        if (sizeOf(partial) >= file.bytes) await fsp.unlink(partial).catch(() => {});
        throw new Error('Контрольная сумма или размер файла не совпали.');
      }
      await fsp.rename(partial, target);
      onProgress(file.bytes);
      return;
    } catch (error) {
      if (signal?.aborted || attempt === 2) throw new Error(`Не удалось загрузить ${file.file}. ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
}

async function listExecutables(directory, name) {
  const entries = await fsp.readdir(directory, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await listExecutables(filename, name));
    else if (entry.name.toLowerCase() === name) found.push(filename);
  }
  return found;
}

async function installLocal(root = defaultLocalRoot(), report = () => {}, signal) {
  for (const name of ['downloads', 'models', 'runtime', 'vision-runtime']) await fsp.mkdir(path.join(root, name), { recursive: true });
  const current = localInfo(root);
  const amounts = new Map(FILES.map((file) => [file.file, 0]));
  let lastReport = 0;
  const update = (file, bytes, phase = 'Загрузка компонентов') => {
    amounts.set(file.file, bytes);
    const now = Date.now();
    if (now - lastReport < 250 && bytes !== file.bytes) return;
    lastReport = now;
    report({ phase, file: file.file, downloaded: Array.from(amounts.values()).reduce((sum, value) => sum + value, 0), total: TOTAL_BYTES });
  };
  const pending = FILES.filter((file) => {
    if (file.archive && (file.vision ? current.visionExecutable : current.executable)) { update(file, file.bytes); return false; }
    return true;
  });
  const worker = async () => {
    for (;;) {
      const file = pending.shift();
      if (!file) return;
      const target = path.join(root, file.archive ? 'downloads' : 'models', file.file);
      await download(file, target, (bytes) => update(file, bytes), signal);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  async function extractRuntime(group, directory, version, executableName) {
    report({ phase: 'Распаковка движка', downloaded: TOTAL_BYTES, total: TOTAL_BYTES });
    const runtime = path.join(root, directory);
    for (const file of group) await extractZip(path.join(root, 'downloads', file.file), { dir: runtime });
    const executables = await listExecutables(runtime, executableName);
    if (executables.length !== 1) throw new Error('Не найден исполняемый файл локального движка.');
    await fsp.writeFile(path.join(runtime, 'ready.json'), JSON.stringify({ version, executable: path.relative(runtime, executables[0]) }));
    for (const file of group) await fsp.unlink(path.join(root, 'downloads', file.file)).catch(() => {});
  }
  if (!current.executable) await extractRuntime(FILES.filter((item) => item.archive && !item.vision), 'runtime', RUNTIME_VERSION, 'sd-cli.exe');
  if (!current.visionExecutable) await extractRuntime(FILES.filter((item) => item.archive && item.vision), 'vision-runtime', VISION_VERSION, 'llama-server.exe');
  const installed = localInfo(root);
  if (!installed.ready || !installed.visionReady) throw new Error('Не удалось полностью подготовить локальный ИИ.');
  report({ phase: 'Локальный ИИ готов', downloaded: TOTAL_BYTES, total: TOTAL_BYTES });
  return installed;
}

async function installAdvanced(root = defaultLocalRoot(), report = () => {}, signal) {
  const info = localInfo(root);
  if (!info.ready || !info.visionReady) throw new Error('Сначала подготовьте основной локальный ИИ и распознавание.');
  const target = path.join(root, 'models', FLUX3_FILE.file);
  let lastReport = 0;
  await download(FLUX3_FILE, target, (downloaded) => {
    const now = Date.now();
    if (now - lastReport < 250 && downloaded !== FLUX3_FILE.bytes) return;
    lastReport = now;
    report({ phase: 'Загрузка FLUX 3 Image Klein', downloaded, total: FLUX3_FILE.bytes });
  }, signal);
  const installed = localInfo(root);
  if (!installed.advancedReady) throw new Error('Не удалось подготовить FLUX 3 Image Klein.');
  report({ phase: 'FLUX 3 Image Klein готова', downloaded: FLUX3_FILE.bytes, total: FLUX3_FILE.bytes });
  return installed;
}

module.exports = { defaultLocalRoot, localInfo, installLocal, installAdvanced, TOTAL_BYTES, FLUX3_FILE, FLUX3_LICENSE };
