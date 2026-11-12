import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { InferenceSession } from 'onnxruntime-node';
import sharp from 'sharp';

import { DrawingProviderError } from './provider.js';

const side = 320;
const pixels = side * side;
// U-2-NetP (Apache-2.0), distributed by rembg (MIT). Match its published model checksum.
const modelUrl = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx';
const checksum = '8e83ca70e441ab06c318d82300c84806';
const validModel = (bytes: Buffer) =>
  bytes.length < 10_000_000 && createHash('md5').update(bytes).digest('hex') === checksum;
let session: Promise<InferenceSession> | null = null;

async function loadSession(signal: AbortSignal): Promise<InferenceSession> {
  const path = join(homedir(), '.cache', 'sketch-site-builder', 'u2netp.onnx');
  let model = await readFile(path).catch(() => null);
  if (!model || !validModel(model)) {
    const response = await fetch(modelUrl, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
    });
    if (!response.ok) throw new DrawingProviderError('drawing_transparency_unavailable', 503);
    model = Buffer.from(await response.arrayBuffer());
    if (!validModel(model)) throw new DrawingProviderError('drawing_transparency_unavailable', 503);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, model);
  }
  signal.throwIfAborted();
  const { InferenceSession } = await import('onnxruntime-node');
  return InferenceSession.create(model, {
    executionProviders: ['cpu'],
    intraOpNumThreads: 2,
    interOpNumThreads: 1,
  });
}

async function predictMask(input: Float32Array, signal: AbortSignal): Promise<Float32Array> {
  session ??= loadSession(signal).catch((error: unknown) => {
    session = null;
    throw error;
  });
  const active = await session;
  signal.throwIfAborted();
  const { Tensor } = await import('onnxruntime-node');
  const output = await active.run({
    [active.inputNames[0]!]: new Tensor('float32', input, [1, 3, side, side]),
  });
  signal.throwIfAborted();
  return output[active.outputNames[0]!]!.data as Float32Array;
}

/** Remove only the background on CPU, without a second cloud queue or API key. */
export async function removeBackground(
  bytes: Buffer,
  signal: AbortSignal,
  predict: (input: Float32Array, signal: AbortSignal) => Promise<Float32Array> = predictMask,
): Promise<Buffer> {
  signal.throwIfAborted();
  const source = await sharp(bytes, { limitInputPixels: 2048 * 2048 })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgb = await sharp(bytes)
    .resize(side, side, { fit: 'fill' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer();
  let peak = 1;
  for (const value of rgb) peak = Math.max(peak, value);
  const input = new Float32Array(pixels * 3);
  const mean = [0.485, 0.456, 0.406],
    deviation = [0.229, 0.224, 0.225];
  for (let index = 0; index < pixels; index += 1)
    for (let channel = 0; channel < 3; channel += 1) {
      input[channel * pixels + index] =
        (rgb[index * 3 + channel]! / peak - mean[channel]!) / deviation[channel]!;
    }
  const predicted = await predict(input, signal);
  if (predicted.length !== pixels)
    throw new DrawingProviderError('drawing_transparency_unavailable', 503);
  let min = Infinity,
    max = -Infinity;
  for (const value of predicted) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max - min < 0.00001)
    throw new DrawingProviderError('drawing_transparency_unavailable', 503);
  const mask = Buffer.from(
    Uint8Array.from(predicted, (value) => Math.round(((value - min) / (max - min)) * 255)),
  );
  const alpha = await sharp(mask, { raw: { width: side, height: side, channels: 1 } })
    .resize(source.info.width, source.info.height)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  const count = source.info.width * source.info.height;
  const { width, height } = source.info;
  // Generated isolated subjects have a light, plain surround. Colour connectivity protects
  // limbs missed by saliency inference; only background reachable from an edge is erased.
  const light = (index: number) => {
    const at = index * 4;
    return Math.min(source.data[at]!, source.data[at + 1]!, source.data[at + 2]!) >= 232;
  };
  let border = 0,
    white = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (x !== 0 && y !== 0 && x !== width - 1 && y !== height - 1) continue;
      border++;
      if (light(y * width + x)) white++;
    }
  const plain = white / border >= 0.85;
  const outside = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0,
    tail = 0;
  const visit = (index: number) => {
    if (outside[index]) return;
    const removable = plain ? light(index) && alpha[index]! < 220 : alpha[index]! < 96;
    if (!removable && source.data[index * 4 + 3]! > 0) return;
    outside[index] = 1;
    queue[tail++] = index;
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (head < tail) {
    const at = queue[head++]!;
    const x = at % width,
      y = Math.floor(at / width);
    if (x > 0) visit(at - 1);
    if (x + 1 < width) visit(at + 1);
    if (y > 0) visit(at - width);
    if (y + 1 < height) visit(at + width);
  }
  for (let index = 0; index < alpha.length; index += 1) {
    // Enclosed pale areas, eyes, fur and low-confidence interior pixels stay opaque.
    // Preserve the source alpha (including intentionally translucent material).
    const value = outside[index] ? 0 : plain ? 255 : Math.max(220, alpha[index]!);
    source.data[index * 4 + 3] = Math.round((source.data[index * 4 + 3]! * value) / 255);
    if (source.data[index * 4 + 3] === 0) source.data.fill(0, index * 4, index * 4 + 3);
  }
  signal.throwIfAborted();
  return sharp(source.data, {
    raw: { width: source.info.width, height: source.info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}
