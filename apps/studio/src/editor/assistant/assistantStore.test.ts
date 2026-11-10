import { describe, expect, it } from 'vitest';

import type { HistoryEntry } from '../editorStore';
import { useAssistantStore } from './assistantStore';

const proposal = (id: string) => ({
  id,
  pageId: 'home',
  baseVersion: 1,
  operations: [{ type: 'remove' as const, id: 'footer' }],
});

describe('the assistant store', () => {
  it('keeps consecutive spoken requests in order while a drawing is being generated', () => {
    const store = useAssistantStore.getState;
    store().reset();
    store().ask('нарисувай лисица');
    store().ask('добави червен шал');
    store().ask('премести я наляво');
    expect(store().request).toBe('нарисувай лисица');
    store().ask(null);
    expect(store().request).toBe('добави червен шал');
    store().ask(null);
    expect(store().request).toBe('премести я наляво');
    store().ask(null);
    expect(store().request).toBeNull();
    store().reset();
  });
  it('shows a proposal until it is decided, and keeps the undo step of an accepted one', () => {
    const store = useAssistantStore.getState;
    store().show(proposal('a'));
    expect(store().shown?.id).toBe('a');

    const step: HistoryEntry = { scope: 'page', ops: [], inverses: [], label: 'x' };
    store().decide('a', 'accepted', step);
    expect(store().shown).toBeNull();
    expect(store().decisions).toEqual({ a: 'accepted' });
    expect(store().steps.a).toBe(step);
  });

  it('leaves another shown proposal alone and forgets everything on reset', () => {
    const store = useAssistantStore.getState;
    store().show(proposal('b'));
    store().decide('a', 'discarded');
    expect(store().shown?.id).toBe('b');

    store().reset();
    expect(store()).toMatchObject({ shown: null, decisions: {}, steps: {} });
  });
});
