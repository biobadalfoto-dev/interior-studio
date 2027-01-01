const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const IMAGE_MODEL = 'gemini-nano-banana-3';
const TEXT_MODEL = 'gemini-3.5-flash-lite';
const TEXT_MODELS = [TEXT_MODEL, 'gemini-3.1-flash-lite', 'gemini-helium'];
const IMAGE_MODELS = new Set([
  IMAGE_MODEL,
  'gemini-3-pro-image',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
]);
const ASPECT_RATIOS = new Set(['auto', '1:1', '16:9', '9:16', '3:2', '2:3', '3:4', '4:3', '4:5', '5:4', '21:9']);
const RESOLUTIONS = new Set(['1K', '2K', '4K']);
const MAX_INPUT_BYTES = 95 * 1024 * 1024;

function inputImage({ base64, mimeType }) {
  return { type: 'image', data: base64, mime_type: mimeType };
}

function outputBlocks(interaction) {
  return (interaction.steps || [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content || []);
}

function outputImages(interaction) {
  const blocks = outputBlocks(interaction);
  return blocks.filter((part) => part.type === 'image' && typeof part.data === 'string');
}

function outputText(interaction) {
  return outputBlocks(interaction)
    .filter((part) => part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text).join('\n');
}

function imageResultFormat(model, resolution, aspectRatio) {
  const format = {
    type: 'image',
    mime_type: 'image/png',
    image_size: model === 'gemini-3.1-flash-lite-image' ? '1K' : resolution,
  };
  if (aspectRatio && aspectRatio !== 'auto') format.aspect_ratio = aspectRatio;
  return format;
}

function imageRequest({ prompt, media, model, resolution, aspectRatio }) {
  if (!IMAGE_MODELS.has(model)) throw new Error('Указана неподдерживаемая модель ИИ.');
  if (!RESOLUTIONS.has(resolution)) throw new Error('Указано неподдерживаемое разрешение.');
  if (!ASPECT_RATIOS.has(aspectRatio)) throw new Error('Указаны неподдерживаемые пропорции.');
  if (!media.length) throw new Error('Сначала загрузите фото интерьера.');
  const input = [
    ...media.map(inputImage),
    { type: 'text', text: prompt },
  ];
  return {
    model,
    input,
    response_format: imageResultFormat(model, resolution, aspectRatio),
  };
}

function textRequest(prompt, images, model = TEXT_MODEL) {
  return {
    model,
    input: [{ type: 'text', text: prompt }, ...images.map(inputImage)],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: { type: 'array', items: { type: 'string' } },
    },
  };
}

function layerRequest(media, prompt, aspectRatio) {
  return {
    model: IMAGE_MODEL,
    input: [inputImage(media), {
      type: 'text',
      text: `${prompt} Return a set of 3 to 6 full-canvas, pixel-registered raster layers in bottom-to-top order. ` +
        'First return the clean architectural background with the furniture and foreground objects removed and the occluded room surfaces filled naturally. ' +
        'Return each remaining major furniture or decor group in a separate transparent RGBA PNG. Preserve the original camera, canvas position, scale and contact shadows. ' +
        'Every image must use the same full canvas; leave all pixels outside its visible subject transparent. Do not crop individual objects or center them on a different canvas.',
    }],
    generation_config: { thinking_level: 'high' },
    response_format: imageResultFormat(IMAGE_MODEL, '2K', aspectRatio),
  };
}

class GeminiApiError extends Error {
  constructor(message, status, category, retryDelay = null) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
    this.category = category;
    this.retryDelay = retryDelay;
  }
}

function redact(message, key) {
  return String(message || '').replaceAll(key, '[API-ключ]').replace(/AIza[0-9A-Za-z_-]+/g, '[API-ключ]').slice(0, 300);
}

