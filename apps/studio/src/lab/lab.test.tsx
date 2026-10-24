import 'fake-indexeddb/auto';

import { emptySketch, testSetFileSchema } from '@ssb/sketch';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createStore } from 'idb-keyval';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import {
  type CollectedDrawing,
  collectTasks,
  createSessionStorage,
  newParticipantCode,
  sessionFile,
} from './collection';
import { labelItems, labelledFile } from './labelling';
import { viewBoxOf } from './SketchPreview';

const drawing = (task: string): CollectedDrawing => ({
  task,
  kind: 'shape',
  shape: 'circle',
  device: 'pen',
  strokes: [
    [
      { x: 0, y: 0 },
      { x: 30, y: 40 },
    ],
  ],
  recordedAt: '2026-11-03T10:00:00.000Z',
});

describe('collecting drawings', () => {
  it('asks for every shape twice and for two pages', () => {
    expect(collectTasks.filter((task) => task.kind === 'shape')).toHaveLength(16);
    expect(collectTasks.filter((task) => task.kind === 'page').map((task) => task.id)).toEqual([
      'page-blog',
      'page-two-columns',
    ]);
    expect(newParticipantCode(() => 0.5)).toBe('p550');
  });

  it('turns a session into a test set file with anonymous ids', () => {
    const file = sessionFile(
      { code: 'p482', tremor: true },
      [
        drawing('circle-1'),
        {
          task: 'page-blog',
          kind: 'page',
          device: 'mouse',
          sketch: emptySketch(),
          expected: [{ type: 'section' }],
          recordedAt: '2026-11-03T10:05:00.000Z',
        },
      ],
      '2026-11-03',
    );
    expect(file.shapes[0]).toMatchObject({
      id: '2026-11-03-p482-circle-1',
      source: 'person',
      author: 'p482',
      device: 'pen',
      tremor: true,
      kind: 'circle',
    });
    expect(file.pages[0]).toMatchObject({
      id: '2026-11-03-p482-page-blog',
      expected: [{ type: 'section' }],
    });
  });

  it('keeps sessions in this browser until they are cleared', async () => {
    const storage = createSessionStorage(() => createStore('ssb-lab-test', 'collected'));
    expect(await storage.list()).toEqual([]);
    await storage.add(sessionFile({ code: 'p1', tremor: false }, [drawing('x-1')], '2026-11-03'));
    expect((await storage.list())[0]?.shapes[0]?.id).toBe('2026-11-03-p1-x-1');
    await storage.clear();
    expect(await storage.list()).toEqual([]);
  });
});

describe('labelling drawings', () => {
  const file = sessionFile(
    { code: 'p2', tremor: false },
    [drawing('circle-1'), drawing('circle-2')],
    '2026-11-03',
  );

  it('lists every drawing once and keeps only the checked ones, as labelled', () => {
    const items = labelItems([file, file]);
    expect(items.map((item) => item.item.id)).toEqual([
      '2026-11-03-p2-circle-1',
      '2026-11-03-p2-circle-2',
    ]);
    const labelled = labelledFile(items, {
      '2026-11-03-p2-circle-1': { shape: 'rectangle' },
      '2026-11-03-p2-circle-2': { remove: true },
    });
    expect(labelled.shapes.map((item) => [item.id, item.kind])).toEqual([
      ['2026-11-03-p2-circle-1', 'rectangle'],
    ]);
  });

  it('keeps a photo marked as a photo when its page is labelled', () => {
    const photo = testSetFileSchema.parse({
      version: 1,
      pages: [
        {
          id: '2026-11-04-p7-photo-1',
          source: 'person',
          author: 'p7',
          capture: 'photo',
          sketch: { width: 1280, height: 1800, strokes: [], shapes: [] },
          expected: [{ type: 'section' }],
        },
      ],
    });
    const labelled = labelledFile(labelItems([photo]), {
      '2026-11-04-p7-photo-1': { expected: [{ type: 'navigation' }, { type: 'section' }] },
    });
    expect(labelled.pages[0]).toMatchObject({
      capture: 'photo',
      expected: [{ type: 'navigation' }, { type: 'section' }],
    });
  });

  it('frames a drawing with a margin', () => {
    expect(
      viewBoxOf([
        [
          { x: 10, y: 20 },
          { x: 110, y: 70 },
        ],
      ]),
    ).toBe('0 10 120 70');
    expect(viewBoxOf([])).toBe('0 0 100 100');
  });
});

