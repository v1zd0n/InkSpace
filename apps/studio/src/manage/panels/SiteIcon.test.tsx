import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
import { iconInitial, iconSrc, mediaFileName } from './SiteIcon';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('the icon of the site', () => {
  it('is made from the first letter or digit of the name', () => {
    expect(iconInitial('моят блог')).toBe('М');
    expect(iconInitial('„7 чудеса“')).toBe('7');
    expect(iconInitial('***')).toBe('•');
  });

  it('is kept by the file name of its picture', () => {
    expect(mediaFileName('/media/abc.png')).toBe('abc.png');
    expect(mediaFileName('https://studio.example/media/abc.png')).toBe('abc.png');
    expect(iconSrc('abc.png')).toBe('/media/abc.png');
    expect(iconSrc('data:image/png;base64,AA')).toBe('data:image/png;base64,AA');
  });

  it('can be a picture of one’s own, and the letter again', async () => {
    prepareAnnouncer();
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/seo');
    const part = await screen.findByRole('region', { name: 'Иконка на сайта' });
    expect(await within(part).findByText(/^Сега: първата буква/)).toBeVisible();

    const file = new File([Uint8Array.of(137, 80, 78, 71)], 'ikona.png', { type: 'image/png' });
    await user.upload(within(part).getByLabelText('Качи снимка за иконка'), file);
    expect(await within(part).findByText('Сега: ваша снимка.')).toBeVisible();
    await waitFor(() => expect(liveText()).toMatch(/^Иконката е сменена/));

    await user.click(within(part).getByRole('button', { name: 'Върни иконката от буквата' }));
    expect(await within(part).findByText(/^Сега: първата буква/)).toBeVisible();
    await waitFor(() => expect(liveText()).toMatch(/^Иконката отново е буквата/));
  });
});
