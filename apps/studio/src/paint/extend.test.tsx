import 'fake-indexeddb/auto';

import { prepareAnnouncer } from '@ssb/a11y';
import { maxSide } from '@ssb/paint';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { paintingStorage } from './paintingStorage';
import { extendedHeight, extendStep } from './PaintWorkspace';
import { sketchStorage } from '../sketch/sketchStorage';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('"+" at the end of the painting and of the sketch sheet', () => {
  let uninstall: () => void = () => undefined;
  beforeEach(async () => {
    uninstall = installFakeCanvas();
    for (const item of await paintingStorage.list('demo-blog')) {
      await paintingStorage.remove('demo-blog', item.id);
    }
  });
  afterEach(() => uninstall());

  it('makes a picture taller by a step, never past the largest side', () => {
    expect(extendedHeight(800)).toBe(800 + extendStep);
    expect(extendedHeight(maxSide - 10)).toBe(maxSide);
  });

  it('makes a picture of its own longer, one step to undo, and says so', async () => {
    prepareAnnouncer();
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    // Over the site "+" creates a section; a separate picture grows its own pixels.
    expect(screen.getByRole('button', { name: 'Добави място за рисуване' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Удължи платното надолу' })).toBeNull();

    await user.click(screen.getByRole('radio', { name: 'Отделна снимка' }));
    const plus = await screen.findByRole('button', { name: 'Удължи платното надолу' });
    await user.click(plus);
    await waitFor(() =>
      expect(liveText()).toMatch(/Платното е удължено надолу: вече е \d+ пиксела/),
    );
    const said = /вече е (\d+) пиксела/.exec(liveText())!;
    expect(Number(said[1])).toBeGreaterThan(extendStep);
  });

  it('gives the sketch sheet more room below at its end', async () => {
    prepareAnnouncer();
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=sketch');
    await screen.findByRole('heading', { level: 1, name: 'Скица на „Моят блог“' });
    const plus = await screen.findByRole('button', { name: 'Удължи листа надолу' });
    // It is at the end of the board that scrolls, after the sheet.
    expect(plus.closest('.sketch-board')).not.toBeNull();
    await user.click(plus);
    await waitFor(() => expect(liveText()).toMatch(/Листът е удължен надолу/));
    const height = Number(/вече е (\d+) точки/.exec(liveText())?.[1]);
    await waitFor(async () => expect((await sketchStorage.load('demo-blog')).height).toBe(height));
  });
});
