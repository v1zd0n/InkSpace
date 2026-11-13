import { prepareAnnouncer } from '@ssb/a11y';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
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
