import {
  applyOps,
  applySiteOps,
  type Block,
  createPage,
  defaultTokens,
  type Operation,
} from '@ssb/schema';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import type { History, HistoryEntry } from './editorStore';
import { useEditorStore } from './editorStore';
import { allSteps, pageAtStep, stepAge } from './historySteps';
import { useTimeMachine } from './TimeMachine';

const block = (id: string, type: string, props: Record<string, unknown>): Block => ({
  id,
  type,
  props,
  style: {},
  children: [],
});

describe('the time machine', () => {
  const start = createPage({
    id: 'p',
    title: 'Начало',
    children: [block('title', 'heading', { text: 'Първо', level: 1 })],
  });
  const steps: Operation[][] = [
    [{ type: 'updateProps', id: 'title', patch: { text: 'Второ' } }],
    [
      {
        type: 'insert',
        parentId: start.root.id,
        index: 1,
        block: block('note', 'text', { text: 'Ново' }),
      },
    ],
    [{ type: 'updateProps', id: 'title', patch: { text: 'Трето' } }],
  ];
  // All three made, the last one undone: two done steps and one to redo.
  let page = start;
  const entries: HistoryEntry[] = steps.map((ops, index) => {
    const result = applyOps(page, ops);
    page = result.page;
    return {
      scope: 'page',
      ops,
      inverses: result.inverses,
      label: `стъпка ${index + 1}`,
      at: 1000 * index,
    };
  });
  const third = entries[2]!;
  const now = applyOps(page, third.inverses as Operation[]).page;
  const history: History = { past: entries.slice(0, 2), future: [third] };

  it('puts the steps in the order they were made, the undone ones last', () => {
    expect(allSteps(history).map((entry) => entry.label)).toEqual([
      'стъпка 1',
      'стъпка 2',
      'стъпка 3',
    ]);
  });

  it('shows the page at any step, back and forward, without changing it', () => {
    const fakeTokens = { colors: {} } as never;
    const back = pageAtStep(now, fakeTokens, history, 0);
    expect(back.page.root.children.map((child) => child.props.text)).toEqual(['Първо']);
    expect(back.changed).toEqual(['title']);
    // The two done steps undone, newest first.
    expect(back.pageOps).toHaveLength(2);

    const forward = pageAtStep(now, fakeTokens, history, 3);
    expect(forward.page.root.children.map((child) => child.props.text)).toEqual(['Трето', 'Ново']);
    expect(forward.changed).toEqual(['title']);

    const here = pageAtStep(now, fakeTokens, history, 2);
    expect(here.page).toBe(now);
    expect(here.pageOps).toEqual([]);
  });

  it('takes the theme back too', () => {
    const changed = applySiteOps(defaultTokens, [
      { type: 'updateTokens', patch: { colors: { primary: '#123456' } } },
    ] as never);
    const withSite: History = {
      past: [{ scope: 'site', ops: [], inverses: changed.inverses, label: 'тема' }],
      future: [],
    };
    const back = pageAtStep(now, changed.tokens, withSite, 0);
    expect(back.tokens.colors.primary).toBe(defaultTokens.colors.primary);
    expect(back.siteOps).toHaveLength(1);
    expect(back.page).toBe(now);
  });

  it('says how long ago a step was', () => {
    expect(stepAge(undefined, 0, 'bg', 'току-що')).toBeNull();
    expect(stepAge(0, 2000, 'bg', 'току-що')).toBe('току-що');
    expect(stepAge(0, 3 * 60_000, 'bg', 'току-що')).toBe('преди 3 минути');
    expect(stepAge(0, 2 * 3_600_000, 'en', 'just now')).toBe('2 hours ago');
  });

  it('scrubs the preview through the history, and brings a step back as one step', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    act(() => {
      useEditorStore
        .getState()
        .apply(
          [{ type: 'updateProps', id: 'hero-title', patch: { text: 'Нов блог' } }],
          'преименуване',
        );
    });

    await user.click(screen.getByRole('button', { name: 'Машина на времето' }));
    const strip = await screen.findByRole('region', { name: 'Машина на времето' });
    const slider = within(strip).getByRole('slider', { name: 'Стъпка от историята' });
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^Сега, стъпка 1 от 1: преименуване/),
    );

    fireEvent.change(slider, { target: { value: '0' } });
    expect(useTimeMachine.getState().step).toBe(0);
    // Only shown: the page itself is as it was.
    const title = () => useEditorStore.getState().page!.root.children[0]!.children[0]!.props.text;
    expect(title()).toBe('Нов блог');

    await user.click(within(strip).getByRole('button', { name: 'Върни тук' }));
    expect(title()).toBe('Блогът на Мария');
    expect(useEditorStore.getState().history.past).toHaveLength(2);
    await waitFor(() =>
      expect(document.getElementById('ssb-live-polite')?.textContent).toMatch(
        /^Страницата е върната към/,
      ),
    );
    act(() => void useEditorStore.getState().undo());
    expect(title()).toBe('Нов блог');

    await user.keyboard('{Escape}');
    act(() => useTimeMachine.getState().setOpen(false));
  });
});
