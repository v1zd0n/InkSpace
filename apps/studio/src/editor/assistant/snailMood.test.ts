import { describe, expect, it } from 'vitest';

import { afterWork, snailPhase, snailShow, useSnailMood } from './snailMood';

const quiet = { connected: true, error: false, status: 'ready', drawing: false, generating: false };

describe('the snail mood', () => {
  it('reads the phase of the assistant, the most pressing first', () => {
    expect(snailPhase(quiet)).toBe('idle');
    expect(snailPhase({ ...quiet, status: 'submitted' })).toBe('thinking');
    expect(snailPhase({ ...quiet, status: 'streaming' })).toBe('talking');
    expect(snailPhase({ ...quiet, listening: true })).toBe('listening');
    expect(snailPhase({ ...quiet, building: true, status: 'streaming' })).toBe('building');
    expect(snailPhase({ ...quiet, building: true, drawing: true })).toBe('drawing');
    expect(snailPhase({ ...quiet, listening: true, status: 'submitted' })).toBe('thinking');
    expect(snailPhase({ ...quiet, status: 'streaming', drawing: true })).toBe('drawing');
    expect(snailPhase({ ...quiet, drawing: true, generating: true })).toBe('generating');
    expect(snailPhase({ ...quiet, error: true, drawing: true })).toBe('error');
    expect(snailPhase({ ...quiet, connected: false, error: true })).toBe('offline');
  });

  it('shows the work going on, else the last reaction', () => {
    const reaction = { feeling: 'thumbsUp' } as const;
    expect(snailShow('thinking', reaction)).toEqual({ play: ['think'] });
    expect(snailShow('talking', reaction)).toEqual({ play: ['talk'] });
    expect(snailShow('listening', reaction)).toEqual({ play: ['listen'] });
    expect(snailShow('drawing', reaction)).toEqual({ play: ['paint'] });
    expect(snailShow('building', reaction)).toEqual({ play: ['crawl'] });
    expect(afterWork('building', 'idle')).toEqual({ play: ['happy'] });
    expect(snailShow('generating', reaction)).toEqual({ play: ['paint'] });
    expect(snailShow('error', reaction)).toEqual({ feeling: 'sad' });
    expect(snailShow('offline', reaction)).toEqual({ feeling: 'sleepy' });
    expect(snailShow('idle', reaction)).toBe(reaction);
  });

  it('is glad after a drawing and calm after words', () => {
    expect(afterWork('drawing', 'idle')).toEqual({ play: ['happy'] });
    expect(afterWork('generating', 'idle')).toEqual({ play: ['happy'] });
    expect(afterWork('talking', 'idle')).toEqual({ play: ['idle'] });
    expect(afterWork('idle', 'idle')).toBeNull();
    expect(afterWork('talking', 'drawing')).toBeNull();
  });

  it('counts reactions so the same one plays again', () => {
    const before = useSnailMood.getState().count;
    useSnailMood.getState().react({ play: ['hide'] });
    useSnailMood.getState().react({ play: ['hide'] });
    expect(useSnailMood.getState().count).toBe(before + 2);
    expect(useSnailMood.getState().reaction).toEqual({ play: ['hide'] });
    useSnailMood.getState().setPhase('talking');
    expect(useSnailMood.getState().phase).toBe('talking');
    useSnailMood.getState().setPhase('idle');
  });
});
