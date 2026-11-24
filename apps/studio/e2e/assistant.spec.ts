import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, logIn } from './helpers';

test.describe('the assistant', () => {
  test.beforeEach(async ({ page }) => {
    await logIn(page);
    await page.goto('/p/demo-blog/edit?mode=blocks');
    await expect(page.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeVisible();
  });

  test('asks, shows and accepts or undoes a change by keyboard only', async ({ page }) => {
    // The button with the snail opens the chat, and the message field takes focus.
    const launcher = page.getByRole('button', { name: 'Попитай асистента' });
    await launcher.focus();
    await page.keyboard.press('Enter');
    const chat = page.getByRole('region', { name: 'Асистент' });
    await expect(chat).toBeVisible();
    const input = page.getByRole('textbox', { name: 'Вашата молба' });
    await expect(input).toBeFocused();
    const voiceSettings = chat.locator('summary').filter({ hasText: 'Настройки за глас' });
    await voiceSettings.press('Enter');
    const speakBack = chat.getByRole('checkbox', { name: 'Гласови отговори на охлюва' });
    await expect(speakBack).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(speakBack).toBeHidden();
    await expect(chat).toBeVisible();
    await expect(voiceSettings).toBeFocused();
    await input.focus();
    await page.keyboard.type('Добави форма за контакт');
    await page.keyboard.press('Enter');

    const log = page.getByRole('log', { name: 'Разговор с асистента' });
    const proposal = log.getByRole('region', { name: 'Предложена промяна' });
    await expect(proposal).toBeVisible();
    await expect(proposal.getByRole('listitem')).toHaveText(
      'Ще добави „Секция“ под „Секция: Последни статии“.',
    );
    await expect(page.getByText(/Прегледът показва предложението/)).toBeVisible();
    // The preview marks the proposed section in words, not by colour alone.
    const frame = page.frameLocator('iframe.editor-preview__iframe');
    await expect(frame.locator('.ssb-overlay-proposed')).toHaveText(/^Предложено: Секция/);
    await expectNoAxeViolations(page);

    await proposal.getByRole('button', { name: 'Приеми' }).focus();
    await page.keyboard.press('Enter');
    const undo = proposal.getByRole('button', { name: 'Отмени' });
    await expect(undo).toBeFocused();
    await expect(proposal.getByText('Виж промените')).toBeVisible();
    await expect(proposal.getByRole('list')).toBeHidden();
    await expect(frame.locator('form')).toHaveCount(1);
    await expect(frame.locator('.ssb-overlay-proposed')).toHaveCount(0);

    await page.keyboard.press('Enter');
    await expect(proposal.getByText('Отменено.')).toBeVisible();
    await expect(input).toBeFocused();
    await expect(frame.locator('form')).toHaveCount(0);

    // Escape closes the chat, back to the button.
    await page.keyboard.press('Escape');
    await expect(chat).toBeHidden();
    await expect(launcher).toBeFocused();
  });

  test('offers suggestions and keeps the editor working when offline', async ({
    page,
    context,
  }) => {
    await page.getByRole('button', { name: 'Попитай асистента' }).click();
    await page.getByRole('button', { name: 'Направи текста по-голям' }).click();
    await expect(
      page
        .getByRole('log', { name: 'Разговор с асистента' })
        .getByRole('region', { name: 'Предложени промени (4)' }),
    ).toBeVisible();

    await context.setOffline(true);
    await expect(page.getByRole('alert')).toContainText('Няма връзка с интернет');
    await expect(page.getByRole('button', { name: 'Изпрати' })).toBeDisabled();
    await expectNoAxeViolations(page);
    await context.setOffline(false);
    await expect(page.getByRole('button', { name: 'Изпрати' })).toBeEnabled();
  });
});
