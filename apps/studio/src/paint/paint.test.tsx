import 'fake-indexeddb/auto';

import { type PaintAction, summarize } from '@ssb/paint';
import { type Block, walk } from '@ssb/schema';
import { screen, waitFor, within } from '@testing-library/react';
import { createStore } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../editor/editorStore';
import { i18n } from '../i18n';
import { installFakeCanvas } from '../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { createPaintingStorage, type Painting, paintingStorage } from './paintingStorage';
import { paintingPoint } from './PaintStage';
import { describePainting } from './paintTexts';
import { toolPicture } from './toolArt';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const description = () => document.querySelector('.paint-desk .sketch-summary')?.textContent ?? '';

let uninstall: () => void = () => undefined;
beforeEach(async () => {
  uninstall = installFakeCanvas();
  // Every test starts without paintings (they are kept in IndexedDB between renders).
  for (const item of await paintingStorage.list('demo-blog')) {
    await paintingStorage.remove('demo-blog', item.id);
  }
});
afterEach(() => uninstall());

async function openPaint() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/edit?mode=paint');
  await screen.findByRole(
    'heading',
    { level: 1, name: 'Рисунка за „Моят блог“' },
    { timeout: 5000 },
  );
  // The mode paints over the site first; these tests paint pictures of their own.
  expect(screen.getByRole('radio', { name: 'Върху сайта' })).toBeChecked();
  await result.user.click(screen.getByRole('radio', { name: 'Отделна снимка' }));
  await waitFor(() => expect(description()).toBe('Рисунка 1600 на 900, бял фон. Още е празна.'));
  const cursor = screen.getByRole('button', { name: 'Курсор за рисуване' });
  return { ...result, cursor };
}

const images = (blocks: readonly Block[]) => {
  const found: Block[] = [];
  for (const block of blocks)
    walk(block, (child) => void (child.type === 'image' && found.push(child)));
  return found;
};

