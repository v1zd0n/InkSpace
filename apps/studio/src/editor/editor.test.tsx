import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { useEditorStore } from './editorStore';

describe('editor frame', () => {
  it('has a top bar, two named side panels and the preview as main content', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit');

    expect(await screen.findByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Моят блог – редактор · Sketch Site Builder'));

    const topBar = screen.getByRole('banner');
    expect(within(topBar).getByRole('link', { name: 'Към моите проекти' })).toBeInTheDocument();
    expect(within(topBar).getByRole('button', { name: 'Публикувай' })).toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Преглед на страницата' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Блокове' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Настройки' })).toBeInTheDocument();
  });

  it('opens the project in the editor store', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit');

    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    expect(useEditorStore.getState().projectId).toBe('demo-blog');
  });

  it('marks the editor as the current project page', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit');

    const projectNav = await screen.findByRole('navigation', { name: 'Проект' });
    expect(within(projectNav).getByRole('link', { name: 'Редактор' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('disables undo and redo while there is nothing to undo', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit');

    const history = await screen.findByRole('group', { name: 'История на промените' });
    expect(within(history).getByRole('button', { name: 'Отмени' })).toBeDisabled();
    expect(within(history).getByRole('button', { name: 'Повтори' })).toBeDisabled();
  });

  it('switches the preview device', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit');

    const view = await screen.findByRole('group', { name: 'Изглед' });
    expect(within(view).getByRole('radio', { name: 'Компютър' })).toBeChecked();

    await user.click(within(view).getByRole('radio', { name: 'Телефон' }));

    expect(within(view).getByRole('radio', { name: 'Телефон' })).toBeChecked();
    expect(useEditorStore.getState().device).toBe('phone');
  });

  it('has tabs for the layers and the block library in the left panel', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit');

    const panel = await screen.findByRole('complementary', { name: 'Блокове' });
    expect(within(panel).getByRole('tablist', { name: 'Блокове' })).toBeInTheDocument();
    expect(within(panel).getByText('Страницата още няма блокове.')).toBeVisible();

    await user.click(within(panel).getByRole('tab', { name: 'Добави блок' }));

    expect(within(panel).getByRole('tab', { name: 'Добави блок' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('shows "project not found" for a project that does not exist', async () => {
    loginAsDemo();
    renderApp('/p/missing/edit');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Проектът не е намерен' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Проектът не е намерен · Sketch Site Builder'));
  });

  it('opens the editor for the bare project address', async () => {
    loginAsDemo();
    const { router } = renderApp('/p/demo-blog');

    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    expect(router.state.location.pathname).toBe('/p/demo-blog/edit');
  });
});
