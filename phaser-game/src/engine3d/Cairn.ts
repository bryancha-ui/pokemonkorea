import * as THREE from 'three';
import { makeBoulders, type BoulderSpot } from './Stone';

/** Stacked by travellers, one stone and one wish at a time: a dry-stone tower
 *  (돌탑) with a straw rope and prayer cloths, and the small stacks left around it. */
export function makeCairn(snowy = false, grand = false): THREE.Group {
  const root = new THREE.Group();
  root.name = 'cairn';
  let seed = grand ? 71 : 23;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tones = [0x8c8478, 0x9a9184, 0x777068, 0xa39a88, 0x86807a, 0x958672];
  const tone = () => tones[Math.floor(rnd() * tones.length)];
  const stones: BoulderSpot[] = [];
  const put = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) => stones.push({ x, y, z, w, h, d, yaw, tint: tone() });

  const H = grand ? 2.75 : 1.7, R = grand ? 1.02 : 0.66;
  // Broad at the foot, drawing in quickly, then a slim neck
  const girth = (t: number) => R * (0.24 + 0.76 * Math.pow(1 - t, 1.35) + 0.10 * Math.sin(t * Math.PI));
  let y = 0, turn = 0;
  for (let row = 0; y < H; row++) {
    const t = y / H, r = girth(t), tall = (grand ? 0.215 : 0.175) * (1 - 0.38 * t);
    const n = Math.max(4, Math.round((Math.PI * 2 * r) / (0.42 - 0.14 * t)));
    turn += 0.5 + rnd() * 0.3;
    for (let i = 0; i < n; i++) {
      const a = ((i + turn) / n) * Math.PI * 2 + (rnd() - 0.5) * 0.12, out = r - 0.13 + (rnd() - 0.5) * 0.12;
      const w = (Math.PI * 2 * r / n) * (1.12 + rnd() * 0.24);
      put(Math.sin(a) * out, y + tall * 0.5 + (rnd() - 0.5) * 0.10, Math.cos(a) * out, w, tall * (1.05 + rnd() * 0.75), 0.30 + rnd() * 0.16, a + (rnd() - 0.5) * 0.4);
    }
    y += tall * 0.93;
  }
  // A capstone, and a few stones someone dared to balance on it
  put(0, y + 0.03, 0, girth(1) * 2.7, 0.17, girth(1) * 2.4, 0.4);
  let top = y + 0.10;
  for (const s of grand ? [0.36, 0.27, 0.20, 0.13] : [0.24, 0.17, 0.11]) { put((rnd() - 0.5) * 0.05, top + s * 0.31, (rnd() - 0.5) * 0.05, s * (1.05 + rnd() * 0.3), s * 0.66, s, rnd() * 3); top += s * 0.58; }
  // Footing slabs, small wishes and strays
  const feet = grand ? 13 : 8;
  for (let i = 0; i < feet; i++) { const a = (i / feet) * Math.PI * 2 + rnd() * 0.3; put(Math.sin(a) * (R + 0.10), 0.05, Math.cos(a) * (R + 0.10), 0.40 + rnd() * 0.22, 0.17, 0.34 + rnd() * 0.14, a + rnd() * 0.5); }
  for (let k = 0; k < (grand ? 6 : 2); k++) {
    const a = 0.5 + k * 1.09 + rnd() * 0.4, far = R + 0.55 + rnd() * 0.4, x = Math.sin(a) * far, z = Math.cos(a) * far;
    let h = 0, s = 0.27 + rnd() * 0.10;
    for (let i = 0; i < 3 + Math.floor(rnd() * 3); i++) { put(x + (rnd() - 0.5) * 0.03, h + s * 0.28, z + (rnd() - 0.5) * 0.03, s * 1.18, s * 0.6, s, rnd() * 3); h += s * 0.52; s *= 0.78; }
  }
  root.add(makeBoulders(stones, snowy ? 'snowy' : 'rock'));
  // Darkness between the stones
  const core = new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(Math.max(0.02, girth(i / 8) - 0.20), (i / 8) * H)), 14), new THREE.MeshStandardMaterial({ color: 0x2b2824, roughness: 1 }));
  root.add(core);

  if (grand) {
    const ropeY = 1.34, r = girth(ropeY / H) + 0.075, straw = new THREE.MeshStandardMaterial({ color: 0xc9ab6a, roughness: 0.95 });
    for (const phase of [0, Math.PI]) {
      const pts = Array.from({ length: 120 }, (_, i) => { const a = (i / 120) * Math.PI * 2, w = a * 26 + phase; return new THREE.Vector3(Math.sin(a) * (r + Math.cos(w) * 0.022), ropeY + Math.sin(w) * 0.022 - 0.05 * Math.sin(a * 3) ** 2, Math.cos(a) * (r + Math.cos(w) * 0.022)); });
      root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 260, 0.026, 6, true), straw));
    }
    // Five-colour cloths and folded paper hang from it, lifted a little by the wind
    const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    const cloths = [0xf4f0e4, 0xb8352c, 0xf4f0e4, 0x2f5f9a, 0xe0ae3a, 0xf4f0e4, 0x3b7f58];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.12, paper = cloths[i % 7] === 0xf4f0e4, len = paper ? 0.26 : 0.36 + rnd() * 0.12, w = paper ? 0.05 : 0.042, ox = Math.sin(a), oz = Math.cos(a), start = pos.length / 3;
      for (let k = 0; k <= 6; k++) {
        const t = k / 6, lift = 0.03 + 0.10 * t * t + 0.022 * Math.sin(t * 9 + i), side = paper ? (k % 2 ? 0.022 : -0.022) : 0.035 * Math.sin(t * 5 + i * 2);
        for (const e of [-1, 1]) {
          pos.push(ox * (r + lift) + oz * (e * w + side), ropeY - 0.02 - t * len, oz * (r + lift) - ox * (e * w + side));
          c.set(cloths[i % 7]).multiplyScalar(1 - 0.16 * (k % 2)); col.push(c.r, c.g, c.b);
        }
        if (k) { const b = start + (k - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 })));
  }
  return root;
}
