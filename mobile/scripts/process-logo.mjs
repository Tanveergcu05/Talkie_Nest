import sharp from 'sharp';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const assets = join(__dirname, '..', 'assets');
const input = process.argv[2];

if (!input) {
  console.error('Usage: node process-logo.mjs <source-image>');
  process.exit(1);
}

function removeBackground(data, width, height) {
  const out = Buffer.from(data);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const r = out[idx];
    const g = out[idx + 1];
    const b = out[idx + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const isBg = (sat < 0.14 && max > 90) || (r > 242 && g > 242 && b > 242);
    if (isBg) out[idx + 3] = 0;
  }
  return out;
}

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
    .resize(Math.round(size * 0.78), Math.round(size * 0.78), {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extend({
      top: Math.round(size * 0.11),
      bottom: Math.round(size * 0.11),
      left: Math.round(size * 0.11),
      right: Math.round(size * 0.11),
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

const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const cleaned = removeBackground(data, info.width, info.height);
const fullPng = await sharp(cleaned, { raw: { width: info.width, height: info.height, channels: 4 } })
  .png()
  .toBuffer();
const trimmed = await sharp(fullPng).trim().png().toBuffer();
const meta = await sharp(trimmed).metadata();

const trimmedMeta = await sharp(trimmed).metadata();
const { data: trimmedData, info: trimmedInfo } = await sharp(trimmed).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const markH = findNestBottom(trimmedData, trimmedInfo.width, trimmedInfo.height);
const markPng = await sharp(trimmed)
  .extract({ left: 0, top: 0, width: trimmedMeta.width, height: markH })
  .trim()
  .png()
  .toBuffer();
const markMeta = await sharp(markPng).metadata();

const outputs = [
  ['logo.png', trimmed],
  ['logo-mark.png', markPng],
  ['brand-logo.png', trimmed],
  ['logo-1024.png', await sharp(trimmed).resize(1024).png().toBuffer()],
  ['icon.png', await squareIcon(markPng, 1024)],
  ['splash-icon.png', await squareIcon(markPng, 512)],
  ['favicon.png', await squareIcon(markPng, 192)],
  ['android-icon-foreground.png', await squareIcon(markPng, 1024)],
  ['android-icon-monochrome.png', await monochromeIcon(markPng, 1024)],
];

for (const [name, buf] of outputs) {
  await sharp(buf).png().toFile(join(assets, name));
  console.log('wrote', name);
}

console.log('full', meta.width, meta.height, 'mark', markMeta.width, markMeta.height);
