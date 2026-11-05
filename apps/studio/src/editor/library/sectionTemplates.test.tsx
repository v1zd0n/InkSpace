import { registry } from '@ssb/blocks';
import { type Block, createPage, validate, walk } from '@ssb/schema';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { i18n } from '../../i18n';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { useEditorStore } from '../editorStore';
import { buildSection, sectionTemplateIds } from './sectionTemplates';

/** Every piece of text in a block tree. */
function textsOf(block: Block): string[] {
  const texts: string[] = [];
  walk(block, (child) => {
    for (const value of Object.values(child.props))
      if (typeof value === 'string') texts.push(value);
  });
  return texts;
}

describe('ready sections', () => {
  it('are valid parts of a page, with words in both languages', () => {
    for (const language of ['bg', 'en'] as const) {
      const t = i18n.getFixedT(language);
      for (const id of sectionTemplateIds) {
        const section = buildSection(id, t, null);
        const page = createPage({ id: 'p', title: 'Начало', children: [section] });
        expect(validate(page, registry).ok, `${language} ${id}`).toBe(true);
        for (const text of textsOf(section)) {
          expect(text, `${language} ${id}`).not.toMatch(/^editor\.sections/);
        }
      }
    }
  });

  it('give the page one main heading, and keep the addresses of sections unique', () => {
    const t = i18n.getFixedT('bg');
    const first = buildSection('hero', t, null);
    expect(first.children[0]).toMatchObject({ type: 'heading', props: { level: 1 } });
    const page = createPage({
      id: 'p',
      title: 'Начало',
      children: [first, buildSection('contact', t, null)],
    });
    expect(buildSection('hero', t, page).children[0]).toMatchObject({ props: { level: 2 } });
    expect(buildSection('contact', t, page).props.anchor).toBeUndefined();
    expect(buildSection('contact', t, null).props.anchor).toBe('kontakti');
  });

  it('are put on the page from the library, selected and announced, in one step', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    await user.click(screen.getByRole('tab', { name: 'Добави блок' }));
    const sections = screen.getByRole('list', { name: 'Готови секции' });
    const before = useEditorStore.getState().page!.root.children.length;

    await user.click(within(sections).getByRole('button', { name: 'Отзиви' }));

    const page = useEditorStore.getState().page!;
    expect(page.root.children).toHaveLength(before + 1);
    const added = page.root.children.find(
      (block) => block.id === useEditorStore.getState().selectedBlockId,
    );
    expect(added).toMatchObject({ type: 'section', props: { tone: 'soft' } });
    await waitFor(() =>
      expect(document.getElementById('ssb-live-polite')?.textContent).toMatch(
        /^Добавена секция „Отзиви“/,
      ),
    );
    await user.keyboard('{Control>}z{/Control}');
    expect(useEditorStore.getState().page!.root.children).toHaveLength(before);
  });
});
