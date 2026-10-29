import {
  type DrawingHead,
  drawingHeadSchema,
  type StrokeData,
  strokeSchema,
} from './drawingTools.js';

/**
 * Reads the input of `draw_picture` while it streams in, a few characters at a time: the head of
 * the drawing (name, style, place, size) once the strokes begin, then each stroke as soon as its
 * object closes – so the studio draws while the model is still writing the rest. Strokes that do
 * not fit their schema are left out (they never get an index).
 */
export class StrokeScanner {
  private text = '';
  private arrayStart = -1;
  private position = 0;
  private depth = 0;
  private inString = false;
  private escaped = false;
  private objectStart = -1;
  private headSent = false;
  private ended = false;
  private count = 0;

  /** Adds what came and gives what it completes: the head (once) and whole strokes. */
  push(fragment: string): { head: DrawingHead | null; strokes: StrokeData[] } {
    this.text += fragment;
    let head: DrawingHead | null = null;
    if (this.arrayStart < 0) {
      const found = /"strokes"\s*:\s*\[/.exec(this.text);
      if (!found) return { head, strokes: [] };
      this.arrayStart = found.index + found[0].length;
      this.position = this.arrayStart;
      head = this.readHead(this.text.slice(0, found.index));
    }
    return { head, strokes: this.scan() };
  }

  /** How many strokes have been given so far. */
  get strokes(): number {
    return this.count;
  }

  private readHead(prefix: string): DrawingHead | null {
    if (this.headSent) return null;
    this.headSent = true;
    try {
      const parsed: unknown = JSON.parse(`${prefix.trim().replace(/,$/, '')}}`);
      const head = drawingHeadSchema.safeParse(parsed);
      return head.success ? head.data : null;
    } catch {
      return null;
    }
  }

  private scan(): StrokeData[] {
    const found: StrokeData[] = [];
    for (; !this.ended && this.position < this.text.length; this.position += 1) {
      const char = this.text[this.position];
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (char === '\\') this.escaped = true;
        else if (char === '"') this.inString = false;
        continue;
      }
      if (char === '"') {
        this.inString = true;
      } else if (char === ']' && this.depth === 0) {
        // The strokes are all there; what follows is not a stroke.
        this.ended = true;
      } else if (char === '{') {
        if (this.depth === 0) this.objectStart = this.position;
        this.depth += 1;
      } else if (char === '}') {
        this.depth -= 1;
        if (this.depth === 0 && this.objectStart >= 0) {
          const stroke = this.readStroke(this.text.slice(this.objectStart, this.position + 1));
          if (stroke) found.push(stroke);
          this.objectStart = -1;
        }
      }
    }
    return found;
  }

  private readStroke(text: string): StrokeData | null {
    try {
      const parsed = strokeSchema.safeParse(JSON.parse(text));
      if (!parsed.success) return null;
      this.count += 1;
      return parsed.data;
    } catch {
      return null;
    }
  }
}
