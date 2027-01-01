const { nativeImage } = require('electron');
const fs = require('node:fs/promises');
const { segmentLocal } = require('./local-vision.cjs');
const { editLocal } = require('./local-ai.cjs');
const { refineObjectMasks } = require('./local-masks.cjs');
const { defaultLocalRoot } = require('./local-install.cjs');

const clamp = (value) => Math.max(0, Math.min(1000, Number(value)));

function maskForObject(item, width, height) {
  let points = item.polygon.filter((point) => Array.isArray(point) && point.length >= 2 && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
    .map(([x, y]) => [clamp(x), clamp(y)]);
  if (points.length < 3 && item.box.length === 4) {
    const [left, top, right, bottom] = item.box.map(clamp);
    points = [[left, top], [right, top], [right, bottom], [left, bottom]];
  }
  if (points.length < 3) return null;
  points = points.map(([x, y]) => [x * width / 1000, y * height / 1000]);
  const mask = new Uint8Array(width * height);
  const first = Math.max(0, Math.floor(Math.min(...points.map((point) => point[1]))));
  const last = Math.min(height - 1, Math.ceil(Math.max(...points.map((point) => point[1]))));
  let count = 0;
  for (let row = first; row <= last; row++) {
    const y = row + 0.5;
    const intersections = [];
    for (let index = 0; index < points.length; index++) {
      const [x1, y1] = points[index];
      const [x2, y2] = points[(index + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) intersections.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
    }
    intersections.sort((left, right) => left - right);
    for (let index = 0; index + 1 < intersections.length; index += 2) {
      const start = Math.max(0, Math.floor(intersections[index]));
      const end = Math.min(width, Math.ceil(intersections[index + 1]));
      if (end > start) { mask.fill(1, row * width + start, row * width + end); count += end - start; }
    }
  }
  return count > width * height * 0.001 && count < width * height * 0.8 ? mask : null;
}

function toPng(pixels, width, height) {
  return nativeImage.createFromBitmap(pixels, { width, height, scaleFactor: 1 }).toPNG();
}

function masksToLayers(original, background, objects, width, height) {
  const source = original.toBitmap();
  const inpainted = background.toBitmap();
  const union = new Uint8Array(width * height);
  const layers = [];
  for (const item of objects) {
    const mask = item.mask || maskForObject(item, width, height);
    if (!mask) continue;
    const pixels = Buffer.alloc(source.length);
    for (let index = 0; index < mask.length; index++) {
      if (!mask[index]) continue;
      union[index] = 1;
      source.copy(pixels, index * 4, index * 4, index * 4 + 4);
    }
    layers.push({ label: item.label.trim().slice(0, 60) || 'Предмет', buffer: toPng(pixels, width, height) });
  }
  if (!layers.length) throw new Error('Не удалось выделить контуры предметов. Попробуйте другое фото.');
  const base = Buffer.from(source);
  const widenedMask = Uint8Array.from(union);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!union[y * width + x]) continue;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const adjacentX = x + dx;
          const adjacentY = y + dy;
          if (adjacentX >= 0 && adjacentX < width && adjacentY >= 0 && adjacentY < height) widenedMask[adjacentY * width + adjacentX] = 1;
        }
      }
    }
  }
  for (let index = 0; index < widenedMask.length; index++) {
    if (widenedMask[index]) inpainted.copy(base, index * 4, index * 4, index * 4 + 4);
  }
  return [{ label: 'Фон комнаты', buffer: toPng(base, width, height) }, ...layers];
}

async function decomposeLocal(media, root = defaultLocalRoot(), onProgress = () => {}) {
  const bytes = await fs.readFile(media.file);
  let original = nativeImage.createFromBuffer(bytes);
  if (original.isEmpty()) throw new Error('Не удалось открыть интерьер для разбиения на слои.');
  onProgress('Распознавание контуров мебели');
  const objects = await segmentLocal({ base64: bytes.toString('base64'), mimeType: media.mimeType }, root);
  if (!objects.length) throw new Error('Не найдены отдельные предметы для разбиения на слои.');
  const sourceSize = original.getSize();
  const scale = Math.min(1, 1024 / Math.max(sourceSize.width, sourceSize.height));
  const width = Math.max(1, Math.round(sourceSize.width * scale));
  const height = Math.max(1, Math.round(sourceSize.height * scale));
  if (scale < 1) original = original.resize({ width, height, quality: 'best' });
  const validObjects = objects.map((item) => ({ ...item, mask: maskForObject(item, width, height) })).filter((item) => item.mask !== null);
  if (!validObjects.length) throw new Error('Не удалось выделить контуры предметов.');
  onProgress('Уточнение контуров предметов');
  const refined = await refineObjectMasks(original, validObjects, root);
  const names = Array.from(new Set(refined.map((item) => item.label))).join(', ');
  onProgress('Восстановление фона комнаты');
  const restored = await editLocal({
    prompt: `Remove these foreground furniture and decor objects from the room: ${names}. Show the empty architecture and naturally reconstruct the hidden wall and floor surfaces. Keep original camera position, lighting, image composition and architecture.`,
    media: [media], aspectRatio: 'auto', root, onProgress,
  });
  const background = nativeImage.createFromBuffer(restored).resize({ width, height, quality: 'best' });
  return masksToLayers(original, background, refined, width, height);
}

module.exports = { decomposeLocal, maskForObject, masksToLayers };
