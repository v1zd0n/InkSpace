import { emptySketch } from '@ssb/sketch';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { ApiError, apiUrl } from '../api/client';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { server } from '../test/server';
import { photoProblem, placePhoto } from './PhotoImport';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const photo = (type = 'image/jpeg') => new File([new Uint8Array(64)], 'sketch.jpg', { type });

async function openPhotoDialog() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/sketch');
  const open = await screen.findByRole('button', { name: 'Снимка на рисунка' });
  await result.user.click(open);
  const dialog = await screen.findByRole('dialog', { name: 'Снимка на рисунка от хартия' });
  return { ...result, dialog, open };
}

/** Chooses a photo the way the "Избери снимка" button lets people do. */
function choose(dialog: HTMLElement, file: File) {
  const input = dialog.querySelector<HTMLInputElement>('input[type="file"]:not([capture])')!;
  fireEvent.change(input, { target: { files: [file] } });
}

describe('a photo of a drawing on paper', () => {
  it('reads the photo and puts its strokes on the sheet as one step to undo', async () => {
    const { user, dialog, open } = await openPhotoDialog();
    expect(within(dialog).getByText('Как да снимате:')).toBeVisible();
    // Without a touch screen there is no camera button: both would open the files.
    expect(within(dialog).queryByRole('button', { name: 'Снимай с камерата' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Избери снимка' })).toHaveFocus();

    choose(dialog, photo());
    const outcome = await within(dialog).findByRole('heading', { name: 'Какво намерих' });
    await waitFor(() => expect(outcome).toHaveFocus());
    expect(within(dialog).getByRole('img', { name: 'Снимката, която избрахте' })).toBeVisible();
    expect(within(dialog).getByText(/^Намерих листа и \d+ знака на него\.$/)).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: 'Сложи на листа' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(liveText()).toMatch(/^Рисунката от снимката е на листа: \d+ знака\./),
    );
    expect(open).toHaveFocus();
    expect(screen.getByText(/^На листа: \d+ линии и 0 фигури\./)).toBeInTheDocument();

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(screen.getByText('Листът е празен.')).toBeInTheDocument());
  });

  it('asks whether to replace or add when the sheet already has a drawing', async () => {
    const { user, dialog } = await openPhotoDialog();
    choose(dialog, photo());
    await user.click(await within(dialog).findByRole('button', { name: 'Сложи на листа' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const lines = Number(/На листа: (\d+) линии/.exec(document.body.textContent ?? '')![1]);

    await user.click(screen.getByRole('button', { name: 'Снимка на рисунка' }));
    const again = await screen.findByRole('dialog', { name: 'Снимка на рисунка от хартия' });
    choose(again, photo());
    const add = await within(again).findByRole('radio', { name: 'Добави снимката към нея' });
    expect(within(again).getByRole('radio', { name: 'Замени я със снимката' })).toBeChecked();
    await user.click(add);
    await user.click(within(again).getByRole('button', { name: 'Сложи на листа' }));
    await waitFor(() =>
      expect(screen.getByText(new RegExp(`^На листа: ${2 * lines} линии`))).toBeInTheDocument(),
    );
  });

  it('explains problems and lets people try again', async () => {
    server.use(
      http.post(apiUrl('/projects/:projectId/sketch/photo'), () =>
        HttpResponse.json({ code: 'vision_unavailable', message: 'down' }, { status: 503 }),
      ),
    );
    const { user, dialog } = await openPhotoDialog();
    choose(dialog, photo());
    expect(
      await within(dialog).findByText(/^Разчитането на снимки не работи в момента\./),
    ).toBeVisible();
    await waitFor(() =>
      expect(within(dialog).getByRole('heading', { name: 'Не стана' })).toHaveFocus(),
    );

    server.resetHandlers();
    await user.click(within(dialog).getByRole('button', { name: 'Опитай пак' }));
    expect(await within(dialog).findByRole('heading', { name: 'Какво намерих' })).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: 'Друга снимка' }));
    choose(dialog, photo('text/plain'));
    expect(
      await within(dialog).findByText('Изберете снимка във формат JPEG, PNG или WebP.'),
    ).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: 'Опитай пак' })).toBeNull();

    // Closing the file chooser without a photo leaves the dialog open.
    act(() => {
      fireEvent(
        dialog.querySelector('input[type="file"]')!,
        new Event('cancel', { bubbles: true }),
      );
    });
    expect(screen.getByRole('dialog', { name: 'Снимка на рисунка от хартия' })).toBeVisible();

    act(() => {
      fireEvent(dialog, new Event('cancel'));
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('placing a photo on the sheet', () => {
  const stroke = (id: string) => ({ id, pointer: 'pen' as const, points: [] });
  const sheet = { ...emptySketch(), strokes: [stroke('s1')], shapes: [] };
  const read = { ...emptySketch(), strokes: [stroke('photo-1'), stroke('photo-2')] };

  it('replaces the drawing or adds to it, with ids of its own', () => {
    const replaced = placePhoto(sheet, read, 'replace');
    expect(replaced.strokes).toHaveLength(2);
    const added = placePhoto(sheet, read, 'add');
    expect(added.strokes.map((item) => item.id)[0]).toBe('s1');
    expect(new Set(added.strokes.map((item) => item.id)).size).toBe(3);
    expect(added.strokes[1]!.id).not.toBe('photo-1');
  });

  it('names the problem of a failed reading', () => {
    expect(photoProblem(new ApiError(413, 'too_large'), true)).toBe('too_large');
    expect(photoProblem(new ApiError(500, 'internal'), true)).toBe('other');
    expect(photoProblem(new TypeError('fetch failed'), false)).toBe('offline');
  });
});
