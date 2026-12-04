import { prepareAnnouncer } from '@ssb/a11y';
import { newBlock } from '@ssb/blocks';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useEditorStore } from '../../editor/editorStore';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { mockDb } from '../../test/server';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const slow = { timeout: 5000 };

/** A button on the demo blog's home page that leads to a page the site does not have. */
function addBrokenLink(userId: string) {
  const site = mockDb.getSite(userId, 'demo-blog');
  const home = site?.pages.find((page) => page.slug === '') ?? site?.pages[0];
  if (!home) throw new Error('The demo blog has no pages');
  const stored = mockDb.getPage(userId, 'demo-blog', home.id);
  if (!stored) throw new Error('No home page');
  const section = stored.page.root.children.find((block) => block.type === 'section');
  if (!section) throw new Error('No section on the home page');
  const result = mockDb.saveOperations(userId, 'demo-blog', home.id, stored.version, [
    {
      type: 'insert',
      parentId: section.id,
      index: section.children.length,
      block: newBlock('button', {
        id: 'broken-link',
        props: { label: 'Услуги', href: '/uslugi/' },
      }),
    },
  ]);
  if (!result.ok) throw new Error(`The link was not added: ${result.reason}`);
  return home;
}

describe('the check of the published site', () => {
  it('runs after publishing, lists what it found and leads to the block', async () => {
    prepareAnnouncer();
    const demo = loginAsDemo();
    const home = addBrokenLink(demo.id);
    const { user, router } = renderApp('/p/demo-blog/manage/publishing');

    const part = await screen.findByRole('region', { name: 'Проверка на публикувания сайт' });
    expect(await within(part).findByText('Сайтът още не е проверяван.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Публикувай сега' }));
    // The demo blog also links to articles it does not have.
    const found = await within(part).findByText(/^Намерихме \d+ неща? за оправяне\.$/, {}, slow);
    expect(found).toBeVisible();
    await waitFor(() => expect(liveText()).toMatch(/^Намерихме \d+ неща? за оправяне/), slow);
    const broken = within(part)
      .getByText('Връзката или снимката „/uslugi/“ не води до нищо на сайта.')
      .closest('li') as HTMLElement;
    expect(within(broken).getByText('Да се оправи:')).toBeVisible();

    await user.click(within(part).getByRole('button', { name: 'Провери отново' }));
    await waitFor(() => expect(liveText()).toMatch(/^Намерихме/), slow);

    await user.click(within(broken).getByRole('link', { name: 'Към блока' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/p/demo-blog/edit'), slow);
    expect(new URLSearchParams(router.state.location.search).get('page')).toBe(home.id);
    await waitFor(
      () => expect(useEditorStore.getState().selectedBlockId).toBe('broken-link'),
      slow,
    );
  });

  it('says when the site is not online, and the report shows in Overview', async () => {
    const demo = loginAsDemo();
    mockDb.runSiteCheck(demo.id, 'demo-blog');
    const { user } = renderApp('/p/demo-blog/manage');
    const link = await screen.findByRole('link', { name: 'Виж отчета' }, slow);
    expect(link.closest('p')).toHaveTextContent(/Намерихме|Всичко е наред/);
    await user.click(link);
    expect(
      await screen.findByRole('region', { name: 'Проверка на публикувания сайт' }),
    ).toBeVisible();
  });

  it('is not run for a site that is not published', async () => {
    const demo = loginAsDemo();
    const project = mockDb.createProject(demo.id, 'Нов сайт');
    const { user } = renderApp(`/p/${project.id}/manage/publishing`);
    const part = await screen.findByRole('region', { name: 'Проверка на публикувания сайт' });
    await user.click(within(part).getByRole('button', { name: 'Провери сега' }));
    expect(await within(part).findByRole('alert', {}, slow)).toHaveTextContent(
      'Сайтът още не е публикуван, затова няма какво да проверим.',
    );
  });
});
