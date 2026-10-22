import { createRecognizer } from '@ssb/sketch';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderApp } from '../test/renderApp';
import { sunRays } from './ChildDrawings';
import { DrawnTitle, scribble, wobble } from './HeroDrawing';
import { isStill } from './motion';
import { watchOffscreen } from './offscreen';
import { layoutWord, letterGap, pencilLetters } from './pencilLetters';
import { magneticOffset, magneticReach } from './pointerEffects';
import { currentStep } from './ScrollStory';
import {
  contentEnd,
  drawSymbol,
  nextSymbolTime,
  playgroundSize,
  recognizePlayground,
} from './SketchPlayground';

const heroTitle = 'WEBSITE';
const politeText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('the sheet to try drawing on', () => {
  it('draws each symbol under the last one, as its own glyph, until the sheet is full', () => {
    const heading = drawSymbol('heading', [], 1_000_000)!;
    expect(heading).toHaveLength(1);
    expect(contentEnd(heading)).toBeLessThan(80);

    const picture = drawSymbol('image', heading, nextSymbolTime(heading, 0))!;
    expect(picture.length).toBeGreaterThanOrEqual(2);
    expect(
      Math.min(...picture.flatMap((stroke) => stroke.points.map((point) => point[1]))),
    ).toBeGreaterThan(contentEnd(heading));
    expect(picture[0]!.points[0]![2]).toBeGreaterThanOrEqual(
      heading.at(-1)!.points.at(-1)![2] + 60_000,
    );

    let strokes = [...heading, ...picture];
    for (let index = 0; index < 10; index++) {
      const more = drawSymbol('image', strokes, nextSymbolTime(strokes, 0));
      if (!more) break;
      strokes = [...strokes, ...more];
    }
    expect(drawSymbol('image', strokes, nextSymbolTime(strokes, 0))).toBeNull();
    expect(contentEnd(strokes)).toBeLessThanOrEqual(playgroundSize.height);
  });

  it('is read by the studio’s own recognizer into the blocks that were drawn', () => {
    let strokes = drawSymbol('heading', [], 1_000_000)!;
    for (const kind of ['image', 'text', 'button'] as const) {
      strokes = [...strokes, ...drawSymbol(kind, strokes, nextSymbolTime(strokes, 0))!];
    }
    const blocks = recognizePlayground(strokes, createRecognizer());
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'image', 'text', 'button']);
    expect(recognizePlayground([], createRecognizer())).toEqual([]);
  });

  it('starts with a sample, adds symbols with buttons and says what was recognized', async () => {
    const { user } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });
    const section = screen.getByRole('region', { name: 'Опитайте сами' });
    expect(
      within(section).getByText('Програмата разпозна 4 блока: Заглавие, Снимка, Текст, Бутон.'),
    ).toBeInTheDocument();
    const tools = within(section).getByRole('group', { name: 'Добавяне на символи' });
    await user.click(within(tools).getByRole('button', { name: 'Изчисти листа' }));
    expect(within(section).getByText(/^Още нищо не е разпознато/)).toBeInTheDocument();
    expect(
      within(section).getByRole('img', { name: 'Лист за рисуване' }),
    ).toHaveAccessibleDescription(/^Рисувайте с мишка, пръст или писалка/);

    await user.click(within(tools).getByRole('button', { name: 'Заглавие' }));
    await user.click(within(tools).getByRole('button', { name: 'Снимка' }));
    await user.click(within(tools).getByRole('button', { name: 'Бутон' }));
    expect(
      within(section).getByText('Програмата разпозна 3 блока: Заглавие, Снимка, Бутон.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(politeText()).toBe('Програмата разпозна 3 блока: Заглавие, Снимка, Бутон.'),
    );

    await user.click(within(tools).getByRole('button', { name: 'Отмени последното' }));
    expect(
      within(section).getByText('Програмата разпозна 2 блока: Заглавие, Снимка.'),
    ).toBeInTheDocument();
    await user.click(within(tools).getByRole('button', { name: 'Отмени последното' }));
    await user.click(within(tools).getByRole('button', { name: 'Отмени последното' }));
    await user.click(within(tools).getByRole('button', { name: 'Отмени последното' }));
    // Undo brings back even the cleared sample.
    expect(
      within(section).getByText('Програмата разпозна 4 блока: Заглавие, Снимка, Текст, Бутон.'),
    ).toBeInTheDocument();
    await user.click(within(tools).getByRole('button', { name: 'Изчисти листа' }));
    await user.click(within(tools).getByRole('button', { name: 'Примерна скица' }));
    expect(
      within(section).getByText('Програмата разпозна 4 блока: Заглавие, Снимка, Текст, Бутон.'),
    ).toBeInTheDocument();
  });

  it('turns a line drawn with the pointer into a heading', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });
    fireEvent.click(screen.getByRole('button', { name: 'Изчисти листа' }));
    const sheet = screen.getByRole('img', { name: 'Лист за рисуване' });
    sheet.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1280,
        height: 900,
        right: 1280,
        bottom: 900,
        x: 0,
        y: 0,
      }) as DOMRect;
    sheet.setPointerCapture = () => undefined;
    fireEvent.pointerDown(sheet, { clientX: 60, clientY: 60, pointerId: 1, pointerType: 'pen' });
    for (let x = 70; x <= 560; x += 10) {
      fireEvent.pointerMove(sheet, { clientX: x, clientY: 60 + Math.sin(x) * 2, pointerId: 1 });
    }
    fireEvent.pointerUp(sheet, { clientX: 560, clientY: 60, pointerId: 1 });
    expect(await screen.findByText('Програмата разпозна 1 блок: Заглавие.')).toBeInTheDocument();
  });
});

