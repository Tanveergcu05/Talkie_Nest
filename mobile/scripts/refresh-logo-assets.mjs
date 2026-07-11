import sharp from 'sharp';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const assets = join(__dirname, '..', 'assets');
const fullPath = join(assets, 'logo.png');

async function squareIcon(buf, size, scale = 0.66) {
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

const meta = await sharp(fullPath).metadata();
const markH = Math.round(meta.height * 0.6);
let markPng = await sharp(fullPath)
  .extract({ left: 0, top: 0, width: meta.width, height: markH })
  .trim()
  .png()
  .toBuffer();

const markMeta = await sharp(markPng).metadata();
const padX = Math.round(markMeta.width * 0.1);
const padYTop = Math.round(markMeta.height * 0.08);
const padYBottom = Math.round(markMeta.height * 0.16);
markPng = await sharp(markPng)
  .extend({
    top: padYTop,
    bottom: padYBottom,
    left: padX,
    right: padX,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toBuffer();

const finalMark = await sharp(markPng).metadata();
const outputs = [
  ['logo-mark.png', markPng],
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

console.log('mark', finalMark.width, finalMark.height);
