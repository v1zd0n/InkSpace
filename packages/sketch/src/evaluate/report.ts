import type { BlockRegistry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';

import { checkImprovement } from '../improve.js';
import { sketchToPage } from '../layout/pipeline.js';
import type { Recognizer } from '../recognize/classify.js';
import { primitiveKinds } from '../recognize/templates.js';
import { type PageMetrics, pageMetrics, type ShapeMetrics, shapeMetrics } from './metrics.js';
import type { ItemSource, TestSet } from './testSet.js';
import type { Sketch } from '../types.js';

/** The measurements of one run over the test set (A21). */
export interface EvaluationReport {
  date: string;
  commit?: string;
  testSet: {
    shapes: number;
    /** Pages drawn on the screen. */
    pages: number;
    /** Pages drawn on paper and photographed (A22). */
    photos: number;
    /** Items drawn by people (not by the synthetic hand). */
    byPeople: number;
    /** Different anonymous people who drew them. */
    people: number;
  };
  shapes: { all: ShapeMetrics; people: ShapeMetrics | null };
  /** `all` and `people`: pages drawn on the screen; `photos`: pages photographed on paper. */
  pages: { all: PageMetrics; people: PageMetrics | null; photos: PhotoMetrics | null };
  /** The pages drawn on the screen with the AI's improvement (A23), when one was asked. */
  improved: ImprovedMetrics | null;
}

/** An AI model, or its stand-in, that improves the pipeline's draft of a drawing (A23). */
export interface Improver {
  /** Who improved, for the report: "the stand-in rules" or the model's name. */
  name: string;
  /** The answer, checked with `checkImprovement`: refused answers leave the draft. */
  improve(sketch: Sketch, draft: Block[]): unknown;
}

export interface ImprovedMetrics {
  name: string;
  all: PageMetrics;
  people: PageMetrics | null;
  /** Answers that were not a valid page, so the draft was kept. */
  refused: number;
}

/** Photographed pages (A22), and for comparison the same drawings made on the screen. */
export interface PhotoMetrics {
  all: PageMetrics;
  people: PageMetrics | null;
  /** The drawings the photos are copies of (`copyOf`), as drawn on the screen. */
  sameOnScreen: PageMetrics | null;
}

/** One point of the accuracy history, kept by the nightly job. */
export interface HistoryPoint {
  date: string;
  commit?: string;
  shapes: number;
  pages: number;
  byPeople: number;
  shapeAccuracy: number;
  blockAccuracy: number;
  treeSimilarity: number;
}

export interface EvaluateOptions {
  recognizer: Recognizer;
  registry: BlockRegistry;
  improver?: Improver;
  date: string;
  commit?: string;
}

const fromPeople = <Item extends { source: ItemSource }>(items: readonly Item[]) =>
  items.filter((item) => item.source === 'person');

/** Runs the recognizer and the whole pipeline over the test set. */
export function evaluate(
  set: TestSet,
  { recognizer, registry, date, commit, improver }: EvaluateOptions,
): EvaluationReport {
  const toBlocks = (sketch: Parameters<typeof sketchToPage>[0]) =>
    sketchToPage(sketch, { recognizer, registry }).blocks;
  const screenPages = set.pages.filter((page) => page.capture !== 'photo');
  const photoPages = set.pages.filter((page) => page.capture === 'photo');
  const peopleShapes = fromPeople(set.shapes);
  const peoplePages = fromPeople(screenPages);
  const peoplePhotos = fromPeople(photoPages);
  const authors = new Set(
    [...peopleShapes, ...peoplePages, ...peoplePhotos].map((item) => item.author).filter(Boolean),
  );
  const onScreen = new Map(screenPages.map((page) => [page.id, page]));

  // With the AI: every draft improved, answers checked, refused ones leaving the draft.
  let improved: ImprovedMetrics | null = null;
  if (improver) {
    const results = new Map<Sketch, readonly Block[]>();
    let refused = 0;
    for (const page of screenPages) {
      const draft = toBlocks(page.sketch);
      const checked = checkImprovement(improver.improve(page.sketch, draft), registry);
      if (!checked.ok) refused += 1;
      results.set(page.sketch, checked.ok ? checked.blocks : draft);
    }
    const improvedBlocks = (sketch: Sketch) => results.get(sketch) ?? [];
    improved = {
      name: improver.name,
      all: pageMetrics(screenPages, improvedBlocks),
      people: peoplePages.length ? pageMetrics(peoplePages, improvedBlocks) : null,
      refused,
    };
  }
  const originals = [
    ...new Set(photoPages.map((page) => (page.copyOf ? onScreen.get(page.copyOf) : undefined))),
  ].filter((page) => page !== undefined);
  return {
    date,
    ...(commit ? { commit } : {}),
    testSet: {
      shapes: set.shapes.length,
      pages: screenPages.length,
      photos: photoPages.length,
      byPeople: peopleShapes.length + peoplePages.length + peoplePhotos.length,
      people: authors.size,
    },
    shapes: {
      all: shapeMetrics(set.shapes, recognizer),
      people: peopleShapes.length ? shapeMetrics(peopleShapes, recognizer) : null,
    },
    pages: {
      all: pageMetrics(screenPages, toBlocks),
      people: peoplePages.length ? pageMetrics(peoplePages, toBlocks) : null,
      photos: photoPages.length
        ? {
            all: pageMetrics(photoPages, toBlocks),
            people: peoplePhotos.length ? pageMetrics(peoplePhotos, toBlocks) : null,
            sameOnScreen: originals.length ? pageMetrics(originals, toBlocks) : null,
          }
        : null,
    },
    improved,
  };
}

export function historyPoint(report: EvaluationReport): HistoryPoint {
  return {
    date: report.date,
    ...(report.commit ? { commit: report.commit } : {}),
    shapes: report.testSet.shapes,
    pages: report.testSet.pages,
    byPeople: report.testSet.byPeople,
    shapeAccuracy: report.shapes.all.accuracy,
    blockAccuracy: report.pages.all.blockAccuracy,
    treeSimilarity: report.pages.all.treeSimilarity,
  };
}

/** Adds a point to the history; a second run on the same day replaces that day's point. */
export function addToHistory(
  history: readonly HistoryPoint[],
  point: HistoryPoint,
): HistoryPoint[] {
  return [...history.filter((entry) => entry.date !== point.date), point].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

const percent = (value: number) => `${(value * 100).toFixed(1)} %`;
const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const series = [
  { key: 'shapeAccuracy', name: 'Shapes recognized', colour: '#1d4ed8', dash: '' },
  { key: 'blockAccuracy', name: 'Blocks right', colour: '#b45309', dash: '8 4' },
  { key: 'treeSimilarity', name: 'Tree similarity', colour: '#047857', dash: '2 4' },
] as const;

/**
 * The accuracy over time as an SVG line chart, readable without colour (each line has its own
 * dash and marker) and by screen readers (a title and a description with the latest values).
 */
export function historyChart(history: readonly HistoryPoint[]): string {
  const width = 720;
  const height = 320;
  const pad = { left: 56, right: 24, top: 40, bottom: 56 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const x = (index: number) =>
    pad.left + (history.length <= 1 ? plotWidth / 2 : (index / (history.length - 1)) * plotWidth);
  const y = (value: number) => pad.top + (1 - value) * plotHeight;
  const latest = history.at(-1);
  const description = latest
    ? `Latest run ${latest.date}: shapes recognized ${percent(latest.shapeAccuracy)}, blocks right ${percent(latest.blockAccuracy)}, tree similarity ${percent(latest.treeSimilarity)}, over ${history.length} runs.`
    : 'No runs yet.';
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map(
      (value) =>
        `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y(value)}" y2="${y(value)}" stroke="#d4d4d8"/>` +
        `<text x="${pad.left - 8}" y="${y(value) + 4}" text-anchor="end" font-size="12">${value * 100} %</text>`,
    )
    .join('');
  const lines = series
    .map(({ key, colour, dash }) => {
      const points = history.map(
        (point, index) => `${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`,
      );
      const markers = history
        .map(
          (point, index) =>
            `<circle cx="${x(index).toFixed(1)}" cy="${y(point[key]).toFixed(1)}" r="3.5" fill="${colour}"/>`,
        )
        .join('');
      return `<polyline points="${points.join(' ')}" fill="none" stroke="${colour}" stroke-width="2.5"${dash ? ` stroke-dasharray="${dash}"` : ''}/>${markers}`;
    })
    .join('');
  const legend = series
    .map(
      ({ name, colour, dash }, index) =>
        `<line x1="${pad.left + index * 210}" x2="${pad.left + index * 210 + 32}" y1="${height - 18}" y2="${height - 18}" stroke="${colour}" stroke-width="2.5"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` +
        `<text x="${pad.left + index * 210 + 40}" y="${height - 14}" font-size="13">${name}</text>`,
    )
    .join('');
  const dates = history.length
    ? `<text x="${x(0)}" y="${height - pad.bottom + 20}" font-size="12" text-anchor="middle">${escape(history[0]!.date)}</text>` +
      (history.length > 1
        ? `<text x="${x(history.length - 1)}" y="${height - pad.bottom + 20}" font-size="12" text-anchor="middle">${escape(latest!.date)}</text>`
        : '')
    : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chart-title chart-desc" font-family="system-ui, sans-serif">`,
    `<title id="chart-title">Sketch recognizer accuracy over time</title>`,
    `<desc id="chart-desc">${escape(description)}</desc>`,
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`,
    `<text x="${pad.left}" y="24" font-size="15" font-weight="700">Sketch recognizer accuracy over time</text>`,
    grid,
    lines,
    dates,
    legend,
    '</svg>',
  ].join('\n');
}

function shapeTable(metrics: ShapeMetrics): string {
  const rows = primitiveKinds.map((kind) => {
    const score = metrics.byKind[kind];
    return `| ${kind} | ${score.support} | ${percent(score.precision)} | ${percent(score.recall)} | ${percent(score.f1)} |`;
  });
  return [
    '| Shape | Drawings | Precision | Recall | F1 |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...rows,
  ].join('\n');
}

function confusionTable(metrics: ShapeMetrics): string {
  const header = `| Drawn \\ Recognized | ${primitiveKinds.join(' | ')} |`;
  const line = `| --- | ${primitiveKinds.map(() => '---:').join(' | ')} |`;
  const rows = primitiveKinds.map(
    (expected) =>
      `| ${expected} | ${primitiveKinds
        .map((found) => {
          const count = metrics.confusion[expected][found];
          return expected === found ? `**${count}**` : count === 0 ? '·' : String(count);
        })
        .join(' | ')} |`,
  );
  return [header, line, ...rows].join('\n');
}

function pageTable(metrics: PageMetrics): string {
  const rows = metrics.pages.map(
    (page) =>
      `| ${page.id} | ${page.expectedBlocks} | ${page.producedBlocks} | ${page.correctBlocks} | ${percent(page.blockAccuracy)} | ${percent(page.treeSimilarity)} |`,
  );
  return [
    '| Page | Expected blocks | Produced | Right | Block accuracy | Tree similarity |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...rows,
  ].join('\n');
}

/** The report as Markdown, for the documentation, the defence and the CI job summary. */
export function markdownReport(
  report: EvaluationReport,
  history: readonly HistoryPoint[] = [],
  chartPath = 'accuracy.svg',
): string {
  const { testSet, shapes, pages } = report;
  const lines = [
    '# Sketch recognizer accuracy',
    '',
    `Run of ${report.date}${report.commit ? ` on commit \`${report.commit.slice(0, 7)}\`` : ''}. Test set: ${testSet.shapes} shape drawings and ${testSet.pages} page drawings${testSet.photos ? ` (and ${testSet.photos} photos of pages drawn on paper)` : ''}, ${
      testSet.byPeople === 0
        ? 'all'
        : `${testSet.byPeople} of them by ${testSet.people} ${testSet.people === 1 ? 'person' : 'people'} and the rest`
    } by the synthetic hand (\`packages/sketch/src/evaluate/synthetic.ts\`).`,
    '',
    testSet.byPeople === 0
      ? "> Only synthetic drawings so far. Collect drawings from people with the studio's /lab/collect page, label them at /lab/label and add the files to `packages/sketch/test-set/` (docs/accuracy/README.md)."
      : `> Drawings by people: shapes recognized ${shapes.people ? percent(shapes.people.accuracy) : '–'}, blocks right ${pages.people ? percent(pages.people.blockAccuracy) : '–'}, tree similarity ${pages.people ? percent(pages.people.treeSimilarity) : '–'}.`,
    '',
    '## Summary',
    '',
    '| Measure | Value |',
    '| --- | ---: |',
    `| Shapes recognized (accuracy) | ${percent(shapes.all.accuracy)} (${shapes.all.right} of ${shapes.all.total}) |`,
    `| Blocks recognized right (block accuracy) | ${percent(pages.all.blockAccuracy)} |`,
    `| Produced tree vs expected (tree similarity) | ${percent(pages.all.treeSimilarity)} |`,
    ...(pages.photos
      ? [
          `| Photos of paper sketches: blocks right | ${percent(pages.photos.all.blockAccuracy)} (${testSet.photos} photos) |`,
        ]
      : []),
    ...(report.improved
      ? [
          `| With AI (${report.improved.name}): blocks right | ${percent(report.improved.all.blockAccuracy)} |`,
        ]
      : []),
    '',
    '## Shapes: precision and recall',
    '',
    'Precision: of the drawings recognized as a shape, how many were that shape. Recall: of the drawings of a shape, how many were recognized as it.',
    '',
    shapeTable(shapes.all),
    '',
    '## Confusion table',
    '',
    'Rows: the shape that was drawn; columns: what the recognizer saw. The diagonal (bold) is right.',
    '',
    confusionTable(shapes.all),
    '',
    '## Pages',
    '',
    'Block accuracy: expected blocks found with the right type in the right reading order. Tree similarity: 1 − tree edit distance (Zhang–Shasha) / size of the larger tree.',
    '',
    pageTable(pages.all),
  ];
  if (report.improved) {
    const { name, all, people, refused } = report.improved;
    lines.push(
      '',
      '## With AI',
      '',
      `Every page drawn on the screen, as the pipeline drafted it, improved by ${name} (A23): a model gets a picture of the sheet, the draft and the block catalogue; the stand-in rules work on the draft alone, until B's model answers. Each answer is checked against the page format and the block rules; ${refused} of ${testSet.pages} ${refused === 1 ? 'was' : 'were'} refused, and their drafts kept.`,
      '',
      '| Pages drawn on the screen | Blocks right | Tree similarity |',
      '| --- | ---: | ---: |',
      `| Without AI | ${percent(pages.all.blockAccuracy)} | ${percent(pages.all.treeSimilarity)} |`,
      `| With ${name} | ${percent(all.blockAccuracy)} | ${percent(all.treeSimilarity)} |`,
      ...(people && pages.people
        ? [
            `| By people, without AI | ${percent(pages.people.blockAccuracy)} | ${percent(pages.people.treeSimilarity)} |`,
            `| By people, with ${name} | ${percent(people.blockAccuracy)} | ${percent(people.treeSimilarity)} |`,
          ]
        : []),
    );
  }
  if (pages.photos) {
    const { all, people, sameOnScreen } = pages.photos;
    const row = (name: string, metrics: PageMetrics | null) =>
      metrics
        ? `| ${name} | ${metrics.pages.length} | ${percent(metrics.blockAccuracy)} | ${percent(metrics.treeSimilarity)} |`
        : `| ${name} | 0 | – | – |`;
    lines.push(
      '',
      '## Photos of paper sketches',
      '',
      `${testSet.photos} pages drawn on paper, photographed and read by the vision service (\`services/vision\`), then made into pages by the same pipeline as drawings on the screen. The synthetic photos are drawn and photographed by the program (\`services/vision/scripts/photo_test_set.py\`): pen lines on paper, at an angle on a table, in uneven light, with noise and JPEG.`,
      '',
      '| Drawings | Pages | Blocks right | Tree similarity |',
      '| --- | ---: | ---: | ---: |',
      row('Photographed on paper', all),
      ...(sameOnScreen ? [row('The same drawings on the screen', sameOnScreen)] : []),
      row('Photographed by people', people),
      '',
      pageTable(all),
    );
  }
  if (history.length) {
    lines.push(
      '',
      '## Over time',
      '',
      `![Sketch recognizer accuracy over time](${chartPath})`,
      '',
      '| Date | Drawings | By people | Shapes | Blocks | Tree |',
      '| --- | ---: | ---: | ---: | ---: | ---: |',
      ...history
        .slice(-10)
        .reverse()
        .map(
          (point) =>
            `| ${point.date} | ${point.shapes + point.pages} | ${point.byPeople} | ${percent(point.shapeAccuracy)} | ${percent(point.blockAccuracy)} | ${percent(point.treeSimilarity)} |`,
        ),
    );
  }
  return `${lines.join('\n')}\n`;
}
