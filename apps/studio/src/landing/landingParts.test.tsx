import { createRecognizer } from '@ssb/sketch';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useDisplayStore } from '../display/displayStore';
import { renderApp } from '../test/renderApp';
import { templates } from '../wizard/buildSite';
import { chapterId, chapters, numbered } from './chapters';
import { withPlace } from './CoffeeCorner';
import {
  cleanEnough,
  coffeeLeft,
  distanceToSegment,
  inside,
  leftAfterPass,
  puddleOutline,
  puddleSamples,
  toCoffee,
  touches,
  turnedBack,
} from './coffeeWipe';
import { dropPath, sagFor, snakeOrder, threadPath, threadSegments } from './CorkBoard';
import { afterToggle } from './FaqCards';
import { foundBoxes, howSteps } from './HowItWorks';
import { watchOffscreen } from './offscreen';
import {
  advance,
  atRest,
  type Ball,
  bounce,
  gravity,
  maxThrow,
  type Room,
  stepBall,
  terminalSpeed,
  throwSpeed,
} from './paperPhysics';
import { ballSize, planeStart } from './PaperPlane';
import { revealOnScroll } from './reveal';
import {
  axes,
  ends,
  erasing,
  guides,
  inked,
  movesOf,
  pathLength,
  restingTip,
  rubbing,
  sceneDone,
  script,
  shiftPath,
  stage,
  starPath,
  stars,
  tools,
  trace,
  turnsOf,
  word,
} from './toolScript';
import { sketchStrokes } from './sketch';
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

