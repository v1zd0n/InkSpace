import { WandSparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DrawnIcon } from '../art/DrawnIcon';

/** The marks of each gesture, drawn small (only for the eyes: the words say the same). */
const symbols = {
  loop: 'M48 10c22 0 38 9 38 22s-16 22-38 22S10 45 10 32 26 9 52 12',
  scribble: 'M12 44 24 18 34 46 46 16 56 46 68 18 78 46 86 22',
  line: 'M14 46 70 18m0 0-14 0m14 0-4 13',
  underline: 'M18 22h60M14 46h68',
  check: 'M22 34 40 50 74 14',
} as const;

/** The gestures, in the order they are explained. */
export const gestureIds = Object.keys(symbols) as (keyof typeof symbols)[];
export type GestureId = (typeof gestureIds)[number];

/** One gesture: its mark, drawn small, and what it does in words (with the keyboard's way). */
export function GestureItem({ gesture }: { gesture: GestureId }) {
  const { t } = useTranslation();
  return (
    <li>
      <svg
        className="sketch-legend__symbol"
        viewBox="0 0 96 64"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d={symbols[gesture]}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{t(`sketch.gestures.${gesture}`)}</span>
    </li>
  );
}

/**
 * "Жестове с молива": what each stroke of the gesture tool does, and the keyboard's way to do
 * the same. A native <details>, like "Как се рисува".
 */
export function GestureHelp() {
  const { t } = useTranslation();
  return (
    <details className="sketch-legend">
      <summary className="sketch-legend__summary">
        <DrawnIcon name="sketch-gesture" icon={WandSparkles} />
        {t('sketch.gestures.help')}
      </summary>
      <p className="sketch-legend__intro">{t('sketch.gestures.intro')}</p>
      <ul className="sketch-legend__list">
        {gestureIds.map((gesture) => (
          <GestureItem key={gesture} gesture={gesture} />
        ))}
      </ul>
    </details>
  );
}
