import { registry } from '@ssb/blocks';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { i18n } from '../i18n';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { legendEntries, signaturePaths, signatureWords } from './legend';

const t = i18n.getFixedT('bg');
const signatureCount = registry
  .all()
  .reduce((sum, definition) => sum + definition.sketch.length, 0);

describe('legend', () => {
  it('lists every sketch signature of every block, the same ones the meaning rules use', () => {
    const entries = legendEntries(registry);
    expect(entries).toHaveLength(signatureCount);
    expect(
      entries.filter((entry) => entry.type === 'image').map((entry) => entry.signature.score),
    ).toEqual([0.95, 0.6]);
  });

  it('says each symbol in Bulgarian, with adjectives that agree', () => {
    const words = Object.fromEntries(
      legendEntries(registry).map(({ type, signature }) => [
        `${type}:${signature.shape}:${signature.contains ?? ''}`,
        signatureWords(t, signature),
      ]),
    );
    expect(words).toMatchObject({
      'image:rectangle:x': 'Правоъгълник с хикс вътре',
      'image:circle:': 'Малък кръг',
      'button:rectangle:': 'Малък широк правоъгълник',
      'section:rectangle:': 'Голям правоъгълник',
      'text:rectangle:zigzag': 'Правоъгълник със зигзаг вътре',
      'text:zigzag:': 'Зигзаг',
      'heading:thick-line:': 'Къса дебела линия',
      'heading:underline:': 'Линия под ръкописен текст',
      'navigation:hamburger:': 'Три къси черти',
      'navigation:rectangle:line':
        'Правоъгълник, по цялата ширина, най-горе на страницата, с линия вътре',
      'footer:rectangle:line':
        'Правоъгълник, по цялата ширина, най-долу на страницата, с линия вътре',
      'video:rectangle:triangle': 'Правоъгълник с триъгълник вътре',
      'contact-form:rectangle:rectangle': 'Правоъгълник с по-малки правоъгълници вътре',
    });
  });

  it('draws every symbol, with the mark inside and the page edge for top and bottom', () => {
    for (const { signature } of legendEntries(registry)) {
      const paths = signaturePaths(signature);
      expect(paths.length).toBe(1 + (signature.contains ? 1 : 0) + (signature.position ? 1 : 0));
      for (const path of paths) expect(path.d).toMatch(/^M[\d.-]+ [\d.-]+/);
    }
    expect(signaturePaths({ shape: 'thick-line', score: 1 })[0]!.thick).toBe(true);
  });

  it('opens on the sketch page with one line per symbol', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/sketch');
    await screen.findByRole('heading', { level: 1, name: 'Скица на „Моят блог“' });
    const summary = await screen.findByText('Как се рисува');

    await user.click(summary);

    const details = summary.closest('details')!;
    expect(details).toHaveAttribute('open');
    const items = within(details).getAllByRole('listitem');
    expect(items).toHaveLength(signatureCount);
    expect(items[0]).toHaveTextContent(/става „/);
  });
});
