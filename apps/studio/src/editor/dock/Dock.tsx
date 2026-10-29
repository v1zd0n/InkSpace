import { announce } from '@ssb/a11y';
import {
  ArrowLeftRight,
  ChevronDown,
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
  minWidth,
  shownWidths,
  startWidth,
  useDock,
} from './dockStore';
import { DrawnIcon } from '../../art/DrawnIcon';

const icons = {
  blocks: LayoutTemplate,
  sketch: PenLine,
  paint: Palette,
  settings: SlidersHorizontal,
} as const;

/** The places the sketch and the painting put their tools in (they live in their own state). */
type Slots = Partial<Record<'sketch' | 'paint', HTMLElement | null>>;
const SlotContext = createContext<Slots>({});

/** Where a way of working puts its tools: the body of its section beside the site. */
export function useDockSlot(section: 'sketch' | 'paint'): HTMLElement | null {
  return useContext(SlotContext)[section] ?? null;
}

const isTool = (section: DockSection): section is EditorMode => section !== 'settings';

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

function Section({
  section,
  mode,
  onMode,
  slotRef,
  children,
}: {
  section: DockSection;
  mode: EditorMode;
  onMode(mode: EditorMode): void;
  slotRef?: ((element: HTMLElement | null) => void) | undefined;
  /** The content, given the id of the section's title (for the tabs inside it). */
  children?: ((titleId: string) => ReactNode) | undefined;
}) {
  const { t } = useTranslation();
  const side = useDock((state) => state.sides[section]);
  const folded = useDock((state) => state.folded[section]);
  const move = useDock((state) => state.move);
  const setFolded = useDock((state) => state.setFolded);
  const titleId = useId();
  const bodyId = useId();
  const Icon = icons[section];
  const name = t(`editor.dock.sections.${section}`);
  const active = isTool(section) ? mode === section : true;
  const open = active && !folded;
  const other = side === 'left' ? 'right' : 'left';

  return (
    <aside
      className="dock-section"
      data-section={section}
      data-active={isTool(section) && active}
      data-open={open}
      aria-labelledby={titleId}
    >
      <div className="dock-section__head">
        <h2 id={titleId} className="dock-section__title">
          <button
            type="button"
            className="dock-section__toggle"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => {
              if (isTool(section) && !active) {
                onMode(section);
                setFolded(section, false);
                announce(t(`editor.mode.announce.${section}`));
              } else {
                setFolded(section, open);
              }
            }}
          >
            <DrawnIcon name={`mode-${section}`} icon={Icon} size="large" />
            <span>{name}</span>
            <ChevronDown className="icon dock-section__chevron" aria-hidden="true" />
          </button>
        </h2>
        <button
          type="button"
          className="dock-section__move"
          aria-label={t(`editor.dock.move.${other}`, { name })}
          title={t(`editor.dock.move.${other}`, { name })}
          onClick={() => {
            move(section);
            announce(t(`editor.dock.moved.${other}`, { name }));
          }}
        >
          <DrawnIcon name="dock-move" icon={ArrowLeftRight} />
        </button>
      </div>
      <div id={bodyId} ref={slotRef} className="dock-section__body" hidden={!open}>
        {open && children?.(titleId)}
      </div>
    </aside>
  );
}

