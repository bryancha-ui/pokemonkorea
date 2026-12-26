import * as THREE from 'three';
import { performanceProfile } from './PerformanceProfile';

// ── Elemental particles ──────────────────────────────────────────────────────
// Fire, water, dust, frost and the rest are built from soft shaded sprites whose
// shape is computed in the shader. Every particle of every element shares one
// draw call; premultiplied blending lets light (flame) and matter (smoke) mix.

export const enum Sprite { Glow, Puff, Streak, Drop, Leaf, Shard, Star }

export interface Emit {
  n: number;
  at: THREE.Vector3;
  /** Radius of the random start offset. */
  spread?: number;
  /** Common velocity, plus random velocity of up to `burst` in every direction. */
  vel?: THREE.Vector3;
  burst?: number;
  /** Extra upward speed. */
  lift?: number;
  life: number;
  size: number;
  /** Size at the end of life relative to the start. */
  grow?: number;
  colors: number[];
  /** Colour reached at the end of life; defaults to the start colour. */
  fade?: number;
  sprite: Sprite;
  /** 1 = pure light, 0 = opaque matter. */
  light?: number;
  /** Brightness multiplier; above ~1.5 the bloom pass picks it up. */
  power?: number;
  gravity?: number;
  drag?: number;
  /** Sideways turbulence, world units per second. */
  swirl?: number;
  alpha?: number;
  delay?: number;
}

interface P {
  pos: THREE.Vector3; vel: THREE.Vector3;
  age: number; life: number; size: number; grow: number;
  r: number; g: number; b: number; fr: number; fg: number; fb: number;
  sprite: number; light: number; power: number; alpha: number;
  gravity: number; drag: number; swirl: number; spin: number; angle: number; seed: number;
}

const scratch = new THREE.Color();

export class BattleParticles {
  readonly mesh: THREE.Mesh;
  private readonly max: number;
  private readonly live: P[] = [];
  private readonly pool: P[] = [];
  private readonly a: Record<'aPos' | 'aVel' | 'aColor' | 'aData' | 'aShape', THREE.InstancedBufferAttribute>;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private clock = 0;

