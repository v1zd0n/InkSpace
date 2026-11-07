import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { commandIds } from '@ssb/voice';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type ReactNode, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DrawnIcon } from '../../art/DrawnIcon';
import { GestureItem, gestureIds } from '../../sketch/GestureHelp';
import { legendEntries } from '../../sketch/legend';
import { sketchTools } from '../../sketch/SketchBoard';
import { LegendItem, legendKey } from '../../sketch/SketchLegend';
import { sketchToolIcons } from '../../sketch/SketchToolbar';
import {
  chapterStart,
  notebookChapters,
  type NotebookPage,
  notebookPages,
  turnByKey,
} from './notebookPages';

/** The keys of the editor, in the order they are explained. */
const keyIds = [
  'describe',
  'voice',
  'review',
  'undo',
  'redo',
  'escape',
  'layers',
  'layersEdit',
  'paintCursor',
  'paintPen',
  'paintCopy',
  'sketchShape',
  'notebook',
] as const;

/** How many lines of a long chapter one page holds. */
const perPage = { drawing: 6, voice: 9, keys: 7 };

/** Where the arrow keys belong to the control (a choice, a field, a list of tabs), not to the pages. */
const arrowControls = 'input, textarea, select, [role="tablist"], [role="tree"]';

/**
 * "Опиши страницата" as a notebook: the page in words on the first page, then everything about
 * how the editor is used – the drawn signs and the blocks they become, the sketch tools, the pen's
 * gestures, the voice commands and the keys. Its pages turn with "Предишна" / "Следваща", Page Up
 * / Page Down, the arrows (where no control needs them) and Ctrl+Home / Ctrl+End, and its chapters
 * open from the tabs at the side; each turn says the page and its title. The focus stays where it
 * was, so turning on and on is one key – unless it was on the page that turned away: then it goes
 * to the title of the new page.
 */
