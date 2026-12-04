import { announce } from '@ssb/a11y';
import {
  ArrowLeftRight,
  Hand,
  LayoutTemplate,
  Palette,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  SlidersHorizontal,
} from 'lucide-react';
import {
  type CSSProperties,
  createContext,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import type { EditorMode } from '../editorMode';
import {
  cornerSide,
  type DockSection,
  dockSections,
  type DockSide,
  maxWidth,
  minSite,
  modeOf,
  minWidth,
  shownSection,
  shownWidths,
  startWidth,
  useDock,
} from './dockStore';
import { DrawnIcon } from '../../art/DrawnIcon';

const icons = {
  blocks: LayoutTemplate,
  sketch: PenLine,
  paint: Palette,
  live: Hand,
  settings: SlidersHorizontal,
} as const;

/** The sections that hold tools of a way of working (they live in its own state). */
type SlotSection = 'sketch' | 'paint' | 'live';
/** The places the sketch and the painting put their tools in. */
type Slots = Partial<Record<SlotSection, HTMLElement | null>>;
const SlotContext = createContext<Slots>({});

/** Where a way of working puts its tools: the body of its section beside the site. */
export function useDockSlot(section: SlotSection): HTMLElement | null {
  return useContext(SlotContext)[section] ?? null;
}

/** How wide a column folded to its buttons is. */
const buttonsWidth = '6.5rem';

/**
 * The edge between the site and a column of sections, which sets how wide the column is. The
 * pointer drags its grip (mouse, finger, pen; a double click brings it back to half the screen);
 * keyboards and screen readers use the slider in it, a native range whose arrow keys, Home and
 * End move the edge, and whose Enter folds the column.
 */
function Splitter({
  side,
  width,
  workspace,
}: {
  side: DockSide;
  width: number;
  workspace: { current: HTMLElement | null };
}) {
  const { t } = useTranslation();
  const setWidth = useDock((state) => state.setWidth);
  const setCollapsed = useDock((state) => state.setCollapsed);
  const dragging = useRef(false);
  const shown = Math.round(width);

  const widthAt = (clientX: number) => {
    const box = workspace.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return width;
    const fromEdge = side === 'right' ? box.right - clientX : clientX - box.left;
    return Math.min(100 - minSite, (fromEdge / box.width) * 100);
  };

  return (
    <div className={`dock-splitter dock-splitter--${side}`} title={t('editor.dock.widthHelp')}>
      {/* The grip, for the pointer only: the slider below is the same for the keyboard. */}
      <div
        className="dock-splitter__grip"
        aria-hidden="true"
        onDoubleClick={() => {
          setWidth(side, startWidth);
          announce(t('editor.dock.widthNow', { percent: startWidth }));
        }}
        onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
          if (event.button > 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragging.current = true;
        }}
        onPointerMove={(event) => {
          if (dragging.current) setWidth(side, widthAt(event.clientX));
        }}
        onPointerUp={(event) => {
          if (!dragging.current) return;
          dragging.current = false;
          const next = Math.round(widthAt(event.clientX));
          setWidth(side, next);
          announce(
            t('editor.dock.widthNow', { percent: Math.max(minWidth, Math.min(maxWidth, next)) }),
          );
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      />
      <input
        type="range"
        className="dock-splitter__slider"
        min={minWidth}
        max={maxWidth}
        step={1}
        value={shown}
        aria-label={t(`editor.dock.width.${side}`)}
        aria-valuetext={t('editor.dock.widthNow', { percent: shown })}
        // On the left the column grows to the right, like the slider; on the right it grows to
        // the left, so the slider runs the other way there.
        dir={side === 'right' ? 'rtl' : 'ltr'}
        onChange={(event) => setWidth(side, Number(event.target.value))}
        onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          setCollapsed(side, true);
          announce(t('editor.dock.collapsed'));
        }}
      />
    </div>
  );
}

/**
 * A section beside the site: a complementary landmark named by its title, shown while it is the
 * open one of its column, with the button that moves it to the other side.
 */
