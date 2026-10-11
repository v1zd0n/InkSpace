import { circlePaths, crossPaths, emptySketch, handDrawn, rectanglePaths } from '@ssb/sketch';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { downloadJson } from '../utils/download';
import { readSamples, recognizerWithSamples, samplesKey, writeSamples } from './recordedSamples';
import { padStrokes } from './TemplateRecorderPage';

const box = (width: number, height: number) => ({ x: 10, y: 10, width, height });

describe('recorded samples', () => {
  it('are kept in localStorage and a broken copy reads as none', () => {
    const samples = [{ kind: 'circle' as const, strokes: circlePaths(box(100, 100)) }];
    writeSamples(samples);
    expect(readSamples()).toEqual(samples);

    window.localStorage.setItem(samplesKey, '{"not": "a list"}');
    expect(readSamples()).toEqual([]);
    window.localStorage.setItem(samplesKey, 'not json');
    expect(readSamples()).toEqual([]);
    expect(readSamples(null)).toEqual([]);
  });

  it('join the program templates in the recognizer', () => {
    writeSamples([{ kind: 'rectangle', strokes: rectanglePaths(box(300, 100)) }]);
    expect(recognizerWithSamples().recognizeStrokes(rectanglePaths(box(300, 100))).kind).toBe(
      'rectangle',
    );
  });

  it('come from the pad cleaned, without taps', () => {
    const strokes = handDrawn([
      ...crossPaths(box(100, 100)),
      [
        { x: 300, y: 300 },
        { x: 302, y: 301 },
      ],
    ]);
    const cleaned = padStrokes({ ...emptySketch(), strokes });
    expect(cleaned).toHaveLength(2);
    expect(cleaned[0]![0]).toEqual({ x: expect.any(Number), y: expect.any(Number) });
  });
});

describe('downloadJson', () => {
  it('offers the data as a JSON file', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:samples');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    downloadJson('samples.json', [{ a: 1 }]);

    expect(click).toHaveBeenCalledTimes(1);
    expect((createUrl.mock.calls[0]![0] as Blob).type).toBe('application/json');
    expect(revoke).toHaveBeenCalledWith('blob:samples');
    expect(document.querySelector('a[download]')).toBeNull();
    vi.restoreAllMocks();
  });
});

describe('template recorder page', () => {
  it('shows the accuracy on recorded drawings and lets them be removed', async () => {
    writeSamples([
      { kind: 'circle', strokes: circlePaths(box(100, 100)) },
      { kind: 'line', strokes: crossPaths(box(100, 100)) },
    ]);
    loginAsDemo();
    const { user } = renderApp('/dev/templates');
    await screen.findByRole('heading', { level: 1, name: 'Записване на шаблони' });

    expect(screen.getByText('Нарисувайте символа в полето.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Запази като „Правоъгълник“' })).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Какво рисувате?'), 'Кръг');
    expect(screen.getByRole('button', { name: 'Запази като „Кръг“' })).toBeInTheDocument();

    const saved = screen.getByRole('region', { name: 'Записани рисунки (2)' });
    expect(
      within(saved).getByText('Програмните шаблони разпознават правилно 1 от 2 (50 %).'),
    ).toBeInTheDocument();
    expect(within(saved).getByText('Грешки: Линия разпознат като Хикс (1).')).toBeInTheDocument();

    await user.click(within(saved).getByRole('button', { name: 'Премахни рисунка 2' }));
    expect(screen.getByRole('region', { name: 'Записана рисунка (1)' })).toHaveTextContent(
      '1 от 1 (100 %)',
    );
    expect(readSamples()).toHaveLength(1);
  });
});
