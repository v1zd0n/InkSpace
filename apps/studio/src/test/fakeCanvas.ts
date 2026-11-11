/**
 * A small 2D canvas for tests (happy-dom has none): real pixels for clearing, rectangles,
 * copying between canvases and reading them back, and a rough stand-in for paths – a stroke or a
 * fill paints the points of the path, which is enough to see that something was painted where.
 */

type Rgba = [number, number, number, number];

function parseColour(value: unknown): Rgba {
  if (typeof value !== 'string') return [0, 0, 0, 255];
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 255];
  const rgba = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgba) {
    const [r = 0, g = 0, b = 0, a = 1] = rgba[1]!.split(',').map((part) => Number(part.trim()));
    return [r, g, b, Math.round(a * 255)];
  }
  return [0, 0, 0, 255];
}

class FakeContext2D {
  lineWidth = 1;
  lineCap = 'butt';
  lineJoin = 'miter';
  strokeStyle: unknown = '#000000';
  fillStyle: unknown = '#000000';
  globalCompositeOperation = 'source-over';
  globalAlpha = 1;
  shadowColor = '';
  shadowBlur = 0;
  font = '';
  textBaseline = 'alphabetic';
  lineDashOffset = 0;
  private data = new Uint8ClampedArray(0);
  private width = 0;
  private height = 0;
  private path: { x: number; y: number }[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    this.sync();
  }

  /** The canvas may have been resized: keep what fits, at the top left. */
  private sync(): void {
    const { width, height } = this.canvas;
    if (width === this.width && height === this.height) return;
    const next = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < Math.min(height, this.height); y += 1) {
      next.set(
        this.data.subarray(
          y * this.width * 4,
          y * this.width * 4 + Math.min(width, this.width) * 4,
        ),
        y * width * 4,
      );
    }
    this.data = next;
    this.width = width;
    this.height = height;
  }

  pixels(): Uint8ClampedArray {
    this.sync();
    return this.data;
  }

  private set(x: number, y: number, colour: Rgba): void {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) return;
    const offset = (py * this.width + px) * 4;
    if (this.globalCompositeOperation === 'destination-out') {
      this.data.set([0, 0, 0, 0], offset);
      return;
    }
    this.data.set(colour, offset);
  }

  save(): void {}
  restore(): void {
    this.globalCompositeOperation = 'source-over';
  }
  beginPath(): void {
    this.path = [];
  }
  moveTo(x: number, y: number): void {
    this.path.push({ x, y });
  }
  lineTo(x: number, y: number): void {
    this.path.push({ x, y });
  }
  closePath(): void {}
  rect(x: number, y: number): void {
    this.path.push({ x, y });
  }
  clip(): void {}
  arc(x: number, y: number): void {
    this.path.push({ x, y });
  }
  setLineDash(): void {}
  // The sketch's view moves and scales itself; these tests read the painting, not the sketch.
  setTransform(): void {}
  translate(): void {}
  rotate(): void {}
  scale(): void {}
  stroke(): void {
    this.sync();
    for (const point of this.path) this.set(point.x, point.y, parseColour(this.strokeStyle));
  }
  fill(): void {
    this.sync();
    for (const point of this.path) this.set(point.x, point.y, parseColour(this.fillStyle));
  }
  fillText(_text: string, x: number, y: number): void {
    this.sync();
    this.set(x, y, parseColour(this.fillStyle));
  }
  strokeRect(): void {}
  fillRect(x: number, y: number, width: number, height: number): void {
    this.sync();
    const colour = parseColour(this.fillStyle);
    for (let py = Math.max(0, y); py < Math.min(this.height, y + height); py += 1) {
      for (let px = Math.max(0, x); px < Math.min(this.width, x + width); px += 1)
        this.set(px, py, colour);
    }
  }
  clearRect(x: number, y: number, width: number, height: number): void {
    this.sync();
    for (let py = Math.max(0, Math.floor(y)); py < Math.min(this.height, y + height); py += 1) {
      this.data.fill(
        0,
        (py * this.width + Math.max(0, Math.floor(x))) * 4,
        (py * this.width + Math.min(this.width, x + width)) * 4,
      );
    }
  }
  getImageData(x: number, y: number, width: number, height: number) {
    this.sync();
    const out = new Uint8ClampedArray(width * height * 4);
    // Row by row: whole rows at once keep a full-size painting quick in tests.
    for (let row = 0; row < height; row += 1) {
      const sy = y + row;
      if (sy < 0 || sy >= this.height) continue;
      const from = Math.max(0, x);
      const to = Math.min(this.width, x + width);
      if (to <= from) continue;
      out.set(
        this.data.subarray((sy * this.width + from) * 4, (sy * this.width + to) * 4),
        (row * width + (from - x)) * 4,
      );
    }
    return { data: out, width, height, colorSpace: 'srgb' };
  }
  putImageData(
    image: { data: Uint8ClampedArray; width: number; height: number },
    x: number,
    y: number,
  ): void {
    this.sync();
    for (let row = 0; row < image.height; row += 1) {
      const ty = y + row;
      if (ty < 0 || ty >= this.height) continue;
      const from = Math.max(0, x);
      const to = Math.min(this.width, x + image.width);
      if (to <= from) continue;
      this.data.set(
        image.data.subarray(
          (row * image.width + (from - x)) * 4,
          (row * image.width + (to - x)) * 4,
        ),
        (ty * this.width + from) * 4,
      );
    }
  }
  drawImage(source: unknown, ...args: number[]): void {
    this.sync();
    const sourceContext = source instanceof HTMLCanvasElement ? contexts.get(source) : undefined;
    const sw = source instanceof HTMLCanvasElement ? source.width : 1;
    const sh = source instanceof HTMLCanvasElement ? source.height : 1;
    const [dx = 0, dy = 0, dw = sw, dh = sh] = args.length >= 8 ? args.slice(4) : args;
    if (!sourceContext) return;
    const from = sourceContext.pixels();
    for (let row = 0; row < Math.round(dh); row += 1) {
      for (let column = 0; column < Math.round(dw); column += 1) {
        const sx = Math.floor((column / dw) * sw);
        const sy = Math.floor((row / dh) * sh);
        const offset = (sy * sw + sx) * 4;
        if (from[offset + 3] === 0) continue;
        this.set(dx + column, dy + row, [
          from[offset]!,
          from[offset + 1]!,
          from[offset + 2]!,
          from[offset + 3]!,
        ]);
      }
    }
  }
}

const contexts = new WeakMap<HTMLCanvasElement, FakeContext2D>();

/** Gives every canvas a fake 2D context until the returned function is called. */
export function installFakeCanvas(): () => void {
  const prototype = HTMLCanvasElement.prototype;
  const originalGetContext = prototype.getContext;
  const originalToBlob = prototype.toBlob;
  prototype.getContext = function getContext(this: HTMLCanvasElement, kind: string) {
    if (kind !== '2d') return null;
    let context = contexts.get(this);
    if (!context) {
      context = new FakeContext2D(this);
      contexts.set(this, context);
    }
    return context as unknown as CanvasRenderingContext2D;
  } as typeof prototype.getContext;
  prototype.toBlob = function toBlob(
    this: HTMLCanvasElement,
    callback: BlobCallback,
    type?: string,
  ) {
    setTimeout(() => callback(new Blob(['painting'], { type: type ?? 'image/png' })), 0);
  };
  return () => {
    prototype.getContext = originalGetContext;
    prototype.toBlob = originalToBlob;
  };
}
