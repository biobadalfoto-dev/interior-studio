const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const MAX_IMAGE_BYTES = 75 * 1024 * 1024;
const ID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const EXTENSIONS = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

function detectImage(buffer) {
  if (buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return 'image/png';
  }
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function decodeImage(base64) {
  if (typeof base64 !== 'string' || !base64.length || base64.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 4) {
    throw new Error('Размер изображения превышает 75 МБ или файл пуст.');
  }
  const buffer = Buffer.from(base64, 'base64');
  if (!detectImage(buffer)) throw new Error('Не удалось открыть изображение. Выберите PNG, JPEG или WebP.');
  return buffer;
}

function atomicWrite(filename, data) {
  const temporary = `${filename}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, data);
    fs.renameSync(temporary, filename);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

function safeFilename(name, mimeType) {
  const extension = EXTENSIONS[mimeType] || '.png';
  const clean = path.win32.basename(String(name || 'interior'))
    .replace(/\.[^.]*$/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/, '')
    .slice(0, 100);
  return `${clean || 'interior'}${extension}`;
}

class StudioStore {
  constructor(directory) {
    this.root = directory;
    this.mediaDirectory = path.join(directory, 'media');
    this.stateDirectory = path.join(directory, 'state');
    fs.mkdirSync(this.mediaDirectory, { recursive: true });
    fs.mkdirSync(this.stateDirectory, { recursive: true });
  }

  statePath(key) {
    if (typeof key !== 'string' || !/^[a-z0-9._-]{1,80}$/i.test(key)) {
      throw new Error('Недопустимое имя настроек.');
    }
    return path.join(this.stateDirectory, `${key}.json`);
  }

  getState(key) {
    try {
      return JSON.parse(fs.readFileSync(this.statePath(key), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  setState(key, value) {
    const json = JSON.stringify(value);
    if (typeof json !== 'string' || Buffer.byteLength(json) > 4 * 1024 * 1024) {
      throw new Error('Слишком большой объём настроек.');
    }
    atomicWrite(this.statePath(key), json);
  }

  mediaMetadataPath(mediaId) {
    if (typeof mediaId !== 'string' || !ID_PATTERN.test(mediaId)) {
      throw new Error('Изображение не найдено.');
    }
    return path.join(this.mediaDirectory, `${mediaId}.json`);
  }

  async putImage(buffer, name) {
    if (!Buffer.isBuffer(buffer) || buffer.length > MAX_IMAGE_BYTES) {
      throw new Error('Размер изображения превышает 75 МБ.');
    }
    const mimeType = detectImage(buffer);
    if (!mimeType) throw new Error('Поддерживаются изображения PNG, JPEG и WebP.');
    const mediaId = randomUUID();
    const file = path.join(this.mediaDirectory, `${mediaId}${EXTENSIONS[mimeType]}`);
    const metadata = { mediaId, mimeType, name: path.win32.basename(String(name || `interior${EXTENSIONS[mimeType]}`)) };
    await fsp.writeFile(file, buffer, { flag: 'wx' });
    try {
      atomicWrite(this.mediaMetadataPath(mediaId), JSON.stringify(metadata));
    } catch (error) {
      await fsp.unlink(file).catch(() => {});
      throw error;
    }
    return metadata;
  }

  async importImage(filename) {
    const info = await fsp.stat(filename);
    if (info.size > MAX_IMAGE_BYTES) throw new Error('Размер изображения превышает 75 МБ.');
    return this.putImage(await fsp.readFile(filename), path.win32.basename(filename));
  }

  async imageInfo(mediaId) {
    const metadata = JSON.parse(await fsp.readFile(this.mediaMetadataPath(mediaId), 'utf8'));
    const extension = EXTENSIONS[metadata.mimeType];
    if (!extension) throw new Error('Неподдерживаемое изображение.');
    const file = path.join(this.mediaDirectory, `${mediaId}${extension}`);
    await fsp.access(file);
    return { ...metadata, file };
  }

  async imageData(mediaId) {
    const { file, mimeType } = await this.imageInfo(mediaId);
    const buffer = await fsp.readFile(file);
    return { base64: buffer.toString('base64'), mimeType };
  }
}

module.exports = { StudioStore, decodeImage, detectImage, safeFilename, EXTENSIONS, atomicWrite };
