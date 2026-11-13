import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Drawing } from '@ssb/paint';
import { newBlock } from '@ssb/blocks';
import { createPage, walk } from '@ssb/schema';
import { describe, expect, it } from 'vitest';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { useEditorStore } from '../editor/editorStore';
import { insertReusable, reusableBlock } from './blocks';
import { selectionScope, scopedOperations } from './selection';
import { duplicateProject, listWorkspace, saveWorkspace } from './api';
import { useWorkspace } from './WorkspaceDialog';
import { artworkMatches, artworkScope } from './artworkScope';
import { ArtworkEditButton } from './ArtworkEditButton';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { useArtworkScope } from './artworkScope';
import { useAssistantStore } from '../editor/assistant/assistantStore';

const artwork: Drawing = {
  id: 'cat',
  name: 'Cat',
  box: { x: 0, y: 0, width: 200, height: 200 },
  rotation: 0,
  style: { kind: 'illustration' },
  strokes: [],
  image: {
    dataUrl: 'data:image/png;base64,YQ==',
    width: 64,
    height: 64,
    prompt: 'a cat',
    model: 'test',
  },
};

describe('workspace tools', () => {
  it('captures an artwork identity and refuses a changed or deleted original', async () => {
    const drawing = artwork;
    const scope = artworkScope(drawing, [10, 20, 30, 40]);
    expect(artworkMatches([drawing], scope)).toBe(true);
    expect(artworkMatches([{ ...drawing, name: 'Changed' }], scope)).toBe(false);
    expect(artworkMatches([], scope)).toBe(false);
  });
  it('queues a region edit for review without changing the original painting', async () => {
    usePaintBridge.setState({ drawings: [artwork] });
    render(<ArtworkEditButton drawing={artwork} />);
    fireEvent.click(screen.getByRole('button', { name: 'Промени област с охлюва' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Отляво'), { target: { value: '25' } });
    fireEvent.change(within(dialog).getByLabelText('Ширина'), { target: { value: '40' } });
    fireEvent.change(within(dialog).getByLabelText('Какво да се промени?'), {
      target: { value: 'Добави синя панделка' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Предложи промяна' }));
    expect(useArtworkScope.getState().target?.region).toEqual([25, 0, 40, 100]);
    expect(useAssistantStore.getState().request).toBe('Добави синя панделка');
    expect(usePaintBridge.getState().drawings).toEqual([artwork]);
    useArtworkScope.setState({ target: null });
    usePaintBridge.setState({ drawings: [] });
    useAssistantStore.getState().reset();
  });
  it('creates unique subtree ids and rewrites only colliding internal anchors', () => {
    const section = newBlock('section', {
      id: 'intro',
      props: { anchor: 'intro' },
      children: [newBlock('button', { id: 'link', props: { href: '#intro' } })],
    });
    const page = createPage({ id: 'home', title: 'Home', children: [section] });
    const cloned = reusableBlock(section, page);
    const ids: string[] = [];
    walk(cloned, (b) => {
      ids.push(b.id);
    });
    expect(ids).not.toContain('intro');
    expect(new Set(ids).size).toBe(ids.length);
    expect(cloned.props.anchor).toBe('intro-2');
    expect(cloned.children[0]?.props.href).toBe('#intro-2');
    expect(section.props.anchor).toBe('intro');
  });
  it('rejects changes outside the selection and stale selections', () => {
    const page = createPage({
      id: 'home',
      title: 'Home',
      children: [
        newBlock('section', {
          id: 'a',
          children: [newBlock('heading', { id: 'title', props: { text: 'One' } })],
        }),
        newBlock('section', { id: 'b' }),
      ],
    });
    const scope = selectionScope(page, 'a')!;
    expect(
      scopedOperations(page, scope, [{ type: 'updateProps', id: 'title', patch: { text: 'Two' } }]),
    ).toBe(true);
    expect(scopedOperations(page, scope, [{ type: 'remove', id: 'b' }])).toBe(false);
    expect(
      scopedOperations(page, scope, [
        { type: 'move', id: 'a', newParentId: page.root.id, index: 1 },
      ]),
    ).toBe(false);
    const changed = structuredClone(page);
    changed.root.children[0]!.props.label = 'Changed';
    expect(scopedOperations(changed, scope, [])).toBe(false);
  });
  it('saves a named version and personal section and duplicates the actual project through the API', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { name: 'Моят блог', level: 1 });
    const page = useEditorStore.getState().page!;
    await saveWorkspace('demo-blog', {
      kind: 'section',
      name: 'My hero',
      data: page.root.children[0]!,
    });
    expect(
      (await listWorkspace('demo-portfolio', 'section')).items.map((item) => item.name),
    ).toContain('My hero');
    await saveWorkspace('demo-blog', { kind: 'version', name: 'Before', data: {} });
    expect((await listWorkspace('demo-blog', 'version')).items[0]?.name).toBe('Before');
    const copied = await duplicateProject('demo-blog', 'Copy');
    expect(copied.id).not.toBe('demo-blog');
    const before = page.root.children.length;
    act(() => {
      insertReusable(page.root.children[0]!, 'Reuse');
    });
    expect(useEditorStore.getState().page!.root.children).toHaveLength(before + 1);
    act(() => {
      useEditorStore.getState().undo();
    });
    expect(useEditorStore.getState().page!.root.children).toHaveLength(before);
  });
  it('opens the library and adds a saved section with one undoable insertion', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { name: 'Моят блог', level: 1 });
    const page = useEditorStore.getState().page!;
    const count = page.root.children.length;
    await saveWorkspace('demo-blog', {
      kind: 'section',
      name: 'Reusable',
      data: newBlock('section', {
        children: [newBlock('text', { props: { text: 'A saved section' } })],
      }),
    });
    act(() => useWorkspace.getState().show('section'));
    const dialog = await screen.findByRole('dialog', { name: 'Библиотека' });
    await user.click(await within(dialog).findByRole('button', { name: 'Reusable' }));
    await user.click(within(dialog).getByRole('button', { name: 'Добави в страницата' }));
    await waitFor(() =>
      expect(useEditorStore.getState().page!.root.children).toHaveLength(count + 1),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
