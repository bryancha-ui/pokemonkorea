import * as THREE from 'three';

// ── Limb discovery for unrigged creature sculptures ──────────────────────────
// The game's original species ship as single watertight meshes without a
// skeleton. This module finds their legs, arms / wings, tail and head from the
// shape alone so CreatureJointRig can give each one a real two-bone joint:
//
//   1. The surface is voxelised on a coarse grid (≈44 cells on the long side).
//   2. Legs are ground-touching components that stay separate until they merge
//      into the body; the merge height is the hip.
//   3. Arms, wings and tails are grown inward from an extremity until the
//      cross-section suddenly widens, which is where the limb meets the torso.
//   4. The head is whatever lies beyond the narrowest neck-like section.
//   5. Skin weights follow the *geodesic* distance from the attachment, then get
//      relaxed over the surface. Two parts that touch in space but not along the
//      surface are never glued together, and no weight jumps across an edge, so
//      nothing tears.

export type LimbKind = 'leg' | 'foreleg' | 'arm' | 'wing' | 'tail' | 'head';

export interface Limb {
  kind: LimbKind;
  /** +1 = creature left (+X), -1 = creature right, 0 = central. */
  side: number;
  root: THREE.Vector3;
  mid: THREE.Vector3;
  tip: THREE.Vector3;
}

export interface LimbLayout {
  limbs: Limb[];
  /** Writes [upper, lower] weights of limb `i` at a point in analysis space. */
  sample(i: number, p: THREE.Vector3, out: [number, number]): void;
}

export interface LimbSource {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
}

const RES = 44;
const MIN_LEG = 0.13;

const ease = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
};

