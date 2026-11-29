import { afterEach, describe, expect, it } from 'vitest';

import { canonicalUrl, setCanonicalLink, setMetaTag } from './head';

const content = (selector: string) =>
  document.head.querySelector(selector)?.getAttribute('content') ?? null;

afterEach(() => {
  document.head.querySelectorAll('meta, link[rel="canonical"]').forEach((tag) => tag.remove());
});

describe('setMetaTag', () => {
  it('adds a missing tag and removes it again', () => {
    const restore = setMetaTag(document, 'name', 'robots', 'noindex');
    expect(content('meta[name="robots"]')).toBe('noindex');
    restore();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('changes an existing tag and gives it its old content back', () => {
    setMetaTag(document, 'property', 'og:title', 'Start');
    const restore = setMetaTag(document, 'property', 'og:title', 'Help');
    expect(content('meta[property="og:title"]')).toBe('Help');
    expect(document.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
    restore();
    expect(content('meta[property="og:title"]')).toBe('Start');
  });

  it('removes a tag for null and puts it back', () => {
    setMetaTag(document, 'property', 'og:url', 'https://inkspace.app/');
    const restore = setMetaTag(document, 'property', 'og:url', null);
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
    restore();
    expect(content('meta[property="og:url"]')).toBe('https://inkspace.app/');
  });
});

describe('setCanonicalLink', () => {
  it('adds, changes and restores the canonical address', () => {
    const href = () => document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');
    const first = setCanonicalLink(document, 'https://inkspace.app/help');
    const second = setCanonicalLink(document, 'https://inkspace.app/help/start');
    expect(href()).toBe('https://inkspace.app/help/start');
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    second();
    expect(href()).toBe('https://inkspace.app/help');
    first();
    expect(href()).toBeUndefined();
  });
});

describe('canonicalUrl', () => {
  it('drops a trailing slash except on the start page', () => {
    expect(canonicalUrl('https://inkspace.app', '/')).toBe('https://inkspace.app/');
    expect(canonicalUrl('https://inkspace.app', '/help/')).toBe('https://inkspace.app/help');
    expect(canonicalUrl('https://inkspace.app', '/help')).toBe('https://inkspace.app/help');
    expect(canonicalUrl('https://inkspace.app', '')).toBe('https://inkspace.app/');
  });
});
