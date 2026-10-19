import { newBlock } from '@ssb/blocks';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb } from '../test/server';

/** The demo blog with a contact form on its home page (the mock adds three sample messages). */
function addContactForm(userId: string) {
  const page = mockDb.getPage(userId, 'demo-blog', 'blog-home');
  if (!page) throw new Error('The demo blog has no home page');
  mockDb.saveOperations(userId, 'demo-blog', 'blog-home', page.version, [
    {
      type: 'insert',
      parentId: 'latest',
      index: 0,
      block: newBlock('contact-form', { id: 'mail-form' }),
    },
  ]);
}

describe('the Management tab', () => {
  it('has a menu of panels that opens each one', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage');

    const menu = await screen.findByRole('navigation', { name: 'Части на управлението' });
    const links = within(menu).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Преглед',
      'Форми',
      'Публикуване',
      'Търсачки и споделяне',
      'Домейн',
      'Посетители',
      'Екип',
      'Модули',
      'Разширени',
    ]);
    expect(within(menu).getByRole('link', { name: 'Преглед' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(within(menu).getByRole('link', { name: 'Екип' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Екип' })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Екип' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await waitFor(() =>
      expect(document.title).toBe('Екип – Моят блог – управление · Sketch Site Builder'),
    );
  });

  it('shows on the overview that the site is online and where', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/manage');

    expect(await screen.findByText('Сайтът е онлайн')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /demo-blog\.example/ })).toHaveAttribute(
      'href',
      'https://demo-blog.example',
    );
    expect(screen.getByRole('link', { name: 'Редактирай' })).toHaveAttribute(
      'href',
      '/p/demo-blog/edit',
    );
    expect(await screen.findByText(/Сайтът още няма форма за контакт/)).toBeInTheDocument();
  });

  it('shows the messages of a form, filters them and saves where they go', async () => {
    const demo = loginAsDemo();
    addContactForm(demo.id);
    const { user } = renderApp('/p/demo-blog/manage/forms');

    const table = await screen.findByRole('table', {
      name: 'Съобщения от формата на страница „Блогът на Мария“',
    });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(screen.getByText('Показани: 3 от 3.')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Търсене в съобщенията' }), 'неделя');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('Показани: 1 от 3.')).toBeInTheDocument();

    const recipient = screen.getByRole('textbox', { name: 'Имейл, на който идват съобщенията' });
    await user.type(recipient, 'не-имейл');
    await user.click(screen.getByRole('button', { name: 'Запази' }));
    expect(screen.getByText('Напишете имейл като ime@primer.bg.')).toBeInTheDocument();
    expect(recipient).toHaveAttribute('aria-invalid', 'true');
    expect(recipient).toHaveFocus();

    await user.clear(recipient);
    await user.type(recipient, 'maria@primer.bg');
    await user.click(screen.getByRole('button', { name: 'Запази' }));
    expect((await screen.findAllByText('Имейлът е запазен.')).length).toBeGreaterThan(0);
    expect(mockDb.getFormSettings(demo.id, 'demo-blog')?.recipient).toBe('maria@primer.bg');
  });

  it('brings an earlier publication back after asking', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/publishing');

    const history = await screen.findByRole('table', { name: 'История' });
    const rows = within(history).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText('Онлайн')).toBeInTheDocument();

    await user.click(within(rows[2]!).getByRole('button', { name: /Върни версията от/ }));
    const dialog = screen.getByRole('alertdialog', { name: 'Да се върне ли по-старата версия?' });
    expect(within(dialog).getByRole('button', { name: 'Отказ' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Върни тази версия' }));

    await waitFor(() =>
      expect(
        within(within(history).getAllByRole('row')[3]!).getByText('Онлайн'),
      ).toBeInTheDocument(),
    );
    expect(within(within(history).getAllByRole('row')[1]!).queryByText('Онлайн')).toBeNull();
  });

  it('counts the characters of the search texts and saves them', async () => {
    const demo = loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/seo');

    const title = await screen.findByRole('textbox', { name: 'Заглавие в търсачките' });
    await user.clear(title);
    await user.type(title, 'Блогът на Мария');
    expect(screen.getByText('15 от 70 знака')).toBeInTheDocument();

    const description = screen.getByRole('textbox', { name: 'Описание' });
    await user.clear(description);
    await user.click(description);
    await user.paste('д'.repeat(162));
    expect(screen.getByText('С 2 знака повече от 160')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Запази' })).toBeDisabled();

    await user.clear(description);
    await user.type(description, 'Рецепти и разходки.');
    await user.click(screen.getByRole('button', { name: 'Запази' }));
    expect(
      (await screen.findAllByText('Текстовете за търсачките са запазени.')).length,
    ).toBeGreaterThan(0);
    expect(mockDb.getPage(demo.id, 'demo-blog', 'blog-home')?.page.seo).toMatchObject({
      title: 'Блогът на Мария',
      description: 'Рецепти и разходки.',
    });
  });

  it('leads step by step to an own domain', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/domain');

    const name = await screen.findByRole('textbox', { name: 'Вашият домейн' });
    await user.type(name, 'не домейн');
    await user.click(screen.getByRole('button', { name: 'Продължи' }));
    expect(
      await screen.findByText('Това не изглежда като домейн. Напишете например maria-blog.bg.'),
    ).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'maria-blog.bg');
    await user.click(screen.getByRole('button', { name: 'Продължи' }));
    const records = await screen.findByRole('table', { name: 'DNS записи за maria-blog.bg' });
    expect(within(records).getAllByRole('row')).toHaveLength(4);
    expect(
      within(records).getByRole('button', { name: 'Копирай стойността на запис A „@“' }),
    ).toBeInTheDocument();
    expect(document.querySelector('.manage-steps [aria-current="step"]')).toHaveTextContent(
      'Добавете записите при регистратора',
    );

    await user.click(screen.getByRole('button', { name: 'Провери' }));
    expect((await screen.findAllByText(/Записите още не се виждат/)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Провери' }));
    expect(await screen.findByText('Сайтът работи на maria-blog.bg.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Махни домейна' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Да се махне ли домейнът?' });
    await user.click(within(dialog).getByRole('button', { name: 'Махни домейна' }));
    expect(await screen.findByRole('textbox', { name: 'Вашият домейн' })).toBeInTheDocument();
  });

  it('shows the visits as a described chart and as a table', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/visitors');

    const chart = await screen.findByRole('img', { name: /Стълбова графика на посещенията/ });
    expect(chart.querySelectorAll('rect')).toHaveLength(30);
    expect(
      screen.getByRole('table', { name: 'Посещения по дни' }).querySelectorAll('tbody tr'),
    ).toHaveLength(30);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Период' }), '7');
    await waitFor(() =>
      expect(
        screen.getByRole('table', { name: 'Посещения по дни' }).querySelectorAll('tbody tr'),
      ).toHaveLength(7),
    );
    expect(screen.getByRole('table', { name: 'Най-разглеждани' })).toBeInTheDocument();
  });

  it('invites people, changes roles and removes a member after asking', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/team');

    const members = await screen.findByRole('table', { name: 'Хора' });
    expect(within(members).getByText(/Демо потребител/)).toHaveTextContent('(вие)');
    expect(within(members).getByText('Собственик')).toBeInTheDocument();

    await user.selectOptions(
      within(members).getByRole('combobox', { name: 'Роля на Иван Петров' }),
      'viewer',
    );
    await waitFor(() =>
      expect(within(members).getByRole('combobox', { name: 'Роля на Иван Петров' })).toHaveValue(
        'viewer',
      ),
    );

    const email = screen.getByRole('textbox', { name: 'Имейл' });
    await user.type(email, 'елена');
    await user.click(screen.getByRole('button', { name: 'Изпрати покана' }));
    expect(screen.getByText('Напишете имейл като ime@primer.bg.')).toBeInTheDocument();
    await user.clear(email);
    await user.type(email, 'elena@primer.bg');
    await user.click(screen.getByRole('button', { name: 'Изпрати покана' }));
    expect(await screen.findByText('elena@primer.bg – Редактор, чака отговор')).toBeInTheDocument();

    await user.click(within(members).getByRole('button', { name: 'Махни Иван Петров от екипа' }));
    const dialog = screen.getByRole('alertdialog', {
      name: 'Да се махне ли Иван Петров от екипа?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Махни' }));
    await waitFor(() => expect(within(members).queryByText('Иван Петров')).toBeNull());
    // The button that opened the dialog is gone with its row; focus goes to the panel heading.
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Екип' })).toHaveFocus(),
    );
  });

  it('turns feature modules on and off', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/modules');

    const events = await screen.findByRole('switch', { name: 'Събития' });
    expect(events).not.toBeChecked();
    await user.click(events);
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Събития' })).toBeChecked());
    expect(await screen.findByText('„Събития“ е включен.')).toBeInTheDocument();
  });

  it('shows a new API key once and adds an https webhook', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/advanced');

    await user.click(await screen.findByRole('button', { name: 'Създай ключ' }));
    expect(
      screen.getByText('Дайте име на ключа, например „Мобилно приложение“.'),
    ).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Име на ключа' }), 'Мобилно приложение');
    await user.click(screen.getByRole('button', { name: 'Създай ключ' }));
    const secret = await screen.findByRole('alert');
    expect(secret).toHaveTextContent('Копирайте го сега');
    expect(within(secret).getByRole('button', { name: 'Копирай новия ключ' })).toBeInTheDocument();
    expect(screen.getByText(/Мобилно приложение \(/)).toBeInTheDocument();

    const url = screen.getByRole('textbox', { name: 'Адрес (https)' });
    await user.type(url, 'http://primer.bg');
    await user.click(screen.getByRole('button', { name: 'Добави webhook' }));
    expect(screen.getByText(/започва с https:\/\//)).toBeInTheDocument();
    await user.clear(url);
    await user.type(url, 'https://hooks.primer.bg/ssb');
    await user.click(screen.getByRole('button', { name: 'Добави webhook' }));
    expect(
      await screen.findByText('https://hooks.primer.bg/ssb – при: публикуване'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Изтрий ключа „Мобилно приложение“' }));
    const dialog = screen.getByRole('alertdialog', {
      name: 'Да се изтрие ли ключът „Мобилно приложение“?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Изтрий' }));
    expect(await screen.findByText('Няма ключове.')).toBeInTheDocument();
  });
});
