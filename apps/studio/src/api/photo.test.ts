import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockDb, server } from '../test/server';
import { demoAccount } from '../mocks/db';
import { photoHandlers } from '../mocks/photo';
import { login } from './auth';
import { apiUrl } from './client';
import { preparePhoto, readSketchPhoto } from './photo';

const jpeg = (size = 10) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
const loginDemo = () => login({ email: demoAccount.email, password: demoAccount.password });

describe('reading a photo of a paper sketch', () => {
  it('gets the strokes from the API, checked against the sketch format', async () => {
    await expect(readSketchPhoto('demo-blog', jpeg())).rejects.toMatchObject({ status: 401 });
    await loginDemo();
    const reading = await readSketchPhoto('demo-blog', jpeg());
    expect(reading.sheet.found).toBe(true);
    expect(reading.marks).toBeGreaterThan(5);
    expect(reading.sketch.width).toBe(1280);
    expect(reading.sketch.strokes.every((stroke) => stroke.pointer === 'pen')).toBe(true);
  });

  it('says what is wrong with the file', async () => {
    await loginDemo();
    const text = new Blob(['hello'], { type: 'text/plain' });
    await expect(readSketchPhoto('demo-blog', text)).rejects.toMatchObject({
      status: 415,
      code: 'unsupported_type',
    });
    await expect(readSketchPhoto('demo-blog', jpeg(12 * 1024 * 1024 + 1))).rejects.toMatchObject({
      code: 'too_large',
    });
    await expect(readSketchPhoto('missing', jpeg())).rejects.toMatchObject({ status: 404 });
  });

  it('refuses an answer that is not a sketch', async () => {
    server.use(
      http.post(apiUrl('/projects/:projectId/sketch/photo'), () =>
        HttpResponse.json({
          sketch: { width: 1280, strokes: 'none' },
          sheet: { found: false, corners: null },
          marks: 0,
        }),
      ),
    );
    await expect(readSketchPhoto('demo-blog', jpeg())).rejects.toMatchObject({
      code: 'invalid_sketch',
    });
  });

  it('forwards to the vision service, and says when it cannot be reached', async () => {
    const send = vi.fn((_url: string, form: FormData) =>
      Promise.resolve(
        Response.json({
          sketch: { width: 1280, height: 1800, strokes: [], shapes: [] },
          sheet: { found: false, corners: null },
          marks: (form.get('file') as Blob).size,
        }),
      ),
    );
    server.use(
      ...photoHandlers(mockDb, () => Promise.resolve(), {
        visionUrl: 'http://127.0.0.1:8000',
        send,
      }),
    );
    await loginDemo();
    expect((await readSketchPhoto('demo-blog', jpeg(7))).marks).toBe(7);
    expect(send).toHaveBeenCalledWith('http://127.0.0.1:8000', expect.any(FormData));
  });

  it('says the service is not there when the mock cannot reach it', async () => {
    server.use(
      ...photoHandlers(mockDb, () => Promise.resolve(), {
        visionUrl: 'http://127.0.0.1:8000',
        send: () => Promise.reject(new TypeError('Failed to fetch')),
      }),
    );
    await loginDemo();
    await expect(readSketchPhoto('demo-blog', jpeg())).rejects.toMatchObject({
      status: 503,
      code: 'vision_unavailable',
    });
  });
});

describe('preparePhoto', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends the file as it is where the browser cannot decode it', async () => {
    const file = jpeg();
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await preparePhoto(file)).toBe(file);
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('HEIC')));
    expect(await preparePhoto(file)).toBe(file);
  });

  it('turns it the right way up and makes it at most 2400 px a side, as a JPEG', async () => {
    const close = vi.fn();
    const decode = vi.fn(() => Promise.resolve({ width: 4800, height: 3600, close }));
    vi.stubGlobal('createImageBitmap', decode);
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    const small = new Blob(['jpeg'], { type: 'image/jpeg' });
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(small));

    expect(await preparePhoto(jpeg())).toBe(small);
    expect(decode).toHaveBeenCalledWith(expect.any(Blob), { imageOrientation: 'from-image' });
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2400, 1800);
    expect(close).toHaveBeenCalled();
  });
});
