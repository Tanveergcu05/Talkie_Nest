const sharp = require('sharp');
const { join } = require('path');

const assets = join(__dirname, '..', 'assets');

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
  for (let y = Math.floor(height * 0.5); y < height; y++) {
    if (rows[y].span > width * 0.45 && rows[y].count > width * 0.08) {
      textTop = Math.min(textTop, y);
    }
  }

  let nestBottom = textTop > height * 0.5 ? textTop - 8 : Math.floor(height * 0.58);
  for (let y = nestBottom; y >= Math.floor(height * 0.35); y--) {
    if (rows[y].count > width * 0.04) {
      nestBottom = y + 6;
      break;
    }
  }

  return Math.min(nestBottom, height - 1);
}

async function squareIconMark(buf, size) {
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

async function monochromeIconMark(buf, size) {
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
  return squareIconMark(
    await sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer(),
    size,
  );
}

(async () => {
  const fullPath = join(assets, 'logo.png');
  const { data, info } = await sharp(fullPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const nestBottom = findNestBottom(data, info.width, info.height);

  const markPng = await sharp(fullPath)
    .extract({ left: 0, top: 0, width: info.width, height: nestBottom })
    .trim()
    .png()
    .toBuffer();

  const outputs = [
    ['logo-mark.png', markPng],
    ['icon.png', await squareIconMark(markPng, 1024)],
    ['splash-icon.png', await squareIconMark(markPng, 512)],
    ['favicon.png', await squareIconMark(markPng, 192)],
    ['android-icon-foreground.png', await squareIconMark(markPng, 1024)],
    ['android-icon-monochrome.png', await monochromeIconMark(markPng, 1024)],
  ];

  for (const [name, buf] of outputs) {
    await sharp(buf).png().toFile(join(assets, name));
    console.log('wrote', name);
  }
})();
