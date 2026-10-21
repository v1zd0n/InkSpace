import { Pause, Play } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import poster from './media/film-poster.webp';
import { useLandingMotion } from './motion';

/** Where the film goes when it is made (docs/landing/film.md): served as it is from public/. */
export const filmSources = [
  { src: '/landing/film.webm', type: 'video/webm' },
  { src: '/landing/film.mp4', type: 'video/mp4' },
] as const;

/**
 * The film right under the title: a hand draws a page and it becomes a site (docs/landing/film.md
 * has the prompt it is made from). It has no sound; it plays on a loop only for people who did not
 * ask for less motion, and "Спри филма" stops it (WCAG 2.2.2). The text under it says what it
 * shows. Until the film file exists, the still picture stays, with a slow light over it – never
 * controls that do nothing.
 */
export function LandingFilm({ labelledBy }: { labelledBy: string }) {
  const { t } = useTranslation();
  const { still } = useLandingMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [available, setAvailable] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [stopped, setStopped] = useState(false);
  const descriptionId = useId();

  // It plays by itself only when nothing asks it to stay still.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !available) return;
    if (still || stopped) {
      video.pause();
      return;
    }
    video.play().catch(() => setPlaying(false));
  }, [still, stopped, available]);

  return (
    <figure className="landing-film" aria-labelledby={labelledBy}>
      <div className={`landing-film__frame${available ? '' : ' landing-film__frame--still'}`}>
        {available ? (
          <video
            ref={videoRef}
            className="landing-film__video"
            poster={poster}
            muted
            loop
            playsInline
            preload="metadata"
            aria-describedby={descriptionId}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          >
            {filmSources.map((source, index) => (
              <source
                key={source.src}
                src={source.src}
                type={source.type}
                // The last source failing means there is no film yet.
                onError={index === filmSources.length - 1 ? () => setAvailable(false) : undefined}
              />
            ))}
          </video>
        ) : (
          <img
            className="landing-film__poster"
            src={poster}
            alt={t('landing.film.posterAlt')}
            decoding="async"
          />
        )}
        <span className="landing-film__sheen" aria-hidden="true" />
        {available && (
          <button
            type="button"
            className="landing-film__toggle"
            onClick={() => {
              const video = videoRef.current;
              if (!video) return;
              if (playing) {
                setStopped(true);
                video.pause();
              } else {
                setStopped(false);
                void video.play();
              }
            }}
          >
            {playing ? (
              <Pause className="icon" aria-hidden="true" />
            ) : (
              <Play className="icon" aria-hidden="true" />
            )}
            {t(playing ? 'landing.film.pause' : 'landing.film.play')}
          </button>
        )}
      </div>
      <figcaption id={descriptionId} className="landing-film__caption">
        {t('landing.film.description')}
      </figcaption>
    </figure>
  );
}
