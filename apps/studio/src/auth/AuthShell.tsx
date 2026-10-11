import { Accessibility, PenLine, Rocket, Sparkles } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** A sketch that turns into a site: lines are drawn, then the blocks of the page appear. */
function SketchArt() {
  // pathLength="1" lets one dash cover each whole line, whatever its real length.
  const delay = (seconds: number) => ({ '--delay': `${seconds}s` }) as CSSProperties;

  return (
    <svg className="sketch-art" viewBox="0 0 480 300" aria-hidden="true" focusable="false">
      <rect className="sketch-art__frame" x="1" y="1" width="478" height="298" rx="18" />
      {/* The drawing: a heading line, a picture with an X, text zigzags, a button */}
      <path
        className="sketch-art__stroke"
        pathLength={1}
        style={delay(0.2)}
        d="M40 52 C90 46 150 58 230 50"
      />
      <path
        className="sketch-art__stroke"
        pathLength={1}
        style={delay(0.6)}
        d="M40 82 L210 80 L212 200 L42 202 Z M44 86 L206 196 M206 86 L46 198"
      />
      <path
        className="sketch-art__stroke"
        pathLength={1}
        style={delay(1)}
        d="M250 90 l12 -8 l12 8 l12 -8 l12 8 l12 -8 l12 8 l12 -8 l12 8 l12 -8 l12 8 M250 120 l12 -8 l12 8 l12 -8 l12 8 l12 -8 l12 8 l12 -8 l12 8"
      />
      <path
        className="sketch-art__stroke"
        pathLength={1}
        style={delay(1.3)}
        d="M252 160 L370 158 L372 196 L250 198 Z"
      />
      {/* The site it becomes */}
      <g>
        <rect
          className="sketch-art__block"
          style={delay(1.8)}
          x="40"
          y="230"
          width="180"
          height="14"
          rx="7"
          fill="#ffffff"
        />
        <rect
          className="sketch-art__block"
          style={delay(1.95)}
          x="40"
          y="252"
          width="120"
          height="10"
          rx="5"
          fill="#ffd0bc"
        />
        <rect
          className="sketch-art__block"
          style={delay(2.1)}
          x="250"
          y="226"
          width="120"
          height="40"
          rx="12"
          fill="#ffa95a"
        />
        <rect
          className="sketch-art__block"
          style={delay(2.25)}
          x="390"
          y="226"
          width="50"
          height="40"
          rx="12"
          fill="#ff5a5a"
        />
      </g>
    </svg>
  );
}

/**
 * Frame of the login and registration pages: the form on a card, and the story of the product.
 * The form comes first in the page, so phones and screen readers reach it at once; on wide
 * screens the story is drawn to its left. The story is text people can read; the drawing is
 * decoration.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const features = [
    { icon: PenLine, text: t('auth.story.features.draw') },
    { icon: Accessibility, text: t('auth.story.features.access') },
    { icon: Rocket, text: t('auth.story.features.publish') },
  ];

  return (
    <div className="auth">
      <div className="auth__panel">{children}</div>
      <div className="auth__story">
        <p className="auth__badge">
          <Sparkles className="icon" aria-hidden="true" />
          {t('auth.story.badge')}
        </p>
        <p className="auth__headline">{t('auth.story.headline')}</p>
        <p className="auth__lead">{t('auth.story.lead')}</p>
        <SketchArt />
        <ul className="auth__features">
          {features.map(({ icon: Icon, text }, index) => (
            <li key={text} style={{ '--i': index } as CSSProperties}>
              <span className="auth__feature-icon">
                <Icon className="icon" aria-hidden="true" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
