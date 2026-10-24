import { findBlock, type Page } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { previewProposal } from '../editor/assistant/proposal';
import { planReply } from './assistant';
import { createMockDb } from './db';

function blogHome(): Page {
  const page = createMockDb().getPage('user-demo', 'demo-blog', 'blog-home')?.page;
  if (!page) throw new Error('The demo blog has no home page');
  return page;
}

/** The reply's operations applied like the studio would, or a failure. */
function applied(page: Page, request: string, language: 'bg' | 'en' = 'bg') {
  const reply = planReply(page, request, language);
  const preview = previewProposal(page, reply.operations);
  if (!preview) throw new Error(`The reply to "${request}" does not fit the page`);
  return { reply, page: preview.page };
}

describe('the stand-in assistant', () => {
  it('makes every text bigger', () => {
    const { reply } = applied(blogHome(), 'Направи текста по-голям');
    expect(reply.text).toMatch(/^Добре\./);
    expect(reply.operations).toHaveLength(4);
    expect(reply.operations.every((op) => op.type === 'updateStyle')).toBe(true);
  });

  it('makes only the main heading bigger when asked for the heading', () => {
    const { reply } = applied(blogHome(), 'Може ли заглавието да е по-голямо?');
    expect(reply.operations).toEqual([
      { type: 'updateStyle', id: 'hero-title', breakpoint: 'base', patch: { fontSize: '3xl' } },
    ]);
  });

  it('adds a contact form in a new section before the footer', () => {
    const { reply, page } = applied(blogHome(), 'Добави форма за контакт');
    const [op] = reply.operations;
    expect(op).toMatchObject({ type: 'insert', parentId: 'root', index: 2 });
    expect(page.root.children.map((child) => child.type)).toEqual([
      'section',
      'section',
      'section',
      'footer',
    ]);
    const added = page.root.children[2]!;
    expect(added.children.map((child) => child.type)).toEqual(['heading', 'contact-form']);
  });

  it('adds a photo right under the main heading', () => {
    const { page } = applied(blogHome(), 'add a photo under the heading', 'en');
    const hero = findBlock(page, 'hero')!.block;
    expect(hero.children.map((child) => child.type).slice(0, 3)).toEqual([
      'heading',
      'image',
      'text',
    ]);
    expect(hero.children[1]!.props.alt).toBe('A place for your photo');
  });

  it('adds an "About me" section and removes the footer', () => {
    expect(applied(blogHome(), 'Добави раздел „За мен“').page.root.children).toHaveLength(4);
    const { page } = applied(blogHome(), 'Махни долната част');
    expect(page.root.children.some((child) => child.type === 'footer')).toBe(false);
  });

  it('explains what it can do and proposes nothing for other requests', () => {
    const reply = planReply(blogHome(), 'Какво време ще е утре?', 'bg');
    expect(reply.operations).toEqual([]);
    expect(reply.text).toContain('Добави форма за контакт');
  });
});