describe('motion on the start page', () => {
  it('stops for less motion or the pause button', () => {
    expect(isStill(false, false)).toBe(false);
    expect(isStill(true, false)).toBe(true);
    expect(isStill(false, true)).toBe(true);
  });

  it('stops everything that moves with "Спри анимациите"', async () => {
    const { user } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });
    const page = document.querySelector('.landing')!;
    expect(page).not.toHaveAttribute('data-still');

    await user.click(screen.getByRole('button', { name: 'Спри анимациите' }));
    expect(page).toHaveAttribute('data-still', 'true');
    await user.click(screen.getByRole('button', { name: 'Пусни анимациите' }));
    expect(page).not.toHaveAttribute('data-still');
  });

  it('follows the step whose top has passed the middle of the screen', () => {
    expect(currentStep([900, 1500, 2100], 500)).toBe(0);
    expect(currentStep([-300, 400, 1000], 500)).toBe(1);
    expect(currentStep([-900, -300, 200], 500)).toBe(2);
  });

  it('lets buttons lean towards the mouse, never far', () => {
    const rect = { left: 0, top: 0, width: 200, height: 50 };
    expect(magneticOffset(rect, 100, 25)).toEqual({ x: 0, y: 0 });
    expect(magneticOffset(rect, 200, 50)).toEqual({ x: magneticReach, y: magneticReach });
    expect(magneticOffset(rect, -500, 25)).toEqual({ x: -magneticReach, y: 0 });
  });

  it('lets endless motion rest in the parts off the screen, and takes the marks away after', () => {
    let report: IntersectionObserverCallback = () => undefined;
    const watched: Element[] = [];
    let disconnected = false;
    class FakeObserver {
      constructor(callback: IntersectionObserverCallback) {
        report = callback;
      }
      observe(part: Element) {
        watched.push(part);
      }
      disconnect() {
        disconnected = true;
      }
    }
    const top = document.createElement('section');
    const bottom = document.createElement('section');
    const stop = watchOffscreen(
      [top, bottom],
      FakeObserver as unknown as typeof IntersectionObserver,
    );
    expect(watched).toEqual([top, bottom]);

    const seen = (target: Element, isIntersecting: boolean) =>
      ({ target, isIntersecting }) as IntersectionObserverEntry;
    report([seen(top, true), seen(bottom, false)], {} as IntersectionObserver);
    expect(top).not.toHaveAttribute('data-offscreen');
    expect(bottom).toHaveAttribute('data-offscreen');
    report([seen(top, false), seen(bottom, true)], {} as IntersectionObserver);
    expect(top).toHaveAttribute('data-offscreen');
    expect(bottom).not.toHaveAttribute('data-offscreen');

    stop();
    expect(disconnected).toBe(true);
    expect(top).not.toHaveAttribute('data-offscreen');
    // A browser without IntersectionObserver keeps everything moving.
    vi.stubGlobal('IntersectionObserver', undefined);
    const nothing = watchOffscreen([top]);
    vi.unstubAllGlobals();
    expect(nothing).not.toThrow();
    expect(top).not.toHaveAttribute('data-offscreen');
  });
});

describe('the title written in pencil', () => {
  it('has a drawing for every capital letter, in a cell 100 high', () => {
    for (const char of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      const letter = pencilLetters[char];
      expect(letter?.d).toMatch(/^M/);
      expect(letter!.width).toBeGreaterThan(20);
    }
  });

  it('lays out a word letter by letter, a space as a gap', () => {
    const word = layoutWord('Web site');
    expect(word.letters.map((letter) => letter.char)).toEqual(['W', 'E', 'B', 'S', 'I', 'T', 'E']);
    expect(word.letters[1]).toMatchObject({ x: pencilLetters.W!.width + letterGap, width: 54 });
    const last = word.letters.at(-1)!;
    expect(word.width).toBe(last.x + pencilLetters.E!.width);
    expect(layoutWord('')).toEqual({ letters: [], width: 0 });
  });

  it('draws each letter as a pencil line with a lighter line beside it, hidden from screen readers', () => {
    const { container } = render(<DrawnTitle word="WEBSITE" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg.querySelectorAll('.pencil')).toHaveLength(14);
    expect(svg.querySelectorAll('.pencil--shade')).toHaveLength(7);
  });

  it('leans each letter a little and lifts it off the line, the same way every time', () => {
    const seven = Array.from({ length: 7 }, (_, index) => wobble(index));
    expect(new Set(seven.map(({ tilt }) => tilt)).size).toBeGreaterThan(3);
    for (const { tilt, lift } of seven) {
      expect(Math.abs(tilt)).toBeLessThanOrEqual(3);
      expect(Math.abs(lift)).toBeLessThanOrEqual(3);
    }
    expect(wobble(9)).toEqual(wobble(1));
  });

  it('colours the word in with a leaning scribble, and gives the sun uneven rays', () => {
    expect(scribble(30, 50, 80, 10)).toBe('M-4.0 80 L12.0 50 L16.0 80 L32.0 50');
    expect(scribble(300, 50, 80).split('L')).toHaveLength(48);
    expect(sunRays(12).match(/M/g)).toHaveLength(12);
  });
});
