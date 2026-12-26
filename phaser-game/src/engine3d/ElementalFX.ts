import * as THREE from 'three';
import { BattleParticles, Sprite, type Emit } from './BattleParticles';

// ── What each element is made of ─────────────────────────────────────────────
// A move is staged in three beats: matter gathers at the attacker, crosses the
// field, and breaks on the target, leaving something behind (smoke, steam, a
// scorched or soaked patch). Move code only says which element, where and how hard.

export type Layer = Omit<Emit, 'at' | 'vel'>;

interface Element {
  light: number;
  /** Continuous material of the stream, per emission step. */
  stream: Layer[];
  /** One-shot break-up on contact. */
  impact: Layer[];
  /** Lingers after the hit. */
  after?: Layer[];
  mark?: { color: number; alpha: number };
  /** How wide the stream opens by the time it lands. */
  cone?: number;
  /** Arc height of the path. */
  arc?: number;
}

const { Glow, Puff, Streak, Drop, Leaf, Shard, Star } = {
  Glow: Sprite.Glow, Puff: Sprite.Puff, Streak: Sprite.Streak, Drop: Sprite.Drop, Leaf: Sprite.Leaf, Shard: Sprite.Shard, Star: Sprite.Star,
};

const dust = (n: number, colors: number[]): Layer => (
  { n: n * 0.75, spread: 0.45, burst: 3, lift: 0.25, life: 0.7, size: 0.5, grow: 2, colors, sprite: Puff, light: 0, alpha: 0.36, drag: 3.2 });
const sparks = (n: number, colors: number[], burst = 6): Layer => (
  { n, spread: 0.15, burst, lift: 1.4, life: 0.5, size: 0.10, colors, sprite: Streak, light: 1, power: 2.4, gravity: 7, drag: 1.6 });
const flash = (color: number, size = 2.2): Layer => (
  { n: 1, spread: 0.05, life: 0.18, size: size * 0.85, grow: 1.5, colors: [color], sprite: Glow, light: 1, power: 0.9 });

const veil = (body: number[], glow: number[], dark: number, light: number): Element => ({
  light,
  stream: [
    { n: 2, spread: 0.16, burst: 0.5, life: 0.42, size: 0.46, grow: 1.6, colors: body, fade: dark, sprite: Puff, light: 0.25, alpha: 0.62, swirl: 1.2 },
    { n: 2, spread: 0.25, burst: 0.9, life: 0.4, size: 0.24, grow: 0.3, colors: glow, sprite: Glow, light: 1, power: 1.8, swirl: 1.4 },
  ],
  impact: [
    { ...flash(glow[0], 2), n: 1, power: 0.9 },
    { n: 17, spread: 0.4, burst: 3.6, lift: 0.5, life: 0.65, size: 0.6, grow: 1.7, colors: body, fade: dark, sprite: Puff, light: 0.2, alpha: 0.6, drag: 3, swirl: 1.6 },
    { n: 16, spread: 0.3, burst: 2.6, lift: 0.8, life: 0.8, size: 0.24, grow: 0.2, colors: glow, sprite: Glow, power: 1.1, drag: 2, swirl: 2.4 },
    sparks(20, glow, 5),
  ],
  after: [{ n: 12, spread: 0.7, lift: 1.1, life: 1.1, size: 0.55, grow: 1.6, colors: [dark, body[0]], sprite: Puff, light: 0, alpha: 0.45, drag: 1.2, swirl: 0.8, delay: 0.3 }],
  mark: { color: dark, alpha: 0.4 },
});

const SLIME = { colors: [0x9a3cc0, 0xc76be6, 0x5e1f7c], sprite: Drop, light: 0.08, gravity: 9 };
const sludge = (el: Element): Element => ({
  ...el,
  stream: [...el.stream, { ...SLIME, n: 2.4, spread: 0.16, burst: 0.9, life: 0.4, size: 0.15 }],
  impact: [...el.impact, { ...SLIME, n: 34, spread: 0.3, burst: 3.6, lift: 2.8, life: 0.8, size: 0.13 }],
});

