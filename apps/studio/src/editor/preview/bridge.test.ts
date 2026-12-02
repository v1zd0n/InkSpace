import { registry, renderPage } from '@ssb/blocks';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it, vi } from 'vitest';

import { parsePreviewMessage, previewBridge } from './bridge';

/** Installs the bridge on the test document, with the blog fixture as the page. */
function setup() {
  document.head.innerHTML = '<style>body { color: black; }</style>';
  document.body.innerHTML = renderPage(fixtures.blogHome, { registry, mode: 'editor' });
  const posted: unknown[] = [];
  const parent = { postMessage: (message: unknown) => void posted.push(message) };
  previewBridge(window, parent);
  const send = (data: unknown, source: unknown = parent) =>
    window.dispatchEvent(new MessageEvent('message', { data, source: source as Window }));
  const block = (id: string) => document.querySelector(`[data-block-id="${id}"]`) as HTMLElement;
  return { posted, send, block };
}

describe('previewBridge (inside the preview frame)', () => {
  it('tells the studio it is ready', () => {
    const { posted } = setup();
    expect(posted).toEqual([{ source: 'ssb-preview', type: 'ready' }]);
  });

  it('takes links and buttons out of the Tab order', () => {
    setup();
    const links = [...document.querySelectorAll('a')];
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((link) => link.getAttribute('tabindex') === '-1')).toBe(true);
  });

  it('reports the block under the pointer once per block', () => {
    const { posted, block } = setup();
    block('hero-title').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    block('hero-title').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    block('hero-intro')
      .querySelector('p')
      ?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));

    expect(posted.slice(1)).toEqual([
      { source: 'ssb-preview', type: 'hover', blockId: 'hero-title' },
      { source: 'ssb-preview', type: 'hover', blockId: 'hero-intro' },
    ]);
  });

  it('selects the clicked block and keeps its link from navigating', () => {
    const { posted, block } = setup();
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    block('hero-cta').dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(posted.at(-1)).toEqual({ source: 'ssb-preview', type: 'select', blockId: 'hero-cta' });
  });

  it('shows new content and CSS from the studio without reloading', () => {
    const { send } = setup();
    send({
      source: 'ssb-studio',
      type: 'render',
      html: '<main data-block-id="root"><a href="/x">Нов текст</a></main>',
      css: 'main { color: red; }',
    });

    expect(document.body.textContent).toContain('Нов текст');
    expect(document.head.querySelector('style')?.textContent).toBe('main { color: red; }');
    expect(document.querySelector('a')?.getAttribute('tabindex')).toBe('-1');
  });

  it('outlines the selected and the hovered block with their names', () => {
    const { send } = setup();
    send({
      source: 'ssb-studio',
      type: 'highlight',
      selected: { id: 'hero-title', label: 'Заглавие' },
      hovered: { id: 'hero-photo', label: 'Снимка' },
      reveal: false,
    });

    const selected = document.getElementById('ssb-overlay-selected');
    const hovered = document.getElementById('ssb-overlay-hovered');
    expect(selected?.style.display).toBe('block');
    expect(selected?.textContent).toBe('Заглавие');
    expect(selected?.getAttribute('aria-hidden')).toBe('true');
    expect(hovered?.textContent).toBe('Снимка');

    send({ source: 'ssb-studio', type: 'highlight', selected: null, hovered: null, reveal: false });
    expect(selected?.style.display).toBe('none');
    expect(hovered?.style.display).toBe('none');
  });

  it('shows the page as a visitor sees it: filters, small targets and the Tab order', () => {
    const { send, posted } = setup();
    send({ source: 'ssb-studio', type: 'simulate', mode: 'deuteranopia' });
    expect(document.documentElement.style.filter).toBe('url(#ssb-deuteranopia)');
    expect(document.getElementById('ssb-deuteranopia')).not.toBeNull();
    send({ source: 'ssb-studio', type: 'simulate', mode: 'blur' });
    expect(document.documentElement.style.filter).toMatch(/^blur\(/);

    send({ source: 'ssb-studio', type: 'simulate', mode: 'keyboard' });
    expect(document.documentElement.style.filter).toBe('');
    const targets = posted.at(-1) as { type: string; items: { name: string; order: number }[] };
    expect(targets.type).toBe('targets');
    expect(targets.items.length).toBeGreaterThan(1);
    expect(targets.items.map((item) => item.order)).toEqual(
      targets.items.map((_, index) => index + 1),
    );
    // Numbered stops joined by a line, for the eyes only.
    expect(document.querySelectorAll('.ssb-sim').length).toBeGreaterThan(targets.items.length);
    expect(document.querySelector('.ssb-sim')?.getAttribute('aria-hidden')).toBe('true');

    send({ source: 'ssb-studio', type: 'simulate', mode: 'none' });
    expect(document.querySelectorAll('.ssb-sim')).toHaveLength(0);
  });

  it('spreads a new part like ink and slides the layers of a scene in, without changing the page', () => {
    const { send } = setup();
    const started: { element: HTMLElement; frames: Keyframe[]; animation: Animation }[] = [];
    HTMLElement.prototype.animate = function (this: HTMLElement, frames: unknown) {
      const animation = {} as Animation;
      started.push({ element: this, frames: frames as Keyframe[], animation });
      return animation;
    };
    const html =
      '<section data-block-id="new">Ново</section>' +
      '<section data-block-id="scene"><img class="t-scene__layer--mid" alt=""></section>';
    send({ source: 'ssb-studio', type: 'render', html, css: '', ink: 'new' });
    expect(started).toHaveLength(1);
    const part = document.querySelector<HTMLElement>('[data-block-id="new"]')!;
    expect(started[0]!.element).toBe(part);
    expect(part.style.getPropertyValue('mask-image')).toContain('svg');
    started[0]!.animation.onfinish!(null as never);
    expect(part.style.getPropertyValue('mask-image')).toBe('');

    const layer = { id: 'scene', layer: 'midground' };
    send({ source: 'ssb-studio', type: 'render', html, css: '', layer });
    expect(started[1]!.element.className).toBe('t-scene__layer--mid');
    // What is not there is left alone.
    send({ source: 'ssb-studio', type: 'render', html, css: '', ink: 'gone' });
    send({
      source: 'ssb-studio',
      type: 'render',
      html,
      css: '',
      layer: { id: 'scene', layer: 'x' },
    });
    expect(started).toHaveLength(2);
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  });

  it('brings a place into view, and walks down the page until people do something', () => {
    const { send } = setup();
    const scroll = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(() => undefined);
    send({ source: 'ssb-studio', type: 'look', id: 'hero-title', smooth: true });
    expect(scroll).toHaveBeenLastCalledWith({ block: 'center', behavior: 'smooth' });
    send({ source: 'ssb-studio', type: 'look', id: 'hero-title', smooth: false });
    expect(scroll).toHaveBeenLastCalledWith({ block: 'center', behavior: 'auto' });

    const page = document.scrollingElement ?? document.documentElement;
    Object.defineProperty(page, 'scrollHeight', { configurable: true, value: 5000 });
    const steps: FrameRequestCallback[] = [];
    const ask = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((step) => steps.push(step));
    send({ source: 'ssb-studio', type: 'tour', ms: 1000 });
    steps.at(-1)!(100);
    steps.at(-1)!(500);
    expect(page.scrollTop).toBeGreaterThan(0);
    const count = steps.length;
    window.dispatchEvent(new Event('wheel'));
    send({ source: 'ssb-studio', type: 'tour', ms: 0 });
    expect(steps).toHaveLength(count);
    ask.mockRestore();
    scroll.mockRestore();
  });

  it('outlines the blocks of a proposal and shows the first one once', () => {
    const { send } = setup();
    const scroll = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(() => undefined);
    const scrolled = () =>
      scroll.mock.contexts.map((element) => (element as HTMLElement).dataset.blockId);
    const highlight = (proposed: { id: string; label: string }[]) =>
      send({
        source: 'ssb-studio',
        type: 'highlight',
        selected: null,
        hovered: null,
        proposed,
        reveal: false,
      });

    highlight([
      { id: 'hero-photo', label: 'Ново: Снимка' },
      { id: 'hero-title', label: 'Промяна: Заглавие' },
    ]);
    const marks = [...document.querySelectorAll('.ssb-overlay-proposed')];
    expect(marks.map((mark) => mark.textContent)).toEqual(['Ново: Снимка', 'Промяна: Заглавие']);
    expect(marks.every((mark) => mark.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(scrolled()).toEqual(['hero-photo']);

    // The same proposal again (e.g. after a hover) does not scroll; no proposal clears the marks.
    highlight([
      { id: 'hero-photo', label: 'Ново: Снимка' },
      { id: 'hero-title', label: 'Промяна: Заглавие' },
    ]);
    expect(scrolled()).toEqual(['hero-photo']);
    highlight([]);
    expect(document.querySelectorAll('.ssb-overlay-proposed')).toHaveLength(0);
    scroll.mockRestore();
  });

  it('reports where every block is, once per frame', async () => {
    const { posted } = setup();
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    await new Promise((resolve) => window.requestAnimationFrame(resolve));

    const layouts = posted.filter((message) => (message as { type: string }).type === 'layout') as {
      blocks: { id: string; width: number }[];
    }[];
    expect(layouts).toHaveLength(1);
    const ids = layouts[0]?.blocks.map((box) => box.id);
    expect(ids).toContain('hero-title');
    expect(ids).toContain('footer-mail');
    expect(parsePreviewMessage(layouts[0])).not.toBeNull();
  });

  it('keeps the theme fonts in their own style element, which a render never replaces', () => {
    const { send } = setup();
    send({ source: 'ssb-studio', type: 'fonts', css: "@font-face { font-family: 'Lora'; }" });
    send({
      source: 'ssb-studio',
      type: 'render',
      html: '<main></main>',
      css: 'main { color: red; }',
    });
    send({ source: 'ssb-studio', type: 'fonts', css: "@font-face { font-family: 'PT Serif'; }" });

    const fonts = document.querySelectorAll('#ssb-fonts');
    expect(fonts).toHaveLength(1);
    expect(fonts[0]?.textContent).toBe("@font-face { font-family: 'PT Serif'; }");
    expect(document.head.querySelector('style')?.textContent).toBe('main { color: red; }');
  });

  it('ignores messages that do not come from the studio window', () => {
    const { send } = setup();
    const before = document.body.innerHTML;
    send({ source: 'ssb-studio', type: 'render', html: '<p>чужд</p>', css: '' }, {});
    expect(document.body.innerHTML).toBe(before);
  });
});

describe('parsePreviewMessage', () => {
  it('accepts the messages of the preview', () => {
    expect(parsePreviewMessage({ source: 'ssb-preview', type: 'ready' })).toEqual({
      source: 'ssb-preview',
      type: 'ready',
    });
    expect(parsePreviewMessage({ source: 'ssb-preview', type: 'hover', blockId: null })).toEqual({
      source: 'ssb-preview',
      type: 'hover',
      blockId: null,
    });
    expect(parsePreviewMessage({ source: 'ssb-preview', type: 'select', blockId: 'x' })).toEqual({
      source: 'ssb-preview',
      type: 'select',
      blockId: 'x',
    });
    const box = { id: 'x', x: 1, y: 2, width: 3, height: 4 };
    expect(
      parsePreviewMessage({
        source: 'ssb-preview',
        type: 'layout',
        blocks: [{ ...box, extra: 1 }],
      }),
    ).toEqual({ source: 'ssb-preview', type: 'layout', blocks: [box] });
  });

  it('accepts what the visitor reaches with Tab, and nothing malformed', () => {
    const item = { blockId: 'hero-cta', name: 'Прочетете', order: 1, width: 120, height: 40 };
    expect(
      parsePreviewMessage({
        source: 'ssb-preview',
        type: 'targets',
        items: [item, { ...item, blockId: null }],
      }),
    ).toEqual({
      source: 'ssb-preview',
      type: 'targets',
      items: [item, { ...item, blockId: null }],
    });
    expect(
      parsePreviewMessage({
        source: 'ssb-preview',
        type: 'targets',
        items: [{ ...item, order: 'x' }],
      }),
    ).toBeNull();
  });

  it('rejects anything else', () => {
    for (const value of [
      null,
      'ready',
      { type: 'ready' },
      { source: 'other', type: 'ready' },
      { source: 'ssb-preview', type: 'select' },
      { source: 'ssb-preview', type: 'select', blockId: 5 },
      { source: 'ssb-preview', type: 'delete', blockId: 'x' },
      { source: 'ssb-preview', type: 'layout', blocks: 'all' },
      { source: 'ssb-preview', type: 'layout', blocks: [{ id: 'x', x: 1, y: 2, width: 3 }] },
      {
        source: 'ssb-preview',
        type: 'layout',
        blocks: [{ id: 'x', x: Number.NaN, y: 0, width: 0, height: 0 }],
      },
    ]) {
      expect(parsePreviewMessage(value), JSON.stringify(value)).toBeNull();
    }
  });
});
