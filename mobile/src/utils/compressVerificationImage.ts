import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

/** Longest edge — enough for admin to read a CNIC / ID photo. */
const MAX_EDGE = 1600;
const MIN_EDGE = 720;
/** Keep data-URI under the server verification cap after JPEG compression. */
const MAX_DATA_URI_CHARS = 1_800_000;
const START_QUALITY = 0.72;
const MIN_QUALITY = 0.38;

type CompressOpts = {
  width?: number;
  height?: number;
};

function resizeActions(width: number | undefined, height: number | undefined, maxEdge: number) {
  const w = width && width > 0 ? width : 0;
  const h = height && height > 0 ? height : 0;
  if (w && h) {
    const longest = Math.max(w, h);
    if (longest <= maxEdge) return [];
    const scale = maxEdge / longest;
    return [{ resize: { width: Math.round(w * scale), height: Math.round(h * scale) } }];
  }
  return [{ resize: { width: maxEdge } }];
}

/**
 * Shrink any gallery/camera photo so verification upload succeeds.
 * Original file size does not matter — we always save a JPEG under the server cap.
 */
export async function compressVerificationImage(
  uri: string,
  opts: CompressOpts = {},
): Promise<string> {
  if (!uri) throw new Error('Could not read this photo. Try another image.');

  let width = opts.width;
  let height = opts.height;
  let quality = START_QUALITY;
  let maxEdge = MAX_EDGE;
  let lastUri = '';

  for (let attempt = 0; attempt < 6; attempt++) {
    const result = await manipulateAsync(
      uri,
      resizeActions(width, height, maxEdge),
      { compress: quality, format: SaveFormat.JPEG, base64: true },
    );

    const base64 = result.base64;
    if (!base64) throw new Error('Could not read this photo. Try another image.');

    lastUri = `data:image/jpeg;base64,${base64}`;
    width = result.width;
    height = result.height;

    if (lastUri.length <= MAX_DATA_URI_CHARS) return lastUri;

    quality = Math.max(MIN_QUALITY, quality - 0.12);
    maxEdge = Math.max(MIN_EDGE, Math.round(maxEdge * 0.78));
  }

  if (lastUri && lastUri.length <= MAX_DATA_URI_CHARS) return lastUri;
  throw new Error('Could not prepare this photo. Try taking a new one.');
}
