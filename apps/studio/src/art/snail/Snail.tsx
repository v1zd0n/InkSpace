import { useEffect, useState } from 'react';

import { clipsPlay, lessMotion } from './motion';
import {
  clipUrl,
  feelingPicture,
  restingPicture,
  type SnailFeeling,
  type SnailMoveName,
  type SnailPicture,
  snailMoves,
  stillUrl,
} from './snailMoves';

/**
 * Which move of `play` is on: each plays once, one after another (a clip to its end, a still
 * picture for its time), from the start each time `cue` changes; the last one loops or rests.
 * `next` goes on to the following move.
 */
export function useSnailStep(play: readonly SnailMoveName[], cue: unknown = null) {
  const key = play.join(' ');
  const [shown, setShown] = useState({ key, cue, index: 0 });
  const index = shown.key === key && shown.cue === cue ? shown.index : 0;
  const names = key.split(' ') as SnailMoveName[];
  const last = index >= names.length - 1;
  const name = names[Math.min(index, names.length - 1)] ?? 'idle';
  const move = snailMoves[name];

  const next = () => setShown({ key, cue, index: Math.min(index + 1, names.length - 1) });

  // A still picture is held for its time; a clip goes on when it ends (see `SnailClip`).
  useEffect(() => {
    if (last || 'clip' in move.picture) return;
    const timer = setTimeout(
      () => setShown({ key, cue, index: Math.min(index + 1, key.split(' ').length - 1) }),
      move.ms,
    );
    return () => clearTimeout(timer);
  }, [key, cue, index, last, move]);

  return { name, move, last, next, step: `${key} ${String(cue)} ${index}` };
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

function Frame({
  flip,
  className,
  children,
}: {
  flip?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={['snail', className].filter(Boolean).join(' ')}
      data-flip={flip || undefined}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

/** A still picture of the snail. */
export function SnailStill({
  picture,
  flip,
  className,
}: {
  picture: SnailPicture;
  flip?: boolean;
  className?: string;
}) {
  return (
    <Frame flip={flip} className={className}>
      <img className="snail__picture" src={stillUrl(picture)} alt="" draggable={false} />
    </Frame>
  );
}

function PlayingSnail({ play, cue, flip, className }: Omit<SnailProps, 'feeling'>) {
  const moves = play?.length ? play : (['idle'] as const);
  const { move, last, next, step } = useSnailStep(moves, cue);
  // A clip that cannot play (no video, a missing file) shows its still frame instead.
  const [broken, setBroken] = useState<string | null>(null);
  const [playable] = useState(clipsPlay);
  const picture = move.picture;

  // Without the clip, its time still passes before the next move.
  const isClip = 'clip' in picture;
  const still = !playable || !isClip || broken === step;
  useEffect(() => {
    if (!still || last || !isClip) return;
    const timer = setTimeout(next, move.ms);
    return () => clearTimeout(timer);
    // `next` is new each render; the step says all it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, last, isClip, step, move.ms]);

  if (still || !('clip' in picture)) {
    return <SnailStill picture={picture} flip={flip} className={className} />;
  }
  return (
    <Frame flip={flip} className={className}>
      <video
        key={step}
        className="snail__picture"
        src={clipUrl(picture.clip)}
        poster={stillUrl(picture)}
        autoPlay
        muted
        playsInline
        disablePictureInPicture
        preload="auto"
        loop={last && move.loop}
        // One round of a loop that is not the last move, then the next move.
        onEnded={last ? undefined : next}
        onError={() => setBroken(step)}
      />
    </Frame>
  );
}

/**
 * The assistant's snail: decoration only (hidden from screen readers), playing moves or showing
 * a feeling. With less motion, or where the clips cannot play, it shows still pictures.
 */
export function Snail({ play, feeling, cue, flip, className }: SnailProps) {
  if (feeling)
    return <SnailStill picture={feelingPicture(feeling)} flip={flip} className={className} />;
  if (lessMotion()) {
    return (
      <SnailStill
        picture={restingPicture(play?.length ? play : ['idle'])}
        flip={flip}
        className={className}
      />
    );
  }
  return <PlayingSnail play={play} cue={cue} flip={flip} className={className} />;
}