  constructor(max = 1400) {
    this.max = Math.min(max, performanceProfile().constrained ? 520 : 1400);
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    const make = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(this.max * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.a = { aPos: make(4), aVel: make(3), aColor: make(4), aData: make(4), aShape: make(2) };
    for (const [name, attr] of Object.entries(this.a)) this.geo.setAttribute(name, attr);
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec4 aPos, aColor, aData;   // aPos.w size · aData: age01, light, power, seed
        attribute vec3 aVel;
        attribute vec2 aShape;                // sprite, angle
        varying vec2 vUv; varying vec4 vColor, vData; varying float vSprite;
        void main() {
          vUv = position.xy * 2.; vColor = aColor; vData = aData; vSprite = aShape.x;
          vec4 mv = modelViewMatrix * vec4(aPos.xyz, 1.);
          vec2 corner = position.xy * aPos.w;
          float a = aShape.y;
          if (vSprite > 1.5 && vSprite < 3.5) {
            // Streaks and drops lie along their own motion as the lens sees it
            vec3 v = mat3(modelViewMatrix) * aVel;
            float s = length(v.xy);
            a = atan(v.y, v.x);
            corner.x *= 1. + min(vSprite < 2.5 ? 9. : 2.4, s * (vSprite < 2.5 ? 1.1 : .32));
            corner.y *= vSprite < 2.5 ? .34 : .8;
          }
          mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * corner;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec2 vUv; varying vec4 vColor, vData; varying float vSprite;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y); }
        void main() {
          float r = length(vUv), age = vData.x, m = 0.; vec3 c = vColor.rgb;
          if (vSprite < .5) m = pow(max(0., 1. - r), 2.2);
          else if (vSprite < 1.5) {
            // A billow: noise eats the edge first and hollows the middle as it ages
            vec2 q = vUv * 1.6 + vData.w * 37.;
            float f = n(q) * .55 + n(q * 2.3 + age * 1.7) * .3 + n(q * 5.1) * .15;
            m = smoothstep(0., .42, (1. - r) * 1.25 + (f - .5) * 1.15 - age * .75);
            c *= .66 + .75 * f + .22 * vUv.y * (1. - vData.y);
          }
          else if (vSprite < 2.5) m = pow(max(0., 1. - abs(vUv.y)), 1.6) * smoothstep(-1., .55, vUv.x) * smoothstep(1., .75, vUv.x);
          else if (vSprite < 3.5) {
            m = smoothstep(1., .72, r);
            float spec = smoothstep(.34, .05, length(vUv - vec2(.25, .34)));
            c = c * (.62 + .5 * r) + spec * .9;
          }
          else if (vSprite < 4.5) {
            // Pointed leaf with a lit midrib
            float w = .46 * (1. - vUv.x * vUv.x);
            m = smoothstep(.05, -.03, abs(vUv.y) - w);
            c *= .74 + .5 * smoothstep(.09, .0, abs(vUv.y)) + .28 * step(0., vUv.y);
          }
          else if (vSprite < 5.5) {
            float d = abs(vUv.x) * .8 + abs(vUv.y) * 1.75;
            m = smoothstep(1., .93, d);
            c *= .55 + .55 * step(0., vUv.x * .6 + vUv.y) + .5 * step(.72, d);
          }
          else {
            float ray = max(0., 1. - abs(vUv.x) * 9. * (abs(vUv.y) + .12)) * max(0., 1. - abs(vUv.y))
                      + max(0., 1. - abs(vUv.y) * 9. * (abs(vUv.x) + .12)) * max(0., 1. - abs(vUv.x));
            m = clamp(ray + pow(max(0., 1. - r), 5.), 0., 1.);
          }
          float a = m * vColor.a;
          if (a < .004) discard;
          gl_FragColor = vec4(c * vData.z * a, a * (1. - vData.y));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'battle-particles';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.userData.noShadow = true;
  }

  emit(e: Emit): void {
    const n = Math.floor(e.n * (performanceProfile().constrained ? 0.5 : 1) + Math.random());
    for (let i = 0; i < n && this.live.length < this.max; i++) {
      const p = this.pool.pop() ?? { pos: new THREE.Vector3(), vel: new THREE.Vector3() } as P;
      // Uniform direction on a sphere, denser toward the centre
      const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - z * z);
      const dx = s * Math.cos(a), dz = s * Math.sin(a), off = (e.spread ?? 0) * Math.random();
      p.pos.set(e.at.x + dx * off, Math.max(0.05, e.at.y + z * off), e.at.z + dz * off);
      const b = (e.burst ?? 0) * (0.35 + Math.random() * 0.65);
      p.vel.set(dx * b, z * b + (e.lift ?? 0) * (0.5 + Math.random() * 0.7), dz * b);
      if (e.vel) p.vel.addScaledVector(e.vel, 0.82 + Math.random() * 0.36);
      p.age = -(e.delay ?? 0) * Math.random();
      p.life = e.life * (0.65 + Math.random() * 0.6);
      p.size = e.size * (0.6 + Math.random() * 0.75);
      p.grow = e.grow ?? 1;
      scratch.set(e.colors[Math.floor(Math.random() * e.colors.length)]);
      p.r = scratch.r; p.g = scratch.g; p.b = scratch.b;
      if (e.fade !== undefined) scratch.set(e.fade);
      p.fr = scratch.r; p.fg = scratch.g; p.fb = scratch.b;
      p.sprite = e.sprite; p.light = e.light ?? 1; p.power = e.power ?? 1; p.alpha = e.alpha ?? 1;
      p.gravity = e.gravity ?? 0; p.drag = e.drag ?? 1; p.swirl = e.swirl ?? 0;
      p.angle = Math.random() * 6.28; p.spin = (Math.random() - 0.5) * (e.sprite === Sprite.Leaf || e.sprite === Sprite.Shard ? 14 : 1.6);
      p.seed = Math.random();
      this.live.push(p);
    }
  }

  update(dt: number): void {
    this.clock += dt;
    const { aPos, aVel, aColor, aData, aShape } = this.a;
    let k = 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.pool.push(p);
        this.live[i] = this.live[this.live.length - 1];
        this.live.pop();
      }
    }
    for (const p of this.live) {
      if (p.age < 0) continue;
      const slow = Math.exp(-p.drag * dt);
      p.vel.multiplyScalar(slow);
      p.vel.y -= p.gravity * dt;
      if (p.swirl) {
        const w = this.clock * 5 + p.seed * 40;
        p.pos.x += Math.sin(w) * p.swirl * dt;
        p.pos.z += Math.cos(w * 1.13) * p.swirl * dt;
      }
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.04) {
        p.pos.y = 0.04;
        p.vel.set(p.vel.x * 0.55, Math.abs(p.vel.y) * 0.28, p.vel.z * 0.55);
      }
      p.angle += p.spin * dt;
      const t = p.age / p.life;
      const size = p.size * (1 + (p.grow - 1) * Math.sqrt(t));
      const alpha = p.alpha * Math.min(1, t * 9) * (p.sprite === Sprite.Puff ? Math.min(1, (1 - t) * 2.4) : Math.min(1, (1 - t) * 3.2));
      aPos.setXYZW(k, p.pos.x, p.pos.y, p.pos.z, size);
      aVel.setXYZ(k, p.vel.x, p.vel.y, p.vel.z);
      aColor.setXYZW(k, p.r + (p.fr - p.r) * t, p.g + (p.fg - p.g) * t, p.b + (p.fb - p.b) * t, alpha);
      aData.setXYZW(k, t, p.light, p.power, p.seed);
      aShape.setXY(k, p.sprite, p.angle);
      k++;
    }
    this.geo.instanceCount = k;
    this.mesh.visible = k > 0;
    for (const attr of Object.values(this.a)) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, k * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  clear(): void { this.live.length = 0; this.geo.instanceCount = 0; }
}
