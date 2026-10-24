import { afterEach, describe, expect, it, vi } from 'vitest';

import { downloadText, toCsv } from './csv';

describe('toCsv', () => {
  it('starts with a byte order mark and ends lines with CRLF', () => {
    expect(toCsv(['Име', 'Имейл'], [['Мария', 'maria@primer.bg']])).toBe(
      '﻿Име,Имейл\r\nМария,maria@primer.bg\r\n',
    );
  });

  it('quotes fields with commas, quotes or line breaks', () => {
    expect(toCsv(['a'], [['едно, две'], ['каза "здравей"'], ['ред\nнов']])).toBe(
      '﻿a\r\n"едно, две"\r\n"каза ""здравей"""\r\n"ред\nнов"\r\n',
    );
  });
});

describe('downloadText', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clicks a link to a file with the text and cleans up', async () => {
    const created: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      created.push(blob as Blob);
      return 'blob:file';
    });
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    downloadText('saobshtenia.csv', 'a,b', 'text/csv');
    const clicked = click.mock.contexts[0] as HTMLAnchorElement | undefined;

    expect(clicked?.download).toBe('saobshtenia.csv');
    expect(clicked?.href).toBe('blob:file');
    expect(clicked?.isConnected).toBe(false);
    expect(revoke).toHaveBeenCalledWith('blob:file');
    expect(created[0]!.type).toBe('text/csv');
    expect(await created[0]!.text()).toBe('a,b');
  });
});
