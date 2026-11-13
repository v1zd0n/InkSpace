import { prepareAnnouncer } from '@ssb/a11y';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderApp } from '../test/renderApp';
import { install, type InstallPromptEvent, useInstall, watchInstall } from './install';
import { assetCache, keepLoadedAssets, registerServiceWorker } from './serviceWorker';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** A browser's offer to install, answered with `outcome`. */
function offer(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as InstallPromptEvent;
  const prompt = vi.fn(async () => undefined);
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) });
  return { event, prompt };
}

afterEach(() => {
  useInstall.setState({ offer: null });
});

describe('the service worker', () => {
  const fakeNavigator = () => {
    const register = vi.fn(() => Promise.resolve({} as ServiceWorkerRegistration));
    return { nav: { serviceWorker: { register } } as unknown as Navigator, register };
  };

  it('is registered after the page has loaded', () => {
    const { nav, register } = fakeNavigator();
    const listeners: (() => void)[] = [];
    const win = {
      document: { readyState: 'loading' as DocumentReadyState },
      addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
    } as unknown as Window;
    expect(registerServiceWorker(nav, win)).toBe(true);
    expect(register).not.toHaveBeenCalled();
    listeners.forEach((listener) => listener());
    expect(register).toHaveBeenCalledWith('/sw.js');
  });

  it('is registered at once on a loaded page, and not at all where there are none', () => {
    const { nav, register } = fakeNavigator();
    const loaded = { document: { readyState: 'complete' }, addEventListener: vi.fn() };
    expect(registerServiceWorker(nav, loaded as unknown as Window)).toBe(true);
    expect(register).toHaveBeenCalledOnce();
    expect(registerServiceWorker({} as Navigator, loaded as unknown as Window)).toBe(false);
  });
});

describe('the files of the first visit', () => {
  it('go into the cache of the worker, each once', async () => {
    const origin = 'https://studio.example';
    const names = [
      `${origin}/assets/a.js`,
      `${origin}/assets/b.css`,
      `${origin}/api/projects`,
      'https://x.example/assets/c.js',
    ];
    const timing = {
      getEntriesByType: () => names.map((name) => ({ name })),
    } as unknown as Performance;
    const kept = new Set([`${origin}/assets/b.css`]);
    const add = vi.fn(async (url: string) => void kept.add(url));
    const open = vi.fn(async () => ({ match: async (url: string) => kept.has(url), add }));
    const store = { open } as unknown as CacheStorage;

    expect(await keepLoadedAssets(timing, store, origin)).toBe(2);
    expect(open).toHaveBeenCalledWith(assetCache);
    expect(add.mock.calls).toEqual([[`${origin}/assets/a.js`]]);
    const none = { getEntriesByType: () => [] } as unknown as Performance;
    expect(await keepLoadedAssets(none, store, origin)).toBe(0);
  });
});

describe('installing the studio', () => {
  it('keeps the offer of the browser, uses it once and forgets it when installed', async () => {
    const stop = watchInstall(window);
    const { event, prompt } = offer('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(useInstall.getState().offer).toBe(event);

    expect(await install()).toBe('accepted');
    expect(prompt).toHaveBeenCalledOnce();
    expect(await install()).toBe('unavailable');

    window.dispatchEvent(offer('accepted').event);
    window.dispatchEvent(new Event('appinstalled'));
    expect(useInstall.getState().offer).toBeNull();
    stop();
    window.dispatchEvent(offer('accepted').event);
    expect(useInstall.getState().offer).toBeNull();
  });

  it('shows "Инсталирай" in the menu only where the browser offers it, and says what happened', async () => {
    prepareAnnouncer();
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Меню на страницата' }));
    expect(screen.queryByRole('button', { name: 'Инсталирай като приложение' })).toBeNull();

    act(() => useInstall.setState({ offer: offer('dismissed').event }));
    await user.click(screen.getByRole('button', { name: 'Инсталирай като приложение' }));
    await waitFor(() => expect(liveText()).toMatch(/Не е инсталиран/));
    expect(screen.queryByRole('button', { name: 'Инсталирай като приложение' })).toBeNull();
  });
});
