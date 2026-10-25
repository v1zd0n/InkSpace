import sharp from 'sharp';

/** Largest file people may upload: 8 MB, as in docs/api/openapi.yaml. */
export const maxUploadBytes = 8 * 1024 * 1024;

/** Pictures bigger than this many pixels are refused, so a tiny file cannot fill the memory. */
const maxPixels = 50_000_000;

/** Widths of the smaller versions made for every picture that is wider. */
export const variantWidths = [480, 960, 1600] as const;

export const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export type ImageType = (typeof imageTypes)[number];

export const imageExtensions: Record<ImageType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const sharpFormats = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' } as const;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  bytes.length >= offset + signature.length &&
  signature.every((byte, index) => bytes[offset + index] === byte);

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/**
 * The picture type from the first bytes of the file. The file name and the type the browser
 * sends are never trusted: an SVG or HTML file called "photo.jpg" is still refused.
 */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'image/gif';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}

export interface ImageVariant {
  width: number;
  height: number;
  contentType: 'image/webp';
  bytes: Buffer;
}

export interface PreparedImage {
  contentType: ImageType;
  width: number;
  height: number;
  /** The file to store: the upload without hidden data (EXIF, GPS), turned the right way up. */
  bytes: Buffer;
  /** Smaller WebP versions, narrowest first; none for GIFs or narrow pictures. */
  variants: ImageVariant[];
}

/**
 * Reads an uploaded picture and makes what is stored: the cleaned original and its smaller
 * versions. Throws if the bytes are not a picture sharp can read.
 */
export async function prepareImage(bytes: Buffer, contentType: ImageType): Promise<PreparedImage> {
  const options = { limitInputPixels: maxPixels, failOn: 'error' as const };

  if (contentType === 'image/gif') {
    // Kept unchanged: re-encoding would lose the animation, and GIFs carry no EXIF data.
    const { width, height } = await sharp(bytes, options).metadata();
    if (!width || !height) throw new Error('The picture has no size');
    return { contentType, width, height, bytes, variants: [] };
  }

  // rotate() without arguments applies the EXIF orientation; sharp drops all metadata unless
  // asked to keep it, so the stored file no longer says where or with what it was taken.
  const { data, info } = await sharp(bytes, options)
    .rotate()
    .toFormat(sharpFormats[contentType])
    .toBuffer({ resolveWithObject: true });

  const variants: ImageVariant[] = [];
  for (const width of variantWidths.filter((candidate) => candidate < info.width)) {
    const variant = await sharp(data, options)
      .resize({ width })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    variants.push({
      width: variant.info.width,
      height: variant.info.height,
      contentType: 'image/webp',
      bytes: variant.data,
    });
  }

  return { contentType, width: info.width, height: info.height, bytes: data, variants };
}
