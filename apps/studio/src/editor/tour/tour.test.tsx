import { prepareAnnouncer } from '@ssb/a11y';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
import { placeCard } from './EditorTour';
import { tourSeen, tourSteps, tourTarget, useTour } from './tourSteps';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

async function openEditor() {
  prepareAnnouncer();
  loginAsDemo();
  const rendered = renderApp('/p/demo-blog/edit?mode=blocks');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  return rendered;
}

describe('the welcome in the editor', () => {
  it('points every step but the first at a real control of the editor', async () => {
    await openEditor();
    expect(tourSteps[0]!.target).toBeNull();
    for (const step of tourSteps.slice(1)) {
      expect(tourTarget(step), step.id).not.toBeNull();
    }
    // The snail's own button, not the one for drawing together that looks like it.
    const assistant = tourTarget(tourSteps.find((step) => step.id === 'assistant')!);
    expect(assistant).toHaveAccessibleName('Попитай асистента');
  });

  it('goes step by step, each said, and is not shown again once ended', async () => {
    const { user } = await openEditor();
    expect(tourSeen()).toBe(false);
    act(() => useTour.getState().start());

    const card = await screen.findByRole('dialog', { name: 'Здравейте! Аз съм охлювчето.' });
    expect(within(card).getByText('Стъпка 1 от 6')).toBeVisible();
    await waitFor(() =>
      expect(
        within(card).getByRole('heading', { name: 'Здравейте! Аз съм охлювчето.' }),
      ).toHaveFocus(),
    );
    await waitFor(() => expect(liveText()).toMatch(/Въведение, стъпка 1 от 6/));
    expect(within(card).queryByRole('button', { name: 'Назад' })).toBeNull();

    await user.click(within(card).getByRole('button', { name: 'Напред' }));
    const second = await screen.findByRole('dialog', { name: 'Нарисувайте сайта' });
    // The ring around the control needs a real layout: seen in the browser, not here.
    await user.click(within(second).getByRole('button', { name: 'Назад' }));
    await screen.findByRole('dialog', { name: 'Здравейте! Аз съм охлювчето.' });

    for (let step = 0; step < tourSteps.length - 1; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Напред' }));
    }
    const last = await screen.findByRole('dialog', { name: 'Публикувайте' });
    await user.click(within(last).getByRole('button', { name: 'Да започваме' }));
    expect(screen.queryByRole('dialog', { name: 'Публикувайте' })).toBeNull();
    expect(tourSeen()).toBe(true);
  });

  it('closes with Escape and gives focus back; it can be shown again from the keys list', async () => {
    const { user } = await openEditor();
    const keysButton = screen.getByRole('button', { name: 'Клавишни комбинации' });
    keysButton.focus();
    act(() => useTour.getState().start());
    await screen.findByRole('dialog', { name: 'Здравейте! Аз съм охлювчето.' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Здравейте! Аз съм охлювчето.' })).toBeNull();
    expect(keysButton).toHaveFocus();

    await user.click(keysButton);
    const keys = await screen.findByRole('dialog', { name: 'Клавишни комбинации' });
    await user.click(within(keys).getByRole('button', { name: 'Покажи въведението' }));
    expect(
      await screen.findByRole('dialog', { name: 'Здравейте! Аз съм охлювчето.' }),
    ).toBeVisible();
  });
});

describe('where the card of a step goes', () => {
  const viewport = { width: 1440, height: 900 };
  const box = (left: number, top: number, width = 60, height = 40) => ({
    left,
    top,
    width,
    height,
  });

  it('puts the welcome in the middle of the window', () => {
    expect(placeCard(null, viewport, 300)).toEqual({
      top: 300,
      left: 500,
      width: 440,
      side: 'centre',
      arrow: 0,
    });
  });

  it('goes under a control in the top bar, its pointer at the control, inside the window', () => {
    const place = placeCard(box(1300, 44, 128, 40), viewport, 200);
    expect(place).toMatchObject({ side: 'below', top: 44 + 40 + 18, width: 380 });
    expect(place.left + place.width).toBe(1440 - 16);
    expect(place.left + place.arrow).toBe(1300 + 64);
  });

  it('goes beside a control at the side of the window, so it never covers it', () => {
    const dock = placeCard(box(1366, 160, 68, 60), viewport, 200);
    expect(dock).toMatchObject({ side: 'left', left: 1366 - 18 - 380, top: 90, arrow: 100 });
    // At the bottom the card stays inside the window; its pointer still aims at the control.
    const snail = placeCard(box(1378, 840, 44, 44), viewport, 200);
    expect(snail).toMatchObject({ side: 'left', top: 900 - 16 - 200 });
    expect(snail.top + snail.arrow).toBeGreaterThanOrEqual(840);
    expect(snail.top + snail.arrow).toBeLessThanOrEqual(884);
  });

  it('keeps its pointer clear of the rounded corners', () => {
    const corner = placeCard(box(1420, 30, 16, 16), viewport, 200);
    expect(corner.arrow).toBeLessThanOrEqual(corner.width - 28);
  });

  it('takes the whole width but the margins on a phone', () => {
    const phone = placeCard(box(90, 650, 70, 50), { width: 390, height: 800 }, 220);
    expect(phone).toMatchObject({ side: 'above', width: 358, left: 16 });
    expect(phone.top + 220 + 18).toBe(650);
  });
});
