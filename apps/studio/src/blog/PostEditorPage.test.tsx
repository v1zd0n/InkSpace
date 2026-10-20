import type { Editor } from '@tiptap/react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '../api/client';
import type { DocNode } from './posts';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb, server } from '../test/server';

const politeText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const assertiveText = () => document.getElementById('ssb-live-assertive')?.textContent ?? '';
const bodyBox = () => screen.getByRole('textbox', { name: 'Текст на публикацията' });
/** The editor of the post's text, as TipTap keeps it on its element. */
const textOf = () => (bodyBox() as HTMLElement & { editor: Editor }).editor;
const titleBox = () => screen.getByRole('textbox', { name: 'Заглавие на публикацията' });

const paragraph = (text: string): DocNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

/** Opens a post of the demo blog: one of its own, or one made for the test from `body`. */
async function openPost(post: string | { title: string; body: DocNode[] } = 'post-treasures') {
  const demo = loginAsDemo();
  const postId =
    typeof post === 'string'
      ? post
      : mockDb.createPost(demo.id, 'demo-blog', {
          title: post.title,
          body: { type: 'doc', content: post.body },
          categories: [],
        })!.id;
  const result = renderApp(`/p/demo-blog/blog/${postId}`);
  await screen.findByRole('textbox', { name: 'Текст на публикацията' });
  return { ...result, demo, postId };
}

