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
  dripStart,
  drips,
  guides,
  lip,
  pourDone,
  pourTimes,
  puddle,
  splashes,
  splatPath,
  spreadAt,
  spreadRadius,
  stage,
  word,
} from './pour';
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

  it('pours the name in paint as decoration, and simply shows it when the page is still', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const pour = document.querySelector('.pour')!;
    expect(pour).toHaveAttribute('aria-hidden', 'true');
    expect(pour.querySelector('.pour__word')).toHaveTextContent('Sketchy');
    expect(pour.querySelector('.bucket')).not.toBeNull();
    // The name is sketched twice in pencil, and the paint flows into it out of the puddle.
    const letters = pour.querySelector('.pour__word')!.parentElement!;
    expect(pour.querySelectorAll('.pour__outline')).toHaveLength(2);
    expect(letters).toHaveAttribute('mask');
    expect(pour.querySelector('.pour__puddle')).not.toBeNull();
    expect(pour.querySelectorAll('.pour__ripple')).toHaveLength(2);
    expect(pour.querySelectorAll('.pour__splash')).toHaveLength(splashes.length);

    // Less motion, chosen in "Достъпност": the name is simply there, sketched and painted.
    act(() => useDisplayStore.getState().change({ reducedMotion: true }));
    expect(pour.querySelector('.bucket')).toBeNull();
    expect(pour.querySelector('.pour__puddle')).toBeNull();
    expect(pour.querySelector('.pour__ripple')).toBeNull();
    expect(letters).not.toHaveAttribute('mask');
    expect(pour.querySelectorAll('.pour__outline')).toHaveLength(2);
    expect(pour.querySelectorAll('.pour__drip')).toHaveLength(drips.length);
  });

  it('sketches the name, then lands one puddle that flows into it, all within five seconds', () => {
    const { sketch, enter, tilt, stream, impact, spread, upright, away, settle, shine } = pourTimes;
    // The sketch is done before the paint lands on it.
    expect(sketch.end).toBeLessThanOrEqual(impact);
    const moments = [enter.start, enter.end, tilt.start, tilt.end, upright.start, upright.end];
    expect(moments).toEqual([...moments].sort((a, b) => a - b));
    expect(enter.end).toBeLessThanOrEqual(stream);
    // The paint falls, lands, and only then flows into the letters, which settle once full.
    expect(stream).toBeLessThan(impact);
    expect(pourTimes.puddle.start).toBe(impact);
    expect(spread.start).toBeGreaterThan(impact);
    expect(settle.start).toBeGreaterThanOrEqual(spread.end - 0.1);
    expect(shine.start).toBeGreaterThan(settle.start);
    // The bucket rises off as it stands up, once the paint is flowing.
    expect(upright.start).toBeGreaterThan(spread.start);
    expect(away.start).toBe(upright.start);
    // Nothing moves by itself for more than five seconds (WCAG 2.2.2).
    expect(pourDone).toBeLessThanOrEqual(5);
    // The paint falls from the lip straight onto the puddle, in the middle of the name, which
    // stands high on the stage (level with the title of the sign beside it).
    expect(lip.x).toBe(puddle.x);
    expect(lip.y).toBeLessThan(guides.capitals);
    expect(puddle.x).toBe(word.x);
    expect(puddle.y).toBeGreaterThan(guides.capitals);
    expect(puddle.y).toBeLessThan(word.baseline);
    expect(word.baseline).toBeLessThan(stage.height / 2);
  });

  it('throws the drops of the splash clear of the letters', () => {
    for (const drop of splashes) {
      const clear = drop.y < guides.capitals - 20 || drop.y > word.baseline + 30;
      expect(clear).toBe(true);
      expect(drop.rise).toBeGreaterThan(0);
      expect(drop.x).toBeGreaterThan(0);
      expect(drop.x).toBeLessThan(stage.width);
    }
  });

  it('knows when the spreading paint reaches each place, and runs every drip after it', () => {
    const { spread } = pourTimes;
    expect(spreadAt(puddle.x, puddle.y)).toBe(spread.start);
    expect(spreadAt(puddle.x + spreadRadius / 2, puddle.y)).toBeCloseTo(
      (spread.start + spread.end) / 2,
    );
    expect(spreadAt(puddle.x + spreadRadius * 2, puddle.y)).toBe(spread.end);
    for (const drip of drips) {
      expect(dripStart(drip)).toBeGreaterThan(spreadAt(drip.x, drip.y));
      expect(Math.abs(drip.x - word.x)).toBeLessThan(440);
      expect(drip.y + drip.length).toBeLessThan(stage.height);
    }
    expect(drips.map((drip) => drip.x)).toEqual(
      [...drips.map((drip) => drip.x)].sort((a, b) => a - b),
    );
    expect(pourDone).toBeGreaterThanOrEqual(pourTimes.away.end);
  });

  it('draws a splash of paint as a closed, wavy outline, the same every time', () => {
    const path = splatPath(100, 8, 3, 0.2);
    expect(path.startsWith('M')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
    // One curve per bulge and per dip.
    expect(path.match(/C/g)).toHaveLength(16);
    expect(splatPath(100, 8, 3, 0.2)).toBe(path);
    expect(splatPath(100, 8, 4, 0.2)).not.toBe(path);
    // Every point it passes through is about as far out as asked, the dips further in.
    const ends = [...path.matchAll(/C[^C]*? (-?[\d.]+) (-?[\d.]+)(?= C| Z)/g)].map((match) =>
      Math.hypot(Number(match[1]), Number(match[2])),
    );
    expect(ends).toHaveLength(16);
    for (const [index, distance] of ends.entries()) {
      if (index % 2 === 0) expect(distance).toBeLessThan(90);
      else expect(distance).toBeGreaterThan(90);
      expect(distance).toBeGreaterThan(70);
      expect(distance).toBeLessThan(110);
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
  it('names the parts of each template from its own sections, in its own palette', () => {
    expect(templateSections(templates.blog)).toEqual(['Начало', 'Статии', 'За мен', 'Контакти']);
    expect(templateSections(templates.event)).toEqual(['Начало', 'Програма', 'Място', 'Контакти']);
    expect(sheetStyle(templates.event)).toMatchObject({
      '--sheet-bg': '#000000',
      '--sheet-primary': '#ffff00',
    });
    expect(sheetStyle(templates.portfolio)).toMatchObject({ '--sheet-radius': '6px' });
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