const ELEMENTS: Record<string, Element> = {
  fire: {
    light: 0xff7a2a, cone: 0.42,
    stream: [
      { n: 2.6, spread: 0.12, burst: 0.7, lift: 0.5, life: 0.36, size: 0.46, grow: 1.7, colors: [0xff9a26, 0xff6a14, 0xf04a0c], fade: 0x8a1404, sprite: Puff, light: 0.4, power: 1.25, alpha: 0.7, drag: 1.5 },
      { n: 0.8, spread: 0.06, burst: 0.3, life: 0.16, size: 0.32, colors: [0xffd070], sprite: Glow, light: 1, power: 0.9 },
      { n: 1, spread: 0.2, burst: 1.6, lift: 1.4, life: 0.7, size: 0.07, colors: [0xffb347, 0xff7a2a], sprite: Streak, power: 2.6, gravity: -0.8, swirl: 1.2 },
    ],
    impact: [
      { ...flash(0xff8a2a, 2.4), n: 1, power: 0.9 },
      { n: 20, spread: 0.45, burst: 3.4, lift: 1.7, life: 0.55, size: 0.6, grow: 1.7, colors: [0xffa02c, 0xff6c16, 0xe8420a], fade: 0x6a1004, sprite: Puff, light: 0.38, power: 1.25, alpha: 0.75, drag: 3.2 },
      { ...sparks(34, [0xffd27a, 0xff8a2a], 5.5), life: 0.9, gravity: 2.5, swirl: 1.2 },
    ],
    after: [
      { n: 16, spread: 0.6, lift: 1.7, life: 1.4, size: 0.7, grow: 2.2, colors: [0x3a3230, 0x54484a], sprite: Puff, light: 0, alpha: 0.5, drag: 1, swirl: 0.5, delay: 0.35 },
      { n: 10, spread: 0.7, lift: 0.9, life: 0.7, size: 0.38, grow: 0.5, colors: [0xff9a30, 0xff6a16], fade: 0xa01c06, sprite: Puff, light: 0.5, power: 1.2, delay: 0.5 },
    ],
    mark: { color: 0x1c1210, alpha: 0.72 },
  },
  water: {
    light: 0x58b8ff, cone: 0.24, arc: 0.12,
    stream: [
      { n: 6, spread: 0.15, burst: 0.7, life: 0.36, size: 0.32, grow: 1.4, colors: [0x2f8fd6, 0x56b8ee, 0x9fe0fb], sprite: Drop, light: 0.08, power: 1.1, alpha: 0.92 },
      { n: 2, spread: 0.16, burst: 0.8, life: 0.36, size: 0.34, grow: 1.7, colors: [0xd8f4ff, 0xa8dcf6], sprite: Puff, light: 0.2, alpha: 0.42 },
    ],
    impact: [
      { n: 54, spread: 0.3, burst: 3.7, lift: 3.4, life: 0.8, size: 0.105, colors: [0x4fb0ea, 0x8fd6f8, 0xdaf5ff], sprite: Drop, light: 0.1, power: 1.15, gravity: 9.5, drag: 0.7 },
      { n: 11, spread: 0.4, burst: 3, lift: 1.2, life: 0.5, size: 0.55, grow: 1.7, colors: [0xe6f8ff, 0xb9e4f7], sprite: Puff, light: 0.15, alpha: 0.38, drag: 3 },
    ],
    after: [{ n: 14, spread: 0.8, lift: 0.5, life: 1.1, size: 0.6, grow: 2, colors: [0xdcf2fb], sprite: Puff, light: 0.1, alpha: 0.26, delay: 0.3 }],
    mark: { color: 0x163244, alpha: 0.42 },
  },
  electric: {
    light: 0xffe65a,
    stream: [
      { n: 3, spread: 0.3, burst: 3.6, life: 0.2, size: 0.09, colors: [0xffe85c, 0xffffff], sprite: Streak, power: 2.8 },
      { n: 0.6, spread: 0.1, life: 0.12, size: 0.5, colors: [0xffcf2a], sprite: Glow, power: 0.8, alpha: 0.6 },
    ],
    impact: [{ ...flash(0xffd84a, 2.3), n: 1, power: 1 }, sparks(54, [0xffe85c, 0xffffff, 0xffc928], 8.5),
      { n: 9, spread: 0.7, life: 0.3, size: 0.42, grow: 0.3, colors: [0xfff7b8], sprite: Star, power: 1.6, delay: 0.2 }],
    after: [{ ...sparks(16, [0xffe85c], 2.6), spread: 0.8, delay: 0.7 },
      { n: 7, spread: 0.5, lift: 1.2, life: 1.0, size: 0.5, grow: 2, colors: [0x5a5650], sprite: Puff, light: 0, alpha: 0.35, delay: 0.3 }],
    mark: { color: 0x241f14, alpha: 0.45 },
  },
  grass: {
    light: 0x8fe05a, cone: 0.55, arc: 0.4,
    stream: [
      { n: 4, spread: 0.3, burst: 1.5, life: 0.6, size: 0.27, colors: [0x4f9e3a, 0x7cc24a, 0x2f7d3a, 0xa8d45a], sprite: Leaf, light: 0, power: 1.15, swirl: 2.6 },
      { n: 1, spread: 0.2, burst: 0.5, life: 0.35, size: 0.45, colors: [0xb6f07a], sprite: Glow, power: 0.9, alpha: 0.6 },
    ],
    impact: [flash(0xc8f590, 2.2),
      { n: 44, spread: 0.4, burst: 4.4, lift: 1.8, life: 1.1, size: 0.28, colors: [0x4f9e3a, 0x7cc24a, 0x2f7d3a, 0xa8d45a], sprite: Leaf, light: 0, power: 1.15, gravity: 2.4, drag: 2.2, swirl: 1.8 },
      { n: 12, spread: 0.4, burst: 2.2, life: 0.5, size: 0.5, grow: 1.6, colors: [0x9fdc6a], sprite: Puff, light: 0.5, alpha: 0.5, drag: 3 }],
    after: [{ n: 12, spread: 1.0, lift: 1.4, life: 1.5, size: 0.2, colors: [0x7cc24a, 0xa8d45a], sprite: Leaf, light: 0, gravity: 1.3, swirl: 1.6, delay: 0.3 }],
  },
  ice: {
    light: 0x9fe8ff, cone: 0.35,
    stream: [
      { n: 1.6, spread: 0.16, burst: 0.7, life: 0.36, size: 0.36, grow: 1.7, colors: [0xbfeaff, 0x86cdf2], sprite: Puff, light: 0.15, alpha: 0.34 },
      { n: 3, spread: 0.2, burst: 1.1, life: 0.42, size: 0.13, colors: [0xd4f6ff, 0x6cc8f2], sprite: Shard, light: 0.2, power: 1.1 },
      { n: 1, spread: 0.2, burst: 0.4, life: 0.4, size: 0.2, grow: 0.3, colors: [0xffffff], sprite: Star, power: 1.2 },
    ],
    impact: [{ ...flash(0x9fdcff, 1.9), n: 1, power: 0.9 },
      { n: 46, spread: 0.3, burst: 5, lift: 1.6, life: 0.85, size: 0.15, colors: [0xe8fbff, 0x9adcf8, 0x5cbcec], sprite: Shard, light: 0.15, power: 1.1, gravity: 7, drag: 1.2 },
      { n: 10, spread: 0.5, burst: 2.6, lift: -0.2, life: 0.7, size: 0.55, grow: 1.9, colors: [0xd8f2ff, 0xa6daf4], sprite: Puff, light: 0.1, alpha: 0.32, drag: 3 }],
    after: [{ n: 16, spread: 0.9, lift: 0.4, life: 1.3, size: 0.22, colors: [0xffffff], sprite: Star, power: 1.5, delay: 0.6 }],
    mark: { color: 0xe6f7ff, alpha: 0.6 },
  },
  ground: {
    light: 0xd8a45c, cone: 0.4,
    stream: [{ ...dust(1.2, [0xb08a5c, 0x8f6c46]), size: 0.36, life: 0.4 },
      { n: 3, spread: 0.2, burst: 1, life: 0.4, size: 0.13, colors: [0x7a5a3c, 0x97744e, 0x5e4530], sprite: Shard, light: 0, gravity: 3 }],
    impact: [{ ...dust(20, [0xb08a5c, 0x94714c, 0xc7a574]), burst: 3.4, lift: 0.2, life: 0.75, size: 0.6, alpha: 0.42 },
      { n: 34, spread: 0.6, burst: 2.8, lift: 4.2, life: 0.95, size: 0.13, colors: [0x7a5a3c, 0x5e4530, 0x97744e], sprite: Shard, light: 0, gravity: 11, drag: 0.4 }],
    after: [{ ...dust(8, [0xa88762]), burst: 1.4, lift: 0.1, life: 1.2, alpha: 0.24, delay: 0.3 }],
    mark: { color: 0x3a2a1c, alpha: 0.55 },
  },
  rock: {
    light: 0xc8b48c,
    stream: [{ n: 3, spread: 0.2, burst: 0.6, life: 0.4, size: 0.24, colors: [0x7f7568, 0x9a8d7a], sprite: Shard, light: 0 }],
    impact: [dust(24, [0x9a8f80, 0x7d7468]),
      { n: 32, spread: 0.3, burst: 4.2, lift: 2.8, life: 0.9, size: 0.25, colors: [0x8a7f70, 0x665d52, 0xa99c88], sprite: Shard, light: 0, gravity: 11, drag: 0.5 }, sparks(12, [0xffd9a0], 5)],
    mark: { color: 0x2c2620, alpha: 0.45 },
  },
  ghost: veil([0x5b3a94, 0x3c2470], [0xb892ff, 0x8f6cf2], 0x160c2c, 0x8a5cff),
  dark: veil([0x33263f, 0x1f1828], [0xc05a86, 0x8a4a9c], 0x0b080f, 0x7a3a70),
  poison: sludge(veil([0x8a3fa8, 0x6a2c86], [0xd884f2, 0xa8e05a], 0x2a1036, 0xb45ae0)),
  psychic: {
    light: 0xff78d8,
    stream: [
      { n: 2.4, spread: 0.3, burst: 0.4, life: 0.5, size: 0.3, grow: 0.2, colors: [0xf050c8, 0x8a4cff], sprite: Glow, power: 1.15, swirl: 2.6 },
      { n: 1.6, spread: 0.24, burst: 0.4, life: 0.42, size: 0.34, grow: 1.6, colors: [0xb83cc8, 0x6a38d8], fade: 0x2c1470, sprite: Puff, light: 0.3, alpha: 0.5, swirl: 1.8 },
      { n: 0.4, spread: 0.35, life: 0.4, size: 0.22, colors: [0xffd0f6], sprite: Star, power: 1.2, swirl: 1.6 },
    ],
    impact: [{ ...flash(0xe85ad0, 2.1), n: 1, power: 0.9 },
      { n: 30, spread: 0.3, burst: 3.4, life: 0.75, size: 0.32, grow: 0.2, colors: [0xf050c8, 0x8a4cff, 0x4c7cff], sprite: Glow, power: 1.2, drag: 2.4, swirl: 2.6 },
      { n: 14, spread: 0.4, burst: 3, life: 0.6, size: 0.5, grow: 1.7, colors: [0xc040d0, 0x6a38d8], fade: 0x2c1470, sprite: Puff, light: 0.3, alpha: 0.5, drag: 3, swirl: 2 },
      { n: 8, spread: 0.8, life: 0.5, size: 0.36, grow: 0.3, colors: [0xffd6f8], sprite: Star, power: 1.4, delay: 0.25 }],
  },
  fairy: {
    light: 0xffa6d8, arc: 0.35,
    stream: [
      { n: 2.4, spread: 0.3, burst: 0.7, life: 0.6, size: 0.2, grow: 0.3, colors: [0xffa8dc, 0xffe49a, 0xffffff], sprite: Star, power: 1.3, swirl: 1.2 },
      { n: 1.6, spread: 0.18, burst: 0.4, life: 0.4, size: 0.34, grow: 1.6, colors: [0xff8acc, 0xffb8e2], sprite: Puff, light: 0.3, alpha: 0.45, swirl: 0.8 },
    ],
    impact: [{ ...flash(0xff8acc, 2), n: 1, power: 0.9 },
      { n: 40, spread: 0.4, burst: 3.6, lift: 0.7, life: 0.95, size: 0.24, grow: 0.3, colors: [0xffa8dc, 0xffe49a, 0xffffff], sprite: Star, power: 1.4, drag: 2.4 },
      { n: 14, spread: 0.4, burst: 2.6, life: 0.6, size: 0.48, grow: 1.6, colors: [0xff9ad2, 0xffc6e4], sprite: Puff, light: 0.2, alpha: 0.45, drag: 3 }],
  },
  dragon: {
    light: 0x7a7cff, cone: 0.36,
    stream: [
      { n: 2.8, spread: 0.13, burst: 0.8, life: 0.38, size: 0.44, grow: 1.7, colors: [0x3aa8f0, 0x4a50f0, 0x7a34e8], fade: 0x1c0a5c, sprite: Puff, light: 0.35, power: 1.2, alpha: 0.72, swirl: 1 },
      { n: 0.8, spread: 0.08, life: 0.18, size: 0.3, colors: [0x8cc8ff], sprite: Glow, power: 0.9 },
      { ...sparks(1, [0x9ce0ff, 0xa88cff], 2), gravity: 0 },
    ],
    impact: [{ ...flash(0x6a80ff, 2.2), n: 1, power: 0.9 },
      { n: 20, spread: 0.4, burst: 3.6, lift: 1.2, life: 0.6, size: 0.58, grow: 1.7, colors: [0x3aa8f0, 0x4a50f0, 0x7a34e8], fade: 0x180850, sprite: Puff, light: 0.32, power: 1.2, alpha: 0.72, drag: 3 },
      sparks(30, [0xb8e8ff, 0xa88cff], 6)],
    mark: { color: 0x1a1236, alpha: 0.5 },
  },
  flying: {
    light: 0xe6f6ff, cone: 0.4,
    stream: [
      { n: 3, spread: 0.35, burst: 0.5, life: 0.32, size: 0.13, colors: [0xffffff, 0xd8f0ff], sprite: Streak, light: 0.7, power: 1.2, alpha: 0.8 },
      { n: 0.5, spread: 0.3, burst: 0.5, life: 0.4, size: 0.4, grow: 1.7, colors: [0xf2fbff], sprite: Puff, light: 0.1, alpha: 0.18 },
    ],
    impact: [
      { n: 30, spread: 0.2, burst: 6.5, life: 0.4, size: 0.13, colors: [0xffffff, 0xd4eeff], sprite: Streak, light: 0.7, power: 1.3, drag: 2 },
      { n: 9, spread: 0.4, burst: 3.6, life: 0.55, size: 0.5, grow: 1.8, colors: [0xf4fbff], sprite: Puff, light: 0.1, alpha: 0.26, drag: 3 },
      { n: 16, spread: 0.4, burst: 3, lift: 1.4, life: 1.4, size: 0.24, colors: [0xffffff, 0xe2e8f0, 0xcfdcf0], sprite: Leaf, light: 0, gravity: 1, drag: 2.4, swirl: 1.6 }],
  },
  bug: {
    light: 0xb8e04a, cone: 0.4,
    stream: [{ n: 4, spread: 0.3, burst: 1, life: 0.42, size: 0.2, grow: 0.4, colors: [0xc4ea5a, 0xf2f7a0], sprite: Glow, power: 1.7, swirl: 3.4 }],
    impact: [flash(0xd8f27a, 2), sparks(26, [0xc4ea5a, 0xf6fab0], 5),
      { n: 20, spread: 0.5, burst: 2.4, life: 0.8, size: 0.22, colors: [0xa8d43a, 0xe8f28a], sprite: Glow, power: 1.7, drag: 2, swirl: 3.6 }],
  },
  steel: {
    light: 0xf2f7ff,
    stream: [{ n: 3, spread: 0.2, burst: 1.2, life: 0.28, size: 0.10, colors: [0xffffff, 0xc8d8ea], sprite: Streak, power: 2.1 }],
    impact: [flash(0xffffff, 2.4), sparks(52, [0xffffff, 0xffe2a8, 0xffb860], 7.5),
      { n: 8, spread: 0.5, life: 0.28, size: 0.8, grow: 0.3, colors: [0xf4faff], sprite: Star, power: 2.2, delay: 0.15 }],
  },
  fighting: {
    light: 0xffc890,
    stream: [{ n: 2, spread: 0.2, burst: 0.6, life: 0.3, size: 0.12, colors: [0xffe6c4, 0xff9a5a], sprite: Streak, power: 1.6 }],
    impact: [flash(0xffe2b8, 2.7), sparks(34, [0xffe6c4, 0xff8a4a], 7), dust(16, [0xcbb89c, 0xa8947a])],
  },
  normal: {
    light: 0xfff2d8,
    stream: [{ n: 2, spread: 0.2, burst: 0.5, life: 0.3, size: 0.12, colors: [0xffffff], sprite: Streak, power: 1.5 }],
    impact: [flash(0xfff4dc, 2.2), sparks(24, [0xffffff, 0xffe9b8], 5.5), dust(13, [0xd2c4a8, 0xb4a68c])],
  },
};

