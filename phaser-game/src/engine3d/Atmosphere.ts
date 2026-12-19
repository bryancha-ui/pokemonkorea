import * as THREE from 'three';
import { InteriorKit } from './InteriorKit';
import type { OutdoorBattleTheme } from './BattleGeography';
import type { BattleArenaTheme } from './BattleArenaThemes';
import { wildflower } from './Landscape';

// A layered skyline continues behind the playable disc. Negative z is the
// opponent's side. Only low detail comes forward of the back row.
export function horizon(root: THREE.Group, theme: OutdoorBattleTheme) {
  const k = new InteriorKit(theme.accent);
  const ocean = ['ocean', 'ferry', 'coast', 'autumnCoast'].includes(theme.geography);
  const snow = theme.environment === 'snow';
  const cave = theme.environment === 'cave';
  const forest = ['forest', 'woodland', 'ruins', 'wetland', 'meadow', 'autumnCoast'].includes(theme.geography);
  let seed = 581;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  if (!cave) {
    for (let layer = 0; layer < 3; layer++) {
      const tint = snow
        ? [0x96bad6, 0x7595b0, 0x577e97]
        : ocean
          ? [0x80b5c8, 0x539db1, 0x47868c]
          : [0x84b8bc, 0x629e94, 0x46866a];
      for (let j = 0; j < 14; j++) {
        const a = -1.19 + j * 0.215;
        const radius = 33 - 9 * layer + rand() * 2;
        const x = Math.sin(a) * radius,
          z = -Math.cos(a) * radius;
        const h = (1.2 + rand() * 3.15 + (2 - layer) * 2.2) * (ocean ? 0.54 : 1);
        const size = radius * 0.49;
        k.part('stone', x, z, -2, size, size * 0.81, h * 2 + 3, tint[layer], a);
        if (snow) k.part('stone', x, z, h * 0.72, size * 0.5, size * 0.42, h * 0.41, 0xe0efff, a);
      }
    }
  }
  for (let j = 0; j < 82; j++) {
    const a = -1.11 + j * 0.031;
    const r = 7.55 + rand() * 2.65;
    const x = Math.sin(a) * r,
      z = -Math.cos(a) * r;
    if (forest || snow) {
      const s = 0.54 + rand() * 0.65;
      k.part(
        'stone',
        x,
        z,
        0.16,
        s * 1.62,
        s * 1.33,
        s * 1.14,
        snow ? 0xc4e4f5 : j % 3 === 0 ? 0x74aa46 : theme.tree,
        a,
      );
      if (!snow && j % 3 !== 0) {
        for (let i = 0; i < 3; i++)
          wildflower(
            k,
            x + rand() * 0.6 - 0.3,
            z + 0.8 + rand() * 0.3,
            0.21 + rand() * 0.26,
            j % 4 === 0 ? 0xff8390 : j % 4 === 1 ? 0xffdb49 : 0xfff3d7,
          );
      }
    } else if (cave) {
      k.part('stone', x, z, 0.32, 1 + rand(), 1, 1.05 + rand() * 1.6, theme.rock, a);
    }
  }
  // Sidelights and a few close flowers frame attacks without obscuring targets.
  for (let j = 0; j < 84 && forest; j++) {
    const x = rand() * 11 - 4,
      z = rand() * 4.1 - 6.9;
    if (Math.hypot(x - 2, z + 2.4) < 2.38) continue;
    wildflower(k, x, z, 0.115 + rand() * 0.16, j % 4 === 0 ? 0xffb845 : 0xfff4d3);
  }
  root.add(k.finish('battle-scenery'));
}

export function arenaInlay(root: THREE.Group, theme: BattleArenaTheme) {
  const k = new InteriorKit(theme.accent);
  // Inlaid brass divisions on each starting seal and side panels inspired by
  // the arena's palette. Keep the central runway open for charge attacks.
  for (const [x, z] of [
    [-1.78, 0.42],
    [2, -2.4],
  ]) {
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      k.box(
        x + Math.sin(a) * 1.53,
        z + Math.cos(a) * 1.53,
        0.008,
        i % 4 === 0 ? 0.133 : 0.047,
        0.068,
        0.009,
        i % 4 === 0 ? theme.accent : theme.trim,
        a,
      );
    }
  }
  if (theme.family !== 'lab')
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const z = -5.45 + j * 2.31;
        k.box(side * 8.9, z, 2.03, 0.22, 1.91, 3.73, theme.trim);
        k.box(side * 8.76, z, 2.09, 0.09, 1.69, 3.39, theme.wall);
        for (const offset of [-0.61, 0.61]) {
          k.part('light', side * 8.68, z + offset, 2.09, 0.043, 0.068, 3.04, theme.accent);
        }
        k.part('hoop', side * 8.66, z, 2.1, 0.86, 0.86, 0.86, theme.accent, Math.PI / 2);
        k.box(side * 8.52, z, 0.18, 0.83, 2.23, 0.32, theme.trim);
      }
      for (const x of [4.6, 7.5]) {
        for (const y of [0.34, 1.03, 4.43]) k.box(side * x, -6.78, y, 0.72, 0.72, 0.076, theme.accent);
        k.part('light', side * x, -6.4, 2.72, 0.061, 0.061, 2.82, theme.accent);
      }
    }
  root.add(k.finish('arena-inlay'));
}

// Sparse drifting pollen, snow, embers or light motes. No spritesheets and
// no per-frame allocation. All points sit behind the player in battle.
export function atmosphere(root: THREE.Group, color: number, falling: boolean, battle: boolean) {
  const count = battle ? 64 : 96;
  const pos = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(pos, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  const material = new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(color) } },
    vertexShader: `
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(39./max(1.,-v.z),1.5,6.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(tint,.69*(1.-smoothstep(.07,.5,r)));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const dots = new THREE.Points(geometry, material);
  dots.frustumCulled = false;
  dots.name = 'atmosphere';
  root.add(dots);
  return (t: number, p?: { x: number; z: number } | null) => {
    const dx = battle ? 0 : (p?.x ?? 0),
      dz = battle ? -7 : (p?.z ?? 0);
    for (let i = 0; i < count; i++) {
      const phase = i * 2.41;
      const h = (i * 0.61803 + t * (falling ? 0.147 : 0.044) * (1 + 0.32 * Math.sin(phase))) % 1;
      const x = i * 14.568 + t * 0.15 + Math.sin(phase + t * 0.63);
      const z = i * 11.147 + Math.cos(t * 0.44 + phase) * 0.41;
      const w = battle ? 16 : 24,
        d = battle ? 7 : 18;
      pos[i * 3] = x - w * Math.round((x - dx) / w);
      pos[i * 3 + 1] = 0.07 + (falling ? 1 - h : h) * (battle ? 4.4 : 5);
      pos[i * 3 + 2] = z - d * Math.round((z - dz) / d);
    }
    position.needsUpdate = true;
  };
}
