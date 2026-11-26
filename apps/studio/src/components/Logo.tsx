import { useId } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The name in the coral ink of the logo: its middle word when it has several, the whole of it when
 * it is one word ("InkSpace").
 */
function LogoName({ name }: { name: string }) {
  const words = name.split(' ');
  const middle = Math.floor(words.length / 2);
  const before = words.slice(0, middle).join(' ');
  const after = words.slice(middle + 1).join(' ');
  return (
    <span className="logo__name">
      {before && `${before} `}
      <span>{words[middle]}</span>
      {after && ` ${after}`}
    </span>
  );
}

/** The pen line of the mark: a spiral that sweeps up and runs over the page it has drawn. */
const penLine =
  'M25.5 56.5C24.5 53 19 53.5 19 57.5C19 61.5 25 63 28.5 59C32 55 29.5 45.5 22 45C14 44.5 9 51.5 9.5 59.5C10 68 17 75.5 25 75C33.5 74.5 37 66 39 57C41 48.5 42.5 40 45.5 35C48 30.5 51.5 28.5 56.5 28L86 26C90.5 25.7 93 27 93.5 31C94 35 94 39 93.6 43';

/**
 * The brand: a pen line that curls, sweeps up and becomes the top of a page with its blocks, on a
 * coral-to-gold tile (the same drawing as public/favicon.svg and the app icons), and the name.
 * The mark is decoration; the name is real text, so links that contain the logo are named by it.
 */
export function Logo({ showName = true }: { showName?: boolean }) {
  const { t } = useTranslation();
  const gradientId = useId();

  return (
    <span className="logo">
      <svg className="logo__mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff5a5a" />
            <stop offset="0.55" stopColor="#ff8b5a" />
            <stop offset="1" stopColor="#ffd45a" />
          </linearGradient>
        </defs>
        <rect width="100" height="100" rx="24" fill={`url(#${gradientId})`} />
        <rect x="49" y="34" width="41" height="16" rx="3.5" fill="#ffffff" />
        <rect x="49" y="55" width="18.5" height="19" rx="3.5" fill="#ffffff" />
        <rect x="71.5" y="55" width="18.5" height="19" rx="3.5" fill="#ffffff" />
        <path
          d={penLine}
          fill="none"
          stroke="#2a2522"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showName && <LogoName name={t('app.name')} />}
      {!showName && <span className="visually-hidden">{t('app.name')}</span>}
    </span>
  );
}
