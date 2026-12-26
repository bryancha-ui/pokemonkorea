import * as THREE from 'three';

// ── Streets with real buildings ──────────────────────────────────────────────
// Plots without a model of their own become ordinary Korean town buildings:
// brick villas, tiled walk-ups with balconies, glass-fronted offices. Each has a
// shop at street level, windows set into the wall, and the clutter of a real roof.
// Everything merges into a few meshes, so a street costs little to draw.

type V3 = [number, number, number];

/** Quads and boxes with colour and metre-scaled texture coordinates. */
class Mason {
  private pos: number[] = []; private col: number[] = []; private uv: number[] = []; private idx: number[] = [];
  private c = new THREE.Color();
  quad(a: V3, b: V3, c: V3, d: V3, color: number, u = 0, v = 0, w = 1, h = 1): void {
    const n = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    this.c.set(color);
    for (let i = 0; i < 4; i++) this.col.push(this.c.r, this.c.g, this.c.b);
    this.uv.push(u, v, u + w, v, u + w, v + h, u, v + h);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number): void {
    const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, x0, y0, w, h);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, x0, y0, w, h);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, z0, y0, d, h);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, z0, y0, d, h);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, x0, z0, w, d);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, x0, z0, w, d);
  }
  mesh(mat: THREE.Material): THREE.Mesh | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
}

