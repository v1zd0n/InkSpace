import { announce } from '@ssb/a11y';
import { colorFamily } from '@ssb/paint';
import type { TFunction } from 'i18next';
import { type Dispatch, type SetStateAction, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { usePaintBridge } from '../drawings/paintBridge';
import type { WheelChoice } from '../live/colourWheel';
import type { LiveTools } from '../live/useLiveTools';
import type { PaintOptions } from '../PaintEngine';
import { changeOptions, type PaintCommand } from './paintCommands';

const say = (t: TFunction, key: string, options?: Record<string, unknown>) =>
  t(`paint.live.said.${key}` as never, { ...options });

/** What a command changed, in words: the new colour, size, brush… */
export function commandWords(t: TFunction, options: PaintOptions, command: PaintCommand): string {
  const colour = t(`paint.colours.${colorFamily(options.paint.color)}` as never);
  switch (command.kind) {
    case 'colour':
    case 'previousColour':
    case 'shade':
      return say(t, 'colour', { colour });
    case 'size':
    case 'sizeTo':
      return say(t, 'size', { size: options.paint.size });
    case 'opacity':
      return say(t, 'opacity', { value: Math.round(options.paint.opacity * 100) });
    case 'brush':
      return say(t, 'brush', { brush: t(`paint.brush.${options.brush}` as never) });
    case 'tool':
      return say(t, 'tool', { tool: t(`paint.tools.${options.tool}` as never) });
    case 'symmetry':
      return say(t, command.on ? 'symmetryOn' : 'symmetryOff');
    case 'describe':
      return say(t, 'describe', {
        colour,
        brush: t(`paint.brush.${options.brush}` as never),
        size: options.paint.size,
      });
    case 'hand':
      return command.action === 'pause'
        ? say(t, 'paused')
        : command.action === 'resume'
          ? say(t, 'resumed')
          : command.action === 'pinch'
            ? say(t, 'pinch')
            : command.action === 'point'
              ? say(t, 'point')
              : t('paint.live.wheel.open');
  }
}

/** The command for a choice on the hand's wheel. */
export function wheelCommand(choice: WheelChoice): PaintCommand {
  return choice.kind === 'colour'
    ? { kind: 'colour', colour: choice.colour }
    : { kind: 'size', step: choice.step };
}

/**
 * Runs the short paint commands of the paint mode (the voice's and the hand's wheel's): changes
 * the brush or the hand, says what changed, and offers itself to the voice through the bridge
 * while the paint mode is open.
 */
export function usePaintCommands(
  options: PaintOptions,
  setOptions: Dispatch<SetStateAction<PaintOptions>>,
  live: LiveTools,
) {
  const { t } = useTranslation();
  const optionsRef = useRef(options);
  const liveRef = useRef(live);
  const previousColour = useRef<string | null>(null);
  useEffect(() => {
    optionsRef.current = options;
    liveRef.current = live;
  });

  const run = useCallback(
    (command: PaintCommand): string => {
      const current = optionsRef.current;
      const hands = liveRef.current;
      let words: string;
      if (command.kind === 'hand') {
        const action = command.action;
        if (action === 'wheel') {
          // The wheel says itself (opened, or no hand to open it around).
          return hands.openWheel() ? t('paint.live.wheel.open') : t('paint.live.wheel.noHand');
        }
        hands.setSettings((settings) =>
          action === 'pause' || action === 'resume'
            ? { ...settings, handPaused: action === 'pause' }
            : { ...settings, handMode: action },
        );
        words = commandWords(t, current, command);
      } else if (command.kind === 'describe') {
        words = commandWords(t, current, command);
      } else {
        const next = changeOptions(current, command, previousColour.current);
        if (!next) {
          words = say(t, 'noPrevious');
        } else {
          if (next.paint.color !== current.paint.color)
            previousColour.current = current.paint.color;
          optionsRef.current = next;
          setOptions(next);
          words = commandWords(t, next, command);
        }
      }
      announce(words);
      return words;
    },
    [setOptions, t],
  );

  // The voice reaches the commands through the bridge while this paint mode is open.
  useEffect(() => {
    usePaintBridge.getState().setPaintCommands(run);
    return () => {
      if (usePaintBridge.getState().runPaintCommand === run) {
        usePaintBridge.getState().setPaintCommands(null);
      }
    };
  }, [run]);

  /** A choice on the hand's wheel of colours. */
  const choose = useCallback((choice: WheelChoice) => run(wheelCommand(choice)), [run]);

  return { run, choose };
}
