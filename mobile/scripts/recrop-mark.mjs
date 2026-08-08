import sharp from 'sharp';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');

function findNestBottom(data, width, height) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    let count = 0;
    let minX = width;
    let maxX = 0;
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 30) {
        count++;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
    }
    rows.push({ y, count, span: count ? maxX - minX : 0 });
  }

  // Text block: full-width rows in the bottom ~18% only (avoids cutting nest graphic)
  let textTop = height;
  for (let y = Math.floor(height * 0.82); y < height; y++) {
    if (rows[y].span > width * 0.9 && rows[y].count > width * 0.45) {
      textTop = y;
      break;
    }
  }

  const nestBottom = textTop < height ? textTop - 6 : Math.floor(height * 0.86);
  return Math.min(nestBottom, height - 1);
}

async function squareIcon(buf, size) {
  return sharp(buf)
    .resize(Math.round(size * 0.72), Math.round(size * 0.72), {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extend({
      top: Math.round(size * 0.14),
      bottom: Math.round(size * 0.14),
      left: Math.round(size * 0.14),
      right: Math.round(size * 0.14),
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .resize(size, size)
    .png()
    .toBuffer();
}

async function monochromeIcon(buf, size) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = Buffer.from(data);
  for (let i = 0; i < info.width * info.height; i++) {
    const idx = i * 4;
    const a = px[idx + 3];
    if (a > 20) {
      px[idx] = 255;
      px[idx + 1] = 255;
      px[idx + 2] = 255;
      px[idx + 3] = a;
    } else {
      px[idx + 3] = 0;
    }
  }
  return squareIcon(
    await sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer(),
    size,
  );
}

const fullPath = join(assets, 'logo.png');
const fullPng = await sharp(fullPath).png().toBuffer();

const { data, info } = await sharp(fullPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const nestBottom = findNestBottom(data, info.width, info.height);
console.log('nest bottom row:', nestBottom, 'of', info.height);

const markPng = await sharp(fullPath)
  .extract({ left: 0, top: 0, width: info.width, height: nestBottom })
  .trim()
  .png()
  .toBuffer();
const markMeta = await sharp(markPng).metadata();
console.log('mark size:', markMeta.width, markMeta.height);

/** Fit logo inside Android adaptive-icon safe zone (~52% of canvas). */
async function squareIconFull(buf, size, scale = 0.52) {
  const inner = Math.round(size * scale);
  const pad = Math.round((size - inner) / 2);
  return sharp(buf)
    .resize(inner, inner, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extend({
      top: pad,
      bottom: size - inner - pad,
      left: pad,
      right: size - inner - pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}

async function monochromeIconFull(buf, size) {
  const { data: pxData, info: pxInfo } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = Buffer.from(pxData);
  for (let i = 0; i < pxInfo.width * pxInfo.height; i++) {
    const idx = i * 4;
    const a = px[idx + 3];
    if (a > 20) {
      px[idx] = 255;
      px[idx + 1] = 255;
      px[idx + 2] = 255;
      px[idx + 3] = a;
    } else {
      px[idx + 3] = 0;
    }
  }
  return squareIconFull(
    await sharp(px, { raw: { width: pxInfo.width, height: pxInfo.height, channels: 4 } }).png().toBuffer(),
    size,
    0.52,
  );
}

const outputs = [
  ['logo-mark.png', markPng],
  // Launcher icons: nest graphic only (no "TalkieNest" wordmark under the logo)
  ['icon.png', await squareIconFull(markPng, 1024, 0.62)],
  ['android-icon-foreground.png', await squareIconFull(markPng, 1024, 0.56)],
  ['android-icon-monochrome.png', await monochromeIconFull(markPng, 1024)],
  // Unchanged branding surfaces (keep full artwork as before)
  ['splash-icon.png', await squareIconFull(fullPng, 512, 0.56)],
  ['favicon.png', await squareIconFull(fullPng, 192, 0.56)],
];

for (const [name, buf] of outputs) {
  await sharp(buf).png().toFile(join(assets, name));
  console.log('wrote', name);
}