describe('the desk of the start page', () => {
  it('numbers the chapters and links the menu to each of them', () => {
    expect(numbered(0)).toBe('01');
    expect(numbered(9)).toBe('10');
    expect(chapters.map(chapterId)).toEqual([
      'chapter-start',
      'chapter-how',
      'chapter-try',
      'chapter-tools',
      'chapter-everyone',
      'chapter-gallery',
      'chapter-faq',
    ]);
  });

  it('sketches a page inside its sheet, with every kind of block the recognizer names', () => {
    for (const stroke of sketchStrokes) {
      const numbers = stroke.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
      expect(numbers.every((value) => value >= -10 && value <= 400)).toBe(true);
    }
    expect(new Set(sketchStrokes.map((stroke) => stroke.kind))).toEqual(
      new Set(foundBoxes.map((box) => box.kind)),
    );
  });

  it('letters the name with the tools on the desk, and simply shows it when the page is still', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const lettering = document.querySelector('.lettering')!;
    expect(lettering).toHaveAttribute('aria-hidden', 'true');
    // The name in the type of the titles, shown where the brush goes along the axes of its
    // letters; the pencil sketches the same axes.
    const name = lettering.querySelector('.lettering__word')!;
    expect(name).toHaveTextContent(word.text);
    expect(name).toHaveAttribute('mask');
    const brush = [...lettering.querySelectorAll('mask .lettering__line--ink')];
    expect(brush.map((line) => line.getAttribute('d'))).toEqual(axes);
    const sketch = [...lettering.querySelectorAll('.lettering__line--sketch')];
    expect(sketch.map((line) => line.getAttribute('d'))).toEqual(axes);
    expect(lettering.querySelectorAll('.lettering__line--guide')).toHaveLength(2);
    expect(lettering.querySelectorAll('.lettering__line--highlight')).toHaveLength(1);
    expect(lettering.querySelectorAll('.lettering__line--star')).toHaveLength(stars.length);
    expect(lettering.querySelectorAll('.tool')).toHaveLength(Object.keys(tools).length);
    expect(lettering.querySelectorAll('animateMotion').length).toBeGreaterThan(10);

    // Less motion, chosen in "Достъпност": the finished name, the tools lying beside it.
    act(() => useDisplayStore.getState().change({ reducedMotion: true }));
    expect(lettering.querySelectorAll('.lettering__line--highlight')).toHaveLength(1);
    expect(lettering.querySelectorAll('.lettering__line--star')).toHaveLength(stars.length);
    expect(name).not.toHaveAttribute('mask');
    expect(lettering.querySelector('.lettering__line--ink')).toBeNull();
    expect(lettering.querySelector('.lettering__line--sketch')).toBeNull();
    expect(lettering.querySelector('.lettering__line--guide')).toBeNull();
    expect(lettering.querySelector('animateMotion, animate, animateTransform')).toBeNull();
    expect(lettering.querySelectorAll('.tool')).toHaveLength(Object.keys(tools).length);
  });

  it('rules, sketches, inks and erases in order, every tool back in its place within five seconds', () => {
    const guide = script.coralPencil.filter((step) => step.kind === 'draw');
    const sketch = script.bluePencil.filter((step) => step.kind === 'draw');
    const ink = script.brush.filter((step) => step.kind === 'draw');
    // The guides are ruled before the sketch starts; each stroke is sketched, then inked.
    expect(guide[0]!.start).toBeLessThan(sketch[0]!.start);
    for (const [index, stroke] of ink.entries()) {
      expect(stroke.kind === 'draw' && stroke.path).toBe(
        sketch[index]!.kind === 'draw' && sketch[index]!.path,
      );
      expect(stroke.start).toBeGreaterThan(sketch[index]!.start);
    }
    // The whole name shows once the brush is done, and the eraser comes after it.
    expect(inked).toBe(ink.at(-1)!.end);
    expect(erasing.start).toBeGreaterThan(inked);
    expect(erasing.start).toBeGreaterThan(guide.at(-1)!.end);
    for (const steps of Object.values(script)) {
      // One move after another, and the last one home.
      for (let index = 1; index < steps.length; index += 1) {
        expect(steps[index]!.start).toBeGreaterThanOrEqual(steps[index - 1]!.end);
      }
      const last = steps.at(-1)!;
      expect(last.kind === 'travel' && last.to).toBe('rest');
    }
    // Nothing moves by itself for more than five seconds (WCAG 2.2.2).
    expect(sceneDone).toBeLessThanOrEqual(5);
  });

  it('draws the axes of the letters inside the stage, between the guide lines and below them', () => {
    expect(axes).toHaveLength(12);
    for (const path of axes) {
      const numbers = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      const xs = numbers.filter((_, index) => index % 2 === 0);
      const ys = numbers.filter((_, index) => index % 2 === 1);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(guides.from - 10);
      expect(Math.max(...xs)).toBeLessThanOrEqual(guides.to + 10);
      expect(Math.min(...ys)).toBeGreaterThan(100);
      expect(Math.max(...ys)).toBeLessThan(stage.height * 0.75);
    }
    expect(guides.small).toBeLessThan(guides.baseline);
    // The eraser rubs to and fro over both guides, from their left end to their right one.
    expect(ends(rubbing).start.x).toBe(guides.from);
    expect(ends(rubbing).end.x).toBeGreaterThan(guides.to - 40);
  });

  it('draws a star of the titles as one closed line round its middle', () => {
    const path = starPath(100, 50, 20);
    expect(ends(path).start).toEqual({ x: 100, y: 30 });
    expect(ends(path).end).toEqual({ x: 100, y: 30 });
    expect(path.match(/L/g)).toHaveLength(8);
    expect(path).toContain('L 120 50');
    expect(path).toContain('L 80 50');
  });

  it('turns a tool to be held while it works, its own way where a move says so, and back home', () => {
    const tool = tools.bluePencil;
    const { values, keyTimes } = turnsOf(tool, script.bluePencil);
    expect(values[0]).toBe(tool.rest.angle);
    expect(values.at(-1)).toBe(tool.rest.angle);
    expect(values).toContain(tool.working);
    // At the sharpener it is held level with it.
    expect(values).toContain(10);
    expect(keyTimes[0]).toBe(0);
    expect(keyTimes.at(-1)).toBe(1);
    expect(keyTimes).toEqual([...keyTimes].sort((a, b) => a - b));
    expect(values).toHaveLength(script.bluePencil.length + 1);
  });

  it('measures a path: its lines exactly, its curves near enough', () => {
    expect(pathLength('M 0 0 L 30 40 L 30 0')).toBe(90);
    // A curve whose handles lie on a straight line is as long as the line.
    expect(pathLength('M 0 0 C 10 0 20 0 30 0')).toBeCloseTo(30, 5);
    // A quarter of a circle of radius 100, near enough.
    expect(pathLength('M 100 0 C 100 55.2 55.2 100 0 100')).toBeCloseTo((Math.PI * 100) / 2, 0);
  });

  it('goes along paths in turn, hopping between them, each in a time as long as it is', () => {
    const steps = trace(['M 0 0 L 100 0', 'M 0 50 L 300 50'], 'sketch', 1, 2, 0.1);
    expect(steps.map((step) => step.kind)).toEqual(['draw', 'travel', 'draw']);
    expect(steps[0]).toMatchObject({ kind: 'draw', line: 'sketch', start: 1 });
    expect(steps[1]).toMatchObject({ kind: 'travel', to: { x: 0, y: 50 } });
    expect(steps[2]!.end).toBe(2);
    // Three times as long, three times the time.
    const first = steps[0]!.end - steps[0]!.start;
    const second = steps[2]!.end - steps[2]!.start;
    expect(second / first).toBeCloseTo(3);
    expect(first + second).toBeCloseTo(0.9);
  });

  it('knows where a path starts and ends, and moves it', () => {
    expect(ends('M 1 2 C 3 4 5 6 7.5 -8')).toEqual({
      start: { x: 1, y: 2 },
      end: { x: 7.5, y: -8 },
    });
    expect(shiftPath('M 1 2 L 10.5 -4', 10, -2)).toBe('M 11 0 L 20.5 -6');
  });

  it('finds the tip of a tool where it lies, turned or not', () => {
    const tool = {
      picture: { width: 100, height: 20, tip: { x: 100, y: 10 } },
      width: 200,
      rest: { x: 500, y: 300, angle: 0 },
      working: 135,
    };
    // Twice its picture wide: the tip is 100 to the right of its middle.
    expect(restingTip(tool)).toEqual({ x: 600, y: 300 });
    const turned = restingTip({ ...tool, rest: { ...tool.rest, angle: 90 } });
    expect(turned.x).toBeCloseTo(500);
    expect(turned.y).toBeCloseTo(400);
  });

  it('moves a tool from where it lies, along its lines and back, each move where the last one ended', () => {
    for (const [name, steps] of Object.entries(script)) {
      const tool = tools[name as keyof typeof script];
      const moves = movesOf(tool, steps);
      const home = restingTip(tool);
      expect(ends(moves[0]!.path).start.x).toBeCloseTo(home.x, 0);
      expect(ends(moves[0]!.path).start.y).toBeCloseTo(home.y, 0);
      for (let index = 1; index < moves.length; index += 1) {
        const before = ends(moves[index - 1]!.path).end;
        const after = ends(moves[index]!.path).start;
        expect(after.x).toBeCloseTo(before.x, 0);
        expect(after.y).toBeCloseTo(before.y, 0);
      }
      expect(ends(moves.at(-1)!.path).end.x).toBeCloseTo(home.x, 0);
      expect(moves.filter((move) => move.travel)).toHaveLength(
        steps.filter((step) => step.kind === 'travel').length,
      );
    }
  });

  it('outlines a found box for each kind of block the recognizer names', () => {
    expect(howSteps).toEqual(['draw', 'recognize', 'layout']);
    expect(foundBoxes.map((box) => box.kind)).toEqual(['heading', 'image', 'text', 'button']);
    for (const box of foundBoxes) {
      expect(box.x + box.width).toBeLessThanOrEqual(300);
      expect(box.y + box.height).toBeLessThanOrEqual(400);
    }
  });

  it('lays the plane on the right end of the ruler, or nowhere when there is no ruler', () => {
    const ruler = { right: 1050, top: 105, width: 330, height: 64 };
    expect(planeStart(ruler, 0, 100)).toEqual({ x: 920, y: 127 });
    // Measured further down the page: still where it lies on the page itself.
    expect(planeStart({ ...ruler, top: -295 }, 400, 100)).toEqual({ x: 920, y: 127 });
    expect(planeStart({ right: 0, top: 0, width: 0, height: 0 }, 0, 100)).toBeNull();
  });

  it('knows where the coffee lies, and how much of it a pass of the rag takes away', () => {
    expect(inside({ x: 100, y: 180 }, puddleOutline)).toBe(true);
    expect(inside({ x: 200, y: 40 }, puddleOutline)).toBe(false);
    expect(inside({ x: 10, y: 120 }, puddleOutline)).toBe(false);
    expect(puddleSamples.length).toBeGreaterThan(80);
    expect(puddleSamples.every((sample) => inside(sample, puddleOutline))).toBe(true);

    expect(distanceToSegment({ x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
    expect(touches([{ x: 0, y: 0 }], { x: 3, y: 4 }, 5)).toBe(true);
    expect(
      touches(
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
        { x: 50, y: 6 },
        5,
      ),
    ).toBe(false);

    // Nothing wiped: all of it is there. Passes far from it change nothing.
    expect(coffeeLeft([])).toBe(1);
    expect(
      coffeeLeft([
        [
          { x: 230, y: 10 },
          { x: 235, y: 20 },
        ],
      ]),
    ).toBe(1);
    // A pass right across it takes a part, but one pass is never enough.
    const across = [
      { x: 30, y: 210 },
      { x: 160, y: 80 },
    ];
    const once = coffeeLeft([across]);
    expect(once).toBeLessThan(0.8);
    expect(once).toBeGreaterThan(cleanEnough * 2);
    // A pass over every place (each reaching only its own): once, then twice.
    const everywhere = puddleSamples.map((sample) => [sample]);
    expect(coffeeLeft(everywhere, 0)).toBeCloseTo(leftAfterPass);
    expect(coffeeLeft([...everywhere, ...everywhere], 0)).toBeLessThan(cleanEnough);
  });

  it('starts a new pass of the rag when it turns back', () => {
    expect(turnedBack({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 4, y: 1 })).toBe(true);
    expect(turnedBack({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 6 })).toBe(false);

    let passes = withPlace([], { x: 0, y: 0 });
    expect(passes).toEqual([[{ x: 0, y: 0 }]]);
    passes = withPlace(passes, { x: 2, y: 0 });
    // Too close to count.
    expect(passes).toEqual([[{ x: 0, y: 0 }]]);
    passes = withPlace(passes, { x: 20, y: 0 });
    passes = withPlace(passes, { x: 40, y: 0 });
    passes = withPlace(passes, { x: 30, y: 10 });
    expect(passes).toEqual([
      [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 40, y: 0 },
      ],
      [
        { x: 40, y: 0 },
        { x: 30, y: 10 },
      ],
    ]);
    // A new pass that has only just begun.
    expect(withPlace([[]], { x: 5, y: 5 })).toEqual([[{ x: 5, y: 5 }]]);
  });

  it('finds a point of the screen in the picture of the coffee', () => {
    const box = { left: 100, top: 50, width: 120, height: 130 };
    expect(toCoffee({ x: 100, y: 50 }, box)).toEqual({ x: 0, y: 0 });
    expect(toCoffee({ x: 160, y: 115 }, box)).toEqual({ x: 120, y: 130 });
    expect(toCoffee({ x: 10, y: 10 }, { left: 0, top: 0, width: 0, height: 0 })).toBeNull();
  });

  it('spills the coffee, wipes it with the rag (keyboard too) and spills it again', async () => {
    const { user } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const rag = screen.getByRole('button', { name: 'Избършете разлятото кафе с парцала' });
    // Nothing to wipe until the cup has tipped over.
    expect(rag).toHaveAttribute('aria-disabled', 'true');
    fireEvent.animationEnd(document.querySelector('.coffee__puddle')!, { animationName: 'spill' });
    expect(rag).not.toHaveAttribute('aria-disabled');

    rag.focus();
    await user.keyboard('{Enter}');
    expect(rag).toHaveClass('rag--wiping');
    fireEvent.animationEnd(rag, { animationName: 'rag-wipe' });
    expect(rag).toHaveAccessibleName('Разлейте кафето отново');
    await waitFor(() => expect(politeText()).toContain('Кафето е избърсано.'));

    await user.keyboard(' ');
    expect(rag).toHaveAccessibleName('Избършете разлятото кафе с парцала');
    expect(rag).toHaveAttribute('aria-disabled', 'true');
    expect(document.querySelector('.coffee')).toHaveAttribute('data-again');
  });

  it('crumples the paper plane into a ball that can be tossed, by keyboard too', async () => {
    const { user } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const plane = screen.getByRole('button', { name: 'Смачкайте хартиеното самолетче' });
    plane.focus();
    await user.keyboard('{Enter}');
    expect(plane).toHaveClass('plane--crumpling');
    fireEvent.animationEnd(plane, { animationName: 'crumple' });

    expect(
      screen.queryByRole('button', { name: 'Смачкайте хартиеното самолетче' }),
    ).not.toBeInTheDocument();
    const ball = screen.getByRole('button', { name: 'Хартиено топче – подхвърлете го' });
    expect(ball).toHaveFocus();
    await waitFor(() =>
      expect(politeText()).toContain('Самолетчето стана на топче и падна в края на страницата.'),
    );
    await user.keyboard('{Enter}');
    expect(ball).toBeInTheDocument();
  });
});

describe('the ball of paper', () => {
  const room: Room = { left: 0, right: 1000, floor: 2000 };
  const resting = (x: number): Ball => ({ x, y: 2000 - 50, vx: 0, vy: 0, angle: 0 });

  it('falls faster and faster, but never faster than paper falls through the air', () => {
    let ball: Ball = { x: 100, y: 0, vx: 0, vy: 0, angle: 0 };
    ball = stepBall(ball, 0.1, room, 50);
    expect(ball.vy).toBeCloseTo(gravity * 0.1);
    expect(ball.y).toBeGreaterThan(0);
    for (let i = 0; i < 40; i += 1) ball = stepBall(ball, 0.05, { ...room, floor: 1e9 }, 50);
    expect(ball.vy).toBe(terminalSpeed);
  });

  it('bounces back off the floor with less speed, and lies still at the end', () => {
    const hit = stepBall({ x: 100, y: 1949, vx: 0, vy: 2000, angle: 0 }, 1 / 120, room, 50);
    expect(hit.y).toBe(1950);
    expect(hit.vy).toBeLessThan(0);
    expect(-hit.vy).toBeLessThanOrEqual((2000 + gravity / 120) * bounce + 1e-6);

    let ball: Ball = { x: 100, y: 0, vx: 300, vy: 0, angle: 0 };
    for (let i = 0; i < 60; i += 1) ball = advance(ball, 0.1, room, 50);
    expect(atRest(ball, room, 50)).toBe(true);
    expect(ball.y).toBe(1950);
    // It rolled a little to the right, and turned as it rolled.
    expect(ball.x).toBeGreaterThan(100);
    expect(ball.angle).toBeGreaterThan(0);
  });

  it('bounces off the sides of the page', () => {
    const left = stepBall({ x: 2, y: 500, vx: -800, vy: 0, angle: 0 }, 0.05, room, 50);
    expect(left.x).toBe(0);
    expect(left.vx).toBeGreaterThan(0);
    const right = stepBall({ x: 948, y: 500, vx: 800, vy: 0, angle: 0 }, 0.05, room, 50);
    expect(right.x).toBe(950);
    expect(right.vx).toBeLessThan(0);
  });

  it('never falls through the floor, even after a long, slow frame', () => {
    const ball = advance({ x: 100, y: 1800, vx: 0, vy: 3000, angle: 0 }, 5, room, 50);
    expect(ball.y).toBeLessThanOrEqual(1950);
    expect(atRest(resting(100), room, 50)).toBe(true);
    expect(atRest({ ...resting(100), vx: 20 }, room, 50)).toBe(false);
    expect(atRest({ ...resting(100), y: 1700 }, room, 50)).toBe(false);
  });

  it('is thrown as fast as the pointer moved when let go, within limits', () => {
    expect(throwSpeed(30, -60, 0.05)).toEqual({ vx: 600, vy: -1200 });
    expect(throwSpeed(900, 0, 0.01)).toEqual({ vx: maxThrow, vy: 0 });
    expect(throwSpeed(10, 10, 0)).toEqual({ vx: 0, vy: 0 });
    expect(ballSize).toBeGreaterThanOrEqual(24);
  });
});

describe('the red thread of the cork board', () => {
  it('takes the pins row by row like a snake: left to right, then right to left', () => {
    const pins = [
      { x: 500, y: 12 },
      { x: 100, y: 10 },
      { x: 300, y: 8 },
      { x: 120, y: 210 },
      { x: 480, y: 205 },
      { x: 300, y: 400 },
    ];
    expect(snakeOrder(pins)).toEqual([
      { x: 100, y: 10 },
      { x: 300, y: 8 },
      { x: 500, y: 12 },
      { x: 480, y: 205 },
      { x: 120, y: 210 },
      { x: 300, y: 400 },
    ]);
  });

  it('hangs a little between two pins of a row, and sways deeper', () => {
    const a = { x: 0, y: 10 };
    const b = { x: 200, y: 10 };
    const sag = sagFor(a, b);
    expect(sag).toBe(16);
    expect(threadPath(a, b, sag)).toBe('M0.0 10.0 Q100.0 26.0 200.0 10.0');
    expect(sagFor({ x: 0, y: 0 }, { x: 5000, y: 0 })).toBe(22);
  });

  it('goes from one row to the next down the nearer side of the board, clear of the notes', () => {
    const path = dropPath({ x: 500, y: 10 }, { x: 480, y: 200 }, 560, 10);
    expect(path).toBe(
      'M500.0 10.0 L550.0 10.0 Q560.0 10.0 560.0 20.0 L560.0 190.0 Q560.0 200.0 550.0 200.0 L480.0 200.0',
    );
    const order = snakeOrder([
      { x: 100, y: 10 },
      { x: 500, y: 10 },
      { x: 120, y: 200 },
      { x: 480, y: 200 },
    ]);
    const segments = threadSegments(order, { left: 20, right: 580 });
    expect(segments).toHaveLength(3);
    expect(segments[0]!.swing).toBeDefined();
    // The drop from the right end of the first row runs down the right side, and hangs still.
    expect(segments[1]!.rest).toContain('L580.0');
    expect(segments[1]!.swing).toBeUndefined();
    expect(segments[2]!.swing).toBeDefined();
  });
});

describe('the questions on index cards', () => {
  it('keeps one card open at a time', () => {
    expect(afterToggle(null, 'html', true)).toBe('html');
    // Another opens: it is the open one now.
    expect(afterToggle('html', 'ai', true)).toBe('ai');
    // The one it closed reports closing: nothing changes.
    expect(afterToggle('ai', 'html', false)).toBe('ai');
    // The open one is closed: none is open.
    expect(afterToggle('ai', 'ai', false)).toBeNull();
  });
});

describe('the templates on the line', () => {
  it('shows the cards, features, cut-outs and painted openings of the actual templates', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(document.querySelectorAll('.line .sheet__card').length).toBeGreaterThan(10);
    expect(document.querySelectorAll('.line .sheet__feature').length).toBeGreaterThan(10);
    expect(document.querySelectorAll('.line .sheet__art').length).toBeGreaterThanOrEqual(5);
    // Each opens on its painted scene: a band in the main colour with the title on it.
    const pages = [...document.querySelectorAll('.line .sheet__page')];
    expect(pages).toHaveLength(5);
    for (const page of pages) {
      const opening = page.children[1];
      expect(opening).toHaveAttribute('data-tone', 'brand');
      expect(opening?.querySelector('.sheet__title')).not.toBeNull();
    }
  });
  it('names the parts of each template from its own sections, in its own theme', () => {
    expect(templateSections(templates.blog)).toEqual([
      'Начало',
      'Статии',
      'Мисъл',
      'За мен',
      'Контакти',
    ]);
    expect(templateSections(templates.event)).toEqual([
      'Начало',
      'Програма',
      'Място',
      'Въпроси',
      'Контакти',
    ]);
    expect(sheetStyle(templates.event)).toMatchObject({
      '--sheet-bg': '#fff8ef',
      '--sheet-primary': '#c2352b',
    });
    expect(sheetStyle(templates.blog)).toMatchObject({ '--sheet-bg': '#161d29' });
    expect(sheetStyle(templates.portfolio)).toMatchObject({ '--sheet-radius': '4px' });
  });

  it('names a painted opening scene among the parts of a template', () => {
    const withScene = {
      ...templates.event,
      blocks: [
        { id: 'start', type: 'scene', props: { label: 'Начало' }, style: {}, children: [] },
        ...templates.event.blocks.filter((block) => block.props.label !== 'Начало'),
      ],
    };
    expect(templateSections(withScene)[0]).toBe('Начало');
  });
});