const elementOf = (type: string): Element => ELEMENTS[type.toLowerCase()] ?? ELEMENTS.normal;

export type AuraMode = 'raise' | 'sap' | 'mend' | 'focus';
interface Aura { el: Element; at: THREE.Vector3; mode: AuraMode; t: number; dur: number }

export class ElementalFX {
  private readonly auras: Aura[] = [];
  private readonly particles = new BattleParticles();
  private readonly lamp = new THREE.PointLight(0xffffff, 0, 11, 1.7);
  private lampAge = 1; private lampLife = 1; private lampPower = 0;
  private readonly streams: { el: Element; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; scale: number; debt: number }[] = [];
  private readonly marks: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; age: number; alpha: number }[] = [];
  private readonly at = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private step = 1;

  constructor(root: THREE.Group) {
    // The lamp exists from the start: adding a light mid-battle would recompile every shader.
    root.add(this.particles.mesh, this.lamp);
    const tex = markTexture();
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.userData.noShadow = true;
      root.add(mesh);
      this.marks.push({ mesh, age: 99, alpha: 0 });
    }
  }

  /** Free-form emission for move code that needs its own material. */
  emit(layer: Layer, at: THREE.Vector3, vel?: THREE.Vector3): void { this.particles.emit({ ...layer, at, vel }); }

  /** Element clinging to a moving body, called every frame. */
  trail(type: string, at: THREE.Vector3, scale = 1, vel?: THREE.Vector3): void {
    for (const l of elementOf(type).stream) this.particles.emit({ ...l, at, vel, n: l.n * scale, size: l.size * 0.8 });
  }

  /** Storm cloud over a point; call every frame while it should stand there. */
  cloud(at: THREE.Vector3, scale: number, dark: number): void {
    this.particles.emit({ n: 1.5, at, spread: 1.15 * scale, burst: 0.25, life: 0.75, size: 1.15 * scale, grow: 1.35, colors: [0x3a4150, 0x23283a, 0x555c70], sprite: Puff, light: 0, alpha: 0.75 * dark, drag: 1, swirl: 0.4 });
  }

  /**
   * Non-damaging moves. `raise` climbs around the user, `sap` drains downward
   * off the target, `mend` rises softly, `focus` is drawn inward and settles.
   */
  aura(type: string, at: THREE.Vector3, mode: AuraMode, dur = 0.85): void {
    this.auras.push({ el: elementOf(type), at: at.clone(), mode, t: 0, dur });
    this.shine(this.at.set(at.x, 0.8, at.z), mode === 'mend' ? 0x9cf0a0 : elementOf(type).light, 6, dur + 0.3);
    if (mode === 'raise') {
      this.particles.emit({ ...dust(12, [0xcbbd9c, 0xb0a486]), at: this.at.set(at.x, 0.1, at.z), burst: 3, lift: 0, life: 0.6, size: 0.34, alpha: 0.32 });
    }
  }

  private stepAura(a: Aura, dt: number): void {
    a.t += dt;
    const k = a.t / a.dur, body = a.el.stream[0], accent = a.el.stream[a.el.stream.length - 1];
    const glow = a.mode === 'mend' ? 0x86e88a : a.el.light;
    for (let i = 0; i < 3; i++) {
      const turn = a.t * (a.mode === 'raise' ? 9 : 5) + i * 2.094, jitter = Math.random() * 0.12;
      const inward = a.mode === 'focus' ? 1.35 - k * 0.95 : 0.66;
      const y = a.mode === 'raise' ? 0.08 + k * 1.25 : a.mode === 'sap' ? 1.5 - k * 1.2 : a.mode === 'mend' ? 0.1 + Math.random() * 0.7 : 1.35 - k * 0.7;
      this.at.set(a.at.x + Math.cos(turn) * (inward + jitter), a.at.y + y, a.at.z + Math.sin(turn) * (inward + jitter));
      const lift = a.mode === 'sap' ? -0.7 : a.mode === 'focus' ? -0.15 : 1.3;
      this.dir.set(-Math.sin(turn) * 1.6, lift, Math.cos(turn) * 1.6);
      if (a.mode === 'focus') this.dir.set(-Math.cos(turn) * 0.9, lift, -Math.sin(turn) * 0.9);
      this.particles.emit({ ...body, n: body.n * 0.35 * dt * 60, at: this.at, vel: this.dir, burst: 0.25, lift: 0, life: 0.55, size: body.size * 0.62, spread: 0.05, gravity: 0, drag: 2 });
      this.particles.emit({ ...accent, n: 0.5 * dt * 60, at: this.at, vel: this.dir, burst: 0.2, lift: 0, life: 0.6, size: accent.size * 0.8, spread: 0.08, gravity: 0, drag: 1.4 });
      this.particles.emit({ n: 0.55 * dt * 60, at: this.at, vel: this.dir, life: 0.45, size: 0.2, grow: 0.2, spread: 0.04, colors: [glow], sprite: a.mode === 'mend' || a.mode === 'focus' ? Star : Glow, power: 1.2, drag: 1.4 });
    }
  }

  /** What a poisoned, burned, paralysed, frozen or sleeping body gives off. */
  ambient(status: string, base: THREE.Vector3, size: number, dt: number): void {
    const a = Math.random() * 6.283, r = 0.42 * size, rate = dt * 60;
    const p = this.at.set(base.x + Math.cos(a) * r, base.y + (0.1 + Math.random() * 1.1) * size, base.z + Math.sin(a) * r);
    if (status === 'brn') {
      this.particles.emit({ n: 1.3 * rate, at: p, spread: 0.08, lift: 1.1, life: 0.5, size: 0.26 * size, grow: 0.5, colors: [0xffa02c, 0xff6416], fade: 0x8a1404, sprite: Puff, light: 0.45, power: 1.3, alpha: 0.8 });
      this.particles.emit({ n: 0.12 * rate, at: p, lift: 1.3, life: 1, size: 0.3 * size, grow: 1.9, colors: [0x3a3230], sprite: Puff, light: 0, alpha: 0.3 });
      this.particles.emit({ n: 0.2 * rate, at: p, lift: 1.5, burst: 0.4, life: 0.8, size: 0.05, colors: [0xffb347], sprite: Streak, power: 2, swirl: 0.8 });
    } else if (status === 'psn') {
      this.particles.emit({ n: 0.3 * rate, at: p, spread: 0.1, lift: 0.6, life: 0.9, size: 0.13 * size, grow: 1.5, colors: [0x9a3cc0, 0xc76be6, 0x6a2288], sprite: Drop, light: 0.1, alpha: 0.85, swirl: 0.5 });
      this.particles.emit({ n: 0.18 * rate, at: p, lift: 0.4, life: 1.1, size: 0.36 * size, grow: 1.7, colors: [0x6a2c86, 0x8a3fa8], sprite: Puff, light: 0.05, alpha: 0.3, swirl: 0.5 });
    } else if (status === 'par') {
      if (Math.random() < 0.09 * rate) {
        this.particles.emit({ ...sparks(9, [0xffe85c, 0xffffff], 2.8), at: p, life: 0.28, size: 0.06, gravity: 3 });
        this.particles.emit({ n: 1, at: p, life: 0.14, size: 0.42 * size, colors: [0xffe24a], sprite: Glow, power: 1 });
      }
    } else if (status === 'frz') {
      this.particles.emit({ n: 0.16 * rate, at: this.at.setY(base.y + 0.12), burst: 0.35, life: 1.3, size: 0.42 * size, grow: 1.7, colors: [0xd8f2ff, 0xa6daf4], sprite: Puff, light: 0.05, alpha: 0.26, drag: 1 });
      if (Math.random() < 0.12 * rate) this.particles.emit({ n: 1, at: p.setY(base.y + Math.random() * 1.3 * size), life: 0.55, size: 0.2 * size, grow: 0.4, colors: [0xffffff], sprite: Star, power: 1.4 });
    } else {
      this.particles.emit({ n: 0.09 * rate, at: p.setY(base.y + 1.05 * size), lift: 0.35, life: 1.9, size: 0.17 * size, grow: 1.5, colors: [0xa9b7ff, 0x8894e6], sprite: Glow, power: 0.9, swirl: 0.35 });
      this.particles.emit({ n: 0.05 * rate, at: p, lift: 0.25, life: 2, size: 0.45 * size, grow: 1.5, colors: [0x7c88d8], sprite: Puff, light: 0.05, alpha: 0.16, swirl: 0.3 });
    }
  }

  private play(layers: readonly Layer[], at: THREE.Vector3, scale: number, vel?: THREE.Vector3): void {
    for (const l of layers) {
      this.particles.emit({ ...l, at, vel, n: l.n * scale, size: l.size * (0.75 + 0.25 * scale), burst: (l.burst ?? 0) * (0.7 + 0.3 * scale) });
    }
  }

  private shine(at: THREE.Vector3, color: number, power: number, life: number): void {
    this.lamp.color.set(color);
    this.lamp.position.copy(at);
    this.lampAge = 0; this.lampLife = life; this.lampPower = power;
  }

  /** Power drawn in toward the attacker just before release. */
  gather(type: string, at: THREE.Vector3, scale = 1): void {
    const el = elementOf(type);
    const l = el.stream[el.stream.length > 1 ? 1 : 0];
    for (let i = 0; i < 12 * scale; i++) {
      const a = Math.random() * 6.28, h = Math.random() * 2 - 0.8, r = 0.9 + Math.random() * 0.6;
      this.dir.set(Math.cos(a) * r, h * 0.7, Math.sin(a) * r);
      this.particles.emit({ ...l, n: 2, at: this.at.copy(at).add(this.dir), vel: this.dir.multiplyScalar(-3.4), burst: 0, lift: 0, gravity: 0, drag: 0, spread: 0, life: 0.27, size: l.size * 0.8 });
    }
    this.shine(at, el.light, 5 * scale, 0.35);
  }

  /** Send the element from attacker to target. */
  stream(type: string, from: THREE.Vector3, to: THREE.Vector3, dur: number, scale = 1): void {
    this.streams.push({ el: elementOf(type), from: from.clone(), to: to.clone(), t: 0, dur, scale, debt: 0 });
  }

  impact(type: string, at: THREE.Vector3, scale = 1): void {
    const el = elementOf(type);
    this.play(el.impact, at, scale);
    if (el.after) this.play(el.after, this.at.set(at.x, 0.45, at.z), scale);
    this.shine(at, el.light, Math.min(17, 12 * scale), 0.42);
    if (el.mark && at.y < 2.2) {
      const m = this.marks.reduce((p, q) => (q.age > p.age ? q : p));
      m.age = 0; m.alpha = el.mark.alpha;
      m.mesh.material.color.set(el.mark.color);
      m.mesh.position.set(at.x, 0.035, at.z);
      m.mesh.rotation.z = Math.random() * 6.28;
      m.mesh.scale.setScalar(2.1 + scale * 0.9);
    }
  }

  update(dt: number): void {
    this.step = dt;
    for (let i = this.streams.length - 1; i >= 0; i--) {
      const s = this.streams[i];
      s.t += dt;
      const flight = 0.24;
      // Material leaves the mouth at a steady rate and rides its own velocity across
      if (s.t < s.dur) {
        s.debt += this.step * 62;
        while (s.debt >= 1) {
          s.debt--;
          const k = Math.min(1, s.t / flight) * Math.random();
          this.at.copy(s.from).lerp(s.to, k);
          this.at.y += Math.sin(k * Math.PI) * (s.el.arc ?? 0);
          const vel = this.dir.copy(s.to).sub(s.from).multiplyScalar(0.62 / flight * Math.max(0.12, 1 - k));
          const wide = 1 + (s.el.cone ?? 0.2) * k * 3;
          for (const l of s.el.stream) {
            this.particles.emit({ ...l, at: this.at, vel, n: l.n * s.scale * 0.62 + Math.random() * 0.5, spread: (l.spread ?? 0) * wide, size: l.size * (0.55 + 0.45 * wide) * (0.8 + 0.2 * s.scale), drag: 2.2 });
          }
        }
        if (this.lampAge > 0.1 || this.lampPower < 7) this.shine(this.at.copy(s.from).lerp(s.to, Math.min(1, s.t / flight)), s.el.light, 7 * s.scale, 0.3);
      } else this.streams.splice(i, 1);
    }
    for (let i = this.auras.length - 1; i >= 0; i--) {
      this.stepAura(this.auras[i], dt);
      if (this.auras[i].t >= this.auras[i].dur) this.auras.splice(i, 1);
    }
    this.particles.update(dt);
    this.lampAge += dt;
    const k = Math.max(0, 1 - this.lampAge / this.lampLife);
    this.lamp.intensity = this.lampPower * k * k * (0.88 + 0.12 * Math.sin(this.lampAge * 90));
    for (const m of this.marks) {
      m.age += dt;
      const a = m.alpha * Math.min(1, m.age * 10) * Math.max(0, 1 - m.age / 4.5);
      m.mesh.visible = a > 0.01;
      m.mesh.material.opacity = a;
    }
  }
}

function markTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // Overlapping soft blots give an irregular, splashed outline
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, d = 26 * Math.sqrt(i / 26), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 14 + ((i * 7) % 13);
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, 'rgba(255,255,255,0.34)');
    blot.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = blot;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}