function Section({
  section,
  open,
  ids,
  slotRef,
  onMove,
  children,
}: {
  section: DockSection;
  open: boolean;
  ids: { panel: string; title: string };
  slotRef?: ((element: HTMLElement | null) => void) | undefined;
  onMove?: ((side: DockSide) => void) | undefined;
  /** The content, given the id of the section's title (for the tabs inside it). */
  children?: ((titleId: string) => ReactNode) | undefined;
}) {
  const { t } = useTranslation();
  const side = useDock((state) => state.sides[section]);
  const move = useDock((state) => state.move);
  const Icon = icons[section];
  const name = t(`editor.dock.sections.${section}`);
  const other = side === 'left' ? 'right' : 'left';

  return (
    <aside
      id={ids.panel}
      className="dock-section"
      data-section={section}
      aria-labelledby={ids.title}
      hidden={!open}
    >
      <div className="dock-section__head">
        <h2 id={ids.title} className="dock-section__title">
          <DrawnIcon name={`mode-${section}`} icon={Icon} />
          {name}
        </h2>
        <button
          type="button"
          className="dock-section__move"
          aria-label={t(`editor.dock.move.${other}`, { name })}
          title={t(`editor.dock.move.${other}`, { name })}
          onClick={() => {
            move(section);
            onMove?.(other);
            announce(t(`editor.dock.moved.${other}`, { name }));
          }}
        >
          <DrawnIcon name="dock-move" icon={ArrowLeftRight} />
        </button>
      </div>
      <div ref={slotRef} className="dock-section__body">
        {open && children?.(ids.title)}
      </div>
    </aside>
  );
}

/**
 * The site in the middle and its sections beside it – "Рисунка", "Скица", "Блокове" and
 * "Настройки". A column of big buttons, one under the other, opens them one at a time beside it
 * (each button says whether its section is open); opening one of the first three is working on
 * the site that way, and the site in the middle follows. Every section can be moved to the other
 * side – to see two at once – and all of them to one side, which this browser remembers; a column
 * folds to its buttons. The corner (the assistant's button) sits at the bottom of the buttons of
 * the right column, or of the left one when every section is there; the cover (the assistant's
 * chat) takes the place of that column's sections while `covered`, and unfolds it for that time.
 */
