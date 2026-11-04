import { createPage, defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { roomCopy } from './roomCopy';

const page = createPage({ id: 'home', title: 'Начало' });
const site = { settings: { name: 'Моят блог', language: 'bg' }, tokens: defaultTokens, pages: [] };

describe('roomCopy', () => {
  it("gives the owner's page and site when they are a page and a site", () => {
    expect(roomCopy({ page, site })).toEqual({ page, site });
    expect(roomCopy({ page, site: { ...site, pages: 'many' } })?.site.pages).toEqual([]);
  });

  it('gives nothing for a room without them, or with something else', () => {
    expect(roomCopy({ page: null, site: null })).toBeNull();
    expect(roomCopy({ page, site: null })).toBeNull();
    expect(roomCopy({ page: { root: 'x' }, site })).toBeNull();
    expect(roomCopy({ page, site: { ...site, settings: { name: '' } } })).toBeNull();
  });
});
