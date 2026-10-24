import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useEditorStore } from '../editor/editorStore';
import { loginAsDemo, renderApp } from '../test/renderApp';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const summary = () => document.querySelector('.sketch-summary')?.textContent ?? '';

async function openSketch() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/sketch');
  await screen.findByRole('heading', { level: 1, name: 'Скица на „Моят блог“' });
  await waitFor(() => expect(summary()).toBe('Листът е празен.'));
  const palette = screen.getByRole('region', { name: 'Готови фигури' });
  return { ...result, palette };
}

describe('drawing canvas by keyboard', () => {
  it('places a shape from the palette, moves and resizes it with the arrow keys', async () => {
    const { user, palette } = await openSketch();

    await user.click(within(palette).getByRole('button', { name: 'Снимка' }));
    const shape = await screen.findByRole('button', { name: /^Снимка, .*, 560 на 360$/ });
    await waitFor(() => expect(shape).toHaveFocus());
    await waitFor(() => expect(liveText()).toBe('Добавена фигура: Снимка.'));
    expect(shape).toHaveAccessibleDescription(/стрелките я местят/);

    await user.keyboard('{ArrowRight}{ArrowRight}');
    await waitFor(() => expect(liveText()).toBe('Снимка: 70, 50; 560 на 360.'));
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    await waitFor(() => expect(liveText()).toBe('Снимка: 70, 50; 560 на 370.'));
    expect(shape).toHaveAccessibleName(/560 на 370$/);
    expect(summary()).toMatch(/^На листа: 0 линии и 1 фигура\. Фигури: Снимка /);
  });

  it('undoes a whole series of key presses as one step, with the button and Ctrl+Z', async () => {
    const { user, palette } = await openSketch();
    await user.click(within(palette).getByRole('button', { name: 'Бутон' }));
    await screen.findByRole('button', { name: /^Бутон, / });
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');

    await user.click(screen.getByRole('button', { name: 'Отмени' }));
    expect(await screen.findByRole('button', { name: /^Бутон, / })).toBeInTheDocument();
    await waitFor(() => expect(liveText()).toBe('Отменено.'));

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(summary()).toBe('Листът е празен.'));
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    await waitFor(() => expect(summary()).toMatch(/1 фигура/));
  });

  it('removes a shape with Delete and moves focus to the next one', async () => {
    const { user, palette } = await openSketch();
    await user.click(within(palette).getByRole('button', { name: 'Заглавие' }));
    await user.click(within(palette).getByRole('button', { name: 'Текст' }));
    const heading = await screen.findByRole('button', { name: /^Заглавие, / });
    heading.focus();

    await user.keyboard('{Delete}');

    await waitFor(() => expect(screen.getByRole('button', { name: /^Текст, / })).toHaveFocus());
    expect(screen.queryByRole('button', { name: /^Заглавие, / })).not.toBeInTheDocument();
    await waitFor(() => expect(liveText()).toBe('Премахната фигура: Заглавие.'));
  });

  it('clears the sheet only after a confirmation', async () => {
    const { user, palette } = await openSketch();
    await user.click(within(palette).getByRole('button', { name: 'Меню' }));
    await screen.findByRole('button', { name: /^Меню, / });

    await user.click(screen.getByRole('button', { name: 'Изчисти листа' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Да се изчисти ли листът?' });
    await user.click(within(dialog).getByRole('button', { name: 'Изчисти' }));

    await waitFor(() => expect(summary()).toBe('Листът е празен.'));
    await waitFor(() => expect(liveText()).toBe('Листът е изчистен.'));
    expect(screen.getByRole('button', { name: 'Изчисти листа' })).toBeDisabled();
  });

  it('says how many groups the lines make when the groups are coloured', async () => {
    const { user } = await openSketch();
    await user.click(screen.getByRole('switch', { name: 'Оцвети групите' }));
    await waitFor(() =>
      expect(summary()).toBe('Листът е празен. Линиите образуват 0 групи (всяка в свой цвят).'),
    );
  });

  it('remembers the tremor setting and is a mode of the editor', async () => {
    const { user, router } = await openSketch();
    const tremor = screen.getByRole('switch', { name: 'Изглаждане при треперене на ръката' });

    await user.click(tremor);

    expect(tremor).toBeChecked();
    expect(window.localStorage.getItem('ssb.sketch.tremor')).toBe('on');
    // The old address leads to the editor in its sketch mode.
    expect(router.state.location.pathname).toBe('/p/demo-blog/edit');
    expect(router.state.location.search).toBe('?mode=sketch');
    const modes = screen.getByRole('group', { name: 'Режим' });
    expect(within(modes).getByRole('radio', { name: 'Скица' })).toBeChecked();
    const nav = screen.getByRole('navigation', { name: /проект/i });
    expect(within(nav).queryByRole('link', { name: 'Скица' })).not.toBeInTheDocument();

    await user.click(within(modes).getByRole('radio', { name: 'Блокове' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    await waitFor(() => expect(liveText()).toMatch(/^Режим „Блокове“/));
  });

  it('turns the sketch into the page in the editor, and undo brings the old page back', async () => {
    const { user, palette, router } = await openSketch();
    await user.click(within(palette).getByRole('button', { name: 'Заглавие' }));
    await user.click(within(palette).getByRole('button', { name: 'Снимка' }));
    await user.click(within(palette).getByRole('button', { name: 'Бутон' }));

    await user.click(screen.getByRole('button', { name: 'Превърни в страница' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Да се построи ли страницата от скицата?',
    });
    expect(dialog).toHaveAccessibleDescription(/Скицата става 3 блока/);
    await user.click(within(dialog).getByRole('button', { name: 'Построй страницата' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/p/demo-blog/edit');
    expect(screen.getByRole('radio', { name: 'Блокове' })).toBeChecked();
    const tree = screen.getByRole('tree', { name: 'Слоеве на страницата' });
    await waitFor(() =>
      expect(
        within(tree).getByRole('treeitem', { name: /^Заглавие, ниво 1: / }),
      ).toBeInTheDocument(),
    );
    expect(within(tree).getByRole('treeitem', { name: /^Снимка/ })).toBeInTheDocument();
    expect(
      within(tree).queryByRole('treeitem', { name: 'Секция: Начало' }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(liveText()).toMatch(/^Страницата е построена от скицата: 3 блока/));
    const heading = useEditorStore.getState().page!.root.children[0]!.children[0]!;
    expect(heading.meta).toMatchObject({ source: 'sketch', confidence: 1 });

    await user.click(screen.getByRole('button', { name: 'Отмени' }));
    await waitFor(() =>
      expect(within(tree).getByRole('treeitem', { name: 'Секция: Начало' })).toBeInTheDocument(),
    );
  });

  it('forgets the built page when people say no', async () => {
    const { user, palette } = await openSketch();
    await user.click(within(palette).getByRole('button', { name: 'Текст' }));
    await user.click(screen.getByRole('button', { name: 'Превърни в страница' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Отказ' }));
    expect(useEditorStore.getState().page!.root.children[0]!.type).toBe('section');
    expect(useEditorStore.getState().history.past).toHaveLength(0);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Скица на „Моят блог“' }),
    ).toBeInTheDocument();
  });
});
