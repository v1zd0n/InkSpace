import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

/**
 * The panel slot of the Management tab (A17). Every panel – the built-in ones and those of
 * feature modules (B9) – registers here with its address, its name and its component; the tab's
 * menu and routes are made from this list, so a module adds its panel without touching the tab.
 */
export interface ManagePanel {
  /** Unique id; also the last part of the address (`/p/:id/manage/<id>`), except the overview. */
  id: string;
  /** Name in the menu, already in the studio's language (a function, so it follows changes). */
  title: () => string;
  icon: LucideIcon;
  Component: ComponentType;
  /** Place in the menu: smaller comes first. */
  order: number;
  /** For a feature module's panel: shown only while that module is on. */
  moduleId?: string;
}

const panels = new Map<string, ManagePanel>();

/** Adds a panel; a second panel with the same id replaces the first (e.g. after a hot reload). */
export function registerManagePanel(panel: ManagePanel): void {
  panels.set(panel.id, panel);
}

/** Every registered panel, in menu order. */
export function managePanels(): ManagePanel[] {
  return [...panels.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** The panels to show: built-in ones, and module panels whose module is on. */
export function visiblePanels(enabledModules: ReadonlySet<string>): ManagePanel[] {
  return managePanels().filter((panel) => !panel.moduleId || enabledModules.has(panel.moduleId));
}

/** For tests: forget the registered panels. */
export function clearManagePanels(): void {
  panels.clear();
}
