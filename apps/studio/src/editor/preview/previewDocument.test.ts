import { generateCss, registry, renderDocument, renderPage } from '@ssb/blocks';
import { defaultTokens } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import type { SiteData } from '../../api/pages';
import { bridgeScript } from './bridge';
import { previewDocument, renderPayload } from './previewDocument';

const site: SiteData = {
  settings: { name: 'Моят блог', language: 'bg' },
  tokens: defaultTokens,
  pages: [{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }],
};

describe('previewDocument', () => {
  const page = fixtures.blogHome;
  const preview = previewDocument(page, site);

  it('marks every block and runs the bridge', () => {
    expect(preview).toContain('data-block-id="hero-title"');
    expect(preview).toContain(bridgeScript());
  });

  it('is exactly what gets published, apart from the editor markers and the bridge', () => {
    const published = renderDocument(page, {
      registry,
      tokens: site.tokens,
      settings: site.settings,
    });
    const cleaned = preview
      .replace(`\n${bridgeScript()}`, '')
      .replace(/ data-block-(id|type)="[^"]*"/g, '');
    expect(cleaned).toBe(published);
  });
});

describe('renderPayload', () => {
  it('gives the new body and CSS after a change', () => {
    const payload = renderPayload(fixtures.portfolio, site);
    expect(payload.html).toBe(renderPage(fixtures.portfolio, { registry, mode: 'editor' }));
    expect(payload.css).toBe(generateCss(fixtures.portfolio, { tokens: site.tokens, registry }));
  });
});
