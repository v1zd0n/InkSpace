import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { attachmentName } from '../../api/projects';
import { crc32, storedZip } from '../../mocks/zip';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { saveFile } from './DownloadSite';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** The names and texts of a ZIP whose files are stored (as the mock writes them). */
function readZip(zip: Uint8Array): Record<string, string> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const decoder = new TextDecoder();
  const files: Record<string, string> = {};
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const name = decoder.decode(zip.subarray(at + 30, at + 30 + nameLength));
    const start = at + 30 + nameLength;
    files[name] = decoder.decode(zip.subarray(start, start + size));
    expect(view.getUint32(at + 14, true)).toBe(crc32(zip.subarray(start, start + size)));
    at = start + size;
  }
  return files;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('downloading the site', () => {
  it('reads the name the API gives the file', () => {
    expect(attachmentName('attachment; filename="pekarna.zip"')).toBe('pekarna.zip');
    expect(attachmentName(null)).toBe('site.zip');
    expect(attachmentName('attachment')).toBe('site.zip');
  });

  it('writes ZIPs that keep every file and its checksum', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const zip = storedZip({ 'index.html': '<h1>Здравейте</h1>', 'za-nas/index.html': 'За нас' });
    expect(readZip(zip)).toEqual({
      'index.html': '<h1>Здравейте</h1>',
      'za-nas/index.html': 'За нас',
    });
    // The end of the central directory names both files.
    expect(new DataView(zip.buffer).getUint16(zip.length - 22 + 10, true)).toBe(2);
  });

  it('hands the file to the browser with its name', () => {
    const clicks: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this.download);
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:site');
    saveFile(new Blob(['x']), 'pekarna.zip');
    expect(clicks).toEqual(['pekarna.zip']);
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('is a button in "Разширени" that downloads the site and says so', async () => {
    prepareAnnouncer();
    loginAsDemo();
    const saved: { name: string; blob: Blob }[] = [];
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:site');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ name: this.download, blob: new Blob() });
    });
    const { user } = renderApp('/p/demo-blog/manage/advanced');
    const part = await screen.findByRole('region', { name: 'Свали сайта' });
    await user.click(within(part).getByRole('button', { name: 'Свали сайта (.zip)' }));
    await waitFor(() => expect(saved.map((file) => file.name)).toEqual(['moyat-blog.zip']));
    await waitFor(() => expect(liveText()).toBe('Сайтът е изтеглен като moyat-blog.zip.'));
  });
});
