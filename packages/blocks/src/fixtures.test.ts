import { validate } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { checkA11y } from './a11y.js';
import { registry } from './index.js';
import { documentProblems, renderSite } from './testing.js';

describe('fixture pages with the real blocks', () => {
  for (const [name, page] of Object.entries(fixtures)) {
    it(`${name} is valid against the block definitions`, () => {
      const result = validate(page, registry);
      expect(result.ok ? [] : result.issues).toEqual([]);
    });

    it(`${name} renders to valid HTML`, async () => {
      expect(await documentProblems(renderSite(page))).toEqual([]);
    });
  }

  it('the example sites follow every accessibility rule', () => {
    for (const page of [fixtures.blogHome, fixtures.portfolio, fixtures.smallBusiness]) {
      expect(checkA11y(page, registry), page.id).toEqual([]);
    }
  });

  it('the empty page only misses its main heading', () => {
    expect(checkA11y(fixtures.empty, registry).map((issue) => issue.ruleId)).toEqual([
      'page-one-h1',
    ]);
  });

  it('shows text that looks like HTML as text', () => {
    const html = renderSite(fixtures.edgeCases);
    expect(html).toContain('&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;');
    expect(html).not.toContain("<script>alert('x')</script>");
  });
});