/** A repeating wall surface: colour variation and relief drawn once per kind. */
function surface(kind: 'brick' | 'tile' | 'render' | 'stone'): THREE.MeshStandardMaterial {
  const S = 512, make = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const paint = make(), relief = make(), p = paint.getContext('2d')!, r = relief.getContext('2d')!;
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  p.fillStyle = kind === 'render' ? '#efece6' : '#cfc9be'; p.fillRect(0, 0, S, S);
  r.fillStyle = kind === 'render' ? '#808080' : '#404040'; r.fillRect(0, 0, S, S);
  if (kind !== 'render') {
    const [rows, cols] = kind === 'brick' ? [16, 8] : kind === 'stone' ? [4, 3] : [16, 16], h = S / rows, w = S / cols, gap = kind === 'stone' ? 5 : 3;
    for (let y = 0; y < rows; y++) for (let x = -1; x < cols; x++) {
      const off = kind !== 'tile' && y % 2 ? w / 2 : 0, k = kind === 'tile' ? 232 + rnd() * 20 : 196 + rnd() * 56, warm = kind === 'brick' ? rnd() * 16 : rnd() * 6;
      p.fillStyle = `rgb(${k},${k - warm},${k - warm * 1.5})`; p.fillRect(x * w + off + gap / 2, y * h + gap / 2, w - gap, h - gap);
      const l = 170 + rnd() * 50; r.fillStyle = `rgb(${l},${l},${l})`; r.fillRect(x * w + off + gap / 2, y * h + gap / 2, w - gap, h - gap);
    }
  }
  // Weather: soft blotches and rain streaks that never line up with the pattern
  for (let i = 0; i < 90; i++) {
    const x = rnd() * S, y = rnd() * S, q = 20 + rnd() * 70, g = p.createRadialGradient(x, y, 0, x, y, q);
    g.addColorStop(0, `rgba(${rnd() > 0.5 ? '90,80,70' : '255,250,240'},${0.03 + rnd() * 0.05})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    p.fillStyle = g; p.fillRect(x - q, y - q, q * 2, q * 2);
  }
  for (let i = 0; i < 2600; i++) { const l = rnd() * 255; r.fillStyle = `rgba(${l},${l},${l},.10)`; r.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 4, 2 + rnd() * 4); }
  const tex = (c: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; const m = kind === 'stone' ? 0.36 : kind === 'render' ? 0.22 : 0.62; t.repeat.set(m, m); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(paint, true), bumpMap: tex(relief, false), bumpScale: kind === 'stone' ? 2.4 : 1.1, roughness: kind === 'tile' ? 0.52 : 0.9, envMapIntensity: 0.6 });
}

const kinds = new Map<string, THREE.MeshStandardMaterial>();
const wallMat = (kind: 'brick' | 'tile' | 'render' | 'stone') => { let m = kinds.get(kind); if (!m) { m = surface(kind); kinds.set(kind, m); } return m; };
const shared = (key: string, build: () => THREE.MeshStandardMaterial) => { let m = kinds.get(key); if (!m) { m = build(); kinds.set(key, m); } return m; };
const trimMat = () => shared('trim', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05, envMapIntensity: 0.7 }));
const glassMat = () => shared('glass', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.35, envMapIntensity: 1.5 }));
/** Rooms with someone home: ordinary glass by day, warm after dark. */
const lampMat = () => shared('lamp', () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.25, envMapIntensity: 1.3, emissive: 0xffb765, emissiveIntensity: 0 });
  m.userData.dioramaLamp = true; m.userData.noHalo = true;
  return m;
});

function finish(root: THREE.Group, parts: [Mason, THREE.Material][]): THREE.Group {
  for (const [m, mat] of parts) { const mesh = m.mesh(mat); if (mesh) { mesh.userData.sharedMat = true; root.add(mesh); } }
  return root;
}

interface Look { wall: 'brick' | 'tile' | 'render'; tone: number; trim: number; accent: number; balcony: boolean; band: boolean; glassy: boolean }
const LOOKS: Look[] = [
  { wall: 'brick', tone: 0xb5694c, trim: 0xe6dccb, accent: 0x2e5d56, balcony: false, band: true, glassy: false },
  { wall: 'tile', tone: 0xe9e4d8, trim: 0x8f9aa0, accent: 0xb4452f, balcony: true, band: false, glassy: false },
  { wall: 'render', tone: 0xd9c7a4, trim: 0x6b5a48, accent: 0x34557e, balcony: true, band: true, glassy: false },
  { wall: 'tile', tone: 0xb9c4c9, trim: 0x4c5963, accent: 0xd39a34, balcony: false, band: false, glassy: true },
  { wall: 'brick', tone: 0x8c5a48, trim: 0xd8cfc0, accent: 0x7a3a4a, balcony: true, band: true, glassy: false },
  { wall: 'render', tone: 0xe8e3da, trim: 0x57646a, accent: 0x3b7a68, balcony: false, band: true, glassy: true },
];

/** An ordinary town building filling a `w`×`d` plot, about `h` tall. Door faces +Z. */
export function makeCityBlock(w: number, d: number, h: number, seedIn: number, snowy = false, grey = false): THREE.Group {
  const root = new THREE.Group();
  let seed = (Math.abs(Math.round(seedIn)) * 7919 + 11) % 2147483646 + 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  rnd(); rnd();
  const look = LOOKS[Math.floor(rnd() * LOOKS.length)];
  const tone = grey ? [0x9a9da2, 0xa89f92, 0x8c9298][Math.floor(rnd() * 3)] : look.tone;
  const wall = new Mason(), trim = new Mason(), glass = new Mason(), lamp = new Mason();
  const W = w * 0.94, D = d * 0.92, shop = 1.72, floors = Math.max(1, Math.min(7, Math.round((h - shop) / 1.34))), storey = Math.max(1.12, (h - shop) / floors), top = shop + floors * storey;

  // Each side in its own frame: u runs along the wall, o steps out of it
  type At = (u: number, y: number, o: number) => V3;
  const sides: { at: At; len: number; front: number }[] = [
    { at: (u, y, o) => [u, y, D / 2 + o], len: W, front: 1 },
    { at: (u, y, o) => [W / 2 + o, y, -u], len: D, front: 0.5 },
    { at: (u, y, o) => [-W / 2 - o, y, u], len: D, front: 0.5 },
    { at: (u, y, o) => [-u, y, -D / 2 - o], len: W, front: 0 },
  ];
  for (const { at, len, front } of sides) {
    const flat = (m: Mason, u0: number, u1: number, y0: number, y1: number, o: number, c: number) => { if (u1 - u0 > 0.004 && y1 - y0 > 0.004) m.quad(at(u0, y0, o), at(u1, y0, o), at(u1, y1, o), at(u0, y1, o), c, u0, y0, u1 - u0, y1 - y0); };
    const slab = (m: Mason, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, c: number) => {
      flat(m, u0, u1, y0, y1, o1, c);
      m.quad(at(u0, y1, o1), at(u1, y1, o1), at(u1, y1, o0), at(u0, y1, o0), c, u0, 0, u1 - u0, o1 - o0);
      m.quad(at(u0, y0, o0), at(u1, y0, o0), at(u1, y0, o1), at(u0, y0, o1), c, u0, 0, u1 - u0, o1 - o0);
      m.quad(at(u0, y0, o0), at(u0, y0, o1), at(u0, y1, o1), at(u0, y1, o0), c, 0, y0, o1 - o0, y1 - y0);
      m.quad(at(u1, y0, o1), at(u1, y0, o0), at(u1, y1, o0), at(u1, y1, o1), c, 0, y0, o1 - o0, y1 - y0);
    };
    /** An opening set back into the wall, with frame, bars, sill and a room behind. */
    const opening = (u0: number, u1: number, y0: number, y1: number, bars: number, lit: boolean, sill = true) => {
      const deep = -0.12, frame = 0.045;
      wall.quad(at(u0, y0, deep), at(u0, y0, 0), at(u0, y1, 0), at(u0, y1, deep), tone, 0, y0, 0.12, y1 - y0);
      wall.quad(at(u1, y0, 0), at(u1, y0, deep), at(u1, y1, deep), at(u1, y1, 0), tone, 0, y0, 0.12, y1 - y0);
      wall.quad(at(u0, y1, 0), at(u1, y1, 0), at(u1, y1, deep), at(u0, y1, deep), tone, u0, 0, u1 - u0, 0.12);
      const pane = lit ? lamp : glass, blind = rnd();
      flat(pane, u0, u1, y0, y1, deep, lit ? 0x3a4a52 : blind > 0.7 ? 0x59686f : 0x34454f);
      // A half-drawn blind or curtain
      if (blind > 0.46 && bars < 4) { const drop = 0.2 + rnd() * 0.45; flat(lit ? lamp : trim, u0 + frame, u1 - frame, y1 - (y1 - y0) * drop, y1, deep + 0.012, [0xd8d0bf, 0xc3b8a4, 0xb9c2c4, 0xcfa98c][Math.floor(rnd() * 4)]); }
      slab(trim, u0, u1, y1 - frame, y1, deep, deep + 0.05, look.trim); slab(trim, u0, u1, y0, y0 + frame, deep, deep + 0.05, look.trim);
      for (let i = 0; i <= bars; i++) { const u = u0 + (u1 - u0) * (i / bars), half = i === 0 || i === bars ? frame : frame * 0.6; slab(trim, Math.max(u0, u - half), Math.min(u1, u + half), y0, y1, deep, deep + 0.05, look.trim); }
      if (sill) slab(trim, u0 - 0.06, u1 + 0.06, y0 - 0.07, y0, 0, 0.09, look.trim);
    };
    /** Wall with a row of holes cut out of it. */
    const pierced = (y0: number, y1: number, holes: [number, number, number, number][]) => {
      let u = -len / 2;
      for (const [a, b, lo, hi] of holes) { flat(wall, u, a, y0, y1, 0, tone); flat(wall, a, b, y0, lo, 0, tone); flat(wall, a, b, hi, y1, 0, tone); u = b; }
      flat(wall, u, len / 2, y0, y1, 0, tone);
    };

    // Street level
    const shopH = shop - 0.42;
    if (front === 1) {
      const doorW = Math.min(1.0, len * 0.26), edge = 0.26, side = len / 2 - edge;
      const holes: [number, number, number, number][] = [[-side, -doorW / 2 - 0.1, 0.34, shopH], [-doorW / 2, doorW / 2, 0.0, shopH], [doorW / 2 + 0.1, side, 0.34, shopH]];
      pierced(0, shop, holes);
      opening(...holes[0], Math.max(1, Math.round((side - doorW / 2) / 0.9)), true, true); opening(...holes[1], 2, true, false); opening(...holes[2], Math.max(1, Math.round((side - doorW / 2) / 0.9)), true, true);
      for (const s of [-1, 1]) slab(trim, s * 0.09 - 0.014, s * 0.09 + 0.014, 0.55, 0.95, -0.07, -0.03, 0xd8b45a);
      // Sign board and a sloped awning in stripes
      slab(trim, -side, side, shopH + 0.12, shop - 0.02, 0, 0.12, look.accent);
      slab(lamp, -side * 0.42, side * 0.42, shopH + 0.17, shop - 0.07, 0.12, 0.14, 0xfff0cf);
      const n = Math.max(6, Math.round(side * 2 / 0.34));
      for (let i = 0; i < n; i++) {
        const a = -side + (side * 2 * i) / n, b = -side + (side * 2 * (i + 1)) / n, c = i % 2 ? 0xf3ead8 : look.accent;
        trim.quad(at(a, shopH - 0.14, 0.62), at(b, shopH - 0.14, 0.62), at(b, shopH + 0.13, 0.05), at(a, shopH + 0.13, 0.05), c);
        trim.quad(at(b, shopH - 0.16, 0.60), at(a, shopH - 0.16, 0.60), at(a, shopH + 0.11, 0.05), at(b, shopH + 0.11, 0.05), c);
        trim.quad(at(a, shopH - 0.25, 0.62), at(b, shopH - 0.25, 0.62), at(b, shopH - 0.14, 0.62), at(a, shopH - 0.14, 0.62), c);
      }
      slab(trim, -doorW / 2 - 0.2, doorW / 2 + 0.2, 0, 0.09, 0, 0.42, 0xb8b2a6);
    } else {
      const n = Math.max(1, Math.round(len / 1.9)), pitch = len / n, holes = Array.from({ length: n }, (_, i): [number, number, number, number] => { const c = -len / 2 + pitch * (i + 0.5); return [c - pitch * 0.27, c + pitch * 0.27, 0.72, shopH]; });
      pierced(0, shop, holes); for (const o of holes) opening(...o, 2, rnd() > 0.5);
    }
    slab(trim, -len / 2 - 0.05, len / 2 + 0.05, 0, 0.2, 0, 0.05, 0x8b8780);
    slab(trim, -len / 2 - 0.05, len / 2 + 0.05, shop - 0.02, shop + 0.09, 0, 0.09, look.trim);

    // Floors above
    const bay = look.glassy ? 1.25 : 1.6, n = Math.max(1, Math.round((len - 0.4) / bay)), pitch = (len - 0.3) / n;
    const wide = look.glassy ? 0.44 : 0.31, balconyBay = look.balcony && front > 0.4 ? Math.floor(rnd() * Math.min(2, n)) : -1;
    for (let f = 0; f < floors; f++) {
      const y0 = shop + f * storey, y1 = y0 + storey, lo = y0 + (look.glassy ? 0.26 : 0.42), hi = y1 - 0.2;
      const holes = Array.from({ length: n }, (_, i): [number, number, number, number] => { const c = -len / 2 + 0.15 + pitch * (i + 0.5), open = i % 2 === balconyBay; return [c - pitch * (open ? 0.38 : wide), c + pitch * (open ? 0.38 : wide), open ? y0 + 0.12 : lo, hi]; });
      pierced(y0, y1, holes);
      holes.forEach((o, i) => {
        const open = i % 2 === balconyBay;
        opening(...o, open ? 3 : look.glassy ? 1 : 2, rnd() > 0.56, !open);
        if (open) {
          // Balcony: slab, rail, and something left out on it
          const a = o[0] - 0.1, b = o[1] + 0.1;
          slab(trim, a, b, y0, y0 + 0.09, 0, 0.5, look.trim); slab(trim, a, b, y0 + 0.52, y0 + 0.57, 0.46, 0.5, 0x59636a);
          for (let u = a + 0.04; u < b; u += 0.13) slab(trim, u, u + 0.022, y0 + 0.09, y0 + 0.52, 0.47, 0.49, 0x59636a);
          if (rnd() > 0.45) { const u = a + 0.2 + rnd() * (b - a - 0.5); slab(trim, u, u + 0.24, y0 + 0.09, y0 + 0.28, 0.14, 0.36, 0x9a5638); slab(trim, u - 0.03, u + 0.27, y0 + 0.28, y0 + 0.50, 0.11, 0.39, 0x4f8a46); }
        } else if (front < 1 && rnd() > 0.72) {
          // Air-conditioner on its bracket
          const c = (o[0] + o[1]) / 2; slab(trim, c - 0.24, c + 0.24, o[2] - 0.42, o[2] - 0.12, 0.02, 0.28, 0xd9dad6); slab(trim, c - 0.17, c + 0.05, o[2] - 0.38, o[2] - 0.16, 0.28, 0.285, 0x6c7274);
        }
      });
      if (look.band) slab(trim, -len / 2 - 0.02, len / 2 + 0.02, y1 - 0.05, y1 + 0.03, 0, 0.045, look.trim);
    }
    // Drainpipe and parapet
    if (front < 1) slab(trim, len / 2 - 0.2, len / 2 - 0.12, 0.2, top, 0, 0.08, 0x8f9695);
    slab(wall, -len / 2, len / 2, top, top + 0.42, -0.14, 0, tone);
    slab(trim, -len / 2 - 0.06, len / 2 + 0.06, top + 0.42, top + 0.51, -0.19, 0.06, look.trim);
    wall.quad(at(len / 2, top, -0.14), at(-len / 2, top, -0.14), at(-len / 2, top + 0.42, -0.14), at(len / 2, top + 0.42, -0.14), tone, 0, 0, len, 0.42);
  }

  // The roof people actually use: waterproof paint, stair house, water tank, plants
  trim.quad([-W / 2, top + 0.02, D / 2], [W / 2, top + 0.02, D / 2], [W / 2, top + 0.02, -D / 2], [-W / 2, top + 0.02, -D / 2], snowy ? 0xe8eef4 : 0x5f8a72);
  const hx = (rnd() > 0.5 ? 1 : -1) * W * 0.22, hz = -D * 0.2, hw = Math.min(1.9, W * 0.4), hd = Math.min(1.6, D * 0.4);
  wall.box(hx, top + 0.62, hz, hw, 1.24, hd, tone); trim.box(hx, top + 1.29, hz, hw + 0.16, 0.1, hd + 0.16, look.trim); trim.box(hx, top + 0.5, hz + hd / 2 + 0.01, 0.5, 0.95, 0.05, 0x5a6670);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.8, 18), new THREE.MeshStandardMaterial({ color: rnd() > 0.5 ? 0xe2b43c : 0x3f79a8, roughness: 0.5 }));
  tank.position.set(-hx * 1.15, top + 0.72, hz); root.add(tank);
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) trim.box(-hx * 1.15 + x, top + 0.17, hz + z, 0.06, 0.32, 0.06, 0x6a6f72);
  for (let i = 0; i < 3; i++) { const x = (rnd() - 0.5) * W * 0.7, z = D * (0.12 + rnd() * 0.22); if (rnd() > 0.4) { trim.box(x, top + 0.2, z, 0.62, 0.36, 0.34, 0x7a5238); trim.box(x, top + 0.46, z, 0.58, 0.18, 0.30, snowy ? 0xdfe8ec : 0x4c8a48); } else { trim.box(x, top + 0.28, z, 0.7, 0.52, 0.42, 0xd4d5d0); trim.box(x, top + 0.28, z + 0.215, 0.44, 0.38, 0.01, 0x62686a); } }
  trim.box(hx * 0.7, top + 2.1, hz, 0.04, 1.6, 0.04, 0x8a9094); trim.box(hx * 0.7, top + 2.6, hz, 0.5, 0.03, 0.03, 0x8a9094);
  root.name = 'city-block';
  return finish(root, [[wall, wallMat(look.wall)], [trim, trimMat()], [glass, glassMat()], [lamp, lampMat()]]);
}

/** A walled gate across a road: battered ashlar, battlements, and a tiled guard
 *  pavilion over the passage. `open` is the clear width; faces +Z. */
export function makeFortGate(width: number, depth: number, open: number, barred: boolean, snowy = false): THREE.Group {
  const root = new THREE.Group(), stone = new Mason(), trim = new Mason(), lamp = new Mason();
  const H = 2.5, grey = 0xa9a49a, D = depth * 0.82, side = (width - open) / 2;
  for (const s of [-1, 1]) {
    const x = s * (open / 2 + side / 2);
    // The wall leans back as it rises
    const lean = 0.24, x0 = x - side / 2, x1 = x + side / 2;
    for (const f of [1, -1]) stone.quad([f > 0 ? x0 : x1, 0, f * D / 2], [f > 0 ? x1 : x0, 0, f * D / 2], [f > 0 ? x1 : x0, H, f * (D / 2 - lean)], [f > 0 ? x0 : x1, H, f * (D / 2 - lean)], grey, 0, 0, side, H);
    for (const e of [x0, x1]) { const f = e === x1 ? 1 : -1; stone.quad([e, 0, f * D / 2], [e, 0, -f * D / 2], [e, H, -f * (D / 2 - lean)], [e, H, f * (D / 2 - lean)], grey, 0, 0, D, H); }
    trim.quad([x0, H, D / 2 - lean], [x1, H, D / 2 - lean], [x1, H, -D / 2 + lean], [x0, H, -D / 2 + lean], snowy ? 0xeaf0f5 : 0x8c867b);
    const n = Math.max(2, Math.round(side / 0.95));
    for (let i = 0; i < n; i++) for (const f of [1, -1]) { const u = x0 + side * (i + 0.5) / n, z = f * (D / 2 - lean - 0.14); stone.box(u, H + 0.3, z, side / n - 0.14, 0.6, 0.26, 0xb5b0a5); trim.box(u, H + 0.65, z, side / n - 0.06, 0.1, 0.38, snowy ? 0xf2f6fa : 0x3c4148); }
  }
  // Lintel and pavilion
  const span = open + 1.1;
  stone.box(0, H + 0.02, 0, span, 0.5, D * 0.9, 0xb8b2a6);
  const y = H + 0.27, pw = span - 0.3, pd = D * 0.72;
  trim.box(0, y + 0.06, 0, pw + 0.3, 0.12, pd + 0.3, 0x6d3a2a);
  for (let i = 0; i <= 4; i++) for (const f of [1, -1]) trim.box(-pw / 2 + pw * i / 4, y + 0.75, f * pd / 2, 0.16, 1.3, 0.16, 0x8e3527);
  for (const f of [1, -1]) { trim.box(0, y + 0.42, f * pd / 2, pw, 0.08, 0.06, 0x2f6b58); trim.box(0, y + 1.36, f * pd / 2, pw + 0.2, 0.2, 0.2, 0x2f6b58); for (let i = 0; i < 12; i++) trim.box(-pw / 2 + pw * (i + 0.5) / 12, y + 1.36, f * (pd / 2 + 0.11), 0.12, 0.12, 0.03, [0xc8452f, 0xe0b24c, 0x3a6ea8][i % 3]); }
  trim.box(0, y + 1.0, pd / 2 + 0.16, 1.3, 0.42, 0.08, 0x1c1713); trim.box(0, y + 1.0, pd / 2 + 0.21, 1.14, 0.28, 0.02, 0xd8b04a);
  root.add(giwaRoof(pw + 1.5, pd + 1.5, 1.05, y + 1.46, snowy));
  // Leaves of the gate: folded back, or shut and barred
  const leafH = H - 0.25;
  for (const s of [-1, 1]) {
    if (barred) {
      trim.box(s * open / 4, leafH / 2, 0, open / 2 - 0.03, leafH, 0.16, 0x4c3526);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) trim.box(s * open / 4 + (c - 1.5) * open / 9, 0.35 + r * leafH / 4.4, 0.1, 0.09, 0.09, 0.06, 0xc79a48);
      for (const yy of [0.5, leafH - 0.4]) trim.box(s * open / 4, yy, 0.09, open / 2 - 0.05, 0.12, 0.04, 0x2a2522);
    } else trim.box(s * (open / 2 - 0.09), leafH / 2, -D * 0.12, 0.14, leafH, open * 0.42, 0x4c3526);
    lamp.box(s * (open / 2 + 0.34), 1.7, D / 2 + 0.1, 0.24, 0.34, 0.24, 0xffdf9a); trim.box(s * (open / 2 + 0.34), 1.92, D / 2 + 0.1, 0.36, 0.08, 0.36, 0x2a2a30); trim.box(s * (open / 2 + 0.34), 1.5, D / 2 + 0.1, 0.3, 0.05, 0.3, 0x2a2a30);
  }
  if (barred) trim.box(0, leafH * 0.5, 0.17, open * 0.86, 0.17, 0.13, 0x6a4a30);
  root.name = 'fort-gate';
  return finish(root, [[stone, wallMat('stone')], [trim, trimMat()], [lamp, lampMat()]]);
}

/** Korean tiled roof: a curved slope with raised tile rows and lifted corners. */
export function giwaRoof(w: number, d: number, h: number, y: number, snowy = false): THREE.Mesh {
  const NX = Math.max(24, Math.round(w / 0.16)), NZ = 16, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  const ridge = w * 0.36;
  for (const f of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const t = j / NZ, u = (i / NX) * 2 - 1, reach = ridge + (w / 2 - ridge) * t;
      const roll = i % 2 ? 0.045 : 0, corner = Math.pow(Math.abs(u), 5) * t * t;
      pos.push(u * reach * (1 + corner * 0.05), y + h * Math.pow(1 - t, 1.45) + roll + corner * 0.42, f * (d / 2) * t * (1 + corner * 0.06));
      c.set(snowy ? (i % 2 ? 0xeef4f8 : 0xc4d0da) : i % 2 ? 0x565d66 : 0x31363d).multiplyScalar(0.86 + 0.14 * Math.sin(j * 2.2)); col.push(c.r, c.g, c.b);
      if (i && j) { const a = base + j * (NX + 1) + i, p = a - NX - 1; if (f > 0) idx.push(p - 1, a - 1, p, p, a - 1, a); else idx.push(p - 1, p, a - 1, p, a, a - 1); }
    }
  }
  // Gable ends and the ridge itself
  const add = (pts: V3[], color: number) => { const b = pos.length / 3; c.set(color); for (const q of pts) { pos.push(...q); col.push(c.r, c.g, c.b); } idx.push(b, b + 1, b + 2); if (pts.length === 4) idx.push(b, b + 2, b + 3); };
  for (const s of [-1, 1]) add(s > 0 ? [[ridge, y + h, 0], [w / 2, y + 0.3, d / 2], [w / 2, y + 0.3, -d / 2]] : [[-ridge, y + h, 0], [-w / 2, y + 0.3, -d / 2], [-w / 2, y + 0.3, d / 2]], snowy ? 0xd9e3ea : 0x3d434b);
  for (const [z, s] of [[0.13, 1], [-0.13, -1]]) add(s > 0 ? [[-ridge - 0.2, y + h - 0.1, z], [ridge + 0.2, y + h - 0.1, z], [ridge + 0.26, y + h + 0.24, z], [-ridge - 0.26, y + h + 0.24, z]] : [[ridge + 0.2, y + h - 0.1, z], [-ridge - 0.2, y + h - 0.1, z], [-ridge - 0.26, y + h + 0.24, z], [ridge + 0.26, y + h + 0.24, z]], 0xe6e0d2);
  add([[-ridge - 0.26, y + h + 0.24, 0.13], [ridge + 0.26, y + h + 0.24, 0.13], [ridge + 0.26, y + h + 0.24, -0.13], [-ridge - 0.26, y + h + 0.24, -0.13]], snowy ? 0xffffff : 0x2c3036);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.7 }));
}
