import { act, screen, within, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { alphaBrush } from './alphaBrush';
import { matchesSearch } from './CommandPalette';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { useEditorStore } from '../editor/editorStore';

describe('precise editing tools', () => {
  it('restores original colours and alpha along a continuous path, leaving outside pixels intact', () => {
    const original = new Uint8ClampedArray(20 * 20 * 4).fill(123);
    const pixels = original.slice();
    alphaBrush(pixels, original, 20, 20, [3, 10], [17, 10], 2, false);
    expect(pixels[(10 * 20 + 10) * 4 + 3]).toBe(0);
    expect(pixels[3]).toBe(123);
    alphaBrush(pixels, original, 20, 20, [3, 10], [17, 10], 2, true);
    expect(pixels).toEqual(original);
    alphaBrush(pixels, original, 20, 20, [-50, -50], [-20, -20], 2, false);
    expect(pixels).toEqual(original);
  });
  it('matches every word in either language without case sensitivity', () => {
    expect(matchesSearch('Добави Изображение', 'изобр ДОБАВИ')).toBe(true);
    expect(matchesSearch('Add Image', 'image add')).toBe(true);
    expect(matchesSearch('Add Image', 'delete image')).toBe(false);
  });
  it('opens with Ctrl+K, searches content, inserts a block and supports undo', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { name: 'Моят блог', level: 1 });
    await user.keyboard('{Control>}k{/Control}');
    let dialog = screen.getByRole('dialog', { name: 'Намери действие' });
    await user.type(within(dialog).getByRole('searchbox'), 'Блогът на Мария');
    expect(
      within(dialog)
        .getAllByRole('button')
        .some((button) => button.textContent?.includes('Елемент:')),
    ).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: 'Затвори' }));
    await user.click(screen.getByRole('button', { name: /Намери действие/ }));
    dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('searchbox'), 'Добави Изображение');
    const before = JSON.stringify(useEditorStore.getState().page);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(JSON.stringify(useEditorStore.getState().page)).not.toBe(before);
    act(() => useEditorStore.getState().undo());
    expect(JSON.stringify(useEditorStore.getState().page)).toBe(before);
  });
});
