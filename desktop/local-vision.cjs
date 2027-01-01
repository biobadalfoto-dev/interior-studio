const { nativeImage } = require('electron');
const { spawn } = require('node:child_process');
const { createServer } = require('node:net');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const { defaultLocalRoot, localInfo } = require('./local-install.cjs');

let activeServer = null;
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function reservePort() {
  return new Promise((resolve, reject) => {
    const listener = createServer();
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', () => {
      const { port } = listener.address();
      listener.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function prepareImage(data) {
  let image = nativeImage.createFromBuffer(Buffer.from(data.base64, 'base64'));
  if (image.isEmpty()) throw new Error('Не удалось прочитать изображение для сканирования.');
  const { width, height } = image.getSize();
  const scale = Math.min(1, 1024 / Math.max(width, height));
  if (scale < 1) image = image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'best' });
  return `data:image/jpeg;base64,${image.toJPEG(91).toString('base64')}`;
}

async function localStructuredOutput(prompt, images, schema, { root = defaultLocalRoot(), maxTokens = 700 } = {}) {
  const info = localInfo(root);
  if (!info.visionReady) throw new Error('Подготовьте локальную модель сканирования в настройках ИИ.');
  if (activeServer) throw new Error('Локальное сканирование уже выполняется.');
  const port = await reservePort();
  if (activeServer) throw new Error('Локальное сканирование уже выполняется.');
  const endpoint = `http://127.0.0.1:${port}`;
  const token = randomBytes(18).toString('hex');
  const headers = { Authorization: `Bearer ${token}` };
  const args = [
    '--model', path.join(root, 'models', 'Qwen3VL-4B-Instruct-Q4_K_M.gguf'),
    '--mmproj', path.join(root, 'models', 'mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf'),
    '--host', '127.0.0.1', '--port', String(port), '--api-key', token,
    '--ctx-size', '8192', '--parallel', '1', '--threads', '6', '--n-gpu-layers', '0', '--no-webui',
  ];
  const child = spawn(info.visionExecutable, args, { cwd: path.dirname(info.visionExecutable), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  activeServer = child;
  let exited = false;
  let logTail = '';
  let launchError = null;
  const receive = (data) => { logTail = (logTail + String(data)).slice(-10000); };
  child.stdout.on('data', receive);
  child.stderr.on('data', receive);
  child.once('error', (error) => { launchError = error; exited = true; });
  child.once('exit', () => { exited = true; });
  try {
    let ready = false;
    const deadline = Date.now() + 100_000;
    while (!exited && Date.now() < deadline) {
      const health = await fetch(`${endpoint}/health`, { headers, signal: AbortSignal.timeout(1200) }).catch(() => null);
      if (health?.ok) { ready = true; break; }
      await sleep(350);
    }
    if (!ready) throw new Error(`Не удалось запустить локальное сканирование. ${launchError?.message || logTail.split(/\r?\n/).filter((line) => /error|failed/i.test(line)).at(-1)?.slice(0, 200) || ''}`);
    const content = images.map((image) => ({ type: 'image_url', image_url: { url: prepareImage(image) } }));
    content.push({ type: 'text', text: prompt });
    const response = await fetch(`${endpoint}/v1/chat/completions`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(240_000),
      body: JSON.stringify({
        messages: [{ role: 'user', content }], temperature: 0.1, max_tokens: maxTokens, stream: false,
        response_format: { type: 'json_schema', json_schema: { name: 'studio_response', strict: true, schema } },
      }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`Ошибка локального распознавания: ${String(body?.error?.message || `HTTP ${response.status}`).slice(0, 250)}`);
    const text = body?.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new Error('Локальная модель не вернула описание.');
    try { return JSON.parse(text.trim().replace(/^```json\s*/i, '').replace(/```$/, '')); } catch { throw new Error('Локальная модель вернула некорректные данные. Повторите сканирование.'); }
  } finally {
    if (!exited) child.kill();
    if (activeServer === child) activeServer = null;
  }
}

const LIST_SCHEMA = {
  type: 'object', properties: { items: { type: 'array', items: { type: 'string' } } }, required: ['items'], additionalProperties: false,
};

async function analyzeLocal(prompt, images, root) {
  const result = await localStructuredOutput(`${prompt}\nReturn one JSON object with the key "items" containing the requested list of Russian strings.`, images, LIST_SCHEMA, { root });
  if (!Array.isArray(result?.items)) throw new Error('Не удалось распознать список предметов.');
  return JSON.stringify(result.items.filter((item) => typeof item === 'string' && item.trim()));
}

const EDIT_CAPTION_SCHEMA = {
  type: 'object', properties: { caption: { type: 'string' } }, required: ['caption'], additionalProperties: false,
};

async function describeLocalEdit(prompt, images, root) {
  const instruction = `Write an English visual description of the intended edited interior for an image generation model. Image 1 is the room to edit; additional images are references for the requested change. Translate the user's instruction if needed. Describe the requested change explicitly, then describe the final scene using its actual geometry, camera view, furniture, surface colors, and light, preserving these details unless the requested change alters them. Use concrete photographic language and approximately 80–130 words. Keep all requested materials, reference roles, measurements and region coordinates accurate. Do not add objects, new lighting or stylistic changes that were not requested. Return only a JSON object with the caption.

Requested edit: ${prompt}`;
  const result = await localStructuredOutput(instruction, images, EDIT_CAPTION_SCHEMA, { root, maxTokens: 420 });
  if (typeof result?.caption !== 'string' || !result.caption.trim()) throw new Error('Модель не смогла подготовить описание интерьера.');
  return result.caption.trim();
}

const SEGMENT_SCHEMA = {
  type: 'object', properties: {
    objects: { type: 'array', items: {
      type: 'object', properties: {
        label: { type: 'string' },
        box: { type: 'array', items: { type: 'integer' }, minItems: 4, maxItems: 4 },
        polygon: { type: 'array', items: { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 } },
      }, required: ['label', 'box', 'polygon'], additionalProperties: false,
    } },
  }, required: ['objects'], additionalProperties: false,
};

async function segmentLocal(image, root) {
  const prompt = 'Identify up to five distinct prominent movable foreground furniture and decor objects in this interior photo. Exclude permanent room architecture, walls, floor, and ceiling. For each object return a short label in Russian, a tight visible bounding box [x_min, y_min, x_max, y_max], and a clockwise polygon of 6 to 16 vertices that traces its visible silhouette as closely as possible, including objects cut off by the edge. Normalize all x and y coordinates from 0 to 1000 relative to the whole image. Put the objects in approximate back-to-front order. Return only the JSON object.';
  const result = await localStructuredOutput(prompt, [image], SEGMENT_SCHEMA, { root, maxTokens: 1800 });
  if (!Array.isArray(result?.objects)) throw new Error('Не удалось распознать контуры предметов.');
  return result.objects.filter((item) => typeof item.label === 'string' && Array.isArray(item.polygon) && Array.isArray(item.box)).slice(0, 5);
}

function stopVisionJobs() { if (activeServer) activeServer.kill(); }

module.exports = { analyzeLocal, describeLocalEdit, segmentLocal, stopVisionJobs };
