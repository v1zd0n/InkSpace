import 'fake-indexeddb/auto';

import { summarize } from '@ssb/paint';
import { type Block, createPage } from '@ssb/schema';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../../editor/editorStore';
import { i18n } from '../../i18n';
import { installFakeCanvas } from '../../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { PaintEngine, type PaintOptions } from '../PaintEngine';
import { paintingStorage } from '../paintingStorage';
import { stageScale } from '../PaintStage';
import { describeMarks } from '../paintTexts';
import { measureSections, putPage, setSiteMeasureForTests } from './SiteBackdrop';
import {
  bandAt,
  cleanBands,
  drawableSections,
  drawingOperations,
  gapsBetween,
  isBlank,
  pixelSignature,
  sectionTitle,
  withoutDrawings,
} from './siteDrawing';

const block = (
  id: string,
  type: string,
  props: Record<string, unknown> = {},
  children: Block[] = [],
): Block => ({ id, type, props, style: {}, children });

const options: PaintOptions = {
  tool: 'brush',
  brush: 'pen',
  line: 'straight',
  shape: 'circle',
  filled: false,
  paint: { color: '#2a2522', size: 4, opacity: 1 },
  symmetry: false,
  font: 'serif',
};

let uninstall: () => void = () => undefined;
beforeEach(() => {
  uninstall = installFakeCanvas();
});
afterEach(() => uninstall());

