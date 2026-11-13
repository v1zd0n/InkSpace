import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { HelpLink } from './HelpLink';

describe('the links to the help', () => {
  it('name the topic, open the article in a new tab and say so', () => {
    render(<HelpLink article="domain" />);
    const link = screen.getByRole('link', { name: /^Помощ: Собствен домейн/ });
    expect(link).toHaveAttribute('href', '/help/domain');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAccessibleName('Помощ: Собствен домейн (отваря се в нов раздел)');
  });

  it('stand under the panels they explain', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/manage/domain');
    expect(await screen.findByRole('link', { name: /^Помощ: Собствен домейн/ })).toBeVisible();
  });
});
