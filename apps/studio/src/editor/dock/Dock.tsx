import { announce } from '@ssb/a11y';
import {
  ArrowLeftRight,
  ChevronDown,
  LayoutTemplate,
  Palette,
  PanelLeft,
  PanelRight,
  PenLine,
  SlidersHorizontal,
} from 'lucide-react';
import { createContext, type ReactNode, useContext, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { EditorMode } from '../editorMode';
import { type DockSection, dockSections, type DockSide, useDock } from './dockStore';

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
            <Icon className="icon" aria-hidden="true" />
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
          <ArrowLeftRight className="icon" aria-hidden="true" />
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
 * all of them to one side, which this browser remembers.
 */
export function Dock({
  mode,
  onMode,
  blocks,
  settings,
  children,
}: {
  mode: EditorMode;
  onMode(mode: EditorMode): void;
  /** The blocks section's content, given the id of its title. */
  blocks(titleId: string): ReactNode;
  /** The settings section's content, given the id of its title. */
  settings(titleId: string): ReactNode;
  /** The site, as the way of working shows it. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const sides = useDock((state) => state.sides);
  const moveAll = useDock((state) => state.moveAll);
  const [sketchSlot, setSketchSlot] = useState<HTMLElement | null>(null);
  const [paintSlot, setPaintSlot] = useState<HTMLElement | null>(null);
  const slots = useMemo(() => ({ sketch: sketchSlot, paint: paintSlot }), [sketchSlot, paintSlot]);

  const column = (side: DockSide) => {
    const here = dockSections.filter((section) => sides[section] === side);
    if (here.length === 0) return null;
    const other: DockSide = side === 'left' ? 'right' : 'left';
    const Arrow = other === 'left' ? PanelLeft : PanelRight;
    return (
      <div className={`dock dock--${side}`}>
        {here.map((section) => (
          <Section
            key={section}
            section={section}
            mode={mode}
            onMode={onMode}
            slotRef={
              section === 'sketch' ? setSketchSlot : section === 'paint' ? setPaintSlot : undefined
            }
          >
            {section === 'blocks' ? blocks : section === 'settings' ? settings : undefined}
          </Section>
        ))}
        <button
          type="button"
          className="button button--small button--ghost dock__all"
          onClick={() => {
            moveAll(other);
            announce(t(`editor.dock.movedAll.${other}`));
          }}
        >
          <Arrow className="icon" aria-hidden="true" />
          {t(`editor.dock.moveAll.${other}`)}
        </button>
      </div>
    );
  };

  const left = column('left');
  const right = column('right');
  return (
    <SlotContext.Provider value={slots}>
      <div
        className="editor__workspace editor__workspace--dock"
        data-left={left !== null}
        data-right={right !== null}
      >
        {left}
        <div className="dock-center">{children}</div>
        {right}
      </div>
    </SlotContext.Provider>
  );
}
