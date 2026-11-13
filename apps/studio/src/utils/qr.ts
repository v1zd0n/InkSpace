import qrcode from 'qrcode-generator';

/**
 * A QR code for a text (the address of a published site): which modules are dark, row by row.
 * Error correction M (a smudged or small print still reads); the smallest size that fits.
 */
export function qrMatrix(text: string): boolean[][] {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => code.isDark(row, column)),
  );
}

/** The quiet zone around a QR code, in modules (4 is what readers expect). */
export const quietZone = 4;

/**
 * The dark modules as one SVG path, each a 1 × 1 square, moved by the quiet zone: drawn on a
 * white square `size + 2 × quietZone` wide.
 */
export function qrPath(matrix: readonly (readonly boolean[])[]): string {
  const parts: string[] = [];
  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) parts.push(`M${x + quietZone} ${y + quietZone}h1v1h-1z`);
    });
  });
  return parts.join('');
}