describe('motion while scrolling', () => {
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
    const seen = (target: Element, isIntersecting: boolean) =>
      ({ target, isIntersecting }) as IntersectionObserverEntry;
    report([seen(top, true), seen(bottom, false)], {} as IntersectionObserver);
    expect(top).toHaveAttribute('data-revealed');
    expect(bottom).not.toHaveAttribute('data-revealed');
    expect([...watched]).toEqual([bottom]);
    stop();
    expect(disconnected).toBe(true);
    expect(root).not.toHaveAttribute('data-reveal-ready');
  });

  it('lets endless motion rest in the chapters off the screen, and takes the marks away after', () => {
    let report: IntersectionObserverCallback = () => undefined;
    let disconnected = false;
    class FakeObserver {
      constructor(callback: IntersectionObserverCallback) {
        report = callback;
      }
      observe() {}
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
    const seen = (target: Element, isIntersecting: boolean) =>
      ({ target, isIntersecting }) as IntersectionObserverEntry;
    report([seen(top, true), seen(bottom, false)], {} as IntersectionObserver);
    expect(top).not.toHaveAttribute('data-offscreen');
    expect(bottom).toHaveAttribute('data-offscreen');
    stop();
    expect(disconnected).toBe(true);
    expect(bottom).not.toHaveAttribute('data-offscreen');
  });

  it('keeps everything in place in a browser without IntersectionObserver', () => {
    const root = document.createElement('div');
    const part = document.createElement('section');
    vi.stubGlobal('IntersectionObserver', undefined);
    const stopReveal = revealOnScroll(root, [part]);
    const stopRest = watchOffscreen([part]);
    vi.unstubAllGlobals();
    expect(root).not.toHaveAttribute('data-reveal-ready');
    expect(part).not.toHaveAttribute('data-offscreen');
    expect(stopReveal).not.toThrow();
    expect(stopRest).not.toThrow();
  });
});