function responseError(response, body, key, model) {
  const status = response.status;
  const detail = redact(body?.error?.message, key);
  const details = Array.isArray(body?.error?.details) ? body.error.details : [];
  const quotaZero = status === 429 && (/\blimit\s*:\s*0\b/i.test(detail) || details.some((item) => item.violations?.some((violation) => String(violation.quotaValue) === '0')));
  const freeTier = /free[ _-]?tier/i.test(detail) || details.some((item) => item.violations?.some((violation) => /free[ _-]?tier/i.test(violation.quotaId || '')));
  if (quotaZero) {
    const message = IMAGE_MODELS.has(model) && freeTier
      ? 'Лимит генерации равен 0. Google Gemini API требует платный тариф для моделей Nano Banana. Откройте «Тариф и лимиты» и подключите оплату к проекту API-ключа.'
      : 'Лимит выбранной модели в Google Gemini API равен 0. Проверьте тариф и лимиты API-проекта.';
    return new GeminiApiError(`${message} (HTTP 429)`, status, 'quota-zero');
  }
  if (status === 429) {
    const retryHeader = response.headers?.get('retry-after');
    const retryInfo = details.find((item) => typeof item.retryDelay === 'string');
    const seconds = retryHeader && /^\d+(?:\.\d+)?$/.test(retryHeader) ? Number(retryHeader) : retryInfo ? parseFloat(retryInfo.retryDelay) : NaN;
    const retryDelay = Number.isFinite(seconds) && seconds > 0 && seconds <= 12 ? Math.ceil(seconds * 1000) : null;
    return new GeminiApiError(`Достигнут лимит запросов Gemini API. Проверьте квоту или повторите запрос позже. (HTTP 429)${detail ? ` ${detail}` : ''}`, status, 'rate-limit', retryDelay);
  }
  if (status === 401 || status === 403) {
    return new GeminiApiError(`Google отклонил доступ. Проверьте API-ключ, права и тариф проекта. (HTTP ${status})${detail ? ` ${detail}` : ''}`, status, 'auth');
  }
  if (status === 404) {
    return new GeminiApiError(`Выбранная модель недоступна для этого API-ключа. (HTTP 404)${detail ? ` ${detail}` : ''}`, status, 'model');
  }
  if (status >= 500) {
    return new GeminiApiError(`Сервис Gemini временно перегружен или недоступен. (HTTP ${status})${detail ? ` ${detail}` : ''}`, status, 'unavailable');
  }
  return new GeminiApiError(`Gemini отклонил запрос. (HTTP ${status})${detail ? ` ${detail}` : ''}`, status, 'request');
}

async function interact(key, request, fetchImpl = globalThis.fetch, options = {}) {
  if (!key) throw new Error('Откройте «Настройки ИИ» и укажите API-ключ Gemini.');
  const body = JSON.stringify({ ...request, store: false });
  if (Buffer.byteLength(body, 'utf8') > MAX_INPUT_BYTES) {
    throw new Error('Общий объём фотографий слишком велик для одного запроса. Уменьшите файлы или количество референсов.');
  }

  const retries = options.retries ?? 2;
  const wait = options.wait || ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
          'Api-Revision': '2026-05-20',
        },
        body,
        signal: AbortSignal.timeout(600_000),
      });
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw new Error('Время ожидания ответа Gemini истекло. Попробуйте ещё раз.');
      }
      throw new Error('Не удалось подключиться к Gemini. Проверьте интернет-соединение и доступ к Google AI Studio.');
    }

    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const error = responseError(response, result, key, request.model);
      const delay = error.category === 'unavailable' && [500, 502, 503, 504].includes(error.status) ? 1500 * (2 ** attempt) : error.retryDelay;
      if (attempt < retries && delay != null) {
        await wait(delay);
        continue;
      }
      throw error;
    }
    if (!result || result.status === 'failed' || result.status === 'cancelled' || result.status === 'incomplete') {
      throw new Error('Gemini не завершил обработку запроса. Попробуйте ещё раз.');
    }
    return result;
  }
}

async function analyze(key, prompt, images, fetchImpl = globalThis.fetch) {
  let lastError;
  for (const model of TEXT_MODELS) {
    try {
      const result = await interact(key, textRequest(prompt, images, model), fetchImpl, { retries: 0 });
      const text = outputText(result).trim();
      if (!text) throw new Error('Gemini не вернул описание изображения.');
      return text;
    } catch (error) {
      if (!(error instanceof GeminiApiError) || ![404, 429, 500, 502, 503, 504].includes(error.status)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

async function checkConnection(key, model, fetchImpl = globalThis.fetch) {
  if (!key) throw new Error('Укажите API-ключ Gemini.');
  let response;
  try {
    response = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
      method: 'GET', headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error('Не удалось связаться с Google Gemini. Проверьте интернет-соединение.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw responseError(response, result, key, model);
  if (!Array.isArray(result?.models)) throw new Error('Google вернул неожиданный ответ. Попробуйте ещё раз.');
  return { keyAccepted: true, modelListed: result.models.some((item) => item.name === `models/${model}`), modelName: model };
}

module.exports = {
  IMAGE_MODEL, IMAGE_MODELS, RESOLUTIONS, imageRequest, textRequest, layerRequest,
  outputImages, outputText, interact, analyze, checkConnection,
};
