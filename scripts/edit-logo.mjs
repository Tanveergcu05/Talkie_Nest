import sharp from 'sharp';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = 'C:/Users/Geo Computer/.cursor/projects/c-dev-Talkie-Nest/assets/c__Users_Geo_Computer_AppData_Roaming_Cursor_User_workspaceStorage_empty-window_images_WhatsApp_Image_2026-07-08_at_12.03.48_AM-158530b3-daf9-4554-beb7-9a80b96fdb01.png';
const outDir = path.join(__dirname, '..', 'mobile', 'assets');

const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height, channels } = info;

function dist(a, b) {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

function isGreenLeaf(r, g, b, a) {
  if (a < 20) return false;
  return g > 85 && g > r + 15 && g > b + 10 && r < 160;
}

function isTopHeart(x, y, r, g, b, a) {
  if (a < 10) return false;
  const nx = x / width;
  const ny = y / height;
  if (nx < 0.38 || nx > 0.62 || ny < 0.05 || ny > 0.21) return false;
  const heartTone = (r > 130 && g < 145) || (r < 110 && g < 110 && b < 110);
  return heartTone;
}

function shiftToPink(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 18) return [r, g, b];

  let h = 0;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  h = (h * 60 + 360) % 360;

  const isOrange = (h >= 15 && h <= 55 && max > 90) || (h >= 0 && h <= 25 && max > 90);
  const isBrownOutline = (h >= 15 && h <= 55 && max <= 150) || (h >= 330 || h <= 20) && max < 140 && min < 90;
  if (!isOrange && !isBrownOutline) return [r, g, b];

  const targetHue = isBrownOutline ? 340 : 350;
  const s = delta / max;
  const v = max / 255;
  const c = v * s;
  const x = c * (1 - Math.abs(((targetHue / 60) % 2) - 1));
  const m = v - c;
  let rr = 0;
  let gg = 0;
  let bb = 0;
  const hp = targetHue / 60;
  if (hp < 1) [rr, gg, bb] = [c, x, 0];
  else if (hp < 2) [rr, gg, bb] = [x, c, 0];
  else if (hp < 3) [rr, gg, bb] = [0, c, x];
  else if (hp < 4) [rr, gg, bb] = [0, x, c];
  else if (hp < 5) [rr, gg, bb] = [x, 0, c];
  else [rr, gg, bb] = [c, 0, x];
  return [
    Math.round((rr + m) * 255),
    Math.round((gg + m) * 255),
    Math.round((bb + m) * 255),
  ];
}

for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * channels;
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    const a = data[i + 3];

    if (isGreenLeaf(r, g, b, a) || isTopHeart(x, y, r, g, b, a)) {
      data[i] = 255;
      data[i + 1] = 250;
      data[i + 2] = 249;
      data[i + 3] = 255;
      continue;
    }

    [r, g, b] = shiftToPink(r, g, b);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

const edited = await sharp(data, { raw: { width, height, channels } }).png().toBuffer();

const sizes = [
  ['logo.png', 512],
  ['logo-1024.png', 1024],
  ['icon.png', 1024],
  ['splash-icon.png', 1024],
  ['favicon.png', 192],
  ['android-icon-foreground.png', 432],
  ['android-icon-monochrome.png', 432],
];

for (const [name, size] of sizes) {
  let pipeline = sharp(edited).resize(size, size, { fit: 'contain', background: { r: 255, g: 250, b: 249, alpha: 1 } });
  if (name === 'android-icon-monochrome.png') {
    pipeline = pipeline.greyscale();
  }
  await pipeline.png().toFile(path.join(outDir, name));
}

await sharp(edited).png().toFile(path.join(outDir, 'logo-wordmark.png'));

console.log('Edited logo exported');