describe('the paint mode', () => {
  it('is the third mode of the editor, with every tool named', async () => {
    const { router } = await openPaint();
    expect(screen.getByRole('button', { name: 'Рисунка' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(router.state.location.search).toBe('?mode=paint');
    const tools = screen.getByRole('group', { name: 'Инструмент' });
    expect(
      within(tools)
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value')),
    ).toEqual([
      'brush',
      'line',
      'shape',
      'burst',
      'fill',
      'text',
      'select',
      'eyedropper',
      'eraser',
    ]);
    // The hand, the voice and the swarm are in "Ръка и глас", beside "Рисунка".
    expect(
      within(document.querySelector<HTMLElement>('.dock-section[data-section="live"]')!)
        .getAllByRole('radio', { name: /^(Ръка|Глас|Частици)$/, hidden: true })
        .map((radio) => radio.getAttribute('value')),
    ).toEqual(['hand', 'voice', 'particles']);
    expect(screen.getByRole('group', { name: 'Вид четка' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Неон' })).toBeInTheDocument();
  });

  it('paints a stroke with the keyboard, and undoes and redoes it', async () => {
    const { user, cursor } = await openPaint();
    cursor.focus();
    expect(cursor).toHaveAccessibleDescription(/Още е празна\. Стрелките местят курсора/);

    await user.keyboard(' ');
    await waitFor(() => expect(liveText()).toMatch(/^Четката е спусната/));
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}');
    await waitFor(() => expect(liveText()).toBe('820, 460 – в средата'));
    await user.keyboard(' ');
    await waitFor(() =>
      expect(description()).toBe('Рисунка 1600 на 900, бял фон. На нея: 1 щрих. Цветове: черно.'),
    );

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(description()).toMatch(/Още е празна/));
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    await waitFor(() => expect(description()).toMatch(/1 щрих/));
  });

  it('draws a shape between two presses of Enter', async () => {
    const { user, cursor } = await openPaint();
    await user.click(screen.getByRole('radio', { name: 'Фигура' }));
    await user.click(screen.getByRole('radio', { name: 'Звезда' }));
    cursor.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(liveText()).toMatch(/^Начало: 800, 450/));
    await user.keyboard('{Shift>}{ArrowRight}{ArrowDown}{/Shift}');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(liveText()).toBe('Фигурата е нарисувана.'));
    expect(description()).toMatch(/На нея: 1 звезда\./);

    // A second press in the same place draws nothing.
    await user.keyboard('{Enter}{Enter}');
    await waitFor(() => expect(liveText()).toMatch(/нищо не е нарисувано/));
  });

  it('fills, picks a colour and writes text where the cursor is', async () => {
    const { user, cursor } = await openPaint();
    await user.click(screen.getByRole('button', { name: 'Цвят #ff5a5a' }));
    expect(screen.getByRole('button', { name: 'Цвят #ff5a5a' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('radio', { name: 'Кофа' }));
    cursor.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(description()).toMatch(/1 запълване/));

    await user.click(screen.getByRole('button', { name: 'Цвят #2a2522' }));
    await user.click(screen.getByRole('radio', { name: 'Капкомер' }));
    cursor.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(liveText()).toBe('Капкомерът взе цвят #ff5a5a.'));
    expect(
      within(screen.getByRole('group', { name: 'Инструмент' })).getByRole('radio', {
        name: 'Четка',
      }),
    ).toBeChecked();
    expect(screen.getByRole('button', { name: 'Цвят #ff5a5a' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('radio', { name: 'Текст' }));
    cursor.focus();
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Текст в рисунката' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Текст' }), 'Добре дошли');
    await user.click(within(dialog).getByRole('button', { name: 'Напиши' }));
    await waitFor(() => expect(description()).toMatch(/текст „Добре дошли“/));
    expect(liveText()).toBe('Написано: „Добре дошли“.');
  });

  it('puts the painting on the page as a picture with its description', async () => {
    const { user, cursor } = await openPaint();
    cursor.focus();
    await user.keyboard(' {ArrowRight} ');
    await waitFor(() => expect(description()).toMatch(/1 щрих/));
    const before = images(useEditorStore.getState().page!.root.children).length;

    await user.click(screen.getByRole('button', { name: 'Сложи в сайта' }));
    const dialog = await screen.findByRole('dialog', { name: 'Сложи рисунката в сайта' });
    await within(dialog).findByText('Рисунката е готова.');
    expect(
      within(dialog).getByRole('radio', { name: 'Като нова снимка на страницата' }),
    ).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Сложи в сайта' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Напишете описание');

    await user.type(
      within(dialog).getByRole('textbox', { name: 'Описание на снимката' }),
      'Слънце над морето',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Сложи в сайта' }));

    await waitFor(() => expect(liveText()).toBe('Рисунката е на страницата като нова снимка.'));
    const added = images(useEditorStore.getState().page!.root.children);
    expect(added).toHaveLength(before + 1);
    const picture = added.find((block) => block.props.alt === 'Слънце над морето')!;
    expect(picture.props).toMatchObject({ decorative: false });
    expect(String(picture.props.src)).not.toBe('');
    expect(useEditorStore.getState().selectedBlockId).toBe(picture.id);
    // The next time it goes into the same picture.
    expect(await screen.findByRole('button', { name: 'Обнови в сайта' })).toBeInTheDocument();
  });

  it('keeps the paintings of the project and starts new ones', async () => {
    const { user } = await openPaint();
    await user.click(screen.getByRole('button', { name: 'Нова рисунка' }));
    await waitFor(() => expect(liveText()).toBe('Започната е нова рисунка.'));
    const side = screen.getByRole('complementary', { name: 'Рисунка' });
    const list = within(side).getByRole('list');
    await waitFor(() =>
      expect(
        within(list).getAllByRole('button', { name: /^Рисунка 2|^Първа рисунка/ }),
      ).toHaveLength(2),
    );
    await user.click(screen.getByRole('button', { name: 'Изтрий „Първа рисунка“' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Да се изтрие ли рисунката?' });
    await user.click(within(confirm).getByRole('button', { name: 'Изтрий' }));
    await waitFor(() => expect(liveText()).toBe('„Първа рисунка“ е изтрита.'));
  });
});

describe('parts of the paint mode', () => {
  it('has a drawn picture of every tool and brush', () => {
    for (const tool of [
      'brush',
      'line',
      'shape',
      'burst',
      'fill',
      'text',
      'select',
      'eyedropper',
      'eraser',
      'particles',
      'hand',
      'voice',
    ])
      expect(toolPicture(`tool-${tool}`), tool).toBeDefined();
    for (const brush of ['brush', 'pen', 'pencil', 'marker', 'calligraphy', 'spray', 'neon'])
      expect(toolPicture(`brush-${brush}`), brush).toBeDefined();
    expect(toolPicture('tool-nothing')).toBeUndefined();
  });

  it('turns a pointer position into a point of the painting', () => {
    expect(
      paintingPoint(
        { clientX: 150, clientY: 75 },
        { left: 100, top: 50, width: 400, height: 225 },
        { width: 1600, height: 900 },
      ),
    ).toEqual({
      x: 200,
      y: 100,
    });
  });

  it('describes a painting in words that agree', () => {
    const t = i18n.getFixedT('bg');
    const actions: PaintAction[] = [
      { tool: 'shape', kind: 'star', color: '#ffd45a', filled: true },
      { tool: 'shape', kind: 'star', color: '#ffd45a', filled: false },
      { tool: 'line', kind: 'wave', color: '#2f5bc4' },
    ];
    expect(
      describePainting(t, summarize(actions), {
        width: 512,
        height: 512,
        background: 'transparent',
      }),
    ).toBe('Рисунка 512 на 512 без фон. На нея: 1 линия; 2 звезди. Цветове: жълто, синьо.');
    expect(
      describePainting(t, summarize([]), { width: 100, height: 50, background: '#1e5a46' }),
    ).toBe('Рисунка 100 на 50, зелен фон. Още е празна.');
  });

  it('keeps paintings in the browser, newest first, and forgets them', async () => {
    const storage = createPaintingStorage(() => createStore('test-paintings-1', 'paintings'));
    const painting = (id: string, updatedAt: number): Painting => ({
      id,
      name: id,
      width: 10,
      height: 10,
      background: '#ffffff',
      image: null,
      actions: [{ tool: 'erase' }],
      updatedAt,
    });
    await storage.save('p1', painting('a', 1));
    await storage.save('p1', painting('b', 2));
    expect((await storage.list('p1')).map((item) => item.id)).toEqual(['b', 'a']);
    expect(await storage.load('p1', 'a')).toMatchObject({ id: 'a', actions: [{ tool: 'erase' }] });
    expect(await storage.list('p2')).toEqual([]);
    await storage.remove('p1', 'b');
    expect((await storage.list('p1')).map((item) => item.id)).toEqual(['a']);
    expect(await storage.load('p1', 'b')).toBeNull();
  });
});