describe('the post editor', () => {
  it('opens a post with its title, text, state and a toolbar with one Tab stop', async () => {
    const { user } = await openPost();
    expect(titleBox()).toHaveValue('Тракийски съкровища');
    expect(textOf().getText()).toBe('Пет съкровища, които можете да видите отблизо.');
    expect(screen.getByText('Чернова')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Всички публикации' })).toHaveAttribute(
      'href',
      '/p/demo-blog/blog',
    );
    await waitFor(() =>
      expect(document.title).toBe('Тракийски съкровища – блог · Sketch Site Builder'),
    );

    const toolbar = screen.getByRole('toolbar', { name: 'Форматиране' });
    const buttons = within(toolbar).getAllByRole('button');
    expect(buttons.filter((button) => button.tabIndex === 0)).toEqual([buttons[0]]);
    expect(within(toolbar).getByRole('button', { name: 'Получер' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Control+B Meta+B',
    );
    act(() => buttons[0]!.focus());
    await user.keyboard('{ArrowRight}');
    expect(within(toolbar).getByRole('button', { name: 'Подзаглавие' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(buttons.at(-1)).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(buttons[0]).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(buttons.at(-1)).toHaveFocus();
  });

  it('formats the selected words and shows it on the toolbar', async () => {
    const { user } = await openPost();
    act(() => {
      textOf().commands.setTextSelection({ from: 1, to: 4 });
    });
    const toolbar = screen.getByRole('toolbar', { name: 'Форматиране' });
    await user.click(within(toolbar).getByRole('button', { name: 'Получер' }));
    expect(textOf().getHTML()).toContain('<strong>Пет</strong>');
    expect(within(toolbar).getByRole('button', { name: 'Получер' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(toolbar).getByRole('button', { name: 'Заглавие' }));
    expect(textOf().getHTML()).toMatch(/^<h2>/);
  });

  it('saves by itself after a pause and at once with Ctrl+S; the address follows the title', async () => {
    const { user, demo } = await openPost();
    await user.clear(titleBox());
    await user.type(titleBox(), 'Пет тракийски съкровища');
    expect(screen.getByText('Има незаписани промени…')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Записано.')).toBeInTheDocument());
    expect(mockDb.getPost(demo.id, 'demo-blog', 'post-treasures')).toMatchObject({
      title: 'Пет тракийски съкровища',
      slug: 'pet-trakiyski-sakrovishta',
    });

    await user.type(titleBox(), ' от Тракия');
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => expect(politeText()).toBe('Записано.'));
    expect(mockDb.getPost(demo.id, 'demo-blog', 'post-treasures')?.title).toBe(
      'Пет тракийски съкровища от Тракия',
    );
  });

  it('publishes now, takes the post back to a draft, and schedules it', async () => {
    const { user } = await openPost();
    await user.click(screen.getByRole('button', { name: 'Публикувай сега' }));
    await waitFor(() => expect(politeText()).toBe('Публикувано: „Тракийски съкровища“.'));
    expect(screen.getByText(/^Публикувана на /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Публикувай промените' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Върни в чернова' }));
    await waitFor(() => expect(politeText()).toBe('Публикацията е отново чернова.'));
    expect(screen.getByRole('button', { name: 'Публикувай сега' })).toHaveFocus();

    const schedule = screen.getByRole('button', { name: 'Насрочи…' });
    await user.click(schedule);
    expect(schedule).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(screen.getByLabelText('Дата и час на публикуване'), {
      target: { value: '2030-01-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Насрочи' }));
    await waitFor(() =>
      expect(politeText()).toMatch(/^Готово\. Насрочена за 1 януари 2030 г\.\sв\s10:00\.$/),
    );
    expect(schedule).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Отмени насрочването' })).toBeInTheDocument();
  });

  it('will not schedule a post for a time that has passed', async () => {
    const { user } = await openPost();
    await user.click(screen.getByRole('button', { name: 'Насрочи…' }));
    fireEvent.change(screen.getByLabelText('Дата и час на публикуване'), {
      target: { value: '2020-01-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Насрочи' }));
    await waitFor(() => expect(politeText()).toBe('Изберете дата и час в бъдещето.'));
    expect(screen.getByText('Чернова')).toBeInTheDocument();
  });

  it('adds a picture with a description suggested by AI and corrected by the author', async () => {
    const { user } = await openPost();
    act(() => {
      textOf().commands.focus('end');
    });
    await user.click(screen.getByRole('button', { name: 'Снимка' }));
    const dialog = screen.getByRole('dialog', { name: 'Снимка в публикацията' });
    expect(within(dialog).getByRole('button', { name: 'Избери снимка' })).toHaveFocus();
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;

    // The file chooser closed without a file: the dialog stays.
    fireEvent(input, new Event('cancel', { bubbles: true }));
    expect(screen.getByRole('dialog', { name: 'Снимка в публикацията' })).toBeInTheDocument();

    const file = new File([Uint8Array.of(137, 80, 78, 71)], 'maska.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });
    const suggest = within(dialog).getByRole('button', { name: 'Предложи описание' });
    await waitFor(() => expect(suggest).toBeEnabled());
    await user.click(suggest);
    const alt = within(dialog).getByRole('textbox', { name: /^Описание на снимката/ });
    await waitFor(() => expect(alt).toHaveValue('Снимка към „Тракийски съкровища“'));
    expect(within(dialog).getByText(/^Предложено от изкуствен интелект/)).toBeInTheDocument();

    await user.clear(alt);
    await user.click(within(dialog).getByRole('button', { name: 'Сложи снимката' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Опишете снимката или отбележете, че е само за украса.',
    );
    expect(alt).toHaveFocus();
    await user.type(alt, 'Златна маска от Шипка');
    await user.click(within(dialog).getByRole('button', { name: 'Сложи снимката' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const image = textOf()
      .getJSON()
      .content?.find((node) => node.type === 'image');
    expect(image?.attrs).toMatchObject({ alt: 'Златна маска от Шипка', decorative: false });
    expect(image?.attrs?.src).toMatch(/^data:image\/png;base64,/);
    await waitFor(() =>
      expect(politeText()).toBe('Снимката е сложена с описание „Златна маска от Шипка“.'),
    );
    await waitFor(() => expect(bodyBox()).toHaveFocus());
  });

  it('adds a decorative picture without a description', async () => {
    const { user } = await openPost();
    await user.click(screen.getByRole('button', { name: 'Снимка' }));
    const dialog = screen.getByRole('dialog', { name: 'Снимка в публикацията' });
    const file = new File([Uint8Array.of(71, 73, 70)], 'ornament.gif', { type: 'image/gif' });
    fireEvent.change(dialog.querySelector('input[type="file"]')!, { target: { files: [file] } });
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Предложи описание' })).toBeEnabled(),
    );
    await user.click(
      within(dialog).getByRole('switch', { name: 'Снимката е само за украса (не носи смисъл)' }),
    );
    expect(within(dialog).getByRole('textbox', { name: /^Описание на снимката/ })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Сложи снимката' }));
    await waitFor(() => expect(politeText()).toBe('Снимката е сложена като украса.'));
    expect(textOf().getHTML()).toMatch(
      /<img src="data:image\/gif;base64,[^"]+" alt="" role="presentation">/,
    );
  });

  it('opens a picture without a description instead of publishing, to describe it first', async () => {
    const { user } = await openPost({
      title: 'Стадионът отгоре',
      body: [
        paragraph('Снимка от покрива на джамията.'),
        { type: 'image', attrs: { src: 'data:image/png;base64,AQID', alt: '' } },
      ],
    });
    expect(
      screen.getByText('1 снимка няма описание. Добавете го, преди да публикувате.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Публикувай сега' }));
    const dialog = await screen.findByRole('dialog', { name: 'Описание на снимката' });
    expect(dialog).toHaveAccessibleDescription(/^Тази снимка няма описание/);
    const alt = within(dialog).getByRole('textbox', { name: /^Описание на снимката/ });
    expect(alt).toHaveFocus();
    await user.type(alt, 'Стадионът, погледнат отгоре');
    await user.click(within(dialog).getByRole('button', { name: 'Запази описанието' }));
    await waitFor(() =>
      expect(politeText()).toBe('Описанието на снимката е „Стадионът, погледнат отгоре“.'),
    );
    expect(screen.queryByText(/снимка няма описание/)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Публикувай сега' }));
    await waitFor(() => expect(politeText()).toBe('Публикувано: „Стадионът отгоре“.'));
  });

  it('links the selected words with Ctrl+K, and refuses an unsafe address', async () => {
    const { user } = await openPost();
    act(() => {
      textOf().commands.setTextSelection({ from: 1, to: 4 });
    });
    fireEvent.keyDown(bodyBox(), { key: 'k', ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Нова връзка' });
    const address = within(dialog).getByRole('textbox', { name: 'Адрес' });
    expect(address).toHaveFocus();
    expect(within(dialog).queryByRole('textbox', { name: 'Текст на връзката' })).toBeNull();

    await user.type(address, 'javascript:alert(1)');
    await user.click(within(dialog).getByRole('button', { name: 'Сложи връзката' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/^Напишете пълен адрес/);
    expect(address).toHaveAttribute('aria-invalid', 'true');

    await user.clear(address);
    await user.type(address, 'primer.bg');
    await user.click(within(dialog).getByRole('button', { name: 'Сложи връзката' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(textOf().getHTML()).toMatch(/<a [^>]*href="https:\/\/primer\.bg"[^>]*>Пет<\/a>/);
    await waitFor(() => expect(politeText()).toBe('Връзката е сложена.'));
  });

  it('writes a link with its own words where nothing is selected', async () => {
    const { user } = await openPost();
    act(() => {
      textOf().commands.focus('end');
    });
    await user.click(screen.getByRole('button', { name: 'Връзка' }));
    const dialog = screen.getByRole('dialog', { name: 'Нова връзка' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Адрес' }), 'maria@primer.bg');
    await user.click(within(dialog).getByRole('button', { name: 'Сложи връзката' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Напишете какво да пише на връзката.',
    );
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Текст на връзката' }),
      'Пишете ми',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Сложи връзката' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(textOf().getHTML()).toMatch(
      /<a [^>]*href="mailto:maria@primer\.bg"[^>]*>Пишете ми<\/a>/,
    );
  });

  it('adds categories, offers the blog’s others, refuses one twice, and removes one', async () => {
    const { user } = await openPost();
    const field = screen.getByRole('combobox', { name: 'Нова категория' });
    const offered = document.getElementById(field.getAttribute('list')!);
    await waitFor(() =>
      expect([...offered!.querySelectorAll('option')].map((option) => option.value)).toEqual([
        'Античност',
        'Музеи',
        'Пловдив',
      ]),
    );

    await user.type(field, 'Тракия{Enter}');
    const list = screen.getByRole('list', { name: 'Категории на публикацията' });
    expect(within(list).getByText('Тракия')).toBeInTheDocument();
    await waitFor(() => expect(politeText()).toBe('Добавена категория „Тракия“.'));

    await user.type(field, 'тракия{Enter}');
    expect(screen.getByText('Тази категория вече е добавена.')).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    await user.clear(field);

    await user.click(screen.getByRole('button', { name: 'Махни категорията „Тракия“' }));
    expect(screen.getByText('Още няма категории.')).toBeInTheDocument();
    expect(field).toHaveFocus();
  });

  it('shows the post as it will look, in a frame without scripts', async () => {
    const { user } = await openPost();
    const open = screen.getByRole('button', { name: 'Преглед' });
    await user.click(open);
    const dialog = screen.getByRole('dialog', { name: 'Преглед на публикацията' });
    const frame = within(dialog).getByTitle('Как ще изглежда „Тракийски съкровища“');
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame.getAttribute('srcdoc')).toContain('<h1>Тракийски съкровища</h1>');
    expect(frame.getAttribute('srcdoc')).toContain('Още непубликувана');
    expect(within(dialog).getByRole('button', { name: 'Затвори прегледа' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Затвори прегледа' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(open).toHaveFocus();
  });

  it('tidies the punctuation of a paragraph with AI, but never takes changed words', async () => {
    const { user } = await openPost({
      title: 'Диктувано',
      body: [paragraph('здравейте аз съм мария')],
    });
    act(() => {
      textOf().commands.focus('end');
    });
    const tidy = screen.getByRole('button', {
      name: 'Подреди пунктуацията (с изкуствен интелект)',
    });
    await user.click(tidy);
    await waitFor(() => expect(textOf().getText()).toBe('Здравейте аз съм мария.'));
    await waitFor(() =>
      expect(politeText()).toBe('Пунктуацията е подредена. Ctrl+Z връща предишното.'),
    );

    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/clean-text'), () =>
        HttpResponse.json({ text: 'Здравейте, аз съм Мария Петрова.' }),
      ),
    );
    await user.click(tidy);
    await waitFor(() =>
      expect(politeText()).toBe(
        'Изкуственият интелект промени някоя от думите ви, затова не приех поправката.',
      ),
    );
    expect(textOf().getText()).toBe('Здравейте аз съм мария.');
  });

  describe('when the post changed elsewhere', () => {
    const theirs = (userId: string) =>
      mockDb.savePost(
        userId,
        'demo-blog',
        'post-treasures',
        {
          title: 'Тракийско злато',
          body: { type: 'doc', content: [paragraph('Друг текст.')] },
          categories: [],
        },
        1,
      );

    it('keeps this version on top of the other one when asked', async () => {
      const { user, demo } = await openPost();
      theirs(demo.id);
      await user.type(titleBox(), '!');
      fireEvent.keyDown(window, { key: 's', ctrlKey: true });
      await waitFor(() => expect(assertiveText()).toBe('Публикацията е променена на друго място.'));
      expect(screen.getByText(/^Междувременно публикацията е записана/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Запази моята версия' }));
      await waitFor(() =>
        expect(politeText()).toBe('Записването отново работи. Всичко е записано.'),
      );
      expect(mockDb.getPost(demo.id, 'demo-blog', 'post-treasures')?.title).toBe(
        'Тракийски съкровища!',
      );
    });

    it('loads the other version when asked', async () => {
      const { user, demo } = await openPost();
      theirs(demo.id);
      await user.type(titleBox(), '!');
      fireEvent.keyDown(window, { key: 's', ctrlKey: true });
      await user.click(await screen.findByRole('button', { name: 'Зареди другата версия' }));
      await waitFor(() => expect(titleBox()).toHaveValue('Тракийско злато'));
      expect(textOf().getText()).toBe('Друг текст.');
      await waitFor(() => expect(politeText()).toBe('Заредена е другата версия на публикацията.'));
    });
  });

  it('says when the post cannot be found', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/blog/missing');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Публикацията не се зареди. Върнете се към блога и опитайте пак.',
    );
  });
});
