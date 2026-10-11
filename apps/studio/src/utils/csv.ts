/** One CSV field: quoted when it has a comma, a quote or a line break; quotes doubled. */
function field(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * CSV text (RFC 4180, lines ending in CRLF) with a byte order mark, so spreadsheet programs open
 * Cyrillic text correctly.
 */
export function toCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return `\uFEFF${[header, ...rows].map((row) => row.map(field).join(',')).join('\r\n')}\r\n`;
}

/** Gives the visitor a text file to save. */
export function downloadText(
  fileName: string,
  text: string,
  type: string,
  doc: Document = document,
) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName;
  doc.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
