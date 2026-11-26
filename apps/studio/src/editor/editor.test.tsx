import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { useDock } from './dock/dockStore';
import { useEditorStore } from './editorStore';

describe('editor frame', () => {
  it('has a top bar, the sections beside the site and the preview as main content', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');

    expect(await screen.findByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Моят блог – редактор · InkSpace'));

    const topBar = screen.getByRole('banner');
    expect(within(topBar).getByRole('link', { name: 'Към моите проекти' })).toBeInTheDocument();
    expect(within(topBar).getByRole('button', { name: 'Публикувай' })).toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Преглед на страницата' })).toBeInTheDocument();
    // The sections open one at a time from their buttons, one under the other.
    expect(screen.getByRole('complementary', { name: 'Блокове' })).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'Настройки' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    expect(screen.getByRole('complementary', { name: 'Настройки' })).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'Блокове' })).not.toBeInTheDocument();
  });

  it('opens the project and its home page in the editor store', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit?mode=blocks');

    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    expect(useEditorStore.getState()).toMatchObject({
      projectId: 'demo-blog',
      pageVersion: 1,
      page: { id: 'blog-home' },
    });
  });

  it('shows the page in the live preview and names the block selected there', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');

    const frame = (await screen.findByTitle(
      'Преглед на страницата „Блогът на Мария“',
    )) as HTMLIFrameElement;
    expect(frame.getAttribute('srcdoc')).toContain('Блогът на Мария');

    // The preview starts listening right after it shows; until then a message would be lost,
    // so the click in the preview is repeated until the selection shows.
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const settings = screen.getByRole('complementary', { name: 'Настройки' });
    await waitFor(() => {
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            data: { source: 'ssb-preview', type: 'select', blockId: 'hero-photo' },
            source: frame.contentWindow,
          }),
        );
      });
      expect(within(settings).getByText('Избран блок: Снимка')).toBeInTheDocument();
    });
  });

  it('goes from a selected block to sketching or painting on the same site', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    act(() => useEditorStore.getState().selectBlock('hero-photo'));
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const settings = screen.getByRole('complementary', { name: 'Настройки' });

    await user.click(within(settings).getByRole('button', { name: 'Рисувай върху него' }));
    expect(screen.getByRole('button', { name: 'Рисунка' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // Painting is where the editor starts, so the address needs no ?mode= for it.
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(useEditorStore.getState().selectedBlockId).toBe('hero-photo');
    await waitFor(() =>
      expect(document.getElementById('ssb-live-polite')?.textContent).toMatch(
        /^Режим „Рисунка“: рисувайте върху сайта/,
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Блокове' }));
    await waitFor(() => expect(router.state.location.search).toBe('?mode=blocks'));
    // The address changes before the editor draws the new mode; wait until the sections follow it.
    await waitFor(() => expect(useDock.getState().followed).toBe('blocks'));
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const again = await screen.findByRole('complementary', { name: 'Настройки' });
    await user.click(await within(again).findByRole('button', { name: 'Скицирай блокове тук' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Скица' })).toHaveAttribute(
        'aria-expanded',
        'true',
      ),
    );
  });

  it('opens another page of the project with ?page=', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit?page=blog-home&mode=blocks');

    await screen.findByTitle('Преглед на страницата „Блогът на Мария“');
    expect(useEditorStore.getState().page?.id).toBe('blog-home');
  });

  it('marks the editor as the current project page', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit?mode=blocks');

    const projectNav = await screen.findByRole('navigation', { name: 'Проект' });
    expect(within(projectNav).getByRole('link', { name: 'Редактор' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('disables undo and redo while there is nothing to undo', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit?mode=blocks');

    const history = await screen.findByRole('group', { name: 'История на промените' });
    expect(within(history).getByRole('button', { name: 'Отмени' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(history).getByRole('button', { name: 'Повтори' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('switches the preview device', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');

    const view = await screen.findByRole('group', { name: 'Изглед' });
    expect(within(view).getByRole('radio', { name: 'Компютър' })).toBeChecked();

    await user.click(within(view).getByRole('radio', { name: 'Телефон' }));

    expect(within(view).getByRole('radio', { name: 'Телефон' })).toBeChecked();
    expect(useEditorStore.getState().device).toBe('phone');
  });

  it('has tabs for the layers and the block library in the left panel', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');

    const panel = await screen.findByRole('complementary', { name: 'Блокове' });
    expect(within(panel).getByRole('tablist', { name: 'Блокове' })).toBeInTheDocument();
    expect(within(panel).getByRole('tree', { name: 'Слоеве на страницата' })).toBeVisible();

    await user.click(within(panel).getByRole('tab', { name: 'Добави блок' }));

    expect(within(panel).getByRole('tab', { name: 'Добави блок' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('shows "project not found" for a project that does not exist', async () => {
    loginAsDemo();
    renderApp('/p/missing/edit?mode=blocks');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Проектът не е намерен' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Проектът не е намерен · InkSpace'));
  });

  it('opens the editor for the bare project address', async () => {
    loginAsDemo();
    const { router } = renderApp('/p/demo-blog');

    // It opens painting on the site, where the editor starts.
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    expect(router.state.location.pathname).toBe('/p/demo-blog/edit');
  });
});