describe('the drawing over the site', () => {
  it('lies over the sections at the top of the page, and is left out of their background', () => {
    const drawn = block('hero', 'section', { tone: 'brand', drawing: '/media/a.png' }, [
      block('title', 'heading', { text: 'Добре дошли', level: 1 }),
    ]);
    const page = createPage({
      id: 'p',
      title: 'Начало',
      children: [drawn, block('note', 'text', { text: 'Здравейте' }), block('about', 'section')],
    });
    expect(drawableSections(page).map((section) => section.id)).toEqual(['hero', 'about']);
    const plain = withoutDrawings(page);
    expect(plain.root.children[0]!.props).toEqual({ tone: 'brand' });
    expect(plain.root.children[0]!.children[0]!.props).toEqual({ text: 'Добре дошли', level: 1 });
    // The page itself stays as it was.
    expect(page.root.children[0]!.props.drawing).toBe('/media/a.png');
  });

  it('names a section by its own name, else by its first heading', () => {
    const heading = block('h', 'heading', { text: '  Услуги ', level: 2 });
    expect(sectionTitle(block('s', 'section', {}, [block('c', 'columns', {}, [heading])]))).toBe(
      'Услуги',
    );
    expect(
      sectionTitle({ ...block('s', 'section', {}, [heading]), meta: { name: 'Отгоре' } }),
    ).toBe('Отгоре');
    expect(sectionTitle(block('s', 'section', {}, [block('t', 'text', { text: 'а' })]))).toBeNull();
  });

  it('cuts the painting into the bands of the sections, and the parts outside them', () => {
    const bands = cleanBands(
      [
        { id: 'b', top: 600.4, height: 500.2 },
        { id: 'a', top: 79.6, height: 520.4 },
        { id: 'gone', top: 1300, height: 50 },
      ],
      1200,
    );
    expect(bands).toEqual([
      { id: 'a', top: 80, height: 520 },
      { id: 'b', top: 600, height: 501 },
    ]);
    expect(gapsBetween(bands, 1200)).toEqual([
      { top: 0, height: 80 },
      { top: 1101, height: 99 },
    ]);
    expect(gapsBetween([], 300)).toEqual([{ top: 0, height: 300 }]);
    expect(bandAt(bands, 599)?.id).toBe('a');
    expect(bandAt(bands, 600)?.id).toBe('b');
    expect(bandAt(bands, 40)).toBeNull();
  });

  it('tells empty bands and changed bands apart', () => {
    const empty = new Uint8ClampedArray(4 * 64);
    const painted = empty.slice();
    painted[4 * 30 + 3] = 255;
    expect(isBlank(empty)).toBe(true);
    expect(isBlank(painted)).toBe(false);
    expect(pixelSignature(empty)).toBe(pixelSignature(empty.slice()));
    expect(pixelSignature(empty)).not.toBe(pixelSignature(new Uint8ClampedArray(4 * 65)));
    // Byte 126 is one the fingerprint reads.
    const touched = empty.slice();
    touched[126] = 9;
    expect(pixelSignature(touched)).not.toBe(pixelSignature(empty));
  });

  it('puts new drawings on the sections, and takes the wiped ones away', () => {
    expect(
      drawingOperations([
        { id: 'hero', kind: 'set', url: '/media/1.png' },
        { id: 'about', kind: 'remove' },
      ]),
    ).toEqual([
      { type: 'updateProps', id: 'hero', patch: { drawing: '/media/1.png' } },
      { type: 'updateProps', id: 'about', patch: { drawing: null } },
    ]);
  });

  it('measures where the sections are in the page', () => {
    const doc = document.implementation.createHTMLDocument('page');
    doc.body.innerHTML =
      '<section data-block-id="hero"></section><section data-block-id="about"></section>';
    const rects: Record<string, { top: number; height: number }> = {
      hero: { top: 72, height: 640 },
      about: { top: 712, height: 900 },
    };
    for (const element of doc.querySelectorAll<HTMLElement>('[data-block-id]')) {
      const rect = rects[element.dataset.blockId!]!;
      element.getBoundingClientRect = () =>
        ({ top: rect.top, height: rect.height, bottom: rect.top + rect.height }) as DOMRect;
    }
    const layout = measureSections(doc, ['hero', 'about', 'missing']);
    expect(layout.bands).toEqual([
      { id: 'hero', top: 72, height: 640 },
      { id: 'about', top: 712, height: 900 },
    ]);
    expect(layout.height).toBe(1612);
  });

  it('puts a changed page into the same document, so the frame never reloads', () => {
    const doc = document.implementation.createHTMLDocument('page');
    doc.body.innerHTML = '<section data-block-id="hero">Старо</section>';
    const body = doc.body;
    putPage(
      doc,
      '<!doctype html><html lang="bg"><head><style>p{color:red}</style></head><body class="site"><section data-block-id="hero">Ново</section><section data-block-id="about"></section></body></html>',
    );
    expect(doc.body).toBe(body);
    expect(doc.documentElement.lang).toBe('bg');
    expect(doc.body.className).toBe('site');
    expect(doc.head.querySelector('style')?.textContent).toBe('p{color:red}');
    expect(
      [...doc.querySelectorAll('[data-block-id]')].map((element) => element.textContent),
    ).toEqual(['Ново', '']);
  });

  it('is shown as wide as the desk, and scrolls down', () => {
    const view = { width: 880, height: 600 };
    const page = { width: 1280, height: 4000 };
    expect(stageScale(view, page, 40, 'width')).toBeCloseTo(800 / 1280);
    expect(stageScale(view, page, 40, 'whole')).toBeCloseTo(520 / 4000);
    expect(stageScale({ width: 2000, height: 600 }, page, 40, 'width')).toBe(1);
    expect(stageScale({ width: 0, height: 0 }, page, 40, 'width')).toBe(1);
  });

  it('says what is drawn without a size', () => {
    const t = i18n.getFixedT('bg');
    expect(describeMarks(t, summarize([]))).toBeNull();
    expect(describeMarks(t, summarize([{ tool: 'brush', style: 'pen', color: '#ff0000' }]))).toBe(
      'На нея: 1 щрих. Цветове: червено.',
    );
  });

  it('reads bands of the painting, and counts its changes', () => {
    const engine = new PaintEngine(40, 30, 'transparent', options, {
      change: () => undefined,
      pick: () => undefined,
      askText: () => undefined,
      floating: () => undefined,
    });
    engine.setOverSite(true, [{ top: 20, height: 10 }]);
    engine.press({ x: 5, y: 5 });
    engine.move({ x: 20, y: 6 });
    engine.release({ x: 20, y: 6 });
    expect(engine.changes).toBe(1);
    expect(isBlank(engine.bandPixels(0, 10).data)).toBe(false);
    expect(isBlank(engine.bandPixels(10, 20).data)).toBe(true);
    expect(engine.bandPixels(10, 0).height).toBe(1);
    engine.undo();
    expect(engine.changes).toBe(2);
    expect(isBlank(engine.bandPixels(0, 10).data)).toBe(true);
  });
});

