import { useTranslation } from 'react-i18next';

import snailMark from '../art/snail/logo.webp';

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

/**
 * The brand: the snail, the project's painter with its palette and brush (its resting pose,
 * assets/sources/snail/video-start/start-34.png, cut out and cropped to its outline; the same picture as
 * public/favicon.ico and the app icons), and the name.
 * The mark is decoration; the name is real text, so links that contain the logo are named by it.
 */
export function Logo({ showName = true }: { showName?: boolean }) {
  const { t } = useTranslation();

  return (
    <span className="logo">
      <img
        className="logo__mark"
        src={snailMark}
        alt=""
        width={144}
        height={144}
        draggable={false}
      />
      {showName && <LogoName name={t('app.name')} />}
      {!showName && <span className="visually-hidden">{t('app.name')}</span>}
    </span>
  );
}
