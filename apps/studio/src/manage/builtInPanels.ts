import {
  Blocks,
  ChartColumn,
  Globe,
  Inbox,
  LayoutDashboard,
  Rocket,
  Search,
  SlidersHorizontal,
  ShoppingBag,
  Users,
} from 'lucide-react';

import { i18n } from '../i18n';
import { AdvancedPanel } from './panels/AdvancedPanel';
import { DomainPanel } from './panels/DomainPanel';
import { FormsPanel } from './panels/FormsPanel';
import { ModulesPanel } from './panels/ModulesPanel';
import { OverviewPanel } from './panels/OverviewPanel';
import { PublishingPanel } from './panels/PublishingPanel';
import { SeoPanel } from './panels/SeoPanel';
import { TeamPanel } from './panels/TeamPanel';
import { VisitorsPanel } from './panels/VisitorsPanel';
import { ShopPanel } from './panels/ShopPanel';
import { registerManagePanel } from './panels';

/** The Management tab's own panels, registered in the same slot feature modules use. */
export function registerBuiltInPanels(): void {
  registerManagePanel({
    id: 'shop',
    title: () => i18n.t('shop.title'),
    icon: ShoppingBag,
    Component: ShopPanel,
    order: 68,
  });
  registerManagePanel({
    id: 'overview',
    title: () => i18n.t('manage.overview.title'),
    icon: LayoutDashboard,
    Component: OverviewPanel,
    order: 0,
  });
  registerManagePanel({
    id: 'forms',
    title: () => i18n.t('manage.forms.title'),
    icon: Inbox,
    Component: FormsPanel,
    order: 10,
  });
  registerManagePanel({
    id: 'publishing',
    title: () => i18n.t('manage.publishing.title'),
    icon: Rocket,
    Component: PublishingPanel,
    order: 20,
  });
  registerManagePanel({
    id: 'seo',
    title: () => i18n.t('manage.seo.title'),
    icon: Search,
    Component: SeoPanel,
    order: 30,
  });
  registerManagePanel({
    id: 'domain',
    title: () => i18n.t('manage.domain.title'),
    icon: Globe,
    Component: DomainPanel,
    order: 40,
  });
  registerManagePanel({
    id: 'visitors',
    title: () => i18n.t('manage.visitors.title'),
    icon: ChartColumn,
    Component: VisitorsPanel,
    order: 50,
  });
  registerManagePanel({
    id: 'team',
    title: () => i18n.t('manage.team.title'),
    icon: Users,
    Component: TeamPanel,
    order: 60,
  });
  registerManagePanel({
    id: 'modules',
    title: () => i18n.t('manage.modules.title'),
    icon: Blocks,
    Component: ModulesPanel,
    order: 70,
  });
  registerManagePanel({
    id: 'advanced',
    title: () => i18n.t('manage.advanced.title'),
    icon: SlidersHorizontal,
    Component: AdvancedPanel,
    order: 80,
  });
}
