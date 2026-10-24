import { registry } from '@ssb/blocks';
import { describe, expect, it } from 'vitest';

import { createRecognizer } from '../recognize/classify.js';
import { primitiveKinds } from '../recognize/templates.js';
import {
  addToHistory,
  evaluate,
  historyChart,
  historyPoint,
  type HistoryPoint,
  markdownReport,
} from './report.js';
import { standInImprovement } from '../improve.js';
import { fixtureExpectations, syntheticPages, syntheticShapes } from './synthetic.js';

const recognizer = createRecognizer();

describe('the synthetic starting set', () => {
  it('has 25 drawings of every shape and 17 pages, the same every time', () => {
    const shapes = syntheticShapes();
    expect(shapes).toHaveLength(primitiveKinds.length * 25);
    expect(shapes.every((item) => item.source === 'synthetic')).toBe(true);
    expect(syntheticShapes()[17]).toEqual(shapes[17]);
    expect(syntheticPages()).toHaveLength(17);
  });
});

describe('evaluate', () => {
  const set = { shapes: syntheticShapes(5), pages: syntheticPages([2], 1) };
  const report = evaluate(set, { recognizer, registry, date: '2026-10-20', commit: 'abc1234def' });

  it('measures the recognizer and the whole pipeline on the test set', () => {
    expect(report.testSet).toEqual({ shapes: 40, pages: 3, photos: 0, byPeople: 0, people: 0 });
    // A hand that shakes up to 8 units makes the recognizer miss some; the report has the exact
    // number, the test only guards against a collapse.
    expect(report.shapes.all.accuracy).toBeGreaterThan(0.7);
    expect(report.shapes.people).toBeNull();
    // The clean fixture pages come out as a person expects them.
    expect(report.pages.all.blockAccuracy).toBe(1);
    expect(report.pages.all.treeSimilarity).toBe(1);
    expect(fixtureExpectations.blog[0]?.type).toBe('navigation');
  }, 60_000);

  it('keeps people and the synthetic hand apart', () => {
    const [first] = syntheticShapes(1);
    const people = evaluate(
      { shapes: [{ ...first!, id: 'person-1', source: 'person', author: 'p07' }], pages: [] },
      { recognizer, registry, date: '2026-10-20' },
    );
    expect(people.testSet).toMatchObject({ byPeople: 1, people: 1 });
    expect(people.shapes.people?.total).toBe(1);
  });

  it('reports photos of paper sketches apart, next to the same drawings on the screen', () => {
    const [page] = syntheticPages([2], 1);
    const photo = {
      ...page!,
      id: `photo-${page!.id}`,
      capture: 'photo' as const,
      copyOf: page!.id,
    };
    const withPhoto = evaluate(
      { shapes: [], pages: [page!, photo] },
      { recognizer, registry, date: '2026-10-20' },
    );
    expect(withPhoto.testSet).toMatchObject({ pages: 1, photos: 1 });
    expect(withPhoto.pages.all.pages.map((item) => item.id)).toEqual([page!.id]);
    expect(withPhoto.pages.photos?.all.pages.map((item) => item.id)).toEqual([photo.id]);
    expect(withPhoto.pages.photos?.sameOnScreen?.pages.map((item) => item.id)).toEqual([page!.id]);
    expect(withPhoto.pages.photos?.people).toBeNull();
    const text = markdownReport(withPhoto);
    expect(text).toContain('1 page drawings (and 1 photos of pages drawn on paper), all by');
    expect(text).toContain('## Photos of paper sketches');
    expect(text).toContain('| The same drawings on the screen | 1 | 100.0 % | 100.0 % |');
    expect(text).toContain('| Photos of paper sketches: blocks right | 100.0 % (1 photos) |');
    expect(markdownReport(report)).not.toContain('## Photos of paper sketches');
  }, 60_000);

  it('measures the drafts improved by an AI, and keeps the draft where its answer is refused', () => {
    const pages = syntheticPages([2], 1);
    const standIn = evaluate(
      { shapes: [], pages },
      {
        recognizer,
        registry,
        date: '2026-10-20',
        improver: {
          name: 'the stand-in rules',
          improve: (_, draft) => standInImprovement(draft).blocks,
        },
      },
    );
    expect(standIn.improved).toMatchObject({ name: 'the stand-in rules', refused: 0 });
    expect(standIn.improved?.all.pages).toHaveLength(pages.length);
    const text = markdownReport(standIn);
    expect(text).toContain('## With AI');
    expect(text).toContain('| With the stand-in rules |');

    const broken = evaluate(
      { shapes: [], pages },
      {
        recognizer,
        registry,
        date: '2026-10-20',
        improver: { name: 'a broken model', improve: () => 'no' },
      },
    );
    expect(broken.improved?.refused).toBe(pages.length);
    expect(broken.improved?.all.blockAccuracy).toBe(broken.pages.all.blockAccuracy);
    expect(
      evaluate({ shapes: [], pages }, { recognizer, registry, date: '2026-10-20' }).improved,
    ).toBeNull();
  }, 60_000);

  it('writes a Markdown report with every table and says when people are missing', () => {
    const text = markdownReport(report, [historyPoint(report)]);
    expect(text).toContain('# Sketch recognizer accuracy');
    expect(text).toContain('on commit `abc1234`');
    expect(text).toContain('3 page drawings, all by the synthetic hand');
    expect(text).toContain('Only synthetic drawings so far');
    expect(text).toContain('| Shape | Drawings | Precision | Recall | F1 |');
    expect(text).toContain('| Drawn \\ Recognized |');
    expect(text).toContain('| synthetic-page-palette |');
    expect(text).toContain('![Sketch recognizer accuracy over time](accuracy.svg)');
  });
});

describe('the accuracy history', () => {
  const point = (date: string, value: number): HistoryPoint => ({
    date,
    shapes: 10,
    pages: 2,
    byPeople: 0,
    shapeAccuracy: value,
    blockAccuracy: value,
    treeSimilarity: value,
  });

  it('keeps one point per day, in date order', () => {
    const history = addToHistory(
      [point('2026-10-21', 0.5), point('2026-10-20', 0.4)],
      point('2026-10-21', 0.9),
    );
    expect(history.map((entry) => [entry.date, entry.shapeAccuracy])).toEqual([
      ['2026-10-20', 0.4],
      ['2026-10-21', 0.9],
    ]);
  });

  it('is drawn as a chart that a screen reader can read', () => {
    const svg = historyChart([point('2026-10-20', 0.4), point('2026-10-21', 0.9)]);
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<title id="chart-title">Sketch recognizer accuracy over time</title>');
    expect(svg).toContain('Latest run 2026-10-21: shapes recognized 90.0 %');
    expect(svg.match(/<polyline /g)).toHaveLength(3);
    // Lines differ by dash too, not only by colour.
    expect(svg).toContain('stroke-dasharray="8 4"');
    expect(historyChart([])).toContain('No runs yet.');
  });
});
