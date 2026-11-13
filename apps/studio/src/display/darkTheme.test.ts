import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { contrastRatio } from '@ssb/a11y';
import { describe, expect, it } from 'vitest';

/** The colours the dark theme sets, by name, read from its stylesheet. */
function darkColours(): Map<string, string> {
  // Tests run in apps/studio; the stylesheet is not imported, so the CSS of the test is untouched.
  const css = readFileSync(resolve(process.cwd(), 'src/styles/dark.css'), 'utf8');
  const colours = new Map<string, string>();
  for (const [, name, value] of css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)) {
    colours.set(name!, value!);
  }
  return colours;
}

describe('the dark theme', () => {
  const colours = darkColours();
  const colour = (name: string) => {
    const value = colours.get(name);
    if (!value) throw new Error(`the dark theme sets no --${name}`);
    return value;
  };
  const backgrounds = ['color-bg', 'color-surface', 'color-surface-2', 'at-paper', 'at-card'];

  it.each([
    'color-text',
    'color-muted',
    'color-subtle',
    'color-primary',
    'at-graphite',
    'at-muted',
  ])('has text in --%s that is easy to read on every background', (text) => {
    for (const background of backgrounds) {
      expect(contrastRatio(colour(text), colour(background)), background).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it.each([
    ['color-success', 'color-success-bg'],
    ['color-danger', 'color-danger-bg'],
    ['color-warning', 'color-warning-bg'],
    ['color-primary', 'color-primary-soft'],
    ['color-on-primary', 'color-primary'],
    ['color-on-primary', 'color-danger'],
  ])('has --%s easy to read on --%s', (text, background) => {
    expect(contrastRatio(colour(text), colour(background))).toBeGreaterThanOrEqual(4.5);
  });

  it('has borders and focus that stand out (3:1)', () => {
    for (const background of backgrounds) {
      expect(contrastRatio(colour('color-border'), colour(background))).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(colour('color-focus'), colour(background))).toBeGreaterThanOrEqual(3);
    }
  });
});
