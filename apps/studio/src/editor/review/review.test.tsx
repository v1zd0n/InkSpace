import { newBlock, registry } from '@ssb/blocks';
import { applyOps, createPage, findBlock } from '@ssb/schema';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
import { useDock } from '../dock/dockStore';
import { useEditorStore } from '../editorStore';
import {
  confirmOperation,
  isUncertain,
  nextUncertain,
  possibleTypes,
  replaceTypeOperations,
  uncertainIds,
} from './uncertain';

const unsure = (type: string, id: string, alternatives: string[], props = {}) =>
  newBlock(type, {
    id,
    props,
    meta: { source: 'sketch', confidence: 0.4, alternatives },
  });

function samplePage() {
  return createPage({
    id: 'p',
    title: 'Скица',
    children: [
      newBlock('section', {
        id: 'top',
        children: [
          unsure('text', 'words', ['heading', 'button', 'section'], { text: 'Добре дошли' }),
          newBlock('image', { id: 'sure', meta: { source: 'sketch', confidence: 0.9 } }),
          unsure('button', 'cta', ['image']),
        ],
      }),
    ],
  });
}

describe('unsure blocks', () => {
  it('are the blocks from a sketch below 60 % confidence, in reading order', () => {
    const page = samplePage();
    expect(uncertainIds(page)).toEqual(['words', 'cta']);
    expect(isUncertain(newBlock('text', { meta: { confidence: 0.1 } }))).toBe(false);
  });

  it('are visited in turn, going round in both directions', () => {
    const ids = ['a', 'b', 'c'];
    expect(nextUncertain(ids, null)).toBe('a');
    expect(nextUncertain(ids, 'c')).toBe('a');
    expect(nextUncertain(ids, 'a', 'previous')).toBe('c');
    expect(nextUncertain(ids, 'x', 'previous')).toBe('c');
    expect(nextUncertain([], 'a')).toBeNull();
  });

  it('offer only the types that fit where the block is', () => {
    // A section cannot go inside a section.
    expect(possibleTypes(samplePage(), 'words', registry)).toEqual(['heading', 'button']);
    expect(possibleTypes(samplePage(), 'missing', registry)).toEqual([]);
  });

  it('change type in place, keeping the id and the text, as one undoable list', () => {
    const page = samplePage();
    const { page: next, inverses } = applyOps(
      page,
      replaceTypeOperations(page, 'words', 'heading', registry),
    );
    const block = findBlock(next, 'words');
    expect(block?.index).toBe(0);
    expect(block?.block).toMatchObject({
      type: 'heading',
      props: { text: 'Добре дошли', level: 2 },
      meta: { source: 'sketch' },
    });
    expect(isUncertain(block!.block)).toBe(false);
    expect(applyOps(next, inverses).page).toEqual(page);
  });

  it('are confirmed by removing the doubt from their meta', () => {
    const { page } = applyOps(samplePage(), [confirmOperation('cta')]);
    expect(findBlock(page, 'cta')?.block.meta).toEqual({ source: 'sketch' });
  });
});

describe('"Did you mean…?" in the editor', () => {
  async function openWithUnsureBlocks() {
    loginAsDemo();
    // Every section on the right of the site (the layout before the sections were split).
    useDock.getState().moveAll('right');
    const result = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    await screen.findByRole('treeitem', { name: 'Секция: Начало' });
    act(() => {
      const { page, apply } = useEditorStore.getState();
      apply(
        [
          {
            type: 'insert',
            parentId: 'hero',
            index: 0,
            block: unsure('text', 'guess', ['heading', 'button'], { text: 'Добре дошли' }),
          },
        ],
        'тест',
      );
      return page;
    });
    return result;
  }

  it('marks unsure blocks in words, jumps to them with F8 and changes their type', async () => {
    const { user } = await openWithUnsureBlocks();
    const blocksPanel = screen.getByRole('complementary', { name: 'Блокове' });
    expect(
      await within(blocksPanel).findByText('1 блок от скицата чака проверка.'),
    ).toBeInTheDocument();
    const tree = screen.getByRole('tree', { name: 'Слоеве на страницата' });
    expect(
      within(tree).getByRole('treeitem', { name: 'Текст: Добре дошли, несигурно' }),
    ).toBeInTheDocument();

    await user.keyboard('{F8}');
    const review = await screen.findByRole('region', { name: 'Дали имахте предвид…?' });
    await waitFor(() =>
      expect(within(review).getByRole('heading', { name: 'Дали имахте предвид…?' })).toHaveFocus(),
    );
    expect(review).toHaveTextContent('сигурна само на 40 %');
    await waitFor(() =>
      expect(document.getElementById('ssb-live-polite')?.textContent ?? '').toMatch(
        /Несигурен блок 1 от 1: Текст/,
      ),
    );

    await user.click(within(review).getByRole('button', { name: 'Не, това е „Заглавие“' }));

    const block = findBlock(useEditorStore.getState().page!, 'guess')!.block;
    expect(block).toMatchObject({ type: 'heading', props: { text: 'Добре дошли' } });
    expect(screen.queryByRole('region', { name: 'Дали имахте предвид…?' })).not.toBeInTheDocument();
    expect(within(blocksPanel).queryByText(/чака проверка/)).not.toBeInTheDocument();
    // The blocks open again (their tree is drawn anew) with focus on the block.
    await waitFor(() =>
      expect(
        within(screen.getByRole('tree', { name: 'Слоеве на страницата' })).getByRole('treeitem', {
          name: /^Заглавие, ниво 2: Добре дошли$/,
        }),
      ).toHaveFocus(),
    );

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() =>
      expect(findBlock(useEditorStore.getState().page!, 'guess')!.block.type).toBe('text'),
    );
  });

  it('confirms a block with "Yes", and says when there is nothing left to check', async () => {
    const { user } = await openWithUnsureBlocks();
    await user.click(screen.getByRole('button', { name: 'Към следващия' }));
    const review = await screen.findByRole('region', { name: 'Дали имахте предвид…?' });

    await user.click(within(review).getByRole('button', { name: 'Да, това е „Текст“' }));

    expect(isUncertain(findBlock(useEditorStore.getState().page!, 'guess')!.block)).toBe(false);
    await user.keyboard('{F8}');
    await waitFor(() =>
      expect(document.getElementById('ssb-live-polite')?.textContent).toBe(
        'Няма несигурни блокове.',
      ),
    );
  });
});
