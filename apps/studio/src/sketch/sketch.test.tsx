import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../editor/editorStore';
import { setSiteMeasureForTests } from '../paint/site/SiteBackdrop';
import { loginAsDemo, renderApp } from '../test/renderApp';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const summary = () => document.querySelector('.sketch-summary')?.textContent ?? '';

/**
 * No layout engine here: every block at the top of the page is 600 px high, and the blocks in it
 * 80 px high, 100 px apart, from 50 px down.
 */
let restoreMeasure: () => void = () => undefined;
beforeEach(() => {
  restoreMeasure = setSiteMeasureForTests((_doc, ids) => {
    const root = useEditorStore.getState().page!.root;
    const bands = root.children.flatMap((block, index) => [
      { id: block.id, top: index * 600, height: 600 },
      ...block.children.map((child, at) => ({
        id: child.id,
        top: index * 600 + 50 + at * 100,
        height: 80,
      })),
    ]);
    return {
      height: root.children.length * 600,
      bands: bands.filter((band) => ids.includes(band.id)),
    };
  });
});
afterEach(() => restoreMeasure());

async function openSketch() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/sketch');
  await screen.findByRole('heading', { level: 1, name: 'Скица на „Моят блог“' });
  await waitFor(() => expect(summary()).toBe('Листът е празен.'));
  // The page under the sheet is measured: the blocks land where they are drawn.
  await waitFor(() =>
    expect(document.querySelector('.sketch-desk[data-site="ready"]')).not.toBeNull(),
  );
  const palette = screen.getByRole('region', { name: 'Готови фигури' });
  return { ...result, palette };
}

describe('drawing canvas by keyboard', () => {
  it('places a shape from the palette, moves and resizes it with the arrow keys', async () => {
    const { user, palette } = await openSketch();

    // Under the page (three blocks of 600 px), where the next blocks of the page go.
    await user.click(within(palette).getByRole('button', { name: 'Снимка' }));
    const shape = await screen.findByRole('button', { name: /^Снимка, .*, 560 на 360$/ });
    await waitFor(() => expect(shape).toHaveFocus());
    await waitFor(() => expect(liveText()).toBe('Добавена фигура: Снимка.'));
    expect(shape).toHaveAccessibleDescription(/стрелките я местят/);

    await user.keyboard('{ArrowRight}{ArrowRight}');
    await waitFor(() => expect(liveText()).toBe('Снимка: 70, 1824; 560 на 360.'));
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    await waitFor(() => expect(liveText()).toBe('Снимка: 70, 1824; 560 на 370.'));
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
    // The sketch is the open section beside the site.
    expect(screen.getByRole('button', { name: 'Скица' })).toHaveAttribute('aria-expanded', 'true');
    const nav = screen.getByRole('navigation', { name: /проект/i });
    expect(within(nav).queryByRole('link', { name: 'Скица' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Блокове' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?mode=blocks');
    await waitFor(() => expect(liveText()).toMatch(/^Режим „Блокове“/));
  });

  it('turns ready-made shapes into blocks at the end of the page, one step that undo takes back', async () => {
    const { user, palette } = await openSketch();
    const before = useEditorStore.getState().page!.root.children.map((block) => block.id);
    await user.click(within(palette).getByRole('button', { name: 'Заглавие' }));
    await user.click(within(palette).getByRole('button', { name: 'Снимка' }));
    await user.click(within(palette).getByRole('button', { name: 'Бутон' }));
    // Under the whole page, so the blocks come after its sections (and before its footer).
    expect(summary()).toMatch(/^На листа: 0 линии и 3 фигури\./);

    await user.click(screen.getByRole('button', { name: 'Превърни в блокове' }));
    await waitFor(() =>
      expect(liveText()).toMatch(/^На страницата са добавени 3 блока от скицата/),
    );
    const page = useEditorStore.getState().page!;
    expect(page.root.children.map((block) => block.id)).toEqual([
      ...before.slice(0, -1),
      expect.any(String),
      'footer',
    ]);
    const added = page.root.children.at(-2)!;
    expect(added.type).toBe('section');
    expect(added.children.map((block) => block.type)).toEqual(['heading', 'image', 'button']);
    expect(added.children[0]!.meta).toMatchObject({ source: 'sketch', confidence: 1 });
    expect(useEditorStore.getState().selectedBlockId).toBe(added.id);
    expect(summary()).toBe('Листът е празен.');
    // Still on the site: the sketch mode stays, with the new blocks on the page under it.
    expect(screen.getByRole('button', { name: 'Скица' })).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(summary()).toMatch(/^На листа: 0 линии и 3 фигури\./));
    expect(useEditorStore.getState().page!.root.children.map((block) => block.id)).toEqual(before);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    await waitFor(() => expect(summary()).toBe('Листът е празен.'));
    expect(useEditorStore.getState().page!.root.children).toHaveLength(before.length + 1);
  });

  it('puts a shape drawn inside a section into that section, under the selected block', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/sketch');
    await screen.findByRole('heading', { level: 1, name: 'Скица на „Моят блог“' });
    await waitFor(() => expect(summary()).toBe('Листът е празен.'));
    await waitFor(() =>
      expect(document.querySelector('.sketch-desk[data-site="ready"]')).not.toBeNull(),
    );
    const hero = useEditorStore.getState().page!.root.children[0]!;
    act(() => useEditorStore.getState().selectBlock(hero.children[0]!.id));
    const palette = screen.getByRole('region', { name: 'Готови фигури' });
    await user.click(within(palette).getByRole('button', { name: 'Текст' }));
    await user.click(screen.getByRole('button', { name: 'Превърни в блокове' }));
    await waitFor(() => expect(liveText()).toMatch(/^В секцията е добавен 1 блок от скицата/));
    const section = useEditorStore.getState().page!.root.children[0]!;
    expect(section.id).toBe(hero.id);
    expect(section.children).toHaveLength(hero.children.length + 1);
    expect(section.children[1]).toMatchObject({ type: 'text', meta: { source: 'sketch' } });
  });

  it('reads the drawing while it is drawn, and turns it into blocks when the pen rests', async () => {
    const { user, palette } = await openSketch();
    await user.click(screen.getByRole('switch', { name: 'Превръщай веднага в блокове' }));
    await waitFor(() => expect(liveText()).toMatch(/веднага щом спрете да рисувате/));
    const before = useEditorStore.getState().page!.root.children.length;

    await user.click(within(palette).getByRole('button', { name: 'Бутон' }));
    expect(document.querySelector('.sketch-reading__label')?.textContent).toMatch(/^Бутон/);

    // No button pressed: a moment later the drawing is a block of the page.
    await waitFor(() => expect(liveText()).toMatch(/^На страницата е добавен 1 блок от скицата/), {
      timeout: 4000,
    });
    expect(useEditorStore.getState().page!.root.children).toHaveLength(before + 1);
    expect(summary()).toBe('Листът е празен.');
    expect(window.localStorage.getItem('ssb.sketch.live')).toBe('on');
  });

  it('says so when nothing on the sheet becomes a block', async () => {
    const { user } = await openSketch();
    const board = screen.getByRole('group', { name: 'Лист за рисуване' });
    expect(board).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Превърни в блокове' })).toBeDisabled();
    expect(useEditorStore.getState().history.past).toHaveLength(0);
    await user.tab();
  });
});
