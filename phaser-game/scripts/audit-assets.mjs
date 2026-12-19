import { promises as fs } from 'node:fs';
import path from 'node:path';

const failures = [];
const assetRoot = process.argv[2] ?? 'public';
const portraitSource = await fs.readFile('src/data/BattlePortraits.ts', 'utf8');
const portraitFiles = new Set(
  (await fs.readdir(path.join(assetRoot, 'assets/npc'))).map(f => f.normalize('NFC')),
);
const portraitMappings = [...portraitSource.matchAll(/:\s*P\('([^']+)'\)/g)];
for (const [, filename] of portraitMappings) {
  if (!portraitFiles.has(filename.normalize('NFC'))) failures.push(`missing trainer portrait: ${filename}`);
}
const props = JSON.parse(await fs.readFile(path.join(assetRoot, 'assets/models3d/props.json'), 'utf8'));
let needsDraco = false;
for (const prop of props.props ?? []) {
  if (/^https?:/i.test(prop.url ?? '')) failures.push(`remote prop URL: ${prop.id}`);
  const model = prop.url || `assets/models3d/${prop.id}.glb`;
  if (/\.(?:glb|gltf|obj)$/i.test(model)) {
    const file = path.join(assetRoot, decodeURIComponent(model));
    try {
      const bytes = await fs.readFile(file);
      if (/\.glb$/i.test(model)) {
        if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(8) !== bytes.length) {
          throw new Error('invalid GLB header');
        }
        const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
        needsDraco ||= json.extensionsUsed?.includes('KHR_draco_mesh_compression') === true;
      } else if (/\.gltf$/i.test(model)) {
        const json = JSON.parse(bytes.toString('utf8'));
        for (const { uri } of [...(json.buffers ?? []), ...(json.images ?? [])]) {
          if (uri && !uri.startsWith('data:')) await fs.access(path.join(path.dirname(file), decodeURIComponent(uri)));
        }
      }
      if (prop.mtl) await fs.access(path.join(assetRoot, decodeURIComponent(prop.mtl)));
    } catch (error) { failures.push(`unusable prop asset: ${prop.id} -> ${model} (${error.message})`); }
  }
}
if (needsDraco) {
  for (const decoder of ['draco_decoder.wasm', 'draco_wasm_wrapper.js', 'draco_decoder.js']) {
    try { await fs.access(path.join(assetRoot, 'assets/draco', decoder)); }
    catch { failures.push(`missing building decoder: ${decoder}`); }
  }
}

const bundlePath = path.join(assetRoot, 'assets/data/pokemon-offline.json');
const bundle = JSON.parse(await fs.readFile(bundlePath, 'utf8'));
for (const entry of Object.values(bundle.pokemon ?? {})) {
  try { await fs.access(path.join(assetRoot, entry.spriteUrl)); }
  catch { failures.push(`missing official sprite: ${entry.id}`); }
}
const sourceBundle = await fs.readFile('src/data/pokemon-offline.json', 'utf8');
const publicBundle = await fs.readFile(bundlePath, 'utf8');
if (sourceBundle !== publicBundle) failures.push('embedded and public offline Pokémon bundles differ');

// Guard against Git LFS text pointers slipping into packaged cutscene movies on CI/GitHub Pages.
const cutscenesDir = path.join(assetRoot, 'assets/cutscenes');
for (const file of await fs.readdir(cutscenesDir)) {
  if (!/\.mp4$/i.test(file)) continue;
  const full = path.join(cutscenesDir, file);
  const stat = await fs.stat(full);
  const fd = await fs.open(full, 'r');
  const head = Buffer.alloc(64);
  await fd.read(head, 0, 64, 0);
  await fd.close();
  if (stat.size < 1024 || head.toString('utf8').startsWith('version https://git-lfs')) {
    failures.push(`cutscene video is a Git LFS pointer or truncated: ${file} (${stat.size} bytes)`);
  }
}

console.log(JSON.stringify({
  offlineSpecies: Object.keys(bundle.pokemon ?? {}).length,
  props: props.props?.length ?? 0,
  trainerPortraitMappings: portraitMappings.length,
  failures,
}, null, 2));
if (failures.length) process.exitCode = 1;
