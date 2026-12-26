import * as THREE from 'three';
import { makeBall } from './CaptureBall';
import { makeBushes } from './Props';
import { makeBoulders } from './Stone';

// ── Things worth picking up ──────────────────────────────────────────────────
// A dropped Ball lies where it fell, half in the grass, catching the light now
// and then; it does not hover, spin or wear a halo. A soft column of light and a
// few motes carry far enough to be noticed, and answer when the player is close.

export interface FieldItemModel3D {
  group: THREE.Group;
  setRare(rare: boolean): void;
  /** `near` is 0–1 as the player approaches; `taken` counts seconds since pickup, or -1. */
  update(time: number, near?: number, taken?: number): void;
}

const pictures = new Map<string, THREE.Texture>();
function picture(kind: 'glint' | 'shaft' | 'mote' | 'ring'): THREE.Texture {
  const hit = pictures.get(kind);
  if (hit) return hit;
  const c = document.createElement('canvas'), S = 128;
  c.width = c.height = S;
  const g = c.getContext('2d')!, mid = S / 2;
  const glow = (r: number, a: number) => { const q = g.createRadialGradient(mid, mid, 0, mid, mid, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.35, `rgba(255,255,255,${a * 0.34})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, S, S); };
  if (kind === 'mote') glow(mid, 1);
  else if (kind === 'glint') {
    glow(mid * 0.55, 0.9);
    // Four tapering points, as light flares on lacquer
    for (const [w, h] of [[mid * 0.98, 2.4], [2.4, mid * 0.98], [mid * 0.42, 1.8]]) { g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.moveTo(mid - w, mid); g.quadraticCurveTo(mid, mid - h, mid + w, mid); g.quadraticCurveTo(mid, mid + h, mid - w, mid); g.fill(); if (w < h) { g.beginPath(); g.moveTo(mid, mid - h); g.quadraticCurveTo(mid + w, mid, mid, mid + h); g.quadraticCurveTo(mid - w, mid, mid, mid - h); g.fill(); } }
  } else if (kind === 'shaft') {
    const d = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / (S - 1)) * 2 - 1, v = 1 - y / (S - 1), a = Math.exp(-u * u * 9) * Math.pow(1 - v, 1.7) * Math.min(1, v * 14);
      d.data.set([255, 255, 255, Math.round(255 * a)], (y * S + x) * 4);
    }
    g.putImageData(d, 0, 0);
  } else { g.strokeStyle = '#fff'; for (let i = 0; i < 9; i++) { g.globalAlpha = 0.12 + 0.1 * (1 - Math.abs(i - 5) / 5); g.lineWidth = 9 - i; g.beginPath(); g.arc(mid, mid, mid * 0.84, 0, Math.PI * 2); g.stroke(); } }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  pictures.set(kind, t);
  return t;
}

const light = (kind: 'glint' | 'shaft' | 'mote', color: number): THREE.Sprite => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture(kind), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
  s.userData.noShadow = true;
  return s;
};
const lacquer = (color: number) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12, envMapIntensity: 1.1 });
const metal = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.75, envMapIntensity: 1.3 });

/** An evolution stone breaking the ground, with a glow deep inside it. */
function risingStone(color: number): THREE.Group {
  const g = new THREE.Group(), deep = new THREE.Color(color);
  const mat = new THREE.MeshPhysicalMaterial({ color: deep.clone().lerp(new THREE.Color(0xffffff), 0.25), roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, emissive: deep, emissiveIntensity: 0.42, flatShading: true, envMapIntensity: 1.7, transparent: true, opacity: 0.94 });
  for (const [x, z, h, w, tx, tz] of [[0, 0, 0.56, 0.13, 0.08, -0.1], [0.14, 0.05, 0.34, 0.085, 0.1, -0.42], [-0.13, 0.03, 0.29, 0.08, 0.12, 0.46], [0.03, 0.14, 0.23, 0.07, 0.48, 0.05]]) {
    const geo = new THREE.LatheGeometry([[0, 0], [w * 0.8, 0], [w, h * 0.22], [w * 0.82, h * 0.72], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)), 6);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, -0.04, z); m.rotation.set(tx, x * 9, tz); g.add(m);
  }
  const rubble = makeBoulders(Array.from({ length: 7 }, (_, i) => { const a = i * 0.9, s = 0.11 + (i % 3) * 0.035; return { x: Math.cos(a) * 0.25, y: s * 0.2, z: Math.sin(a) * 0.23, w: s * 1.4, h: s, d: s * 1.2, yaw: a * 2, tint: 0x80786c }; }), 'rock');
  g.userData.crystal = mat; g.userData.rubble = rubble;
  return g;
}

export function buildFieldItem3D(color = 0xff6f6f, rare = false): FieldItemModel3D {
  const group = new THREE.Group();
  group.name = 'field-item-pickup';
  const body = rare ? risingStone(color) : makeBall('pokeball', 0.155).group;
  const rest = rare ? 0 : 0.128;
  // Come to rest on its side, sunk a little into the ground
  if (!rare) body.rotation.set(0.42, 0.5 + (color % 7) * 0.4, -0.3);
  body.position.y = rest;
  group.add(body);
  if (rare) group.add(body.userData.rubble as THREE.Object3D);   // stays behind when the stone is taken

  const warm = rare ? color : 0xffe2a4;
  const shaft = light('shaft', warm); shaft.center.set(0.5, 0); shaft.position.y = 0.02;
  const glint = light('glint', 0xffffff);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: picture('ring'), color: warm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.015; ring.userData.noShadow = true;
  const motes = Array.from({ length: rare ? 14 : 10 }, () => light('mote', warm));
  group.add(shaft, glint, ring, ...motes);

  let ease = 0, last = 0;
  const seed = (color % 97) / 97 * 5;
  return {
    group,
    setRare: () => { /* the shape is chosen when it is built */ },
    update(time, near = 0, taken = -1) {
      const dt = Math.min(0.1, Math.max(0, time - last)); last = time;
      ease += (near - ease) * (1 - Math.exp(-dt * 7));
      const t = time + seed;
      if (taken >= 0) {
        // Up into the hand, with a ring of light left on the ground
        const k = Math.min(1, taken / 0.55), up = 1 - Math.pow(1 - k, 3);
        body.position.y = rest + up * 1.02; body.rotation.y += dt * 9; body.scale.setScalar(Math.max(0.001, k < 0.55 ? 1 + k * 0.35 : 1.19 * (1 - Math.pow((k - 0.55) / 0.45, 2))));
        ring.scale.setScalar(0.3 + up * 1.9); ring.material.opacity = (1 - k) * 0.9;
        shaft.material.opacity = (1 - k) * 0.8; shaft.scale.set(0.9 * (1 - k * 0.7), 2.4 + up, 1);
        glint.position.set(0, body.position.y, 0.1); glint.scale.setScalar(0.3 + Math.sin(k * Math.PI) * 0.6); glint.material.opacity = Math.sin(k * Math.PI);
        motes.forEach((m, i) => { const a = i * 2.4, r = 0.1 + up * (0.35 + (i % 3) * 0.16); m.position.set(Math.cos(a) * r, rest + up * (0.5 + (i % 4) * 0.22) - k * k * 0.3, Math.sin(a) * r); m.scale.setScalar(0.10 * (1 - k * 0.6)); m.material.opacity = 1 - k; });
        return;
      }
      const breath = 0.5 + 0.5 * Math.sin(t * 1.3);
      shaft.material.opacity = (rare ? 0.34 : 0.17) + 0.10 * breath + ease * 0.20; shaft.scale.set(rare ? 0.95 : 0.6, (rare ? 2.6 : 1.7) + ease * 0.4, 1);
      // One clear flash every few seconds, sliding across the dome
      const beat = (t % 3.1) / 0.62, flash = beat < 1 ? Math.sin(beat * Math.PI) : 0;
      glint.position.set(-0.07 + Math.min(1, beat) * 0.12, rest + (rare ? 0.34 : 0.13), 0.12); glint.scale.setScalar(0.16 + flash * (rare ? 0.66 : 0.5)); glint.material.opacity = flash; glint.material.rotation = beat * 0.4;
      ring.scale.setScalar(0.72 + ((t * 0.55) % 1) * 0.75); ring.material.opacity = ease * 0.75 * (1 - ((t * 0.55) % 1));
      if (!rare) body.rotation.z = -0.3 + ease * 0.10 * Math.sin(t * 9) * Math.max(0, Math.sin(t * 1.9));
      else body.userData.crystal.emissiveIntensity = 0.34 + 0.26 * breath + ease * 0.35;
      motes.forEach((m, i) => { const f = (t * (0.16 + (i % 3) * 0.05) + i * 0.37) % 1, a = i * 2.4 + t * 0.25, r = 0.13 + (i % 4) * 0.065; m.position.set(Math.cos(a) * r, 0.06 + f * (rare ? 1.25 : 0.85), Math.sin(a) * r); m.scale.setScalar(0.035 + 0.02 * (i % 2)); m.material.opacity = Math.sin(f * Math.PI) * (0.45 + ease * 0.45) * (i < (rare ? 14 : 6) ? 1 : ease); });
    },
  };
}

// ── Foraging spots ───────────────────────────────────────────────────────────

export interface ForageNode3D { group: THREE.Group; update(time: number, active: boolean): void }

/** Something to gather: a fruiting shrub, a seam of amber jade, or a patch of herbs. */
export function buildForageNode(kind: string): ForageNode3D {
  const group = new THREE.Group(), crop = new THREE.Group();
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, s = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.setScalar(s); crop.add(m); return m; };
  if (kind === 'tumblestone') {
    group.add(makeBoulders([{ x: 0, y: 0.17, z: -0.05, w: 0.86, h: 0.52, d: 0.66, yaw: 0.4, tint: 0x827a70 }, { x: 0.36, y: 0.08, z: 0.22, w: 0.4, h: 0.26, d: 0.34, yaw: 1.4, tint: 0x90877a }, { x: -0.38, y: 0.07, z: 0.16, w: 0.34, h: 0.22, d: 0.30, yaw: 2.6, tint: 0x776f66 }], 'rock'));
    const amber = new THREE.MeshPhysicalMaterial({ color: 0xf0a040, roughness: 0.12, clearcoat: 1, emissive: 0xc86414, emissiveIntensity: 0.32, flatShading: true, envMapIntensity: 1.6 });
    const shard = new THREE.LatheGeometry([[0, 0], [0.055, 0], [0.068, 0.06], [0.052, 0.17], [0, 0.24]].map(([a, b]) => new THREE.Vector2(a, b)), 6);
    for (const [x, y, z, s, rx, rz] of [[0.02, 0.36, 0.12, 1.35, 0.35, -0.1], [0.15, 0.32, 0.12, 0.95, 0.4, -0.55], [-0.13, 0.32, 0.14, 1.0, 0.5, 0.5], [0.06, 0.24, 0.27, 0.8, 1.0, -0.2], [-0.27, 0.20, 0.17, 0.7, 0.7, 0.8], [0.30, 0.16, 0.24, 0.62, 0.7, -0.7]]) put(shard, amber, x, y, z, s).rotation.set(rx, x * 8, rz);
  } else if (kind === 'herb') {
    const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    for (let i = 0; i < 34; i++) {
      const a = i * 2.399, r = 0.05 + Math.sqrt(i / 34) * 0.30, h = 0.22 + ((i * 37) % 10) * 0.020, w = 0.032 + (i % 3) * 0.008, out = 0.10 + r * 0.55, b = pos.length / 3, dx = Math.cos(a), dz = Math.sin(a);
      for (let k = 0; k <= 4; k++) { const t = k / 4, ww = w * Math.sin(Math.PI * (0.16 + t * 0.84)); for (const s of [-1, 1]) { pos.push(dx * (r + out * t * t) - dz * ww * s, h * t * (1 - 0.18 * t), dz * (r + out * t * t) + dx * ww * s); c.set(i % 3 ? 0x4e8f4a : 0x6fae72).multiplyScalar(0.55 + 0.6 * t); col.push(c.r, c.g, c.b); } if (k) { const q = b + (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 })));
    const stem = new THREE.MeshStandardMaterial({ color: 0x5d8f4f, roughness: 0.8 }), petal = new THREE.MeshPhysicalMaterial({ color: 0xf2f4ff, roughness: 0.55, emissive: 0x9fd8d0, emissiveIntensity: 0.12 }), heart = new THREE.MeshStandardMaterial({ color: 0xe8b93c, roughness: 0.6 });
    const petalGeo = new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.3, 0.6);
    for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.08 + (i % 3) * 0.09, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.34 + (i % 4) * 0.045; put(new THREE.CylinderGeometry(0.006, 0.009, h, 5), stem, x, h / 2, z); for (let k = 0; k < 5; k++) { const q = k * Math.PI * 0.4, m = put(petalGeo, petal, x + Math.cos(q) * 0.032, h, z + Math.sin(q) * 0.032); m.rotation.y = -q; } put(new THREE.SphereGeometry(0.014, 8, 6), heart, x, h + 0.006, z); }
  } else {
    const bush = makeBushes([{ x: 0, y: 0.34, z: 0, w: 0.95, h: 0.84, d: 0.92, yaw: 0.7, tint: 0x74a050 }]);
    group.add(bush);
    const skins = [0xd8622a, 0xc23a2c, 0xe0a030].map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25 })), cap = new THREE.MeshStandardMaterial({ color: 0x5b4128, roughness: 0.8 });
    const nut = new THREE.LatheGeometry([[0, -0.075], [0.05, -0.058], [0.07, -0.01], [0.058, 0.04], [0, 0.056]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
    for (let i = 0; i < 11; i++) { const a = i * 2.2 + 0.4, y = 0.20 + (i % 4) * 0.115, r = 0.41 * Math.sqrt(Math.max(0.1, 1 - Math.pow((y - 0.26) / 0.42, 2))); put(nut, skins[i % 3], Math.cos(a) * r, y, Math.sin(a) * r, 1); put(new THREE.SphereGeometry(0.052, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), cap, Math.cos(a) * r, y + 0.03, Math.sin(a) * r); }
  }
  const glint = light('glint', 0xffffff);
  group.add(crop, glint);
  let shown = 1, last = 0;
  return {
    group,
    update(time, active) {
      const dt = Math.min(0.1, Math.max(0, time - last)); last = time;
      shown += ((active ? 1 : 0) - shown) * (1 - Math.exp(-dt * 9));
      crop.visible = shown > 0.02; crop.scale.setScalar(Math.max(0.001, shown));
      const beat = ((time + group.position.x) % 3.7) / 0.6, f = beat < 1 ? Math.sin(beat * Math.PI) * shown : 0;
      glint.position.set(0.1, 0.44, 0.24); glint.scale.setScalar(0.1 + f * 0.42); glint.material.opacity = f;
    },
  };
}
