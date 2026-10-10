import { defaultTokens } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { SiteData } from '../../api/pages';
import { useEditorStore } from '../editorStore';
import { PreviewFrame } from './PreviewFrame';

const site: SiteData = {
  settings: { name: 'Моят блог', language: 'bg' },
  tokens: defaultTokens,
  pages: [{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }],
};

function renderFrame() {
  render(<PreviewFrame page={fixtures.blogHome} site={site} />);
  const frame = screen.getByTitle('Преглед на страницата „Блогът на Мария“') as HTMLIFrameElement;
  const fromFrame = (data: unknown, source: unknown = frame.contentWindow) =>
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data, source: source as Window }));
    });
  return { frame, fromFrame };
}

describe('PreviewFrame', () => {
  it('shows the page in a sandboxed frame named after the page', () => {
    const { frame } = renderFrame();
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
    expect(frame.getAttribute('srcdoc')).toContain('Блогът на Мария');
    expect(frame.getAttribute('srcdoc')).toContain('data-block-id="hero-title"');
  });

  it('selects and hovers the blocks the frame reports', () => {
    const { fromFrame } = renderFrame();

    fromFrame({ source: 'ssb-preview', type: 'select', blockId: 'hero-title' });
    fromFrame({ source: 'ssb-preview', type: 'hover', blockId: 'hero-photo' });

    expect(useEditorStore.getState().selectedBlockId).toBe('hero-title');
    expect(useEditorStore.getState().hoveredBlockId).toBe('hero-photo');
  });

  it('ignores messages from other windows and messages that are not valid', () => {
    const { fromFrame } = renderFrame();

    fromFrame({ source: 'ssb-preview', type: 'select', blockId: 'hero-title' }, window);
    fromFrame({ source: 'ssb-preview', type: 'select', blockId: 42 });

    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('sends the page and the outlines once the frame is ready', async () => {
    const { frame, fromFrame } = renderFrame();
    const target = frame.contentWindow;
    if (!target) throw new Error('the frame has no window');
    const postMessage = vi.spyOn(target, 'postMessage');

    useEditorStore.setState({ selectedBlockId: 'hero-title' });
    fromFrame({ source: 'ssb-preview', type: 'ready' });

    await waitFor(() =>
      expect(postMessage).toHaveBeenCalledWith(
        expect.objectContaining({ source: 'ssb-studio', type: 'render' }),
        '*',
      ),
    );
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'highlight',
        selected: { id: 'hero-title', label: 'Заглавие' },
        reveal: true,
      }),
      '*',
    );
  });
});
