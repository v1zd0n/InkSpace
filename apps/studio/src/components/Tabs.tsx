import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react';

export interface Tab {
  id: string;
  label: string;
  content: ReactNode;
}

interface TabsProps {
  /** id of the visible or hidden heading that names the tab list. */
  labelledBy: string;
  tabs: readonly [Tab, ...Tab[]];
  /** The open tab, when something outside also opens tabs (e.g. a voice command). */
  activeId?: string;
  onActiveChange?(id: string): void;
}

/**
 * Tabs following the WAI-ARIA tabs pattern: Tab moves into the tab list and out to the panel,
 * Left/Right arrows move between tabs (wrapping around), Home/End jump to the first/last tab.
 * Moving to a tab also shows its panel.
 */
export function Tabs({ labelledBy, tabs, activeId: controlledId, onActiveChange }: TabsProps) {
  const baseId = useId();
  const [ownId, setOwnId] = useState(tabs[0].id);
  const activeId = controlledId ?? ownId;
  const setActiveId = (id: string) => {
    setOwnId(id);
    onActiveChange?.(id);
  };
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  function activate(index: number) {
    const tab = tabs[(index + tabs.length) % tabs.length];
    if (!tab) return;
    setActiveId(tab.id);
    tabRefs.current.get(tab.id)?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const targets: Partial<Record<string, number>> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: tabs.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    activate(target);
  }

  return (
    <div className="tabs">
      <div role="tablist" aria-labelledby={labelledBy} className="tabs__list">
        {tabs.map((tab, index) => {
          const selected = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                if (element) tabRefs.current.set(tab.id, element);
                else tabRefs.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className="tabs__tab"
              onClick={() => setActiveId(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== activeId}
          className="tabs__panel"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
