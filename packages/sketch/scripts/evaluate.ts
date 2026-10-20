// Measures the recognizer and the whole pipeline on the test set (A21) and writes the report:
//   pnpm --filter @ssb/sketch evaluate
//   pnpm --filter @ssb/sketch evaluate --out <dir> --history <file> --commit <sha> --no-synthetic
// Reads every *.json in test-set/ (drawings by people), adds the synthetic starting set, and
// writes report.json, report.md, history.json and accuracy.svg (default: docs/accuracy).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { registry } from '@ssb/blocks';

import {
  addToHistory,
  blockCatalogue,
  createRecognizer,
  evaluate,
  historyChart,
  historyPoint,
  type HistoryPoint,
  type Improver,
  markdownReport,
  mergeTestSets,
  sketchSvg,
  sketchToPage,
  standInImprovement,
  syntheticTestSet,
} from '../src/index.js';

const { values } = parseArgs({
  options: {
    // "stand-in": the stand-in rules for the AI (standInImprovement); "none": without AI.
    ai: { type: 'string', default: 'stand-in' },
    // An endpoint that answers like POST /projects/{id}/sketch/improve: a real model (A23).
    'ai-url': { type: 'string' },
    set: { type: 'string', default: 'test-set' },
    out: { type: 'string', default: '../../docs/accuracy' },
    history: { type: 'string' },
    commit: { type: 'string' },
    date: { type: 'string' },
    'no-synthetic': { type: 'boolean', default: false },
  },
});

const setDir = resolve(values.set);
const files = existsSync(setDir)
  ? readdirSync(setDir)
      .filter((name) => name.endsWith('.json'))
      .sort()
      .map((name) => JSON.parse(readFileSync(join(setDir, name), 'utf8')) as unknown)
  : [];
const people = mergeTestSets(files);
const synthetic = values['no-synthetic'] ? { shapes: [], pages: [] } : syntheticTestSet();
const set = {
  shapes: [...synthetic.shapes, ...people.shapes],
  pages: [...synthetic.pages, ...people.pages],
};

const recognizer = createRecognizer();
const date = values.date ?? new Date().toISOString().slice(0, 10);

/** Asks a real model for every page drawn on the screen first: the evaluation itself is synchronous. */
async function modelAnswers(url: string): Promise<Map<string, unknown>> {
  const answers = new Map<string, unknown>();
  const blocks = blockCatalogue(registry);
  for (const page of set.pages.filter((item) => item.capture !== 'photo')) {
    const draft = sketchToPage(page.sketch, { recognizer, registry }).blocks;
    const image = `data:image/svg+xml;base64,${Buffer.from(sketchSvg(page.sketch)).toString('base64')}`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ image, draft, blocks, language: 'bg' }),
        signal: AbortSignal.timeout(120_000),
      });
      const body = (await response.json()) as { blocks?: unknown };
      answers.set(page.id, response.ok ? body.blocks : undefined);
    } catch {
      answers.set(page.id, undefined);
    }
  }
  return answers;
}

let improver: Improver | undefined;
if (values['ai-url']) {
  const answers = await modelAnswers(values['ai-url']);
  const byPage = new Map(set.pages.map((page) => [page.sketch, page.id]));
  improver = {
    name: 'the model',
    improve: (sketch) => answers.get(byPage.get(sketch) ?? ''),
  };
} else if (values.ai === 'stand-in') {
  improver = {
    name: 'the stand-in rules',
    improve: (_, draft) => standInImprovement(draft).blocks,
  };
}

const report = evaluate(set, {
  recognizer,
  registry,
  date,
  ...(improver ? { improver } : {}),
  ...(values.commit ? { commit: values.commit } : {}),
});

const outDir = resolve(values.out);
mkdirSync(outDir, { recursive: true });
const historyFile = values.history ? resolve(values.history) : join(outDir, 'history.json');
const earlier = existsSync(historyFile)
  ? (JSON.parse(readFileSync(historyFile, 'utf8')) as HistoryPoint[])
  : [];
const history = addToHistory(earlier, historyPoint(report));

writeFileSync(historyFile, `${JSON.stringify(history, null, 2)}\n`);
writeFileSync(join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(outDir, 'accuracy.svg'), `${historyChart(history)}\n`);
writeFileSync(join(outDir, 'report.md'), markdownReport(report, history));

const percent = (value: number) => `${(value * 100).toFixed(1)} %`;
console.log(
  [
    `Test set: ${set.shapes.length} shapes, ${report.testSet.pages} pages and ${report.testSet.photos} photos (${report.testSet.byPeople} by people).`,
    `Shapes recognized: ${percent(report.shapes.all.accuracy)}`,
    `Blocks right: ${percent(report.pages.all.blockAccuracy)}`,
    `Tree similarity: ${percent(report.pages.all.treeSimilarity)}`,
    ...(report.pages.photos
      ? [
          `Photos of paper sketches (${report.testSet.photos}): blocks right ${percent(report.pages.photos.all.blockAccuracy)}, tree similarity ${percent(report.pages.photos.all.treeSimilarity)}`,
        ]
      : []),
    ...(report.improved
      ? [
          `With AI (${report.improved.name}): blocks right ${percent(report.improved.all.blockAccuracy)}, tree similarity ${percent(report.improved.all.treeSimilarity)}, ${report.improved.refused} answers refused`,
        ]
      : []),
    `Report written to ${outDir}`,
  ].join('\n'),
);
