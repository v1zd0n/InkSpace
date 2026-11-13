import { prepareAnnouncer } from '@ssb/a11y';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { qrMatrix, qrPath, quietZone } from '../utils/qr';
import { ShareSite } from './ShareSite';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('a QR code for an address', () => {
  it('is a square with the three finder patterns in its corners', () => {
    const matrix = qrMatrix('https://moyat-blog.sites.example.bg/');
    const size = matrix.length;
    // Versions grow by 4 modules from 21.
    expect((size - 21) % 4).toBe(0);
    expect(matrix.every((row) => row.length === size)).toBe(true);
    // A finder pattern: a dark 7 × 7 ring, a light ring inside, a dark 3 × 3 middle.
    const finder = (top: number, left: number) => {
      for (let y = 0; y < 7; y += 1) {
        for (let x = 0; x < 7; x += 1) {
          const ring = y === 0 || y === 6 || x === 0 || x === 6;
          const middle = y >= 2 && y <= 4 && x >= 2 && x <= 4;
          expect(matrix[top + y]![left + x], `${top + y},${left + x}`).toBe(ring || middle);
        }
      }
    };
    finder(0, 0);
    finder(0, size - 7);
    finder(size - 7, 0);
  });

  it('draws one square a dark module, moved by the quiet zone', () => {
    const matrix = [
      [true, false],
      [false, true],
    ];
    expect(qrPath(matrix)).toBe(
      `M${quietZone} ${quietZone}h1v1h-1zM${quietZone + 1} ${quietZone + 1}h1v1h-1z`,
    );
  });
});

describe('sharing the site', () => {
  afterEach(() => vi.restoreAllMocks());

  it('names the QR picture by its address, copies the link and says so', async () => {
    prepareAnnouncer();
    // After user-event, which puts a clipboard of its own in place.
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ShareSite url="https://blog.example.bg/" name="Моят блог" />);
    expect(screen.getByRole('img', { name: 'QR код към https://blog.example.bg/' })).toBeVisible();
    // No share sheet in this browser: no button for it.
    expect(screen.queryByRole('button', { name: 'Сподели' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Копирай връзката' }));
    expect(writeText).toHaveBeenCalledWith('https://blog.example.bg/');
    await waitFor(() => expect(liveText()).toBe('Връзката е копирана.'));
  });

  it('opens the share sheet where the browser has one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const user = userEvent.setup();
    render(<ShareSite url="https://blog.example.bg/" name="Моят блог" />);
    await user.click(screen.getByRole('button', { name: 'Сподели' }));
    expect(share).toHaveBeenCalledWith({
      title: 'Моят блог',
      text: 'Вижте сайта „Моят блог“',
      url: 'https://blog.example.bg/',
    });
    Reflect.deleteProperty(navigator, 'share');
  });
});