export function Notebook({ description }: { description: ReactNode }) {
  const { t, i18n } = useTranslation();
  const legend = useMemo(() => legendEntries(registry), []);
  const pages = useMemo(
    () =>
      notebookPages(
        {
          page: 1,
          drawing: legend.length,
          tools: sketchTools.length,
          gestures: gestureIds.length,
          voice: commandIds.length,
          keys: keyIds.length,
        },
        perPage,
      ),
    [legend.length],
  );
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState<'forward' | 'back' | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  /** The focus was on the page that turned away: it goes to the title of the new one. */
  const focusTitle = useRef(false);
  const headingId = useId();
  const page = pages[index]!;

  const title = ({ chapter, part, parts }: NotebookPage) => {
    const name = t(`editor.notebook.chapters.${chapter}`);
    return parts > 1 ? t('editor.notebook.part', { name, part, parts }) : name;
  };

  const go = (next: number) => {
    if (next === index || next < 0 || next >= pages.length) return;
    const shown = rootRef.current?.querySelector('.notebook__page');
    focusTitle.current = !!shown?.contains(document.activeElement);
    setTurn(next > index ? 'forward' : 'back');
    setIndex(next);
    announce(
      t('editor.notebook.turned', {
        page: next + 1,
        pages: pages.length,
        title: title(pages[next]!),
      }),
    );
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.defaultPrevented) return;
    const target = event.target instanceof Element ? event.target : null;
    const arrows = !target?.closest(arrowControls);
    const next = turnByKey(event.key, event, index, pages.length, arrows);
    if (next === null) return;
    event.preventDefault();
    go(next);
  });

  useEffect(() => {
    if (!focusTitle.current) return;
    focusTitle.current = false;
    titleRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    root.addEventListener('keydown', listener);
    return () => root.removeEventListener('keydown', listener);
  }, []);

  const { from, to } = page;
  const content: Record<NotebookPage['chapter'], () => ReactNode> = {
    page: () => description,
    drawing: () => (
      <>
        {page.part === 1 && <p className="notebook__intro">{t('sketch.legend.intro')}</p>}
        <ul className="sketch-legend__list notebook__list">
          {legend.slice(from, to).map((entry) => (
            <LegendItem key={legendKey(entry)} entry={entry} />
          ))}
        </ul>
      </>
    ),
    tools: () => (
      <>
        <p className="notebook__intro">{t('editor.notebook.toolsIntro')}</p>
        <ul className="notebook__list notebook__tools">
          {sketchTools.map((tool) => (
            <li key={tool}>
              <DrawnIcon name={`sketch-${tool}`} icon={sketchToolIcons[tool]} size="large" />
              <span className="notebook__words">
                <span className="notebook__name">{t(`sketch.tools.${tool}`)}</span>
                <span>{t(`sketch.tools.hints.${tool}`)}</span>
              </span>
            </li>
          ))}
        </ul>
      </>
    ),
    gestures: () => (
      <>
        <p className="notebook__intro">{t('sketch.gestures.intro')}</p>
        <ul className="sketch-legend__list notebook__list notebook__gestures">
          {gestureIds.map((gesture) => (
            <GestureItem key={gesture} gesture={gesture} />
          ))}
        </ul>
      </>
    ),
    voice: () => (
      <>
        {page.part === 1 && <p className="notebook__intro">{t('editor.voice.shortcut')}</p>}
        <table className="notebook__table">
          <caption className="visually-hidden">{t('editor.voice.commandsCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('editor.voice.say')}</th>
              <th scope="col">{t('editor.voice.does')}</th>
            </tr>
          </thead>
          <tbody>
            {commandIds.slice(from, to).map((id) => (
              <tr key={id}>
                <th scope="row">„{t(`editor.voice.commands.${id}.say`)}“</th>
                <td>{t(`editor.voice.commands.${id}.does`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    ),
    keys: () => (
      <table className="notebook__table">
        <caption className="visually-hidden">{t('editor.notebook.keysCaption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('editor.notebook.keysPress')}</th>
            <th scope="col">{t('editor.notebook.keysDo')}</th>
          </tr>
        </thead>
        <tbody>
          {keyIds.slice(from, to).map((id) => (
            <tr key={id}>
              <th scope="row">
                <kbd className="notebook__keys">{t(`editor.notebook.keys.${id}.keys`)}</kbd>
              </th>
              <td>{t(`editor.notebook.keys.${id}.does`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ),
  };

  const count = (value: number) => new Intl.NumberFormat(i18n.language).format(value);

  return (
    <div ref={rootRef} className="notebook" data-chapter={page.chapter}>
      <div className="notebook__book">
        <section
          key={index}
          className="notebook__page"
          data-turn={turn ?? undefined}
          aria-labelledby={headingId}
        >
          <h3 id={headingId} ref={titleRef} className="notebook__title" tabIndex={-1}>
            {title(page)}
          </h3>
          {content[page.chapter]()}
        </section>
        <div className="notebook__turn">
          <button
            type="button"
            className="button notebook__flip"
            aria-disabled={index === 0}
            aria-keyshortcuts="PageUp"
            onClick={() => go(index - 1)}
          >
            <ChevronLeft className="icon" aria-hidden="true" />
            {t('editor.notebook.previous')}
          </button>
          <p className="notebook__count">
            {t('editor.notebook.count', { page: count(index + 1), pages: count(pages.length) })}
          </p>
          <button
            type="button"
            className="button notebook__flip"
            aria-disabled={index === pages.length - 1}
            aria-keyshortcuts="PageDown"
            onClick={() => go(index + 1)}
          >
            {t('editor.notebook.next')}
            <ChevronRight className="icon" aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav className="notebook__tabs" aria-label={t('editor.notebook.contents')}>
        <ul>
          {notebookChapters.map((chapter) => (
            <li key={chapter}>
              <button
                type="button"
                className="notebook__tab"
                data-chapter={chapter}
                aria-current={page.chapter === chapter ? 'true' : undefined}
                onClick={() => go(chapterStart(pages, chapter))}
              >
                {t(`editor.notebook.chapters.${chapter}`)}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
