import * as THREE from 'three';

// ── Balls, and catching with them ────────────────────────────────────────────
// Handmade Balls: a lacquered dome over a turned wooden bowl, an iron seam and a
// brass clasp. They are hinged, so when one strikes it really opens: the creature
// becomes light, the light is drawn in, the lid snaps shut and the Ball drops.

interface BallLook { dome: number; bowl: number; metal: number; inlay: number; light: number }
const LOOKS: Record<string, BallLook> = {
  pokeball: { dome: 0xb5301f, bowl: 0xc08650, metal: 0xd6a640, inlay: 0, light: 0xffc890 },
  greatball: { dome: 0x24539c, bowl: 0xb67e4a, metal: 0xd9ad4c, inlay: 0xc23c2c, light: 0x9cc8ff },
  ultraball: { dome: 0x23262e, bowl: 0xa06a3e, metal: 0xe6b948, inlay: 0xe6b948, light: 0xffdc80 },
  masterball: { dome: 0x64308a, bowl: 0x9a6442, metal: 0xeabf58, inlay: 0xd2506e, light: 0xe4a8ff },
};
const lookOf = (key: string): BallLook => LOOKS[key] ?? LOOKS.pokeball;

let grain: THREE.CanvasTexture | null = null;
function wood(): THREE.CanvasTexture {
  if (grain) return grain;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6dcc8'; g.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 1.5) { const k = 150 + 70 * Math.sin(y * 0.55) + 26 * Math.sin(y * 1.9); g.strokeStyle = `rgba(${k * 0.62},${k * 0.44},${k * 0.26},.42)`; g.beginPath(); for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + 3 * Math.sin(x * 0.0245 * 2 + y * 0.12)); g.stroke(); }
  grain = new THREE.CanvasTexture(c); grain.wrapS = THREE.RepeatWrapping; grain.colorSpace = THREE.SRGBColorSpace;
  return grain;
}

export interface Ball { group: THREE.Group; lid: THREE.Group; heart: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; stud: THREE.MeshPhysicalMaterial }

/** A Ball of radius `r` centred on the origin, clasp facing +Z, hinge behind. */
export function makeBall(key = 'pokeball', r = 0.16): Ball {
  const look = lookOf(key), group = new THREE.Group(), lid = new THREE.Group();
  const lacquer = new THREE.MeshPhysicalMaterial({ color: look.dome, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.15 });
  const brass = new THREE.MeshStandardMaterial({ color: look.metal, roughness: 0.26, metalness: 0.8, envMapIntensity: 1.35 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x38332f, roughness: 0.42, metalness: 0.7 });
  const lining = new THREE.MeshStandardMaterial({ color: 0x1c1613, roughness: 0.85, side: THREE.BackSide });
  const half = (up: boolean, rad: number) => new THREE.SphereGeometry(rad, 40, 18, 0, Math.PI * 2, up ? 0 : Math.PI / 2, Math.PI / 2);
  const add = (to: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };

  lid.position.z = -r * 0.98;           // turn about the hinge
  const z = r * 0.98;
  add(lid, half(true, r), lacquer, 0, 0, z); add(lid, half(true, r * 0.93), lining, 0, 0, z);
  add(lid, new THREE.TorusGeometry(r * 0.975, r * 0.05, 10, 56), brass, 0, r * 0.055, z).rotation.x = Math.PI / 2;
  add(lid, new THREE.CylinderGeometry(r * 0.13, r * 0.19, r * 0.17, 20), brass, 0, r * 1.02, z);
  add(lid, new THREE.CylinderGeometry(r * 0.075, r * 0.075, r * 0.05, 14), iron, 0, r * 1.10, z);
  if (look.inlay) {
    const mat = key === 'ultraball' ? brass : new THREE.MeshPhysicalMaterial({ color: look.inlay, roughness: 0.3, clearcoat: 1 });
    if (key === 'masterball') for (const s of [-1, 1]) { const m = add(lid, new THREE.SphereGeometry(r * 0.24, 20, 12), mat, s * r * 0.56, r * 0.56, z + r * 0.42); m.scale.setScalar(1); m.lookAt(0, 0, z); m.scale.z = 0.42; }
    else for (const s of [-1, 1]) { const m = add(lid, new THREE.TorusGeometry(r * 1.004, r * (key === 'ultraball' ? 0.062 : 0.075), 8, 30, Math.PI * 0.40), mat, 0, 0, z); m.rotation.set(0, s * 0.72, Math.PI * 0.30, 'YXZ'); }
  }
  const bowlMat = new THREE.MeshPhysicalMaterial({ color: look.bowl, map: wood(), roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.3 });
  add(group, half(false, r), bowlMat); add(group, half(false, r * 0.93), lining);
  add(group, new THREE.TorusGeometry(r * 0.98, r * 0.062, 10, 56), iron, 0, -r * 0.03, 0).rotation.x = Math.PI / 2;
  // Clasp and stud stay with the bowl; the hinge knuckle sits behind
  const plate = add(group, new THREE.CylinderGeometry(r * 0.30, r * 0.33, r * 0.12, 32), brass, 0, 0, r * 1.0); plate.rotation.x = Math.PI / 2;
  add(group, new THREE.TorusGeometry(r * 0.22, r * 0.028, 8, 28), iron, 0, 0, r * 1.06);
  const stud = new THREE.MeshPhysicalMaterial({ color: 0xfff3d2, roughness: 0.18, clearcoat: 1, emissive: look.light, emissiveIntensity: 0.1 });
  add(group, new THREE.SphereGeometry(r * 0.17, 22, 14), stud, 0, 0, r * 1.05).scale.z = 0.5;
  add(group, new THREE.CylinderGeometry(r * 0.08, r * 0.08, r * 0.5, 14), brass, 0, 0, -r * 1.02).rotation.z = Math.PI / 2;
  const heart = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 32), new THREE.MeshBasicMaterial({ color: look.light, toneMapped: false }));
  heart.rotation.x = -Math.PI / 2; heart.position.y = -r * 0.10; heart.visible = false;
  group.add(heart, lid);
  return { group, lid, heart, stud };
}

