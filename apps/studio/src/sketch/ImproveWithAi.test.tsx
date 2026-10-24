import { newBlock } from '@ssb/blocks';
import { emptySketch } from '@ssb/sketch';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '../api/client';
import { improveSketch } from '../api/improve';
import { login } from '../api/auth';
import { demoAccount } from '../mocks/db';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { server } from '../test/server';
import { changeMarks } from './ImproveWithAi';
import { drawnBlocks } from './SketchWorkspace';
import { sketchPicture } from './sketchPicture';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const summary = () => document.querySelector('.sketch-summary')?.textContent ?? '';

/** The sketch page with the palette's shapes on the sheet, then the improvement asked for. */
async function improve(shapes: string[]) {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/sketch');
  await screen.findByRole('heading', { level: 1, name: 'Скица на „Моят блог“' });
  await waitFor(() => expect(summary()).toBe('Листът е празен.'));
  const palette = screen.getByRole('region', { name: 'Готови фигури' });
  for (const shape of shapes) {
    await result.user.click(within(palette).getByRole('button', { name: shape }));
  }
  const button = screen.getByRole('button', { name: 'Подобри с изкуствен интелект' });
  await result.user.click(button);
  const dialog = await screen.findByRole('dialog', { name: 'Подобрение с изкуствен интелект' });
  return { ...result, dialog, button };
}

describe('"Подобри с изкуствен интелект" on the sketch page', () => {
  it('shows what the AI changes and why, and builds the page from the accepted proposal', async () => {
    const { user, dialog, router } = await improve(['Текст', 'Снимка']);
    const proposal = await within(dialog).findByRole('heading', { name: 'Предложение' });
    await waitFor(() => expect(proposal).toHaveFocus());
    expect(within(dialog).getByText('Изкуственият интелект предлага 1 промяна:')).toBeVisible();
    expect(within(dialog).getByText('Блок 2: „Текст“ става „Заглавие“.')).toBeVisible();
    expect(
      within(dialog).getByText('Секция, която започва с текст, започва със заглавие.'),
    ).toBeVisible();
    const improved = within(dialog).getByRole('region', { name: 'С поправките' });
    expect(within(improved).getByText('Заглавие')).toHaveTextContent('Заглавие (променено)');
    const draft = within(dialog).getByRole('region', { name: 'Вашата чернова' });
    expect(within(draft).getByText('Текст')).toBeVisible();
    await waitFor(() => expect(liveText()).toBe('Изкуственият интелект предлага 1 промяна:'));

    await user.click(within(dialog).getByRole('button', { name: 'Приеми поправките' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Да се построи ли страницата от скицата?',
    });
    expect(confirm).toHaveAccessibleDescription(/Скицата става 3 блока/);
    await user.click(within(confirm).getByRole('button', { name: 'Построй страницата' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/p/demo-blog/edit');
    const tree = screen.getByRole('tree', { name: 'Слоеве на страницата' });
    await waitFor(() =>
      expect(
        within(tree).getByRole('treeitem', { name: /^Заглавие, ниво 1: / }),
      ).toBeInTheDocument(),
    );
  });

  it('says when the draft needs nothing, and keeps it', async () => {
    const { user, dialog } = await improve(['Заглавие', 'Текст']);
    expect(
      await within(dialog).findByText(
        'Изкуственият интелект не предлага промени: черновата е добра.',
      ),
    ).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: 'Приеми поправките' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Остави черновата' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Да се построи ли страницата от скицата?' }),
    ).toBeVisible();
  });

  it('refuses an answer that is not a valid page, and nothing changes', async () => {
    server.use(
      http.post(apiUrl('/projects/:projectId/sketch/improve'), () =>
        HttpResponse.json({ blocks: [{ type: 'carousel' }], notes: [] }),
      ),
    );
    const { user, dialog } = await improve(['Текст']);
    expect(await within(dialog).findByText(/не отговаря на правилата на блоковете/)).toBeVisible();
    await waitFor(() =>
      expect(within(dialog).getByRole('heading', { name: 'Не стана' })).toHaveFocus(),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Остави черновата' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Да се построи ли страницата от скицата?' }),
    ).toBeVisible();
  });

  it('says when the AI is not there, and asks again', async () => {
    server.use(
      http.post(apiUrl('/projects/:projectId/sketch/improve'), () =>
        HttpResponse.json({ code: 'ai_unavailable', message: 'down' }, { status: 503 }),
      ),
    );
    const { user, dialog, button } = await improve(['Текст']);
    expect(
      await within(dialog).findByText(/^Изкуственият интелект не е на разположение/),
    ).toBeVisible();
    server.resetHandlers();
    await user.click(within(dialog).getByRole('button', { name: 'Опитай пак' }));
    expect(await within(dialog).findByRole('heading', { name: 'Предложение' })).toBeVisible();

    act(() => {
      fireEvent(dialog, new Event('cancel'));
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(button).toHaveFocus();
  });
});

describe('the parts of the improvement', () => {
  it('asks the mock AI in the language of the studio, with the block catalogue', async () => {
    const draft = [
      newBlock('section', { children: [newBlock('text', { props: { text: 'Блог' } })] }),
    ];
    const image = 'data:image/svg+xml;base64,PHN2Zy8+';
    await expect(
      improveSketch('demo-blog', { image, draft, language: 'bg' }),
    ).rejects.toMatchObject({
      status: 401,
    });
    await login({ email: demoAccount.email, password: demoAccount.password });
    const answer = await improveSketch('demo-blog', { image, draft, language: 'en' });
    expect(answer.notes).toEqual([
      'A section that starts with a text starts with a heading.',
      'The page has one main heading: the first one.',
    ]);
    await expect(
      improveSketch('demo-blog', { image: 'not a picture', draft, language: 'bg' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('marks the changed and new blocks of the improved page', () => {
    const heading = newBlock('heading', { props: { text: 'Блог', level: 1 } });
    const button = newBlock('button');
    const improved = [newBlock('section', { children: [heading, newBlock('image'), button] })];
    const marks = changeMarks(improved, [
      { kind: 'changed', from: 'text', to: 'heading', position: 2 },
      { kind: 'added', type: 'button', position: 4 },
      { kind: 'removed', type: 'text', position: 3 },
    ]);
    expect([...marks.entries()]).toEqual([
      [heading, 'changed'],
      [button, 'added'],
    ]);
  });

  it('counts the blocks of the drawing without the layout’s own boxes', () => {
    const blocks = [
      newBlock('section', {
        children: [
          newBlock('columns', {
            children: [newBlock('column', { children: [newBlock('image')] }), newBlock('column')],
          }),
          newBlock('spacer'),
        ],
      }),
    ];
    expect(drawnBlocks(blocks)).toBe(2);
  });

  it('sends an SVG picture of the sheet where the browser cannot draw a PNG', () => {
    const picture = sketchPicture({
      ...emptySketch(),
      strokes: [
        {
          id: 's',
          pointer: 'pen',
          points: [
            [0, 0, 0, 0.5],
            [10, 10, 1, 0.5],
          ],
        },
      ],
    });
    expect(picture).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(atob(picture.split(',')[1]!)).toContain('<polyline points="0,0 10,10"/>');
  });
});
