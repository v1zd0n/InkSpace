import { afterEach, describe, expect, it, vi } from 'vitest';

import { i18n } from '../../i18n';
import { useVoiceStore } from '../../editor/voice/voiceStore';
import { usePaintBridge } from '../drawings/paintBridge';
import type { PaintOptions } from '../PaintEngine';
import type { PaintCommand } from './paintCommands';
import { runPaintVoice } from './paintVoice';
import { commandWords, wheelCommand } from './usePaintCommands';

const options: PaintOptions = {
  tool: 'hand',
  brush: 'marker',
  line: 'straight',
  shape: 'circle',
  filled: false,
  paint: { color: '#e63946', size: 12, opacity: 0.6 },
  symmetry: false,
  font: 'serif',
};

describe('paint commands by voice', () => {
  afterEach(() => {
    usePaintBridge.setState({ runPaintCommand: null, drawingInProgress: false });
    useVoiceStore.setState({ heard: null, reply: null });
  });

  it('runs a short command at once and shows what was heard and done', () => {
    const run = vi.fn((command: PaintCommand) =>
      command.kind === 'colour' ? 'Цвят: червено.' : '',
    );
    usePaintBridge.setState({ runPaintCommand: run });
    expect(runPaintVoice(['черве но', 'червено'])).toBe(true);
    expect(run).toHaveBeenCalledWith({ kind: 'colour', colour: '#e63946' });
    expect(useVoiceStore.getState()).toMatchObject({ heard: 'червено', reply: 'Цвят: червено.' });
  });

  it('leaves the phrase to the rest when it is no command, the mode is closed or a drawing is drawn', () => {
    const run = vi.fn(() => '');
    expect(runPaintVoice(['червено'])).toBe(false);
    usePaintBridge.setState({ runPaintCommand: run });
    expect(runPaintVoice(['нарисувай котка'])).toBe(false);
    usePaintBridge.setState({ drawingInProgress: true });
    expect(runPaintVoice(['червено'])).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('what a paint command says', () => {
  const t = i18n.getFixedT('bg');

  it('says the new colour, size, see-through, brush and tool in words', () => {
    expect(commandWords(t, options, { kind: 'colour', colour: '#e63946' })).toBe('Цвят: червено.');
    expect(commandWords(t, options, { kind: 'size', step: 1 })).toBe('Размер: 12 пиксела.');
    expect(commandWords(t, options, { kind: 'opacity', step: -1 })).toBe('Плътност: 60 %.');
    expect(commandWords(t, options, { kind: 'brush', brush: 'marker' })).toBe('Четка: Маркер.');
    expect(commandWords(t, options, { kind: 'tool', tool: 'hand' })).toBe('Инструмент: Ръка.');
    expect(commandWords(t, options, { kind: 'describe' })).toBe(
      'Цвят: червено, четка: Маркер, размер 12 пиксела.',
    );
    expect(commandWords(t, options, { kind: 'hand', action: 'pause' })).toBe(
      'Ръката е на пауза: не рисува.',
    );
  });

  it('turns a choice on the wheel into a command', () => {
    expect(wheelCommand({ kind: 'colour', colour: '#2f5bc4' })).toEqual({
      kind: 'colour',
      colour: '#2f5bc4',
    });
    expect(wheelCommand({ kind: 'size', step: -1 })).toEqual({ kind: 'size', step: -1 });
  });
});
