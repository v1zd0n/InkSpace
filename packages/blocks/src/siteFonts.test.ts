import { defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { newBlock, registry } from './index.js';
import { siteFontIds } from './siteFonts.js';
import { pageWith } from './testing.js';

const heading = (props: Record<string, unknown>) =>
  newBlock('heading', { props: { text: 'Хлябът на нашата улица', level: 1, ...props } });

describe('siteFontIds', () => {
  it('names the theme fonts once each', () => {
    const tokens = { ...defaultTokens, fonts: { heading: 'lora', body: 'lora' } };
    expect(siteFontIds(tokens, [], registry)).toEqual(['lora']);
  });

  it('adds a handwriting font only where a heading writes a word by hand', () => {
    const plain = pageWith(heading({}));
    expect(siteFontIds(defaultTokens, [plain], registry)).toEqual(['system-sans']);
    const script = pageWith(heading({ accent: 'нашата улица' }));
    const elegant = pageWith(heading({ accent: 'Хлябът', accentStyle: 'elegant' }));
    expect(siteFontIds(defaultTokens, [plain, script, elegant], registry)).toEqual([
      'system-sans',
      'caveat',
      'marck-script',
    ]);
  });

  it('needs no font for a marked word, or for words the heading does not have', () => {
    const marked = pageWith(heading({ accent: 'нашата улица', accentStyle: 'highlight' }));
    const missing = pageWith(heading({ accent: 'морето' }));
    expect(siteFontIds(defaultTokens, [marked, missing], registry)).toEqual(['system-sans']);
  });
});
