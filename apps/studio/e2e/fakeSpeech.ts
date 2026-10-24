import { expect, type Page } from '@playwright/test';

/**
 * Speech recognition needs a microphone and (in Chrome) Google's servers, so the tests put a
 * stand-in in its place: `window.__hear(text)` makes the latest recognizer hear a phrase. The
 * rest – parsing, the commands, the announcements – is the real studio.
 */
export async function fakeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Handler = ((event: unknown) => void) | null;
    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: Handler = null;
      onerror: Handler = null;
      onend: (() => void) | null = null;
      listening = false;
      start() {
        this.listening = true;
        (window as unknown as { __recognizer: FakeRecognition }).__recognizer = this;
      }
      stop() {
        if (!this.listening) return;
        this.listening = false;
        this.onend?.();
      }
      abort() {
        this.listening = false;
      }
    }
    Object.assign(window, {
      // Chromium has both names; the studio takes the unprefixed one first.
      SpeechRecognition: FakeRecognition,
      webkitSpeechRecognition: FakeRecognition,
      __hear: (text: string) => {
        const recognizer = (window as unknown as { __recognizer?: FakeRecognition }).__recognizer;
        if (!recognizer?.listening) throw new Error('Nobody is listening');
        const result = Object.assign([{ transcript: text }], { isFinal: true });
        recognizer.onresult?.({ resultIndex: 0, results: [result] });
        if (!recognizer.continuous) recognizer.stop();
      },
    });
  });
}

/** The latest recognizer hears `text` (it must be listening). */
export async function hear(page: Page, text: string): Promise<void> {
  await page.evaluate(
    (words) => (window as unknown as { __hear(t: string): void }).__hear(words),
    text,
  );
}

/** The polite live region, where the studio's answers are announced. */
export const live = (page: Page) => page.locator('#ssb-live-polite');

/** Holds Alt+M, says `text`, lets go, and waits for the answer. */
export async function sayWithAltM(page: Page, text: string, answer: RegExp): Promise<void> {
  await page.keyboard.down('Alt');
  await page.keyboard.down('KeyM');
  await hear(page, text);
  await page.keyboard.up('KeyM');
  await page.keyboard.up('Alt');
  await expect(live(page)).toHaveText(answer);
}
