#!/usr/bin/env node
/**
 * Convert and install any Nano Banana / custom battle background images placed in
 * `public/assets/` or `public/assets/battle/` (`.jpg`, `.jpeg`, `.png`, `.webp`)
 * into `public/assets/battle/battle_bg_<biome>.webp` across all 13 3D battle worlds.
 * Loose source images dropped directly in `public/assets/` are archived to
 * `../build/battle_bg_sources/` after conversion so Vite does not duplicate raw
 * source JPEGs/PNGs into `dist/assets/`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, copyFileSync, renameSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const battleDir = path.join(root, 'public', 'assets', 'battle');
const assetsDir = path.join(root, 'public', 'assets');
const archiveDir = path.resolve(root, '..', 'build', 'battle_bg_sources');
mkdirSync(battleDir, { recursive: true });

const BIOMES = [
  'meadow',
  'forest',
  'coast',
  'autumn',
  'snow',
  'cave',
  'volcano',
  'icecave',
  'ruins',
  'haunted',
  'stadium',
  'idol',
  'northern',
];
const cwebpCandidates = ['/opt/homebrew/bin/cwebp', '/usr/local/bin/cwebp', 'cwebp'];
const cwebp = cwebpCandidates.find(bin => bin === 'cwebp' || existsSync(bin)) ?? 'cwebp';

let converted = 0;
for (const biome of BIOMES) {
  const baseName = `battle_bg_${biome}`;
  let srcPath = null;
  for (const dir of [battleDir, assetsDir]) {
    if (!existsSync(dir)) continue;
    for (const ext of ['.png', '.jpg', '.jpeg']) {
      const candidate = path.join(dir, `${baseName}${ext}`);
      if (existsSync(candidate)) {
        srcPath = candidate;
        break;
      }
    }
    if (srcPath) break;
  }
  if (!srcPath) continue;
  const dstWebp = path.join(battleDir, `${baseName}.webp`);
  try {
    execFileSync(cwebp, ['-quiet', '-q', '90', '-resize', '2560', '0', srcPath, '-o', dstWebp]);
    console.log(`Converted ${path.relative(root, srcPath)} -> ${path.relative(root, dstWebp)}`);
    converted++;
  } catch {
    copyFileSync(srcPath, dstWebp);
    console.log(`Copied ${path.relative(root, srcPath)} -> ${path.relative(root, dstWebp)}`);
    converted++;
  }

  if (path.dirname(srcPath) === assetsDir) {
    mkdirSync(archiveDir, { recursive: true });
    const archivedPath = path.join(archiveDir, path.basename(srcPath));
    renameSync(srcPath, archivedPath);
    console.log(`Archived source ${path.relative(root, srcPath)} -> ${archivedPath}`);
  }
}

console.log(`Battle 3D backgrounds ready in public/assets/battle/ (${readdirSync(battleDir).filter(f => f.endsWith('.webp')).length} .webp files, ${converted} newly converted).`);
