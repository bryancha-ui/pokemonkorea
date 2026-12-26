import * as THREE from 'three';

// ── Leaf cards ───────────────────────────────────────────────────────────────
// A crown is a dark core wrapped in small quads, each showing a spray of leaves.
// The spray is drawn once at start-up and shared by every tree and shrub.

// The spray fills all but a margin along the left and bottom edges; the opaque
// corner there (KEY) is what trunks and cores sample.
const SIZE = 512, KEY = 56, INSET = 84;
export type Spray = 'broadleaf' | 'needle';
const sprays: Partial<Record<Spray, THREE.CanvasTexture>> = {};

export function leafSpray(kind: Spray = 'broadleaf'): THREE.CanvasTexture {
  const ready = sprays[kind];
  if (ready) return ready;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d')!;
  let seed = 7331;
  const rnd = () => ((seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647);
  const leaf = (x: number, y: number, a: number, len: number, tone: number) => {
    const w = len * .27, v = Math.round(tone * 255);
    g.save(); g.translate(x, y); g.rotate(a);
    const blade = g.createLinearGradient(0, -w, 0, w);
    blade.addColorStop(0, `rgb(${v},${v},${v})`);
    blade.addColorStop(.49, `rgb(${v * .93 | 0},${v * .93 | 0},${v * .93 | 0})`);
    blade.addColorStop(.51, `rgb(${v * .78 | 0},${v * .78 | 0},${v * .78 | 0})`);
    blade.addColorStop(1, `rgb(${v * .84 | 0},${v * .84 | 0},${v * .84 | 0})`);
    g.fillStyle = blade;
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(len * .22, -w * 1.15, len * .68, -w, len, 0);
    g.bezierCurveTo(len * .68, w, len * .22, w * 1.15, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(255,255,240,${.10 + tone * .22})`; g.lineWidth = 2;
    g.beginPath(); g.moveTo(len * .06, 0); g.lineTo(len * .9, 0); g.stroke();
    g.restore();
  };
  // Back to front: shaded leaves behind, lit ones on top
  const c = (SIZE - INSET) / 2;
  g.save(); g.translate(INSET, 0);
  if (kind === 'needle') {
    // Tufts of long needles fanning off short twigs
    g.lineCap = 'round';
    for (let layer = 0; layer < 5; layer++) for (let i = 0; i < 11; i++) {
      const a = rnd() * 6.283, r = (.62 - layer * .07) * c * Math.sqrt(rnd()), x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
      const aim = a + (rnd() - .5) * 1.8;
      for (let k = 0; k < 17; k++) {
        const w = aim + (k / 16 - .5) * 2.5, len = 46 + rnd() * 34, v = Math.round(255 * Math.min(1, .38 + layer * .13 + rnd() * .16));
        g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 4.6;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(w) * len * .6, y + Math.sin(w) * len * .6, x + Math.cos(w + .08) * len, y + Math.sin(w + .08) * len + 5); g.stroke();
      }
    }
  } else for (let layer = 0; layer < 5; layer++) for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.283, r = (.80 - layer * .10) * c * Math.sqrt(rnd());
    const len = 50 + rnd() * 26;
    // Leaves hang in loose, unrelated directions; only the rim points outwards
    const turn = r > c * .55 ? a + (rnd() - .5) * 1.4 : rnd() * 6.283;
    leaf(c + Math.cos(a) * r - Math.cos(turn) * len * .5, c + Math.sin(a) * r - Math.sin(turn) * len * .5, turn, len, .40 + layer * .125 + rnd() * .10);
  }
  g.restore();
  g.clearRect(0, 0, INSET - 12, SIZE); g.clearRect(0, SIZE - INSET + 12, SIZE, INSET);
  g.fillStyle = '#fff'; g.fillRect(0, SIZE - KEY, KEY, KEY);
  const spray = new THREE.CanvasTexture(cv);
  sprays[kind] = spray;
  spray.generateMipmaps = true;
  spray.minFilter = THREE.LinearMipmapLinearFilter;
  spray.anisotropy = 4;
  spray.userData.pkSharedDetailTexture = true;
  return spray;
}

/** Wrap `lobes` ([x, y, z, radius, flatness = 1]) of `geo` in leaf sprays. `aLeaf` is how
 *  freely a vertex flutters; `aCore` is 0 on leaves, 1 on the shaded volume beneath them
 *  and 2 on the first `bark` vertices, the trunk. `tiered` crowns catch light on every pad. */
export function addLeafCards(
  geo: THREE.BufferGeometry, lobes: number[][], shade: number, mid: number, light: number, count: number, size: number, bark = 0, tiered = false,
): THREE.BufferGeometry {
  const pos = Array.from(geo.attributes.position.array), nor = Array.from(geo.attributes.normal.array), col = Array.from(geo.attributes.color.array);
  const index = Array.from(geo.index!.array), solid = pos.length / 3;
  const uv: number[] = [], sway: number[] = [], core: number[] = [];
  const flat = KEY / 2 / SIZE, from = INSET / SIZE;
  for (let i = 0; i < solid; i++) { uv.push(flat, flat); sway.push(Math.max(0, pos[i * 3 + 1] - .95) * .25); core.push(i < bark ? 2 : 1); }
  let state = 9176;
  const rnd = () => ((state = (Math.imul(state, 48271) >>> 0) % 2147483647) / 2147483647);
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), f = new THREE.Vector3(), c = new THREE.Color();
  const dark = new THREE.Color(shade), base = new THREE.Color(mid), sun = new THREE.Color(light);
  const area = lobes.reduce((s, l) => s + l[3] * l[3], 0);
  const low = Math.min(...lobes.map(l => l[1] - l[3])), high = Math.max(...lobes.map(l => l[1] + l[3]));
  const mean = new THREE.Vector3();
  for (const l of lobes) mean.add(p.set(l[0], l[1], l[2]).multiplyScalar(l[3] * l[3] / area));
  for (const [x, y, z, r, flat3 = 1] of lobes) for (let k = Math.max(3, Math.round(count * r * r / area)), i = 0; i < k; i++) {
    // Even cover over the lobe rather than clumps and holes
    const h = 1 - 2 * (i + .5) / k, t = i * 2.39996 + rnd() * .8, m = Math.sqrt(1 - h * h);
    n.set(m * Math.cos(t), h, m * Math.sin(t));
    const out3 = r * (.82 + rnd() * .2);
    p.set(x + n.x * out3, y + n.y * out3 * flat3, z + n.z * out3);
    if (lobes.some(l => l[3] !== r && Math.hypot(p.x - l[0], (p.y - l[1]) / (l[4] ?? 1), p.z - l[2]) < l[3] * .72)) continue;
    // Shade as one crown, with each lobe still reading as its own mass
    f.copy(p).sub(mean).normalize().lerp(n, .55).normalize();
    if (tiered) f.lerp(b.set(0, 1, 0), .45).normalize();
    a.set(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(1.5).add(n).normalize();   // card facing
    if (tiered) { a.y += .55; a.normalize(); }
    b.set(rnd() - .5, rnd() - .5, rnd() - .5).cross(a).normalize();
    q.crossVectors(a, b);
    const half = r * size * (.80 + rnd() * .4), up = (p.y - low) / (high - low), start = pos.length / 3;
    const lit = THREE.MathUtils.clamp(tiered ? .40 + n.y * .42 + up * .14 + (rnd() - .5) * .26 : .16 + up * .62 + f.y * .20 + (rnd() - .5) * .28, 0, 1);
    c.copy(dark).lerp(base, Math.min(1, lit * 1.75)).lerp(sun, Math.max(0, lit - .56) * 1.35);
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      pos.push(p.x + (b.x * u + q.x * v) * half, p.y + (b.y * u + q.y * v) * half, p.z + (b.z * u + q.z * v) * half);
      nor.push(f.x, f.y * .85 + .15, f.z); col.push(c.r, c.g, c.b);
      uv.push(from + (u * .5 + .5) * (1 - from), from + (v * .5 + .5) * (1 - from)); core.push(0);
      sway.push(Math.max(0, p.y - .5) * .22 + .10 + (u + v) * .05);
    }
    index.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('aLeaf', new THREE.Float32BufferAttribute(sway, 1));
  out.setAttribute('aCore', new THREE.Float32BufferAttribute(core, 1));
  out.setIndex(index);
  geo.dispose();
  return out;
}