let glowMap: THREE.Texture | null = null, ringMap: THREE.Texture | null = null, starMap: THREE.Texture | null = null;
function soft(draw: (g: CanvasRenderingContext2D, m: number) => void): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  draw(c.getContext('2d')!, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glow = () => glowMap ??= soft((g, m) => { const q = g.createRadialGradient(m, m, 0, m, m, m); q.addColorStop(0, '#fff'); q.addColorStop(0.22, 'rgba(255,255,255,.62)'); q.addColorStop(0.55, 'rgba(255,255,255,.14)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
const ring = () => ringMap ??= soft((g, m) => { for (let i = 0; i < 12; i++) { g.strokeStyle = `rgba(255,255,255,${0.05 + 0.13 * (1 - Math.abs(i - 7) / 7)})`; g.lineWidth = Math.max(1, 8 - i * 0.6); g.beginPath(); g.arc(m, m, m * 0.82, 0, Math.PI * 2); g.stroke(); } });
const star = () => starMap ??= soft((g, m) => { g.fillStyle = '#fff'; for (const [w, h] of [[m * 0.96, 5], [5, m * 0.96]]) { g.beginPath(); g.moveTo(m - w, m); g.quadraticCurveTo(m, m, m, m - h); g.quadraticCurveTo(m, m, m + w, m); g.quadraticCurveTo(m, m, m, m + h); g.quadraticCurveTo(m, m, m - w, m); g.fill(); } const q = g.createRadialGradient(m, m, 0, m, m, m * 0.4); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });

export type CaptureStage = 'flight' | 'strike' | 'absorb' | 'drop' | 'rest' | 'shake' | 'caught' | 'break' | 'bounce' | 'release';
/** Where a catch has got to; `k` runs 0–1 through each stage. */
export interface CaptureState { stage: CaptureStage; k: number; ballKey: string; side?: number }
/** World places the catch happens between. `tall` is the creature's height. */
export interface CapturePlace { from: THREE.Vector3; feet: THREE.Vector3; tall: number; /** Height of whatever it comes to rest on. */ lift?: number }

const N = 72, TRAIL = 16, GRAVITY = 5.2;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

export class CaptureFx {
  readonly root = new THREE.Group();
  private ball: Ball | null = null;
  private key = '';
  private readonly sparks: THREE.InstancedMesh;
  private readonly halo = this.sprite(glow());
  private readonly shell = this.sprite(glow());
  private readonly flare = this.sprite(star());
  private readonly shock = this.sprite(ring());
  private readonly ripple: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly path: THREE.Vector3[] = [];
  private readonly at = new THREE.Vector3();
  private readonly hover = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly c = new THREE.Color();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();

  constructor(private readonly r: number) {
    this.sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.additive(glow()), N + TRAIL);
    this.sparks.frustumCulled = false;
    this.ripple = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.additive(ring()));
    this.ripple.rotation.x = -Math.PI / 2;
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glow(), color: 0x05070c, transparent: true, depthWrite: false, opacity: 0.5 }));
    this.shade.rotation.x = -Math.PI / 2;
    this.root.add(this.shade, this.sparks, this.ripple);
    this.root.traverse(o => { o.userData.noShadow = true; });
    this.root.name = 'capture';
    this.root.visible = false;
  }

  private additive(map: THREE.Texture): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  }
  private sprite(map: THREE.Texture): THREE.Sprite {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
    s.userData.noShadow = true;
    this.root.add(s);
    return s;
  }
  private light(s: THREE.Sprite, at: THREE.Vector3, size: number, opacity: number, color?: number): void {
    s.visible = opacity > 0.004; s.position.copy(at); s.scale.setScalar(size); s.material.opacity = opacity;
    if (color !== undefined) s.material.color.set(color);
  }
  private spark(i: number, p: THREE.Vector3, size: number, bright: number, color: THREE.Color): void {
    // Additive light fades by dimming, so one draw can hold every spark
    this.m.compose(p, this.q, this.s.setScalar(bright > 0.003 ? size : 0));
    this.sparks.setMatrixAt(i, this.m);
    this.sparks.setColorAt(i, this.c.copy(color).multiplyScalar(bright));
  }

  hide(): void { this.root.visible = false; this.path.length = 0; }

  /** Where the creature is being drawn to, and the light it turns into. */
  get mouth(): THREE.Vector3 { return this.hover; }
  static light(key: string): number { return lookOf(key).light; }

  /** How much of the creature is still itself: 1 whole, 0 gone into the Ball. */
  static remains(st: CaptureState): number {
    if (st.stage === 'bounce' || st.stage === 'release') return 1;
    if (st.stage === 'flight' || st.stage === 'strike') return 1;
    if (st.stage === 'absorb') return 1 - smooth((st.k - 0.10) / 0.62);
    if (st.stage === 'break') return smooth((st.k - 0.08) / 0.4);
    return 0;
  }

  update(st: CaptureState, place: CapturePlace, camera: THREE.Camera, time: number): void {
    const { from, feet, tall } = place, r = this.r, k = st.k, look = lookOf(st.ballKey);
    if (!this.ball || this.key !== st.ballKey) {
      if (this.ball) this.root.remove(this.ball.group);
      this.ball = makeBall(st.ballKey, r); this.key = st.ballKey;
      this.root.add(this.ball.group);
    }
    const { group, lid, heart, stud } = this.ball, light = new THREE.Color(look.light), white = new THREE.Color(0xfff6e2);
    this.root.visible = true;
    this.q.copy(camera.quaternion);
    for (const s of [this.halo, this.shell, this.flare, this.shock]) s.visible = false;
    // Rings around a body stay whole; a ring around the Ball rises out of the ground
    this.shock.material.depthTest = st.stage === 'caught';
    this.ripple.visible = false;

    const chest = this.tmp.copy(feet).setY(feet.y + tall * 0.55).clone();
    const back = from.clone().sub(feet).setY(0).normalize();
    this.hover.copy(chest).addScaledVector(back, 0.35 + tall * 0.42).setY(feet.y + tall * 0.62 + r * 3);
    const rest = feet.clone().addScaledVector(back, 0.25 + tall * 0.12).setY(feet.y + r + (place.lift ?? 0));

    let open = 0, tilt = 0, spin = 0, glowing = 0.1, squash = 0;
    let used = 0;
    if (st.stage === 'flight') {
      const reach = from.distanceTo(chest);
      this.at.lerpVectors(from, chest, k); this.at.y += Math.sin(k * Math.PI) * (0.35 + reach * 0.13);
      spin = k * Math.PI * 7;
    } else if (st.stage === 'strike') {
      // Off the body, up and back, slowing as it turns to face what it caught
      const e = 1 - Math.pow(1 - k, 2.4);
      this.at.lerpVectors(chest, this.hover, e); this.at.y += Math.sin(k * Math.PI) * 0.22;
      spin = (1 - e) * Math.PI * 2;
      this.light(this.shock, chest, 0.3 + e * (0.9 + tall * 0.7), (1 - k) * 0.95, look.light);
      this.light(this.flare, chest, (0.5 + tall * 0.5) * (1 - k * 0.5), 1 - k, 0xffffff);
    } else if (st.stage === 'absorb') {
      this.at.copy(this.hover); this.at.y += Math.sin(time * 9) * 0.012;
      open = k < 0.86 ? smooth(k / 0.10) : 1 - smooth((k - 0.86) / 0.07);
      glowing = 1;
      const pull = smooth((k - 0.08) / 0.74), mid = chest.clone().lerp(this.hover, pull * pull);
      this.light(this.shell, mid, (0.7 + tall * 1.35) * (1 - pull * 0.86), Math.min(1, k * 9) * (1 - smooth((k - 0.7) / 0.16)) * 0.95, look.light);
      this.light(this.halo, this.at, r * (5 + 3 * Math.sin(k * 40) * 0.12 + pull * 4), open * 0.95, look.light);
      // The light winds in along a tightening spiral
      const axis = this.hover.clone().sub(chest), side = new THREE.Vector3(axis.z, 0, -axis.x).normalize(), up = new THREE.Vector3().crossVectors(axis, side).normalize();
      for (; used < N; used++) {
        const h = hash(used), start = h * 0.52, t = (k - 0.05 - start * 0.72) / 0.42;
        if (t <= 0 || t >= 1) { this.spark(used, this.at, 0, 0, light); continue; }
        const e = t * t * (1.6 - 0.6 * t), a = used * 2.399 + t * 7.5, wide = (0.16 + hash(used + 9) * 0.42) * tall * Math.pow(1 - e, 1.25);
        const p = chest.clone().addScaledVector(axis, e).addScaledVector(side, Math.cos(a) * wide).addScaledVector(up, Math.sin(a) * wide * 0.9).add(new THREE.Vector3(0, (hash(used + 31) - 0.5) * tall * 0.7 * (1 - e), 0));
        this.spark(used, p, r * (0.9 + hash(used + 5) * 1.1) * (1 - e * 0.45), Math.sin(t * Math.PI) * 1.25, used % 3 ? light : white);
      }
    } else if (st.stage === 'bounce') {
      // Knocked away: a short hop back toward the thrower, then it is spent
      const land = rest.clone().addScaledVector(back, 0.5 + tall * 0.25);
      this.at.lerpVectors(chest, land, k); this.at.y += Math.sin(k * Math.PI) * 0.45 + (k > 0.7 ? Math.sin((k - 0.7) / 0.3 * Math.PI) * 0.08 : 0);
      spin = -k * 11; glowing = 0;
      this.light(this.flare, chest, 0.35 + tall * 0.3, (1 - k * 3) * 0.9, 0xfff0d0);
      this.light(this.shock, chest, 0.2 + k * (1 + tall), Math.max(0, 1 - k * 2.2) * 0.6, 0xffb080);
    } else if (st.stage === 'release') {
      // Opens in the air, pours its light to the ground and flies home
      open = k < 0.45 ? smooth(k / 0.10) : 1 - smooth((k - 0.45) / 0.12); glowing = 1;
      this.at.copy(chest).setY(feet.y + tall * 0.7 + r * 2);
      const mouth = this.at.clone(), home = smooth((k - 0.5) / 0.5);
      this.at.lerp(from, home); this.at.y += Math.sin(home * Math.PI) * 0.5;
      this.light(this.halo, mouth, r * 8, Math.max(0, 1 - k * 2) * open, look.light);
      this.light(this.shell, chest, (0.6 + tall * 1.5) * (0.4 + smooth(k * 3) * 0.6), Math.sin(Math.min(1, k * 1.5) * Math.PI) * 0.9, look.light);
      const e = 1 - Math.pow(1 - k, 2.4);
      this.ripple.visible = true; this.ripple.position.copy(feet).setY(feet.y + 0.02); this.ripple.scale.setScalar(0.3 + e * (1.4 + tall * 1.3)); this.ripple.material.opacity = (1 - k) * 0.7; this.ripple.material.color.set(look.light);
      for (; used < N; used++) {
        const h = hash(used), t = (k - h * 0.22) / 0.62, a = used * 2.399;
        if (t <= 0 || t >= 1) { this.spark(used, mouth, 0, 0, light); continue; }
        const fall = Math.min(1, t * 2.2), out = Math.max(0, t - 0.42), wide = tall * (0.12 + h * 0.25) * fall + out * (0.6 + tall * 0.9);
        const p = mouth.clone().lerp(feet, fall * fall).add(new THREE.Vector3(Math.cos(a + t * 5) * wide, out * (0.4 + h * 1.4) * (0.4 + tall * 0.6), Math.sin(a + t * 5) * wide));
        this.spark(used, p, r * (0.6 + hash(used + 5)), Math.sin(t * Math.PI) * 1.2, used % 3 ? light : white);
      }
    } else if (st.stage === 'drop') {
      // Falls, lands heavily, bounces once
      const land = 0.52, e = Math.min(1, k / land), hop = k > land ? Math.sin(((k - land) / (1 - land)) * Math.PI) : 0;
      this.at.lerpVectors(this.hover, rest, k < land ? e * 0.9 : 0.9 + 0.1 * smooth((k - land) / (1 - land)));
      this.at.y = k < land ? THREE.MathUtils.lerp(this.hover.y, rest.y, e * e) : rest.y + hop * r * 1.5;
      squash = k > land && k < land + 0.14 ? 0.16 * (1 - (k - land) / 0.14) : 0;
      if (k > land) { const w = (k - land) / (1 - land); this.ripple.visible = true; this.ripple.position.copy(rest).setY(feet.y + 0.02); this.ripple.scale.setScalar(r * (3 + w * 9)); this.ripple.material.opacity = (1 - w) * 0.5; this.ripple.material.color.set(0xfff0d0); }
    } else {
      this.at.copy(rest);
      if (st.stage === 'shake') {
        // It leans, rights itself, and rolls a little the way it leaned
        const w = Math.sin(k * Math.PI * 2) * Math.pow(1 - k, 0.45) * (st.side ?? 1);
        tilt = w * 0.62; this.at.x += w * r * 0.55;
        glowing = 0.25 + 1.1 * Math.max(0, Math.sin(k * Math.PI)) ** 2;
        this.light(this.halo, this.tmp.copy(this.at).addScaledVector(back, r), r * 3.2, 0.42 * Math.sin(k * Math.PI), 0xff9068);
      } else if (st.stage === 'caught') {
        // The clasp locks: one bright click, and sparks the colour of brass
        squash = k < 0.1 ? 0.10 * (1 - k / 0.1) : 0;
        glowing = 2.2 * (1 - smooth(k / 0.7)) + 0.1;
        const e = 1 - Math.pow(1 - k, 3);
        this.light(this.flare, this.tmp.copy(this.at).addScaledVector(back, r).clone(), r * (4 + 13 * Math.min(1, k * 7)) * (1 - k * 0.6), (1 - k) ** 1.6, 0xfff2cc);
        this.light(this.shock, this.at, r * (2 + e * 17), (1 - k) ** 1.4 * 0.75, 0xffd884);
        this.light(this.halo, this.at, r * (7 + e * 5), (1 - k) * 0.7, look.light);
        this.ripple.visible = true; this.ripple.position.copy(rest).setY(feet.y + 0.02); this.ripple.scale.setScalar(r * (2 + e * 24)); this.ripple.material.opacity = (1 - k) * 0.7; this.ripple.material.color.set(0xffd884);
        const gold = new THREE.Color(0xffd070), t = k * 1.25;
        for (; used < N; used++) {
          const a = used * 2.399, v = 0.7 + hash(used) * 1.5, rise = 1.6 + hash(used + 3) * 2.3, late = hash(used + 7) * 0.12, tt = Math.max(0, t - late);
          const p = this.at.clone().add(new THREE.Vector3(Math.cos(a) * v * tt * 0.62, rise * tt - GRAVITY * 0.5 * tt * tt, Math.sin(a) * v * tt * 0.62));
          if (p.y < feet.y + 0.02) p.y = feet.y + 0.02;
          this.spark(used, p, r * (0.42 + hash(used + 11) * 0.75), Math.max(0, 1 - tt * 0.95) * (0.65 + 0.6 * Math.sin(time * 26 + used)) * 1.5, used % 4 ? gold : white);
        }
      } else if (st.stage === 'break') {
        // Thrown open from inside
        open = smooth(k / 0.06) * 1.35; glowing = 2 * (1 - k);
        const e = 1 - Math.pow(1 - k, 2.6);
        group.visible = k < 0.62;
        this.at.y += Math.sin(Math.min(1, k * 1.8) * Math.PI) * tall * 0.22; spin = -k * 5;
        this.light(this.shell, chest, (0.6 + tall * 1.8) * (0.5 + e * 0.6), (1 - k) ** 1.4, look.light);
        this.light(this.flare, this.at, (0.8 + tall) * (1 - k * 0.4), (1 - k) ** 2.4, 0xffffff);
        this.light(this.shock, chest, 0.4 + e * (1.3 + tall * 1.4), (1 - k) * 0.85, 0xff9a6a);
        for (; used < N; used++) {
          const y = 1 - (2 * (used + 0.5)) / N, ring2 = Math.sqrt(1 - y * y), a = used * 2.399, v = (0.5 + hash(used)) * (0.55 + tall * 0.8) * e;
          const p = rest.clone().lerp(chest, Math.min(1, k * 3)).add(new THREE.Vector3(Math.cos(a) * ring2 * v, Math.abs(y) * v * 1.1 - k * k * 0.5, Math.sin(a) * ring2 * v));
          this.spark(used, p, r * (0.6 + hash(used + 2)), (1 - k) ** 1.3 * 1.4, used % 3 ? light : white);
        }
      }
    }
    if (st.stage !== 'break') group.visible = true;
    for (; used < N; used++) this.spark(used, this.at, 0, 0, light);

    // Comet tail while it flies
    if (st.stage === 'flight') { this.path.unshift(this.at.clone()); if (this.path.length > TRAIL) this.path.length = TRAIL; } else if (this.path.length) this.path.pop();
    for (let i = 0; i < TRAIL; i++) { const p = this.path[i], f = 1 - i / TRAIL; this.spark(N + i, p ?? this.at, r * (1 + 1.5 * f), p ? f * f * 0.75 : 0, i < 4 ? white : light); }
    this.sparks.instanceMatrix.needsUpdate = true;
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;

    group.position.copy(this.at);
    group.rotation.set(spin, Math.atan2(back.x, back.z) + (st.stage === 'absorb' || st.stage === 'break' ? Math.PI : 0), tilt, 'YXZ');
    const spent = st.stage === 'bounce' ? 1 - smooth((k - 0.72) / 0.28) : st.stage === 'release' ? 1 - smooth((k - 0.74) / 0.26) : 1;
    group.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6).multiplyScalar(Math.max(0.001, spent));
    lid.rotation.x = -open * 1.45;
    heart.visible = open > 0.03; heart.material.color.set(look.light).multiplyScalar(0.8 + open * 0.8);
    stud.emissiveIntensity = glowing;
    const above = Math.max(0, this.at.y - feet.y - r);
    this.shade.position.set(this.at.x, feet.y + 0.014, this.at.z); this.shade.scale.setScalar(r * (3.4 + above)); this.shade.material.opacity = group.visible ? 0.55 * spent / (1 + above * 1.6) : 0;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | undefined; mat?.dispose?.(); });
  }
}

/** Turns a creature into plain light and back. Its own materials wait their turn. */
export class LightForm {
  private readonly kept = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private readonly glow = new THREE.MeshBasicMaterial({ toneMapped: false });
  set(root: THREE.Object3D, on: boolean, color = 0xffffff): void {
    if (!on) { for (const [m, mat] of this.kept) m.material = mat; this.kept.clear(); return; }
    this.glow.color.set(color).lerp(new THREE.Color(0xffffff), 0.45).multiplyScalar(1.15);
    if (this.kept.size) return;
    root.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (Array.isArray(m.material) ? m.material[0] : m.material)?.depthWrite === false) return;
      this.kept.set(m, m.material); m.material = this.glow;
    });
  }
  /** When in a catch the body reads as light rather than flesh. */
  static during(st: CaptureState): boolean {
    return (st.stage === 'absorb' && st.k > 0.07) || (st.stage === 'break' && st.k < 0.42) || (st.stage === 'release' && st.k < 0.5);
  }
  dispose(): void { this.set(new THREE.Group(), false); this.glow.dispose(); }
}
