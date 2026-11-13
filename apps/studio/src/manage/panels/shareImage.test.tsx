import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { mockDb } from '../../test/server';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { shareHost } from './SeoPanel';
import { drawShareImage, type ShareLook, shareSize, wrapLines } from './shareImage';

vi.mock('./shareImage', async (original) => ({
  ...(await original<typeof import('./shareImage')>()),
  // happy-dom has no canvas: the drawing is tested on its own below.
  makeShareImage: vi.fn(
    async () => new Blob([Uint8Array.of(137, 80, 78, 71)], { type: 'image/png' }),
  ),
}));

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** Every letter is 10 wide. */
const measure = (line: string) => line.length * 10;

const look: ShareLook = {
  name: 'Блогът на Мария',
  description: 'Музеи, разходки и истории от Пловдив.',
  language: 'bg',
  primary: '#1d4ed8',
  background: '#ffffff',
  text: '#1a1d21',
  font: 'system-ui, sans-serif',
};

describe('the picture for sharing', () => {
  it('breaks its words into lines that fit, at most so many, the rest as "…"', () => {
    expect(wrapLines('едно две три', 70, measure, 3)).toEqual(['едно', 'две три']);
    expect(wrapLines('а б в г д е', 30, measure, 2)).toEqual(['а б', 'в г…']);
    expect(wrapLines('многодългадума', 30, measure, 2)).toEqual(['многодългадума']);
    expect(wrapLines('   ', 30, measure, 2)).toEqual([]);
  });

  it('is drawn in the size networks show, with the name, the letter and the description', () => {
    const texts: string[] = [];
    const rects: number[][] = [];
    const drawing = {
      fillStyle: '',
      font: '',
      textBaseline: 'alphabetic' as CanvasTextBaseline,
      globalAlpha: 1,
      fillRect: (...box: number[]) => void rects.push(box),
      fillText: (text: string) => void texts.push(text),
      measureText: (text: string) => ({ width: measure(text) }) as TextMetrics,
      beginPath: () => undefined,
      arc: () => undefined,
      fill: () => undefined,
    };
    drawShareImage(drawing, look);
    expect(rects[0]).toEqual([0, 0, shareSize.width, shareSize.height]);
    expect(texts).toEqual(['Б', 'Блогът на Мария', 'Музеи, разходки и истории от Пловдив.']);
    expect(drawing.globalAlpha).toBe(1);
  });

  it('shows the host of the site, or its name before it is online', () => {
    expect(shareHost('https://maria.sites.example/', 'Блог')).toBe('maria.sites.example');
    expect(shareHost(null, 'Блог')).toBe('Блог');
    expect(shareHost('not an address', 'Блог')).toBe('Блог');
  });

  it('is made in the panel, put in the field and kept with "Запази"', async () => {
    prepareAnnouncer();
    const demo = loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/seo');
    const image = await screen.findByRole('textbox', { name: 'Снимка при споделяне (адрес)' });
    expect(screen.getByRole('heading', { name: 'Така ще изглежда при споделяне' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Направи картинка от името и цветовете' }));
    await waitFor(() => expect(image).not.toHaveValue(''));
    await waitFor(() => expect(liveText()).toMatch(/^Картинката за споделяне е готова/));
    const card = document.querySelector('.share-card')!;
    expect(within(card as HTMLElement).getByRole('presentation', { hidden: true })).toHaveAttribute(
      'src',
      (image as HTMLInputElement).value,
    );

    await user.click(screen.getByRole('button', { name: 'Запази' }));
    await waitFor(() =>
      expect(mockDb.getPage(demo.id, 'demo-blog', 'blog-home')?.page.seo.image).toBe(
        (image as HTMLInputElement).value,
      ),
    );
  });
});