describe('painting over the site', () => {
  const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
  let restoreMeasure: () => void = () => undefined;

  beforeEach(async () => {
    for (const item of await paintingStorage.list('demo-blog')) {
      await paintingStorage.remove('demo-blog', item.id);
    }
    // No layout engine here: every section is 500 px high, under a 100 px menu.
    restoreMeasure = setSiteMeasureForTests((_doc, ids) => ({
      height: 100 + ids.length * 500 + 200,
      bands: ids.map((id, index) => ({ id, top: 100 + index * 500, height: 500 })),
    }));
  });
  afterEach(() => restoreMeasure());

  async function openSite() {
    loginAsDemo();
    const result = renderApp('/p/demo-blog/edit?mode=paint');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    expect(screen.getByRole('radio', { name: 'Върху сайта' })).toBeChecked();
    await screen.findByText('Всичко е запазено в сайта.');
    const sections = drawableSections(useEditorStore.getState().page!);
    return {
      ...result,
      sections,
      cursor: screen.getByRole('button', { name: 'Курсор за рисуване' }),
    };
  }

  it('adds a drawable section before the footer as one undoable page step', async () => {
    const { user } = await openSite();
    const before = useEditorStore.getState().page!;
    const count = drawableSections(before).length;
    const steps = useEditorStore.getState().history.past.length;

    await user.click(screen.getByRole('button', { name: 'Добави място за рисуване' }));
    await waitFor(() =>
      expect(drawableSections(useEditorStore.getState().page!)).toHaveLength(count + 1),
    );
    const state = useEditorStore.getState();
    const added = drawableSections(state.page!).at(-1)!;
    expect(added.props.height).toBe('tall');
    expect(state.selectedBlockId).toBe(added.id);
    expect(state.page!.root.children.indexOf(added)).toBeLessThan(
      state.page!.root.children.findIndex((child) => child.type === 'footer'),
    );
    expect(state.history.past).toHaveLength(steps + 1);
    state.undo();
    expect(drawableSections(useEditorStore.getState().page!)).toHaveLength(count);
  });

  it('paints over a section with the keyboard, and keeps it in that section in one step', async () => {
    const { user, cursor, sections } = await openSite();
    expect(sections).toHaveLength(2);
    const steps = useEditorStore.getState().history.past.length;

    // Down from where the cursor starts (800, 450) into the second section, then a stroke there.
    cursor.focus();
    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}');
    await waitFor(() => expect(liveText()).toMatch(/^800, 600 – в секция /));
    await user.keyboard(' {ArrowRight}{ArrowRight} ');
    expect(await screen.findByText('Има незапазени промени.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Запази върху сайта' }));
    await waitFor(() => expect(liveText()).toBe('Рисунката е запазена върху 1 секция.'));
    expect(screen.getByText('Всичко е запазено в сайта.')).toBeInTheDocument();
    const page = useEditorStore.getState().page!;
    const [first, second] = drawableSections(page);
    expect(first!.props.drawing).toBeUndefined();
    expect(second!.props.drawing).toMatch(/^(data:image\/png|\/media\/)/);
    const history = useEditorStore.getState().history.past;
    expect(history).toHaveLength(steps + 1);
    expect(history.at(-1)!.label).toBe('Рисунка върху сайта');

    // Nothing new: nothing is uploaded.
    await user.click(screen.getByRole('button', { name: 'Запази върху сайта' }));
    await waitFor(() => expect(liveText()).toBe('Няма нови промени за запазване.'));

    // Wiped: the section's drawing goes away.
    await user.click(screen.getByRole('button', { name: 'Изчисти рисунката' }));
    await user.click(await screen.findByRole('button', { name: 'Изчисти' }));
    await user.click(screen.getByRole('button', { name: 'Запази върху сайта' }));
    await waitFor(() => expect(liveText()).toBe('Рисунката е запазена върху 1 секция.'));
    expect(drawableSections(useEditorStore.getState().page!)[1]!.props.drawing).toBeUndefined();
  });

  it('keeps what was drawn when a picture of its own is opened instead', async () => {
    const { user, cursor } = await openSite();
    cursor.focus();
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(liveText()).toBe('800, 440 – в секция „Блогът на Мария“'));
    await user.keyboard(' {ArrowLeft} ');
    await screen.findByText('Има незапазени промени.');

    await user.click(screen.getByRole('radio', { name: 'Отделна снимка' }));
    await waitFor(() => expect(liveText()).toMatch(/^Отворена е отделната снимка/));
    const [first] = drawableSections(useEditorStore.getState().page!);
    expect(first!.props.drawing).toMatch(/^(data:image\/png|\/media\/)/);
    expect(screen.getByRole('button', { name: 'Сложи в сайта' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Запази върху сайта' })).not.toBeInTheDocument();
    // Next time the project opens on the picture.
    expect(window.localStorage.getItem('ssb.paint.surface.demo-blog')).toBe('picture');
  });
});
