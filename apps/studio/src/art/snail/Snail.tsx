import { useEffect, useState } from 'react';

import { lessMotion } from './motion';
import {
  feelingFrame,
  type SnailFeeling,
  type SnailFrame,
  type SnailMoveName,
  sequenceDone,
  sequenceFrame,
  sheetUrl,
  snailMoves,
} from './snailMoves';

/** The still frame of a sequence, for less motion: the calm frame of its last move. */
function stillOf(play: readonly SnailMoveName[]): SnailFrame {
  return snailMoves[play[play.length - 1] ?? 'idle'].still;
}

/**
 * Plays moves of the snail one after another (see `sequenceFrame`), from the start each time
 * `cue` changes. It stops asking for frames once the last move has come to rest, so nothing
 * moves on and on unless a loop is asked for while something lasts (talking, thinking).
 */
export function useSnailFrame(play: readonly SnailMoveName[], cue: unknown = null): SnailFrame {
  const key = play.join(' ');
  const still = lessMotion();
  // The frame, with the moves (and cue) it is of: other moves start at their first frame.
  const [shown, setShown] = useState({ key, cue, frame: sequenceFrame(play, 0) });

  useEffect(() => {
    if (still || typeof requestAnimationFrame === 'undefined') return;
    const names = key.split(' ') as SnailMoveName[];
    let start = -1;
    let request = 0;
    const tick = (time: number) => {
      if (start < 0) start = time;
      const ms = time - start;
      const frame = sequenceFrame(names, ms);
      setShown((current) =>
        current.key === key &&
        current.cue === cue &&
        current.frame.sheet === frame.sheet &&
        current.frame.cell === frame.cell
          ? current
          : { key, cue, frame },
      );
      if (!sequenceDone(names, ms)) request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [key, cue, still]);

  if (still) return stillOf(play);
  return shown.key === key && shown.cue === cue ? shown.frame : sequenceFrame(play, 0);
}

interface SnailProps {
  /** Moves to play one after another; the last one loops or stays. */
  play?: readonly SnailMoveName[];
  /** A face or gesture, shown still (instead of `play`). */
  feeling?: SnailFeeling;
  /** Plays the moves again from the start when it changes. */
  cue?: unknown;
  /** Facing left. */
  flip?: boolean;
  className?: string;
}

const videoFiles = import.meta.glob<string>('./clips/*.webm', {
  eager: true,
  query: '?url',
  import: 'default',
});

function VideoSnail({
  play,
  flip,
  className,
}: {
  play: readonly SnailMoveName[];
  flip?: boolean | undefined;
  className?: string | undefined;
}) {
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const move = play[step] ?? 'idle';
  const src = videoFiles[`./clips/${move}.webm`];
  const still = stillOf(play);
  if (failed || !src || step >= play.length) {
    return (
      <SnailPicture
        frame={{ ...still, flip: Boolean(flip) !== Boolean(still.flip) }}
        className={className}
      />
    );
  }
  return (
    <span
      className={['snail', className].filter(Boolean).join(' ')}
      data-flip={flip || undefined}
      aria-hidden="true"
    >
      <video
        key={step}
        src={src}
        autoPlay
        muted
        playsInline
        disablePictureInPicture
        loop={step === play.length - 1 && snailMoves[move].loop}
        onEnded={() => setStep((current) => current + 1)}
        onError={() => setFailed(true)}
        style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }}
      />
    </span>
  );
}

/** One frame of a sheet, as a picture cut out of it. */
export function SnailPicture({ frame, className }: { frame: SnailFrame; className?: string }) {
  const column = frame.cell % 4;
  const row = Math.floor(frame.cell / 4);
  return (
    <span
      className={['snail', className].filter(Boolean).join(' ')}
      data-flip={frame.flip || undefined}
      aria-hidden="true"
    >
      <img
        className="snail__sheet"
        src={sheetUrl(frame.sheet)}
        alt=""
        draggable={false}
        style={{ translate: `${-25 * column || 0}% ${-25 * row || 0}%` }}
      />
    </span>
  );
}

function PlayingSnail({ play, cue, flip, className }: Omit<SnailProps, 'feeling'>) {
  const frame = useSnailFrame(play ?? ['idle'], cue);
  return (
    <SnailPicture frame={flip ? { ...frame, flip: !frame.flip } : frame} className={className} />
  );
}

/**
 * The assistant's snail: decoration only (hidden from screen readers), playing moves or showing
 * a feeling. With less motion it shows a calm still frame.
 */
export function Snail({ play, feeling, cue, flip, className }: SnailProps) {
  if (feeling) {
    const frame = feelingFrame(feeling);
    return <SnailPicture frame={flip ? { ...frame, flip: true } : frame} className={className} />;
  }
  const moves = play?.length ? play : (['idle'] as const);
  if (!lessMotion() && moves.every((move) => videoFiles[`./clips/${move}.webm`])) {
    return (
      <VideoSnail
        key={`${moves.join(' ')}:${String(cue)}`}
        play={moves}
        flip={flip}
        className={className}
      />
    );
  }
  return <PlayingSnail play={play} cue={cue} flip={flip} className={className} />;
}