export function Dock({
  mode,
  onMode,
  blocks,
  settings,
  corner,
  cover,
  covered = false,
  children,
}: {
  mode: EditorMode;
  onMode(mode: EditorMode): void;
  /** The blocks section's content, given the id of its title. */
  blocks(titleId: string): ReactNode;
  /** The settings section's content, given the id of its title. */
  settings(titleId: string): ReactNode;
  /** Shown in the bottom corner of a column, folded or not. */
  corner?: ReactNode;
  /** Shown in place of the sections of the corner's column while `covered`. */
  cover?: ReactNode;
  covered?: boolean;
  /** The site, as the way of working shows it. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const sides = useDock((state) => state.sides);
  const open = useDock((state) => state.open);
  const moveAll = useDock((state) => state.moveAll);
  const show = useDock((state) => state.show);
  const follow = useDock((state) => state.follow);
  const widths = useDock((state) => state.widths);
  const collapsed = useDock((state) => state.collapsed);
  const setCollapsed = useDock((state) => state.setCollapsed);
  const [compact, setCompact] = useState(
    () =>
      typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 68rem)').matches,
  );
  const [compactChoice, setCompactChoice] = useState<{ mode: EditorMode; side: DockSide } | null>(
    null,
  );
  // On a narrow screen one column shows at a time: the one chosen last, while it still has a
  // section (moving them all to the other side from the settings leaves it empty).
  const compactPanel =
    compactChoice?.mode === mode && Object.values(sides).includes(compactChoice.side)
      ? compactChoice.side
      : sides[mode];
  const workspace = useRef<HTMLDivElement>(null);
  const base = useId();
  const idsOf = (section: DockSection) => ({
    panel: `${base}-${section}`,
    title: `${base}-${section}-title`,
  });
  const present = {
    left: dockSections.some((section) => sides[section] === 'left'),
    right: dockSections.some((section) => sides[section] === 'right'),
  };
  const shown = shownWidths(widths, present);
  const [sketchSlot, setSketchSlot] = useState<HTMLElement | null>(null);
  const [paintSlot, setPaintSlot] = useState<HTMLElement | null>(null);
  const [liveSlot, setLiveSlot] = useState<HTMLElement | null>(null);
  const slots = useMemo(
    () => ({ sketch: sketchSlot, paint: paintSlot, live: liveSlot }),
    [sketchSlot, paintSlot, liveSlot],
  );

  // A new way of working, chosen from anywhere (a button in the settings, the address), opens its
  // section, so what the site shows and the section beside it go together; drawing the sections
  // again (the same way) leaves open the one people chose.
  useEffect(() => {
    follow(mode);
  }, [mode, follow]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 68rem)');
    const update = () => setCompact(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // A folded column shows its buttons alone, unless the cover opened it for a while.
  const folded = (side: DockSide) => collapsed[side] && !(covered && cornerSide(sides) === side);

  const column = (side: DockSide) => {
    const here = dockSections.filter((section) => sides[section] === side);
    if (here.length === 0) return null;
    const other: DockSide = side === 'left' ? 'right' : 'left';
    const Arrow = other === 'left' ? PanelLeft : PanelRight;
    const isCorner = cornerSide(sides) === side;
    const coveredHere = isCorner && covered;
    const isFolded = folded(side);
    const openHere = shownSection({ sides, open }, side);
    const Fold = isFolded
      ? side === 'right'
        ? PanelRightOpen
        : PanelLeftOpen
      : side === 'right'
        ? PanelRightClose
        : PanelLeftClose;
    const foldLabel = t(isFolded ? 'editor.dock.expand' : 'editor.dock.collapse');
    const moveAllLabel = t(`editor.dock.moveAll.${other}`);

    return (
      <section
        className={`dock dock--${side}`}
        data-collapsed={isFolded}
        aria-label={t(`editor.dock.column.${side}`)}
      >
        {!isFolded && <Splitter side={side} width={shown[side]} workspace={workspace} />}
        {/* The column of buttons: one per section, then folding, moving and the corner. */}
        <div className="dock-buttons">
          {/* Under the chat the sections wait, and so do their buttons. */}
          <div className="dock-buttons__sections" hidden={coveredHere}>
            {here.map((section) => {
              const Icon = icons[section];
              const name = t(`editor.dock.sections.${section}`);
              const isOpen =
                section === openHere && !isFolded && (!compact || compactPanel === side);
              return (
                <button
                  key={section}
                  type="button"
                  className="dock-button"
                  data-section={section}
                  data-active={mode === section}
                  aria-expanded={isOpen}
                  aria-controls={idsOf(section).panel}
                  onClick={() => {
                    const target = modeOf(section);
                    if (target && mode !== target) {
                      onMode(target);
                      announce(t(`editor.mode.announce.${target}`));
                      // The new way of working must not open its own section over this one.
                      follow(target);
                    }
                    show(section);
                    setCompactChoice({ mode: target ?? mode, side });
                    if (collapsed[side]) setCollapsed(side, false);
                  }}
                >
                  <DrawnIcon name={`mode-${section}`} icon={Icon} size="large" />
                  <span className="dock-button__name">{name}</span>
                </button>
              );
            })}
          </div>
          <div className="dock-buttons__end">
            <button
              type="button"
              className="dock-buttons__small"
              aria-label={foldLabel}
              title={foldLabel}
              onClick={() => {
                setCollapsed(side, !isFolded);
                announce(t(isFolded ? 'editor.dock.expanded' : 'editor.dock.collapsed'));
              }}
            >
              <DrawnIcon name={isFolded ? 'dock-expand' : 'dock-collapse'} icon={Fold} />
            </button>
            <button
              type="button"
              className="dock-buttons__small"
              aria-label={moveAllLabel}
              title={moveAllLabel}
              onClick={() => {
                moveAll(other);
                setCompactChoice({ mode, side: other });
                announce(t(`editor.dock.movedAll.${other}`));
              }}
            >
              <DrawnIcon name={`dock-all-${other}`} icon={Arrow} />
            </button>
            {isCorner && corner && <div className="dock__corner">{corner}</div>}
          </div>
        </div>
        {isCorner && cover && (
          <div className="dock__cover" hidden={!coveredHere}>
            {cover}
          </div>
        )}
        {/* Folded, the sections stay in the page (hidden), so the camera and what is typed in
            them go on. */}
        <div
          className="dock__sections"
          hidden={isFolded || coveredHere || (compact && compactPanel !== side)}
        >
          {here.map((section) => (
            <Section
              key={section}
              section={section}
              open={section === openHere && (!compact || compactPanel === side)}
              ids={idsOf(section)}
              slotRef={
                section === 'sketch'
                  ? setSketchSlot
                  : section === 'paint'
                    ? setPaintSlot
                    : section === 'live'
                      ? setLiveSlot
                      : undefined
              }
              onMove={(nextSide) => setCompactChoice({ mode, side: nextSide })}
            >
              {section === 'blocks' ? blocks : section === 'settings' ? settings : undefined}
            </Section>
          ))}
        </div>
      </section>
    );
  };

  const left = column('left');
  const right = column('right');
  return (
    <SlotContext.Provider value={slots}>
      <div
        ref={workspace}
        className="editor__workspace editor__workspace--dock"
        data-left={left !== null}
        data-right={right !== null}
        style={
          {
            '--dock-columns': [
              left ? (folded('left') ? buttonsWidth : `${shown.left}%`) : null,
              'minmax(0, 1fr)',
              right ? (folded('right') ? buttonsWidth : `${shown.right}%`) : null,
            ]
              .filter(Boolean)
              .join(' '),
          } as CSSProperties
        }
      >
        {left}
        <div className="dock-center">{children}</div>
        {right}
      </div>
    </SlotContext.Provider>
  );
}
