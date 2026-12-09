/* global console */
import { Buffer } from 'node:buffer';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(currentDir, '../app/assets');

const BG_HEX = '#FFFFFF';
const INK_HEX = '#0F172A';
const GOLD_HEX = '#926B18';
const GOLD_RING_HEX = 'rgba(146, 107, 24, 0.35)';

function buildMonogramSvg({ size, strokeWidth, fontSize, showRing, background, foreground }) {
  const center = size / 2;
  const ringRadius = Math.round(size * 0.36);

  return Buffer.from(`
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      ${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ''}
      ${
        showRing
          ? `<circle cx="${center}" cy="${center}" r="${ringRadius}" fill="none" stroke="${GOLD_RING_HEX}" stroke-width="${strokeWidth}"/>`
          : ''
      }
      <text
        x="50%"
        y="53%"
        text-anchor="middle"
        dominant-baseline="central"
        font-family="Georgia, 'Times New Roman', serif"
        font-weight="700"
        font-size="${fontSize}"
        fill="${foreground}"
        letter-spacing="-8"
      >P</text>
    </svg>
  `);
}

async function generate() {
  await fs.mkdir(ASSETS_DIR, { recursive: true });

  // 1. Opaque 1024x1024 app icon (pure white canvas + deep gold monogram)
  const iconSvg = buildMonogramSvg({
    size: 1024,
    strokeWidth: 16,
    fontSize: 520,
    showRing: true,
    background: BG_HEX,
    foreground: GOLD_HEX,
  });
  await sharp(iconSvg)
    .flatten({ background: BG_HEX })
    .png()
    .toFile(path.join(ASSETS_DIR, 'icon.png'));

  // 2. Android adaptive foreground (1024x1024 transparent, centered in 66% safe circle)
  const adaptiveFgSvg = buildMonogramSvg({
    size: 1024,
    strokeWidth: 12,
    fontSize: 380,
    showRing: false,
    background: null,
    foreground: GOLD_HEX,
  });
  await sharp(adaptiveFgSvg).png().toFile(path.join(ASSETS_DIR, 'adaptive-icon.png'));

  // 3. Android monochrome adaptive icon (1024x1024 dark ink on transparent)
  const monochromeSvg = buildMonogramSvg({
    size: 1024,
    strokeWidth: 12,
    fontSize: 380,
    showRing: false,
    background: null,
    foreground: INK_HEX,
  });
  await sharp(monochromeSvg)
    .png()
    .toFile(path.join(ASSETS_DIR, 'adaptive-icon-monochrome.png'));

  // 4. Splash mark (1024x1024 rendered on #FFFFFF native splash)
  const splashSvg = buildMonogramSvg({
    size: 1024,
    strokeWidth: 14,
    fontSize: 440,
    showRing: true,
    background: null,
    foreground: GOLD_HEX,
  });
  await sharp(splashSvg).png().toFile(path.join(ASSETS_DIR, 'splash-icon.png'));

  // 5. Web favicon (64x64 opaque white + deep gold monogram)
  const faviconSvg = buildMonogramSvg({
    size: 256,
    strokeWidth: 8,
    fontSize: 150,
    showRing: false,
    background: BG_HEX,
    foreground: GOLD_HEX,
  });
  await sharp(faviconSvg)
    .resize(64, 64)
    .flatten({ background: BG_HEX })
    .png()
    .toFile(path.join(ASSETS_DIR, 'favicon.png'));

  console.log('Generated white-theme brand assets in /app/assets.');
}

generate().catch((err) => {
  console.error('Asset generation failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
