// Puts the files the camera tools of the paint mode need into public/vision, so the studio
// serves them itself and no visitor's browser asks Google for them:
// - the MediaPipe runtime (WebAssembly), copied from the @mediapipe/tasks-vision package;
// - the hand and face models (Apache-2.0), downloaded once and checked against their SHA-256.
// Runs before `vite` and `vite build`. Without a connection the studio still works; the camera
// tools then say that they are not available.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, '..', 'public', 'vision');
// The package exports only its bundle; its WebAssembly sits beside it in node_modules.
const wasmFrom = join(here, '..', 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');

/** Only the SIMD build: every browser that runs the studio's camera tools has SIMD. */
const runtime = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

export const models = [
  {
    name: 'hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
  },
  {
    name: 'face_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  },
];

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const exists = (path) =>
  stat(path).then(
    () => true,
    () => false,
  );

async function main() {
  await mkdir(join(target, 'wasm'), { recursive: true });
  for (const file of runtime) {
    await copyFile(join(wasmFrom, file), join(target, 'wasm', file));
  }
  for (const model of models) {
    const path = join(target, model.name);
    if ((await exists(path)) && sha256(await readFile(path)) === model.sha256) continue;
    try {
      const response = await fetch(model.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (sha256(bytes) !== model.sha256) throw new Error('the file is not the expected one');
      await writeFile(path, bytes);
      console.log(`vision: ${model.name} downloaded`);
    } catch (error) {
      console.warn(
        `vision: ${model.name} is not available (${error.message}); the camera tools will say so.`,
      );
    }
  }
}

await main();
