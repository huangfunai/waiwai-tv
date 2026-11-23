import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const publicDir = path.join(root, 'public');
const svg = await fs.readFile(path.join(publicDir, 'brand-mark.svg'));
for (const size of [96, 192, 512]) {
  await sharp(svg).resize(size, size).png().toFile(path.join(publicDir, `icons/icon-${size}.png`));
}
await sharp(svg).resize(180, 180).png().toFile(path.join(publicDir, 'icons/apple-touch-icon.png'));
const frames = await Promise.all([16, 32, 48, 128, 256].map(async size => ({ size, png: await sharp(svg).resize(size, size).png().toBuffer() })));
const header = Buffer.alloc(6 + frames.length * 16);
header.writeUInt16LE(1, 2); header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach(({size, png}, i) => {
  const at = 6 + i * 16;
  header[at] = size === 256 ? 0 : size; header[at + 1] = header[at];
  header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(png.length, at + 8); header.writeUInt32LE(offset, at + 12);
  offset += png.length;
});
await fs.writeFile(path.join(publicDir, 'favicon.ico'), Buffer.concat([header, ...frames.map(f => f.png)]));
const poster = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs><radialGradient id="g"><stop stop-color="#292330"/><stop offset="1" stop-color="#151419"/></radialGradient></defs>
<rect width="1280" height="720" fill="url(#g)"/>
<image href="data:image/svg+xml;base64,${svg.toString('base64')}" x="596" y="240" width="88" height="88"/>
<text x="640" y="386" fill="#f4eeea" text-anchor="middle" font-family="Microsoft YaHei, sans-serif" font-size="34" font-weight="500">歪歪TV</text>
<text x="640" y="424" fill="#b8aebe" text-anchor="middle" font-family="Microsoft YaHei, sans-serif" font-size="14" letter-spacing="4">好故事，慢慢看。</text>
</svg>`;
await fs.writeFile(path.join(publicDir, 'brand-poster.svg'), poster);
await sharp(Buffer.from(poster)).png().toFile(path.join(publicDir, 'player-poster.png'));
console.log('歪歪TV brand icons and player poster generated.');
