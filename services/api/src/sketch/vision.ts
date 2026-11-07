/** What the vision service answered: its status and its JSON body. */
export interface VisionReply {
  status: number;
  body: unknown;
}

/** The service that reads photos of paper sketches (services/vision, `POST /photo`). */
export interface VisionClient {
  readPhoto(photo: Uint8Array, contentType: string): Promise<VisionReply>;
}

/** The vision service could not be reached, or did not answer in time. */
export class VisionUnavailable extends Error {}

export interface HttpVisionOptions {
  /** The service's address, e.g. http://127.0.0.1:8000. */
  url: string;
  /** Reading a photo takes about a second; a busy service gets this long. */
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

/** The vision service over HTTP: the photo goes as the multipart field `file`. */
export function httpVision({
  url,
  timeoutMs = 60_000,
  fetch = globalThis.fetch,
}: HttpVisionOptions): VisionClient {
  const address = `${url.replace(/\/+$/, '')}/photo`;
  return {
    async readPhoto(photo, contentType) {
      const form = new FormData();
      form.append('file', new Blob([photo], { type: contentType }), 'photo');
      let response: Response;
      try {
        response = await fetch(address, {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        throw new VisionUnavailable(`The vision service at ${url} did not answer`, {
          cause: error,
        });
      }
      const body: unknown = await response.json().catch(() => null);
      return { status: response.status, body };
    },
  };
}
