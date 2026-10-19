import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fallbackTarget, startFocusRescue } from './focusRescue';

/** Lets the mutation observer run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let stop: () => void;

beforeEach(() => {
  document.body.innerHTML = `
    <main tabindex="-1">
      <div data-focus-fallback id="tree" role="tree">
        <div role="treeitem" tabindex="-1" id="first">Първи</div>
        <div role="treeitem" tabindex="0" id="second">Втори</div>
      </div>
      <section data-focus-fallback id="panel">
        <h2 tabindex="-1" data-focus-fallback-target id="panel-title">Екип</h2>
        <button id="remove">Махни</button>
      </section>
      <button id="outside">Извън</button>
      <dialog id="dialog" open><button id="confirm">Да</button></dialog>
    </main>`;
  stop = startFocusRescue(document);
});

afterEach(() => {
  stop();
  document.body.innerHTML = '';
});

const byId = (id: string) => document.getElementById(id)!;

describe('focus rescue', () => {
  it('moves focus to the current item of the part when the focused item is removed', async () => {
    byId('first').focus();
    byId('first').remove();
    await settle();
    expect(document.activeElement).toBe(byId('second'));
  });

  it("moves focus to the part's own target, e.g. the panel heading", async () => {
    byId('remove').focus();
    byId('remove').remove();
    await settle();
    expect(document.activeElement).toBe(byId('panel-title'));
  });

  it('moves focus to <main> when the lost element was in no part', async () => {
    byId('outside').focus();
    byId('outside').remove();
    await settle();
    expect(document.activeElement).toBe(document.querySelector('main'));
  });

  it('rescues focus left in a dialog that closed', async () => {
    byId('confirm').focus();
    byId('dialog').removeAttribute('open');
    await settle();
    expect(document.activeElement).toBe(document.querySelector('main'));
  });

  it('leaves focus alone when it already went somewhere', async () => {
    byId('first').focus();
    byId('outside').focus();
    byId('first').remove();
    await settle();
    expect(document.activeElement).toBe(byId('outside'));
  });

  it('stops watching when asked', async () => {
    stop();
    byId('remove').focus();
    byId('remove').remove();
    await settle();
    expect(document.activeElement).toBe(document.body);
    stop = () => undefined;
  });

  it('finds no part-specific target once the part itself is gone', () => {
    const panel = byId('panel');
    panel.remove();
    expect(fallbackTarget(document, panel)).toBe(document.querySelector('main'));
  });
});
