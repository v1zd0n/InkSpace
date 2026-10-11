import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import { newBlock, parseMenuLinks, registry, videoSource } from '../index.js';
import { fragmentProblems, pageWith, render } from '../testing.js';

describe('navigation block', () => {
  const menu = (props: Record<string, unknown>) => newBlock('navigation', { id: 'menu', props });

  it('reads one link per line as "text | address"', () => {
    expect(parseMenuLinks('Начало | #main\n\n  За нас |#za-nas \nКонтакти\n | #nothing')).toEqual([
      { label: 'Начало', href: '#main' },
      { label: 'За нас', href: '#za-nas' },
      { label: 'Контакти', href: '#' },
    ]);
  });

  it('renders a header with a named nav and a list of links, escaping text', () => {
    const html = render(
      menu({ brand: 'Пекарна <Слънце>', links: 'Хляб | #hlyab\nЗло | javascript:alert(1)' }),
    );
    expect(html).toBe(
      '<header class="t-navigation b-menu"><p class="t-navigation__brand">Пекарна &lt;Слънце&gt;</p>' +
        '<nav aria-label="Основно меню"><ul class="t-navigation__links"><li><a href="#hlyab">Хляб</a></li>' +
        '<li><span>Зло</span></li></ul></nav></header>',
    );
  });

  it('renders valid HTML and comes before <main> on the page', async () => {
    expect(await fragmentProblems(render(menu({ links: 'А | #a' })))).toEqual([]);
    const page = pageWith(menu({ links: 'А | #a' }), newBlock('section', { id: 's' }));
    const html = render(page.root);
    expect(html.indexOf('<header')).toBeLessThan(html.indexOf('<main'));
    expect(html.indexOf('<a class="skip-link"')).toBe(0);
  });

  it('warns about a menu without links, and is allowed only at the top level', () => {
    const issues = checkA11y(pageWith(menu({ links: '  ' })), registry);
    expect(issues).toContainEqual({
      ruleId: 'navigation-links',
      blockId: 'menu',
      severity: 'warning',
    });
    expect(registry.canContain('page', 'navigation')).toBe(true);
    expect(registry.canContain('section', 'navigation')).toBe(false);
  });
});

describe('video block', () => {
  const video = (props: Record<string, unknown>) => newBlock('video', { id: 'clip', props });

  it('turns YouTube and Vimeo addresses into privacy-friendly players, and keeps video files', () => {
    for (const address of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://m.youtube.com/shorts/dQw4w9WgXcQ',
    ]) {
      expect(videoSource(address)).toEqual({
        kind: 'embed',
        provider: 'youtube',
        src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      });
    }
    expect(videoSource('https://vimeo.com/76979871')).toEqual({
      kind: 'embed',
      provider: 'vimeo',
      src: 'https://player.vimeo.com/video/76979871?dnt=1',
    });
    expect(videoSource('/media/hlyab.mp4')).toEqual({ kind: 'file', src: '/media/hlyab.mp4' });
    expect(videoSource('https://example.com/page')).toBeNull();
    expect(videoSource('javascript:alert(1)')).toBeNull();
    expect(videoSource('https://youtube.com/watch?v=<bad>')).toBeNull();
  });

  it('renders a titled player when published and a placeholder in the editor', async () => {
    const block = video({ url: 'https://youtu.be/dQw4w9WgXcQ', title: 'Как печем "хляб"' });
    const html = render(block);
    expect(html).toContain(
      '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Как печем &quot;хляб&quot;"',
    );
    expect(await fragmentProblems(html)).toEqual([]);
    expect(render(block, 'editor')).toContain(
      '<div class="t-video__placeholder">Как печем &quot;хляб&quot;</div>',
    );
    expect(render(block, 'editor')).not.toContain('<iframe');
    const file = render(video({ url: '/media/a.mp4', title: 'Файл' }));
    expect(file).toContain('<video controls preload="metadata" src="/media/a.mp4">');
    expect(await fragmentProblems(file)).toEqual([]);
    expect(render(video({ url: 'https://example.com', title: 'x' }))).toBe('');
  });

  it('requires a title and a playable address', () => {
    const issues = checkA11y(
      pageWith(newBlock('section', { id: 's', children: [video({})] })),
      registry,
    );
    expect(issues).toContainEqual({ ruleId: 'video-title', blockId: 'clip', severity: 'error' });
    expect(issues).toContainEqual({ ruleId: 'video-url', blockId: 'clip', severity: 'warning' });
  });
});

describe('contact form block', () => {
  const form = (props: Record<string, unknown> = {}) =>
    newBlock('contact-form', { id: 'contact', props });

  it('renders labelled fields with the right types, autocomplete and required in words', async () => {
    const html = render(form());
    expect(html).toContain(
      '<label for="contact-email">Имейл <span class="t-contact-form__required">(задължително)</span></label>',
    );
    expect(html).toContain(
      '<input id="contact-email" name="email" type="email" autocomplete="email" required maxlength="254">',
    );
    expect(html).toContain(
      '<textarea id="contact-message" name="message" rows="5" required maxlength="5000"></textarea>',
    );
    expect(html).toContain('<button type="submit" class="t-contact-form__submit">Изпрати</button>');
    expect(html).not.toContain('action=');
    expect(await fragmentProblems(html)).toEqual([]);
  });

  it('posts to a safe address only and escapes the button text', () => {
    expect(
      render(form({ action: 'https://forms.example/abc', submitLabel: '<b>Прати</b>' })),
    ).toContain('method="post" action="https://forms.example/abc"');
    expect(render(form({ action: 'javascript:alert(1)' }))).not.toContain('action=');
    expect(render(form({ submitLabel: '<b>Прати</b>' }))).toContain('&lt;b&gt;Прати&lt;/b&gt;');
  });
});
