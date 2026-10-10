import type { Page } from '../src/page.js';
import blogHome from './blog-home.json' with { type: 'json' };
import edgeCases from './edge-cases.json' with { type: 'json' };
import empty from './empty.json' with { type: 'json' };
import portfolio from './portfolio.json' with { type: 'json' };
import smallBusiness from './small-business.json' with { type: 'json' };

/**
 * Sample pages for tests, and for the studio while the API does not exist yet:
 * an empty page, a personal blog home, a portfolio, a small business page with a contact
 * section, and edge cases (very long text, deep nesting, Cyrillic, emoji, text that looks like
 * HTML). Tests check that every one of them is a valid page.
 */
export const fixtures = {
  empty: empty as Page,
  blogHome: blogHome as Page,
  portfolio: portfolio as Page,
  smallBusiness: smallBusiness as Page,
  edgeCases: edgeCases as Page,
} as const;

export type FixtureName = keyof typeof fixtures;
