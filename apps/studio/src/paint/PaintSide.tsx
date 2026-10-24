import { canvasPresets } from '@ssb/paint';
import { Download, FilePlus2, ImagePlus, ImageUp, Trash2 } from 'lucide-react';
import { type ChangeEvent, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { PaintingEntry } from './paintingStorage';

interface PaintSideProps {
  name: string;
  onName(name: string): void;
  width: number;
  height: number;
  onSize(width: number, height: number): void;
  background: string;
  onBackground(background: string): void;
  placedUrl: string | null;
  canPlace: boolean;
  onPlace(): void;
  onImport(file: File): void;
  onDownload(): void;
  paintings: readonly PaintingEntry[];
  currentId: string;
  onOpen(id: string): void;
  onNew(): void;
  onRemove(id: string): void;
}

/**
 * The way from the painting to the site: putting it on the page, its size and background, a
 * picture added to it, the file to download, and the project's other paintings.
 */
export function PaintSide(props: PaintSideProps) {
  const { t, i18n } = useTranslation();
  const nameId = useId();
  const sizeId = useId();
  const backgroundId = useId();
  const transparentId = useId();
  const listHeadingId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const transparent = props.background === 'transparent';
  const preset = canvasPresets.find(
    (item) => item.width === props.width && item.height === props.height,
  );

  const date = (time: number) =>
    new Intl.DateTimeFormat(i18n.language, {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }).format(time);

  return (
    <div className="paint-side">
      <section className="paint-side__group paint-side__site" aria-label={t('paint.side.site')}>
        <button
          type="button"
          className="button button--primary button--large"
          disabled={!props.canPlace}
          onClick={props.onPlace}
        >
          <ImageUp className="icon" aria-hidden="true" />
          {t(props.placedUrl ? 'paint.side.update' : 'paint.side.place')}
        </button>
        <p className="paint-side__help">
          {t(props.placedUrl ? 'paint.side.placedHelp' : 'paint.side.placeHelp')}
        </p>
      </section>

      <section className="paint-side__group" aria-label={t('paint.side.painting')}>
        <div className="field">
          <label htmlFor={nameId} className="field__label">
            {t('paint.side.name')}
          </label>
          <input
            id={nameId}
            className="field__input"
            value={props.name}
            maxLength={60}
            onChange={(event) => props.onName(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={sizeId} className="field__label">
            {t('paint.side.size')}
          </label>
          <select
            id={sizeId}
            className="field__input"
            value={preset?.id ?? 'own'}
            onChange={(event) => {
              const chosen = canvasPresets.find((item) => item.id === event.target.value);
              if (chosen) props.onSize(chosen.width, chosen.height);
            }}
          >
            {canvasPresets.map((item) => (
              <option key={item.id} value={item.id}>
                {t(`paint.presets.${item.id}`, { width: item.width, height: item.height })}
              </option>
            ))}
            {!preset && (
              <option value="own" disabled>
                {t('paint.presets.own', { width: props.width, height: props.height })}
              </option>
            )}
          </select>
        </div>
        <div className="field__switch">
          <input
            id={transparentId}
            type="checkbox"
            role="switch"
            className="field__switch-input"
            checked={transparent}
            onChange={(event) =>
              props.onBackground(event.target.checked ? 'transparent' : '#ffffff')
            }
          />
          <label htmlFor={transparentId} className="field__label">
            {t('paint.side.transparent')}
          </label>
        </div>
        {!transparent && (
          <div className="paint-colour__pick">
            <input
              id={backgroundId}
              type="color"
              className="paint-colour__input"
              value={props.background}
              onChange={(event) => props.onBackground(event.target.value)}
            />
            <label htmlFor={backgroundId} className="field__label">
              {t('paint.side.background')}{' '}
              <span className="paint-colour__code">{props.background}</span>
            </label>
          </div>
        )}
        <div className="button-group">
          <button
            type="button"
            className="button button--small"
            onClick={() => fileRef.current?.click()}
          >
            <ImagePlus className="icon" aria-hidden="true" />
            {t('paint.side.addPicture')}
          </button>
          <button type="button" className="button button--small" onClick={props.onDownload}>
            <Download className="icon" aria-hidden="true" />
            {t('paint.side.download')}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          hidden
          tabIndex={-1}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) props.onImport(file);
          }}
        />
      </section>

      <section className="paint-side__group" aria-labelledby={listHeadingId}>
        <h3 id={listHeadingId} className="paint-side__title">
          {t('paint.side.paintings')}
        </h3>
        <ul className="paint-list">
          {props.paintings.map((item) => (
            <li
              key={item.id}
              className="paint-list__item"
              aria-current={item.id === props.currentId || undefined}
            >
              <button
                type="button"
                className="paint-list__open"
                aria-pressed={item.id === props.currentId}
                onClick={() => props.onOpen(item.id)}
              >
                <span className="paint-list__name">{item.name || t('paint.side.untitled')}</span>
                <span className="paint-list__meta">
                  {t('paint.side.meta', {
                    width: item.width,
                    height: item.height,
                    date: date(item.updatedAt),
                  })}
                </span>
              </button>
              <button
                type="button"
                className="button button--small button--ghost button--icon"
                aria-label={t('paint.side.remove', { name: item.name || t('paint.side.untitled') })}
                onClick={() => props.onRemove(item.id)}
              >
                <Trash2 className="icon" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="button button--small" onClick={props.onNew}>
          <FilePlus2 className="icon" aria-hidden="true" />
          {t('paint.side.new')}
        </button>
      </section>
    </div>
  );
}