describe('the collecting page', () => {
  it('needs consent, then goes through the drawings, each of which can be skipped', async () => {
    loginAsDemo();
    const { user } = renderApp('/lab/collect');
    await user.click(await screen.findByRole('button', { name: 'Започни' }));
    const consent = screen.getByRole('checkbox', { name: /Съгласен\/съгласна съм/ });
    expect(consent).toHaveFocus();
    expect(consent).toHaveAccessibleDescription(/Без съгласието ви не можем да започнем/);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Код на участника' }).value,
    ).toMatch(/^p\d{3}$/);

    await user.click(consent);
    await user.click(screen.getByRole('button', { name: 'Започни' }));
    const heading = await screen.findByRole('heading', { level: 2, name: 'Рисунка 1 от 18' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(
      screen.getByText('Нарисувайте правоъгълник – кутия с четири ъгъла.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Запази и продължи' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Листът е празен.');

    for (let skipped = 0; skipped < 18; skipped += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Пропусни' }));
    }
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Благодарим!' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Запазени са 0 рисунки/)).toBeInTheDocument();
  });
});

describe('the labelling page', () => {
  it('loads files of collected drawings and says when a file is not one', async () => {
    loginAsDemo();
    const { user } = renderApp('/lab/label');
    expect(await screen.findByText(/Още няма рисунки/)).toBeInTheDocument();
    const upload = screen.getByLabelText('Зареди файлове от събиране');

    await user.upload(
      upload,
      new File(['{"not":"a set"}'], 'broken.json', { type: 'application/json' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '„broken.json“ не е файл от събиране',
    );

    const file = sessionFile({ code: 'p9', tremor: false }, [drawing('circle-1')], '2026-11-03');
    await user.upload(
      upload,
      new File([JSON.stringify(file)], 'p9.json', { type: 'application/json' }),
    );
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Рисунка 1 от 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Рисунка на „Кръг“ от участник p9' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Програмата вижда: /)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Кръг' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'Не става за набора (махни)' }));
    await user.click(screen.getByRole('button', { name: 'Потвърди' }));
    expect(screen.getByText('махната')).toBeInTheDocument();
    expect(screen.getByText('Файлове: 1. Рисунки: 1. Проверени: 1.')).toBeInTheDocument();
  });

  it('checks the outline of a page and fills it from what the program sees', async () => {
    loginAsDemo();
    const { user } = renderApp('/lab/label');
    const upload = await screen.findByLabelText('Зареди файлове от събиране');
    const file = sessionFile(
      { code: 'p3', tremor: false },
      [
        {
          task: 'page-two-columns',
          kind: 'page',
          device: 'mouse',
          sketch: emptySketch(),
          expected: [{ type: 'section', children: [{ type: 'heading' }] }],
          recordedAt: '2026-11-03T10:05:00.000Z',
        },
      ],
      '2026-11-03',
    );
    await user.upload(
      upload,
      new File([JSON.stringify(file)], 'p3.json', { type: 'application/json' }),
    );
    const outline = await screen.findByRole('textbox', {
      name: 'Блокове, които трябва да станат от страницата',
    });
    expect(outline).toHaveValue('section\n  heading');

    await user.clear(outline);
    await user.type(outline, 'section{Enter}  picture');
    await user.click(screen.getByRole('button', { name: 'Потвърди' }));
    expect(outline).toHaveAccessibleDescription(/Ред 2: няма блок „picture“\./);
    expect(outline).toHaveFocus();

    await user.click(
      screen.getByRole('button', { name: 'Попълни с това, което вижда програмата' }),
    );
    // The sheet is empty, so the program sees no blocks.
    expect(outline).toHaveValue('');
  });
});
