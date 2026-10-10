import { describe, expect, it } from 'vitest';

import { escapeHtml, safeUrl } from './html.js';

describe('escapeHtml', () => {
  it('escapes the characters that could start HTML', () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;',
    );
  });

  it('keeps Cyrillic and emoji as they are', () => {
    expect(escapeHtml('Здравей 👋')).toBe('Здравей 👋');
  });
});

describe('safeUrl', () => {
  it('allows web, mail and phone links, site paths and anchors', () => {
    for (const url of [
      'https://primer.bg/za-men',
      'http://primer.bg',
      'mailto:maria@primer.bg',
      'tel:+359888123456',
      '/za-men',
      '#kontakt',
      'media/snimka.jpg',
    ]) {
      expect(safeUrl(url), url).toBe(url);
    }
  });

  it('refuses script and data links, also when disguised', () => {
    for (const url of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      ' javascript:alert(1)',
      'java\tscript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'vbscript:msgbox(1)',
      '//evil.example/x',
    ]) {
      expect(safeUrl(url), url).toBeNull();
    }
  });

  it('refuses empty values', () => {
    expect(safeUrl('')).toBeNull();
    expect(safeUrl('   ')).toBeNull();
  });
});
