import { createRecognizer } from '@ssb/sketch';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { templates } from '../wizard/buildSite';
import { renderApp } from '../test/renderApp';
import { blueprintMarks, chapterId, chapters, labelWidth, numbered } from './Blueprint';
import { gridRows, spanBox } from './EngineSteps';
import { revealOnScroll } from './reveal';
import {
  contentEnd,
  drawSymbol,
  nextSymbolTime,
  playgroundSize,
  recognizePlayground,
} from './SketchPlayground';
import { sheetStyle, templateSections } from './TemplateGallery';

const heroTitle = 'Нарисувайте сайта. Ние ще го построим.';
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
    const section = screen.getByRole('region', { name: 'Опитайте сами.' });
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

describe('the parts of the editorial start page', () => {
  it('numbers chapters and figures with two digits and links the index to each chapter', () => {
    expect(numbered(0)).toBe('01');
    expect(numbered(9)).toBe('10');
    expect(chapters.map(chapterId)).toEqual([
      'chapter-blueprint',
      'chapter-grid',
      'chapter-studio',
      'chapter-output',
    ]);
  });

  it('outlines the parts of the blueprint inside the picture, labels right of its drawing', () => {
    for (const mark of blueprintMarks) {
      expect(mark.x + mark.width).toBeLessThan(760);
      expect(mark.y + mark.height).toBeLessThan(572);
      expect(mark.labelY).toBeGreaterThan(mark.y);
      expect(mark.labelY).toBeLessThan(mark.y + mark.height);
    }
    // The longest label still fits in the picture (1024 wide) from where labels start (800).
    expect(800 + labelWidth('Снимка')).toBeLessThan(1024);
    expect(labelWidth('Меню')).toBe(47);
  });

  it('snaps the blocks of the layout diagram to a grid of 12 columns', () => {
    for (const row of gridRows) expect(row.reduce((sum, span) => sum + span, 0)).toBe(12);
    expect(spanBox(0, 12)).toEqual({ x: 20, width: 200 });
    expect(spanBox(6, 6)).toEqual({ x: 122, width: 98 });
    const third = spanBox(8, 4);
    expect(third.x + third.width).toBe(220);
  });

  it('names the parts of each template from its own sections, in its own palette', () => {
    expect(templateSections(templates.blog)).toEqual(['Начало', 'Статии', 'За мен', 'Контакти']);
    expect(templateSections(templates.event)).toEqual(['Начало', 'Програма', 'Място', 'Контакти']);
    expect(sheetStyle(templates.event)).toMatchObject({
      '--sheet-bg': '#000000',
      '--sheet-primary': '#ffff00',
    });
    expect(sheetStyle(templates.portfolio)).toMatchObject({ '--sheet-radius': '6px' });
  });

  it('lets parts snap into place once each, the first time they come into view', () => {
    let report: IntersectionObserverCallback = () => undefined;
    const watched = new Set<Element>();
    let disconnected = false;
    class FakeObserver {
      constructor(callback: IntersectionObserverCallback) {
        report = callback;
      }
      observe(part: Element) {
        watched.add(part);
      }
      unobserve(part: Element) {
        watched.delete(part);
      }
      disconnect() {
        disconnected = true;
      }
    }
    const root = document.createElement('div');
    const top = document.createElement('section');
    const bottom = document.createElement('section');
    const stop = revealOnScroll(
      root,
      [top, bottom],
      FakeObserver as unknown as typeof IntersectionObserver,
    );
    expect(root).toHaveAttribute('data-reveal-ready');
    expect([...watched]).toEqual([top, bottom]);

    const seen = (target: Element, isIntersecting: boolean) =>
      ({ target, isIntersecting }) as IntersectionObserverEntry;
    report([seen(top, true), seen(bottom, false)], {} as IntersectionObserver);
    expect(top).toHaveAttribute('data-revealed');
    expect(bottom).not.toHaveAttribute('data-revealed');
    expect([...watched]).toEqual([bottom]);

    stop();
    expect(disconnected).toBe(true);
    expect(root).not.toHaveAttribute('data-reveal-ready');
    expect(top).toHaveAttribute('data-revealed');
  });

  it('keeps everything in place in a browser without IntersectionObserver', () => {
    const root = document.createElement('div');
    const part = document.createElement('section');
    vi.stubGlobal('IntersectionObserver', undefined);
    const stop = revealOnScroll(root, [part]);
    vi.unstubAllGlobals();
    expect(root).not.toHaveAttribute('data-reveal-ready');
    expect(part).not.toHaveAttribute('data-revealed');
    expect(stop).not.toThrow();
  });
});
