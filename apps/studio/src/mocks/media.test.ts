import { describe, expect, it } from 'vitest';

import { mediaFileName, mediaHue, placeholderImage } from './media';

describe('placeholderImage', () => {
  it('draws an SVG picture with no text in it', () => {
    const svg = placeholderImage('maria.jpg');
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1200 800"/);
    expect(svg).toMatch(/<\/svg>$/);
    expect(svg).not.toContain('<text');
  });

  it('gives each file the same warm colour every time, and different files their own', () => {
    expect(placeholderImage('maria.jpg')).toBe(placeholderImage('maria.jpg'));
    expect(mediaHue('maria.jpg')).not.toBe(mediaHue('bakery.jpg'));
    for (const name of ['a', 'maria.jpg', 'много-дълго-име-на-снимка.webp']) {
      expect(mediaHue(name)).toBeGreaterThanOrEqual(0);
      expect(mediaHue(name)).toBeLessThanOrEqual(45);
    }
  });
});

describe('mediaFileName', () => {
  it('takes the file name from the request path', () => {
    expect(mediaFileName('/maria.jpg')).toBe('maria.jpg');
    expect(mediaFileName('/maria.jpg?v=2')).toBe('maria.jpg');
    expect(mediaFileName('/%D1%81%D0%BD%D0%B8%D0%BC%D0%BA%D0%B0.png#top')).toBe('снимка.png');
  });

  it('refuses empty names, folders and broken escapes', () => {
    expect(mediaFileName('/')).toBeNull();
    expect(mediaFileName('')).toBeNull();
    expect(mediaFileName('/a/b.jpg')).toBeNull();
    expect(mediaFileName('/%E0%A4%A.jpg')).toBeNull();
  });
});
