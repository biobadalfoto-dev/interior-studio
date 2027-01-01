const path = require('node:path');

const INPUT_SIZE = 1024;

function preparePixels(image, ort) {
  const original = image.getSize();
  const scale = INPUT_SIZE / Math.max(original.width, original.height);
  const width = Math.max(1, Math.round(original.width * scale));
  const height = Math.max(1, Math.round(original.height * scale));
  const bitmap = image.resize({ width, height, quality: 'best' }).toBitmap();
  const values = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE);
  const plane = INPUT_SIZE * INPUT_SIZE;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = (y * width + x) * 4;
      const index = y * INPUT_SIZE + x;
      values[index] = (bitmap[pixel + 2] / 255 - 0.485) / 0.229;
      values[plane + index] = (bitmap[pixel + 1] / 255 - 0.456) / 0.224;
      values[plane * 2 + index] = (bitmap[pixel] / 255 - 0.406) / 0.225;
    }
  }
  return { tensor: new ort.Tensor('float32', values, [1, 3, INPUT_SIZE, INPUT_SIZE]), width, height };
}

function boundsOf(mask, width, height) {
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    }
  }
  if (right <= left || bottom <= top) return null;
  return { left, top, right, bottom };
}

function sampleLogit(values, offset, maskWidth, maskHeight, x, y) {
  const sx = Math.max(0, Math.min(maskWidth - 1, x));
  const sy = Math.max(0, Math.min(maskHeight - 1, y));
  const x0 = Math.floor(sx), y0 = Math.floor(sy);
  const x1 = Math.min(maskWidth - 1, x0 + 1), y1 = Math.min(maskHeight - 1, y0 + 1);
  const fx = sx - x0, fy = sy - y0;
  const a = values[offset + y0 * maskWidth + x0] * (1 - fx) + values[offset + y0 * maskWidth + x1] * fx;
  const b = values[offset + y1 * maskWidth + x0] * (1 - fx) + values[offset + y1 * maskWidth + x1] * fx;
  return a * (1 - fy) + b * fy;
}

function candidateMask(values, offset, maskWidth, maskHeight, width, height, inputWidth, inputHeight, box) {
  const marginX = Math.max(2, Math.round((box.right - box.left) * 0.03));
  const marginY = Math.max(2, Math.round((box.bottom - box.top) * 0.03));
  const left = Math.max(0, box.left - marginX), right = Math.min(width, box.right + marginX);
  const top = Math.max(0, box.top - marginY), bottom = Math.min(height, box.bottom + marginY);
  const mask = new Uint8Array(width * height);
  let area = 0, contained = 0;
  for (let y = 0; y < height; y++) {
    const my = ((y + 0.5) * inputHeight / height) * maskHeight / INPUT_SIZE - 0.5;
    for (let x = 0; x < width; x++) {
      const mx = ((x + 0.5) * inputWidth / width) * maskWidth / INPUT_SIZE - 0.5;
      if (sampleLogit(values, offset, maskWidth, maskHeight, mx, my) <= 0) continue;
      area++;
      if (x >= left && x < right && y >= top && y < bottom) {
        mask[y * width + x] = 1;
        contained++;
      }
    }
  }
  return { mask, inside: contained / Math.max(1, area), coverage: contained / Math.max(1, (right - left) * (bottom - top)), contained };
}

function removeSpeckles(mask, width, height, area) {
  const minimum = Math.max(9, Math.floor(area * 0.003));
  const visited = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || visited[start]) continue;
    let head = 0, tail = 1;
    queue[0] = start; visited[start] = 1;
    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const neighbors = [x > 0 ? index - 1 : -1, x + 1 < width ? index + 1 : -1, index >= width ? index - width : -1, index + width < mask.length ? index + width : -1];
      for (const neighbor of neighbors) {
        if (neighbor >= 0 && mask[neighbor] && !visited[neighbor]) { visited[neighbor] = 1; queue[tail++] = neighbor; }
      }
    }
    if (tail < minimum) for (let index = 0; index < tail; index++) mask[queue[index]] = 0;
  }
  return mask;
}

async function refineObjectMasks(image, objects, root) {
  const ort = require('onnxruntime-node');
  const { width, height } = image.getSize();
  const input = preparePixels(image, ort);
  const options = { executionProviders: ['cpu'], intraOpNumThreads: 6, graphOptimizationLevel: 'all' };
  const encoder = await ort.InferenceSession.create(path.join(root, 'models', 'slimsam-vision.onnx'), options);
  const decoder = await ort.InferenceSession.create(path.join(root, 'models', 'slimsam-mask.onnx'), options);
  try {
    const embeddings = await encoder.run({ pixel_values: input.tensor });
    const results = [];
    for (const object of objects) {
      const box = boundsOf(object.mask, width, height);
      if (!box) continue;
      const x1 = box.left * input.width / width, x2 = box.right * input.width / width;
      const y1 = box.top * input.height / height, y2 = box.bottom * input.height / height;
      const midpoint = (x1 + x2) / 2;
      const prompts = [
        { points: [x1, y1, x2, y2], labels: [2n, 3n] },
        { points: [x1, y1, x2, y2, midpoint, (y1 + y2) / 2], labels: [2n, 3n, 1n] },
        { points: [x1, y1, x2, y2, midpoint, y1 + (y2 - y1) * 0.3], labels: [2n, 3n, 1n] },
      ];
      let best;
      for (const prompt of prompts) {
        const decoded = await decoder.run({
          input_points: new ort.Tensor('float32', new Float32Array(prompt.points), [1, 1, prompt.labels.length, 2]),
          input_labels: new ort.Tensor('int64', BigInt64Array.from(prompt.labels), [1, 1, prompt.labels.length]),
          image_embeddings: embeddings.image_embeddings,
          image_positional_embeddings: embeddings.image_positional_embeddings,
        });
        const masks = decoded.pred_masks;
        const [count, maskHeight, maskWidth] = masks.dims.slice(-3);
        for (let index = 0; index < count; index++) {
          const candidate = candidateMask(masks.data, index * maskHeight * maskWidth, maskWidth, maskHeight, width, height, input.width, input.height, box);
          if (candidate.inside < 0.55 || candidate.coverage < 0.06) continue;
          const score = Number(decoded.iou_scores.data[index]) * 0.5 + candidate.inside * 0.5 + (candidate.coverage > 0.1 && candidate.coverage < 0.95 ? 0.08 : 0);
          if (!best || score > best.score) best = { ...candidate, score };
        }
      }
      results.push({ ...object, mask: best ? removeSpeckles(best.mask, width, height, best.contained) : object.mask });
    }
    return results;
  } finally {
    await decoder.release();
    await encoder.release();
  }
}

module.exports = { refineObjectMasks };