/**
 * The site in the middle and its sections beside it – "Блокове", "Скица", "Рисунка" and
 * "Настройки". Opening one of the first three is working on the site that way (the site in the
 * middle follows); every section can be folded to its title and moved to the other side, and
 * all of them to one side, which this browser remembers. The corner (the assistant's button) sits
 * at the bottom right of the right column, or of the left one when every section is there; the
 * cover (the assistant's chat) takes the place of that column's sections while `covered`, and
 * unfolds the column for that time.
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
  const moveAll = useDock((state) => state.moveAll);
  const widths = useDock((state) => state.widths);
  const collapsed = useDock((state) => state.collapsed);
  const setCollapsed = useDock((state) => state.setCollapsed);
  const setFolded = useDock((state) => state.setFolded);
  const workspace = useRef<HTMLDivElement>(null);
  const present = {
    left: dockSections.some((section) => sides[section] === 'left'),
    right: dockSections.some((section) => sides[section] === 'right'),
  };
  const shown = shownWidths(widths, present);
  const [sketchSlot, setSketchSlot] = useState<HTMLElement | null>(null);
  const [paintSlot, setPaintSlot] = useState<HTMLElement | null>(null);
  const slots = useMemo(() => ({ sketch: sketchSlot, paint: paintSlot }), [sketchSlot, paintSlot]);

  // A folded column shows its strip of icons, unless the cover opened it for a while.
  const railShown = (side: DockSide) => collapsed[side] && !(covered && cornerSide(sides) === side);

  const column = (side: DockSide) => {
    const here = dockSections.filter((section) => sides[section] === side);
    if (here.length === 0) return null;
    const other: DockSide = side === 'left' ? 'right' : 'left';
    const Arrow = other === 'left' ? PanelLeft : PanelRight;
    const isCorner = cornerSide(sides) === side;
    const coveredHere = isCorner && covered;
    const folded = railShown(side);
    const Close = side === 'right' ? PanelRightClose : PanelLeftClose;
    const Open = side === 'right' ? PanelRightOpen : PanelLeftOpen;
    const ownCorner = isCorner ? corner : null;
    // Folded, the column is a strip of its sections' icons; its sections stay (hidden), so the
    // camera and what is typed in them go on.
    const rail = folded && (
      <div className="dock-rail">
        <button
          type="button"
          className="dock-rail__button"
          aria-label={t('editor.dock.expand')}
          title={t('editor.dock.expand')}
          onClick={() => {
            setCollapsed(side, false);
            announce(t('editor.dock.expanded'));
          }}
        >
          <DrawnIcon name="dock-expand" icon={Open} size="large" />
        </button>
        {here.map((section) => {
          const Icon = icons[section];
          const name = t(`editor.dock.sections.${section}`);
          return (
            <button
              key={section}
              type="button"
              className="dock-rail__button"
              data-active={isTool(section) && mode === section}
              aria-label={name}
              title={name}
              onClick={() => {
                if (isTool(section) && mode !== section) {
                  onMode(section);
                  announce(t(`editor.mode.announce.${section}`));
                }
                setFolded(section, false);
                setCollapsed(side, false);
              }}
            >
              <DrawnIcon name={`mode-${section}`} icon={Icon} size="large" />
            </button>
          );
        })}
        {ownCorner && <div className="dock-rail__corner">{ownCorner}</div>}
      </div>
    );
    return (
      <section
        className={`dock dock--${side}`}
        data-collapsed={folded}
        aria-label={t(`editor.dock.column.${side}`)}
      >
        {rail}
        {!folded && <Splitter side={side} width={shown[side]} workspace={workspace} />}
        {isCorner && cover && (
          <div className="dock__cover" hidden={!coveredHere}>
            {cover}
          </div>
        )}
        <div className="dock__sections" hidden={folded || coveredHere}>
          <button
            type="button"
            className="button button--small button--ghost dock__collapse"
            onClick={() => {
              setCollapsed(side, true);
              announce(t('editor.dock.collapsed'));
            }}
          >
            <DrawnIcon name="dock-collapse" icon={Close} />
            {t('editor.dock.collapse')}
          </button>
          {here.map((section) => (
            <Section
              key={section}
              section={section}
              mode={mode}
              onMode={onMode}
              slotRef={
                section === 'sketch'
                  ? setSketchSlot
                  : section === 'paint'
                    ? setPaintSlot
                    : undefined
              }
            >
              {section === 'blocks' ? blocks : section === 'settings' ? settings : undefined}
            </Section>
          ))}
          <div className="dock__foot">
            <button
              type="button"
              className="button button--small button--ghost dock__all"
              onClick={() => {
                moveAll(other);
                announce(t(`editor.dock.movedAll.${other}`));
              }}
            >
              <DrawnIcon name={`dock-all-${other}`} icon={Arrow} />
              {t(`editor.dock.moveAll.${other}`)}
            </button>
            {ownCorner && !folded && <div className="dock__corner">{ownCorner}</div>}
          </div>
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
              left ? (railShown('left') ? '3.5rem' : `${shown.left}%`) : null,
              'minmax(0, 1fr)',
              right ? (railShown('right') ? '3.5rem' : `${shown.right}%`) : null,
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
