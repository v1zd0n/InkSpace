import {
  changeDrawingInput,
  changePageInput,
  type DrawingHead,
  drawingHeadSchema,
  type StrokeData,
  strokeSchema,
} from './drawingTools.js';
import type { DrawEvent } from './streamDrawing.js';

const maxStrokes = 120;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Reads a drawing answer written as lines (`lineDrawingPrompt`) while it streams: each line is
 * read as soon as it ends, so a stroke is given while the next is still being written.
 *
 * - `SAY …` is text; `DRAW {head}` starts a drawing, a `{stroke}` line is one of its strokes and
 *   `END` ends it (so does the end of the answer, or the next `DRAW`);
 * - `CHANGE {change}` changes a drawing, `PAGE …` hands a request to the page assistant.
 *
 * Lines that do not fit (a head or a stroke that is not valid, code fences) are left out; other
 * lines outside a drawing are taken as text.
 */
export class LineReader {
  private buffer = '';
  private said = false;
  private drawing: {
    id: string;
    head: DrawingHead | null;
    strokes: StrokeData[];
  } | null = null;

  constructor(private readonly newId: () => string) {}

  /** A piece of the answer; what its finished lines give. */
  push(text: string): DrawEvent[] {
    this.buffer += text;
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';
    return lines.flatMap((line) => this.read(line));
  }

  /** The answer ended: its last line, and the drawing it left open. */
  end(): DrawEvent[] {
    const last = this.buffer;
    this.buffer = '';
    return [...this.read(last), ...this.close()];
  }

  private read(raw: string): DrawEvent[] {
    const line = raw.trim();
    if (!line || line.startsWith('```')) return [];
    const [word = ''] = line.split(/\s+/);
    const after = line.slice(word.length).trim();
    switch (word.toUpperCase()) {
      case 'SAY':
        return this.text(after);
      case 'DRAW':
        return [...this.close(), ...this.start(after)];
      case 'END':
        return this.close();
      case 'CHANGE': {
        const change = changeDrawingInput.safeParse(parseJson(after));
        return change.success ? [{ type: 'drawing-change', change: change.data }] : [];
      }
      case 'PAGE': {
        const page = changePageInput.safeParse({ request: after });
        return page.success ? [{ type: 'page-request', request: page.data.request }] : [];
      }
    }
    const stroke = line.replace(/^S\s+/i, '');
    if (this.drawing) return stroke.startsWith('{') ? this.stroke(stroke) : [];
    return this.text(line);
  }

  private text(words: string): DrawEvent[] {
    if (!words) return [];
    const text = this.said ? ` ${words}` : words;
    this.said = true;
    return [{ type: 'text', text }];
  }

  private start(json: string): DrawEvent[] {
    const head = drawingHeadSchema.safeParse(parseJson(json));
    // A head that does not fit: its strokes are left out with it.
    this.drawing = { id: this.newId(), head: head.success ? head.data : null, strokes: [] };
    if (!head.success) return [];
    return [{ type: 'drawing-start', id: this.drawing.id, head: head.data }];
  }

  private stroke(json: string): DrawEvent[] {
    const drawing = this.drawing;
    if (!drawing?.head || drawing.strokes.length >= maxStrokes) return [];
    const stroke = strokeSchema.safeParse(parseJson(json));
    if (!stroke.success) return [];
    drawing.strokes.push(stroke.data);
    return [
      {
        type: 'stroke',
        drawingId: drawing.id,
        index: drawing.strokes.length - 1,
        stroke: stroke.data,
      },
    ];
  }

  private close(): DrawEvent[] {
    const drawing = this.drawing;
    this.drawing = null;
    if (!drawing?.head || drawing.strokes.length === 0) return [];
    return [{ type: 'drawing', id: drawing.id, head: drawing.head, strokes: drawing.strokes }];
  }
}
