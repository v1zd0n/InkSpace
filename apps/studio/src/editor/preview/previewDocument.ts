import { generateCss, registry, renderDocument, renderPage } from '@ssb/blocks';
import type { Page } from '@ssb/schema';

import type { SiteData } from '../../api/pages';
import { bridgeScript } from './bridge';

/**
 * The first document of the preview iframe: exactly what the published site gets (the same
 * renderDocument), plus data-block-id attributes and the bridge script.
 */
export function previewDocument(page: Page, site: SiteData): string {
  return renderDocument(page, {
    registry,
    tokens: site.tokens,
    settings: site.settings,
    mode: 'editor',
    bodyEnd: bridgeScript(),
  });
}

/** What the preview needs after every change: the new body and the new CSS. */
export function renderPayload(page: Page, site: SiteData): { html: string; css: string } {
  return {
    html: renderPage(page, { registry, mode: 'editor', language: site.settings.language }),
    css: generateCss(page, { tokens: site.tokens, registry }),
  };
}