export function analyzeLimbs(sources: LimbSource[], box: THREE.Box3): LimbLayout | null {
  const size = box.getSize(new THREE.Vector3());
  const cell = Math.max(size.x, size.y, size.z) / RES;
  if (!(cell > 1e-6)) return null;
  const nx = Math.ceil(size.x / cell) + 3;
  const ny = Math.ceil(size.y / cell) + 3;
  const nz = Math.ceil(size.z / cell) + 3;
  const total = nx * ny * nz;
  const ox = box.min.x - cell, oy = box.min.y - cell, oz = box.min.z - cell;
  const occ = new Uint8Array(total);
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);

  // ── 1. Voxelise ────────────────────────────────────────────────────────────
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const mark = (x: number, y: number, z: number) => {
    const i = Math.floor((x - ox) / cell), j = Math.floor((y - oy) / cell), k = Math.floor((z - oz) / cell);
    if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) occ[at(i, j, k)] = 1;
  };
  for (const { geometry, matrix } of sources) {
    const pos = geometry.getAttribute('position');
    const idx = geometry.index;
    const tris = Math.floor((idx ? idx.count : pos.count) / 3);
    for (let t = 0; t < tris; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(matrix);
      b.fromBufferAttribute(pos, i1).applyMatrix4(matrix);
      c.fromBufferAttribute(pos, i2).applyMatrix4(matrix);
      const edge = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      if (!Number.isFinite(edge)) continue;
      const n = Math.min(40, Math.max(1, Math.ceil(edge / (cell * 0.7))));
      for (let u = 0; u <= n; u++) {
        for (let w = 0; w <= n - u; w++) {
          const fu = u / n, fw = w / n, fv = 1 - fu - fw;
          mark(a.x * fv + b.x * fu + c.x * fw, a.y * fv + b.y * fu + c.y * fw, a.z * fv + b.z * fu + c.z * fw);
        }
      }
    }
  }
  const cells: number[] = [];
  for (let i = 0; i < total; i++) if (occ[i]) cells.push(i);
  if (cells.length < 60) return null;

  const X = (i: number) => i % nx;
  const Y = (i: number) => Math.floor(i / nx) % ny;
  const Z = (i: number) => Math.floor(i / (nx * ny));
  const wx = (i: number) => ox + (X(i) + 0.5) * cell;
  const wy = (i: number) => oy + (Y(i) + 0.5) * cell;
  const wz = (i: number) => oz + (Z(i) + 0.5) * cell;
  const steps: number[] = [];
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (dx || dy || dz) steps.push(at(dx, dy, dz));   // border cells are always empty
  }
  const claimed = new Uint8Array(total);
  const seen = new Int32Array(total);
  let stamp = 0;

  const flood = (start: number, inside: (i: number) => boolean): number[] => {
    const out = [start];
    seen[start] = stamp;
    for (let h = 0; h < out.length; h++) {
      for (const s of steps) {
        const n = out[h] + s;
        if (n < 0 || n >= total || seen[n] === stamp || !occ[n] || claimed[n] || !inside(n)) continue;
        seen[n] = stamp;
        out.push(n);
      }
    }
    return out;
  };

  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const H = size.y;
  const limbs: Limb[] = [];
  const upper: Float32Array[] = [];
  const lower: Float32Array[] = [];

  const centroid = (list: number[]): THREE.Vector3 => {
    const v = new THREE.Vector3();
    for (const i of list) { v.x += wx(i); v.y += wy(i); v.z += wz(i); }
    return v.multiplyScalar(1 / Math.max(1, list.length));
  };

  /** Turn a voxel set into a limb: geodesic distance, joints and relaxed weights. */
  const commit = (kind: LimbKind, side: number, part: number[]): boolean => {
    const member = new Uint8Array(total);
    for (const i of part) member[i] = 1;
    const rootCells = part.filter(i => steps.some(s => occ[i + s] && !member[i + s] && !claimed[i + s]));
    if (!rootCells.length || rootCells.length === part.length) return false;
    // A limb meets the body through a narrow joint. A broad seam means a slice of
    // the torso or face was picked up, which must stay rigid.
    if (kind !== 'head' && rootCells.length > part.length * (kind === 'wing' ? 0.3 : kind === 'leg' || kind === 'foreleg' ? 0.5 : 0.24)) return false;
    const dist = new Float32Array(total).fill(-1);
    let ring = rootCells;
    for (const i of ring) dist[i] = 0;
    let far = 0, last = ring;
    while (ring.length) {
      last = ring;
      const next: number[] = [];
      for (const i of ring) for (const s of steps) {
        const n = i + s;
        if (member[n] && dist[n] < 0) { dist[n] = dist[i] + 1; next.push(n); }
      }
      ring = next;
      if (ring.length) far++;
    }
    if (far < 3) return false;
    const rampEnd = kind === 'head' ? Math.max(2.5, far * 0.30) : Math.max(2, far * 0.42);
    let w = new Float32Array(total);
    let l = new Float32Array(total);
    const midCells: number[] = [];
    for (const i of part) {
      const d = dist[i];
      if (d < 0) continue;
      w[i] = ease(0, rampEnd, d);
      l[i] = kind === 'head' ? 0 : ease(0.42, 0.68, d / far);
      if (Math.abs(d / far - 0.5) < 0.12) midCells.push(i);
    }
    // Relax over the surface; the body side stays pinned at zero.
    for (let pass = 0; pass < 2; pass++) {
      const w2 = new Float32Array(w), l2 = new Float32Array(l);
      for (const i of part) {
        if (dist[i] <= 0) continue;
        let sw = w[i] * 2, sl = l[i] * 2, n = 2;
        for (const s of steps) if (member[i + s]) { sw += w[i + s]; sl += l[i + s]; n++; }
        w2[i] = sw / n; l2[i] = sl / n;
      }
      w = w2; l = l2;
    }
    for (const i of part) { l[i] *= w[i]; claimed[i] = 1; }
    limbs.push({
      kind, side,
      root: centroid(rootCells),
      mid: centroid(midCells.length ? midCells : part),
      tip: centroid(last),
    });
    upper.push(w);
    lower.push(l);
    return true;
  };

  // ── 2. Legs ────────────────────────────────────────────────────────────────
  const floorRow = Math.min(...cells.map(Y));
  const maxHip = floorRow + Math.round((H / cell) * 0.62);
  const toeRows = Math.max(2, Math.round((H / cell) * 0.10));      // toes of one foot merge within this
  const birthRow = floorRow + Math.round((H / cell) * 0.24);       // a raised paw may start above the floor
  interface Foot { cells: number[]; top: number; born: number }
  let feet: Foot[] = [];
  const legs: Foot[] = [];
  const joined: number[] = [];            // one cell of every foot already absorbed by the body
  for (let top = floorRow + 1; top <= maxHip; top++) {
    stamp++;
    const next: Foot[] = [];
    for (const i of cells) {
      if (Y(i) > top || seen[i] === stamp) continue;
      const comp = flood(i, n => Y(n) <= top);
      const set = new Set(comp);
      const meetsBody = joined.some(q => set.has(q));
      const inside = feet.filter(f => set.has(f.cells[0]));
      const grown = inside.filter(f => top - f.born > toeRows);
      if (meetsBody || grown.length > 1) {
        legs.push(...grown);              // they merged here: each one ends at its hip
        joined.push(comp[0]);
      } else if (inside.length) {
        next.push({ cells: comp, top, born: Math.min(...inside.map(f => f.born)) });
      } else if (top <= birthRow) {
        next.push({ cells: comp, top, born: top });
      }
    }
    feet = next;
  }
  const realLegs = legs.filter(f => {
    const mid = centroid(f.cells);
    const tall = (f.top - f.born) * cell > H * MIN_LEG;
    const tailLike = (mid.z - cz) < -size.z * 0.30 && Math.abs(mid.x - cx) < size.x * 0.10;
    return tall && !tailLike && f.cells.length > 10 && f.cells.length < cells.length * 0.3;
  }).map(f => ({ ...f, mid: centroid(f.cells) }));
  if (realLegs.length >= 2) {
    const pick = (list: typeof realLegs, side: number) => list
      .filter(f => side * (f.mid.x - cx) > 0)
      .sort((p, q) => q.cells.length - p.cells.length)[0];
    const zs = realLegs.map(f => f.mid.z);
    const splitZ = (Math.min(...zs) + Math.max(...zs)) / 2;
    const spread = Math.max(...zs) - Math.min(...zs);
    const front = realLegs.filter(f => f.mid.z >= splitZ);
    const back = realLegs.filter(f => f.mid.z < splitZ);
    const fourLegged = realLegs.length >= 3 && spread > size.z * 0.22;
    for (const side of [1, -1]) {
      if (fourLegged) {
        const f = pick(front, side), h = pick(back, side);
        if (f) commit('foreleg', side, f.cells);
        if (h) commit('leg', side, h.cells);
      } else {
        const f = pick(realLegs, side);
        if (f) commit('leg', side, f.cells);
      }
    }
  }
  const quad = limbs.some(l => l.kind === 'foreleg');

  // ── 3. Tail, arms and wings ────────────────────────────────────────────────
  const broad = size.x > H * 1.25;        // spread wings dominate the silhouette
  const grow = (axis: 'x' | 'z', sign: number): number[] | null => {
    const u = axis === 'x' ? (i: number) => sign * (wx(i) - cx) : (i: number) => sign * (wz(i) - cz);
    const half = (axis === 'x' ? size.x : size.z) / 2;
    const pool = cells.filter(i => !claimed[i] && wy(i) > box.min.y + H * 0.1);
    if (!pool.length) return null;
    const tip = pool.reduce((m, i) => (u(i) > u(m) ? i : m), pool[0]);
    let best: number[] | null = null;
    let prev = 0;
    const growth: number[] = [];
    for (let cut = u(tip) - cell * 1.6; cut > half * 0.16; cut -= cell) {
      stamp++;
      const comp = flood(tip, n => u(n) >= cut);
      const added = comp.length - prev;
      prev = comp.length;
      if (comp.length > cells.length * (axis === 'x' && broad ? 0.44 : 0.24)) break;
      if (growth.length >= 3) {
        const sorted = [...growth].sort((p, q) => p - q);
        if (added > Math.max(14, sorted[Math.floor(sorted.length / 2)] * (axis === 'x' && broad ? 4.5 : 2.6))) break;
      }
      growth.push(added);
      best = comp;
    }
    if (!best || growth.length < 3 || best.length < 14) return null;
    return best;
  };

  const tail = grow('z', -1);
  if (tail) {
    const mid = centroid(tail);
    const reach = Math.max(...tail.map(i => cz - wz(i))) - Math.min(...tail.map(i => cz - wz(i)));
    if (Math.abs(mid.x - cx) < size.x * 0.24 && reach > size.z * 0.12 && mid.y < box.min.y + H * 0.85) commit('tail', 0, tail);
  }
  if (!quad) {
    for (const side of [1, -1]) {
      const part = grow('x', side);
      if (!part) continue;
      const mid = centroid(part);
      const h = (mid.y - box.min.y) / H;
      const xs = part.map(wx);
      const ys = part.map(wy);
      const reach = Math.max(...xs) - Math.min(...xs);
      const span = Math.max(...ys) - Math.min(...ys);
      if (h < 0.2 || h > 0.78 || Math.max(reach, span) < H * 0.13) continue;
      const wing = reach > H * 0.42;
      if (!wing && part.length > cells.length * 0.13) continue;
      commit(wing ? 'wing' : 'arm', side, part);
    }
  }

  // ── 4. Head ────────────────────────────────────────────────────────────────
  const free = cells.filter(i => !claimed[i]);
  let neck: { ratio: number; cut: number; dir: THREE.Vector3 } | null = null;
  for (const dir of [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.78, 0.62), new THREE.Vector3(0, 0.45, 0.89)]) {
    const u = (i: number) => wy(i) * dir.y + wz(i) * dir.z;
    let lo = Infinity, hi = -Infinity;
    for (const i of free) { const q = u(i); lo = Math.min(lo, q); hi = Math.max(hi, q); }
    const bins = Math.max(8, Math.round((hi - lo) / cell));
    const area = new Float32Array(bins);
    for (const i of free) area[Math.min(bins - 1, Math.floor(((u(i) - lo) / (hi - lo + 1e-6)) * bins))]++;
    const soft = area.map((_, k) => (area[Math.max(0, k - 1)] + area[k] * 2 + area[Math.min(bins - 1, k + 1)]) / 4);
    for (let k = Math.floor(bins * 0.38); k < bins * 0.86; k++) {
      const above = Math.max(...soft.slice(k + 1)), below = Math.max(...soft.slice(0, k));
      const ratio = soft[k] / Math.max(1, Math.min(above, below));
      if (ratio < 0.74 && (!neck || ratio < neck.ratio)) neck = { ratio, cut: lo + ((k + 0.5) / bins) * (hi - lo), dir };
    }
  }
  if (neck) {
    const { cut, dir } = neck;
    const u = (i: number) => wy(i) * dir.y + wz(i) * dir.z;
    const above = free.filter(i => u(i) >= cut);
    stamp++;
    let biggest: number[] = [];
    for (const i of above) {
      if (seen[i] === stamp) continue;
      const comp = flood(i, n => u(n) >= cut);
      if (comp.length > biggest.length) biggest = comp;
    }
    if (biggest.length > cells.length * 0.06 && biggest.length < cells.length * 0.4
      && Math.min(...biggest.map(wy)) > box.min.y + H * 0.26) commit('head', 0, biggest);
  }
  if (!limbs.length) return null;

  // ── 5. Trilinear weight lookup, normalised over occupied cells ─────────────
  return {
    limbs,
    sample(i, p, out) {
      const gx = (p.x - ox) / cell - 0.5, gy = (p.y - oy) / cell - 0.5, gz = (p.z - oz) / cell - 0.5;
      const x0 = Math.floor(gx), y0 = Math.floor(gy), z0 = Math.floor(gz);
      const w = upper[i], l = lower[i];
      let sw = 0, sl = 0, n = 0;
      for (let k = 0; k < 8; k++) {
        const x = x0 + (k & 1), y = y0 + ((k >> 1) & 1), z = z0 + (k >> 2);
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
        const q = at(x, y, z);
        if (!occ[q]) continue;
        const f = (1 - Math.abs(gx - x)) * (1 - Math.abs(gy - y)) * (1 - Math.abs(gz - z));
        sw += w[q] * f; sl += l[q] * f; n += f;
      }
      out[0] = n > 1e-6 ? sw / n : 0;
      out[1] = n > 1e-6 ? sl / n : 0;
    },
  };
}
