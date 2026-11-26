import { Blocks, Inbox } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';

import { registerBuiltInPanels } from './builtInPanels';
import {
  clearManagePanels,
  type ManagePanel,
  managePanels,
  registerManagePanel,
  visiblePanels,
} from './panels';

const Empty = () => null;
const panel = (id: string, order: number, moduleId?: string): ManagePanel => ({
  id,
  title: () => id,
  icon: Inbox,
  Component: Empty,
  order,
  moduleId,
});

describe('the panel slot', () => {
  afterEach(() => {
    clearManagePanels();
    registerBuiltInPanels();
  });

  it('lists the panels by their place in the menu', () => {
    clearManagePanels();
    registerManagePanel(panel('b', 20));
    registerManagePanel(panel('a', 10));
    registerManagePanel(panel('c', 10));
    expect(managePanels().map((item) => item.id)).toEqual(['a', 'c', 'b']);
  });

  it('replaces a panel registered again with the same id', () => {
    clearManagePanels();
    registerManagePanel(panel('forms', 10));
    registerManagePanel({ ...panel('forms', 5), icon: Blocks });
    expect(managePanels()).toHaveLength(1);
    expect(managePanels()[0]!.icon).toBe(Blocks);
  });

  it('shows a module panel only while its module is on', () => {
    clearManagePanels();
    registerManagePanel(panel('overview', 0));
    registerManagePanel(panel('events', 75, 'events'));
    expect(visiblePanels(new Set()).map((item) => item.id)).toEqual(['overview']);
    expect(visiblePanels(new Set(['events'])).map((item) => item.id)).toEqual([
      'overview',
      'events',
    ]);
  });

  it('has the built-in panels with names in Bulgarian', () => {
    clearManagePanels();
    registerBuiltInPanels();
    expect(managePanels().map((item) => item.title())).toEqual([
      'Преглед',
      'Форми',
      'Публикуване',
      'Търсачки и споделяне',
      'Домейн',
      'Посетители',
      'Екип',
      'Магазин',
      'Модули',
      'Разширени',
    ]);
  });
});
