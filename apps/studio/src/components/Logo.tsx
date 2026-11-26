import { useId } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The name in the brand gradient: its middle word when it has several, the whole of it when it is
 * one word ("InkSpace").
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

/**
 * The brand: a mark where a hand-drawn line turns into page blocks, and the name. The mark is
 * decoration; the name is real text, so links that contain the logo are named by it.
 */
export function Logo({ showName = true }: { showName?: boolean }) {
  const { t } = useTranslation();
  const gradientId = useId();

  return (
    <span className="logo">
      <svg className="logo__mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff5a5a" />
            <stop offset="0.5" stopColor="#ff8b5a" />
            <stop offset="1" stopColor="#ffd45a" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="11" fill={`url(#${gradientId})`} />
        <path
          d="M9 27c3-6 6-9 9-9s3 5 6 5 4-6 7-8"
          fill="none"
          stroke="#2a1205"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <rect x="9" y="9" width="12" height="4" rx="2" fill="#ffffff" opacity="0.95" />
        <rect x="24" y="9" width="7" height="4" rx="2" fill="#ffffff" opacity="0.7" />
        <rect x="21" y="27" width="10" height="4" rx="2" fill="#ffffff" opacity="0.95" />
      </svg>
      {showName && <LogoName name={t('app.name')} />}
      {!showName && <span className="visually-hidden">{t('app.name')}</span>}
    </span>
  );
}
