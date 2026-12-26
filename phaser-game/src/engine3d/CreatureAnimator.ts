import * as THREE from 'three';
import {
  AttackJointStyle,
  CreatureJointRig,
  classifyAttackJointStyle,
} from './CreatureJointRig';

// ── Creature battle animator ─────────────────────────────────────────────────
// Drives every 3D battler with distortion-free, rigid-proportion motion:
//
//   • Authored animation clips (idle / attack / hit / faint) play cleanly via
//     AnimationMixer without procedural bone interference.
//   • When a clip is absent for a state, CreatureJointRig articulates Existing
//     SkinnedMesh skeletons via twist-free great-circle swing rotations, and
//     drives static single-mesh sculptures via a smooth C2 volume-preserving
//     axial spine chain with a 100% rigid head.
//   • `this.root.scale` stays strictly uniform (isotropic) whenever a skeleton
//     or clip is active so rotated child bones never suffer non-uniform parent
//     matrix shear (S * R * S^-1).

export type AnimState = 'idle' | 'attack' | 'hit' | 'faint';
export type MoveCategory = 'physical' | 'special' | 'status';

interface Clips {
  mixer: THREE.AnimationMixer;
  byState: Partial<Record<AnimState, THREE.AnimationAction>>;
  current?: THREE.AnimationAction;
  currentState?: AnimState;
}

const NAME_HINTS: Record<AnimState, RegExp> = {
  idle:   /idle|breath|stand|rest|loop/i,
  attack: /attack|punch|kick|hit_?a|strike|cast|shoot|jump/i,
  hit:    /hit|damage|hurt|impact|flinch/i,
  faint:  /death|die|faint|down|defeat/i,
};

export class CreatureAnimator {
  /** The node this animator moves (position/rotation/scale are its own). */
  private root: THREE.Object3D;
  private clips: Clips | null = null;
  private jointRig: CreatureJointRig | null = null;
  private state: AnimState = 'idle';
  private t = 0;
  private phase = Math.random() * Math.PI * 2;

  private action: {
    kind: MoveCategory | 'combo' | 'flight' | 'entrance' | 'hit' | 'faint' | 'cheer';
    jointStyle: AttackJointStyle;
    t: number;
    dur: number;
    dir: THREE.Vector3;
    power: number;
  } | null = null;
  private baseY = 0;
  private facing = 0;
  private onImpact: (() => void) | null = null;
  private impactAt = 0;
  private impactFired = false;
  /** Seconds the pose stays frozen on contact, so heavy moves land with weight. */
  private hitStop = 0;

  // ── Character ──
  /** 0 = small and quick, 1 = massive and slow. Set from the size it stands at. */
  private heft = 0.4;
  /** Fraction of HP left; below a third the creature visibly tires. */
  private vigour = 1;
  private tired = 0;
  /** Something small it does between turns, so waiting never looks like a loop. */
  private fidget: { kind: 'hop' | 'shake' | 'roar' | 'paw' | 'lean'; t: number; dur: number } | null = null;
  private nextFidget = 2.5 + Math.random() * 4;
  /** Vertical stretch (+) or squash (-), carried by a spring so landings bounce. */
  private stretch = 0;
  private stretchVel = 0;
  private fallSide = Math.random() < 0.5 ? -1 : 1;
  /** Sampled body points in model space: how far a tilted body must rise to rest on the ground. */
  private hull: Float32Array = new Float32Array(0);

  constructor(root: THREE.Object3D, animations?: THREE.AnimationClip[]) {
    this.root = root;
    this.facing = root.rotation.y;
    this.hull = sampleHull(root);
    if (animations && animations.length) {
      const mixer = new THREE.AnimationMixer(root);
      const byState: Clips['byState'] = {};
      for (const st of ['idle', 'attack', 'hit', 'faint'] as AnimState[]) {
        const clip = animations.find(c => NAME_HINTS[st].test(c.name));
        if (clip) byState[st] = mixer.clipAction(clip);
      }
      // A model shipping exactly one non-idle clip is showing its signature move,
      // not a damage reaction (e.g. Pikachu's "Impactrueno").
      if (!byState.idle && !byState.attack && byState.hit && animations.length === 1) {
        byState.attack = byState.hit;
        delete byState.hit;
      }
      if (Object.keys(byState).length) {
        this.clips = { mixer, byState };
        this.play('idle');
      }
    }
    try {
      this.jointRig = CreatureJointRig.attach(root);
    } catch {
      this.jointRig = null;
    }
  }

  get hasClips(): boolean { return !!this.clips; }
  get hasJointRig(): boolean { return !!this.jointRig; }

  private hasActiveClipFor(state: AnimState): boolean {
    if (!this.clips) return false;
    if (this.clips.byState[state]) return true;
    return state === 'idle' && !!this.clips.byState.idle;
  }

  private play(state: AnimState, once = false): void {
    const c = this.clips;
    if (!c) return;
    const next = c.byState[state] ?? (state === 'idle' ? c.byState.idle : undefined);
    if (!next) {
      if (c.current) {
        c.current.fadeOut(0.18);
        c.current = undefined;
        c.currentState = undefined;
      }
      return;
    }
    if (c.current && c.current !== next) c.current.fadeOut(0.15);
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.fadeIn(0.12).play();
    c.current = next;
    c.currentState = state;
  }

  /**
   * *Pokémon LEGENDS: Arceus* send-out / wild appearance landing crouch & battle-cry pose.
   */
  entrance(isAlpha = false): void {
    this.action = {
      kind: 'entrance',
      jointStyle: 'status_flourish',
      t: 0,
      dur: isAlpha ? 1.15 : 0.95,
      dir: new THREE.Vector3(0, 0, 1),
      power: isAlpha ? 1.24 : 1.0,
    };
    this.onImpact = null;
    this.impactFired = false;
    this.state = 'idle';
    this.play('idle');
  }

  /**
   * Perform an attack with natural joint articulation classified by move name & type.
   * `dir` points from this creature toward its target (world space, y ignored).
   */
  attack(
    category: MoveCategory,
    dir: THREE.Vector3,
    power = 1,
    onImpact?: () => void,
    moveName = '',
    moveType = 'normal',
  ): void {
    const d = dir.clone().setY(0);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    d.normalize();
    const dur = (category === 'physical' ? 0.80 : category === 'special' ? 0.86 : 0.78) * (0.94 + this.heft * 0.14);
    this.fidget = null;
    const jointStyle = classifyAttackJointStyle(category, moveName, moveType);
    this.action = {
      kind: category,
      jointStyle,
      t: 0,
      dur,
      dir: d,
      power: Math.max(0.5, Math.min(1.4, power)),
    };
    this.onImpact = onImpact ?? null;
    this.impactFired = false;
    this.impactAt = category === 'physical' ? 0.40 : 0.40;
    this.state = 'attack';
    this.play('attack', true);
  }

  /** Close Combat-style rapid rush with crisp alternating body & limb rhythm. */
  comboAttack(dir: THREE.Vector3, power = 1): void {
    const d = dir.clone().setY(0);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    d.normalize();
    this.action = {
      kind: 'combo',
      jointStyle: 'combo_rush',
      t: 0,
      dur: 0.92,
      dir: d,
      power: Math.max(0.5, Math.min(1.4, power)),
    };
    this.onImpact = null;
    this.impactFired = false;
    this.state = 'attack';
    this.play('attack', true);
  }

  /** Fly-style aerial strike with wing/limb gather and dive. */
  flightAttack(dir: THREE.Vector3, power = 1): void {
    const d = dir.clone().setY(0);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    d.normalize();
    this.action = {
      kind: 'flight',
      jointStyle: 'aerial_dive',
      t: 0,
      dur: 1.1,
      dir: d,
      power: Math.max(0.5, Math.min(1.4, power)),
    };
    this.onImpact = null;
    this.impactFired = false;
    this.state = 'attack';
    this.play('attack', true);
  }

  /** React to taking a hit with directional knockback recoil along the incoming strike vector. */
  hit(power = 1, incomingDir?: THREE.Vector3): void {
    const d = incomingDir ? incomingDir.clone().setY(0) : new THREE.Vector3(0, 0, 1);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    d.normalize();
    this.action = {
      kind: 'hit',
      jointStyle: 'kick_charge',
      t: 0,
      dur: 0.62 + this.heft * 0.12,
      dir: d,
      power: Math.max(0.5, Math.min(1.4, power)),
    };
    this.state = 'hit';
    this.play('hit', true);
  }

  /** The other side is down: a short, proud celebration. */
  cheer(): void {
    if (this.state === 'faint' || this.action) return;
    this.fidget = null;
    this.action = { kind: 'cheer', jointStyle: 'status_flourish', t: 0, dur: 1.5, dir: new THREE.Vector3(0, 0, 1), power: 1 };
  }

  /** How big it stands (metres-ish) and how much fight is left in it. */
  setCondition(height: number, hp01: number): void {
    this.heft = THREE.MathUtils.clamp((height - 0.75) / 1.6, 0, 1);
    this.vigour = THREE.MathUtils.clamp(hp01, 0, 1);
  }

  faint(): void {
    this.fidget = null;
    this.action = {
      kind: 'faint',
      jointStyle: 'kick_charge',
      t: 0,
      dur: 1.35 + this.heft * 0.35,
      dir: new THREE.Vector3(0, 0, 1),
      power: 1,
    };
    this.state = 'faint';
    this.play('faint', true);
  }

  /** Cancel a held faint/recoil pose when the battle slot is reused. */
  standUp(): void {
    this.action = null;
    this.state = 'idle';
    this.onImpact = null;
    this.impactFired = false;
    this.jointRig?.resetPose();
    this.jointRig?.resetSprings();
    this.hitStop = 0;
    this.fidget = null;
    this.stretch = this.stretchVel = 0;
    this.root.position.set(0, this.baseY, 0);
    this.root.rotation.set(0, this.facing, 0);
    this.play('idle');
  }

  /** Base position the creature returns to (its arena anchor). */
  setBase(y: number): void { this.baseY = y; }

  update(dt: number, scale: number): void {
    scale = Number.isFinite(scale) ? Math.max(0.001, Math.min(100, scale)) : 1;
    this.t += dt;
    this.clips?.mixer.update(dt);

    const heft = this.heft, light = 1 - heft;
    this.tired += ((this.vigour < 0.34 ? 1 - this.vigour * 2 : 0) - this.tired) * (1 - Math.exp(-dt * 2));
    const tired = this.tired, flying = this.baseY > 0.05;

    let offX = 0, offZ = 0, offY = 0;
    let pitch = 0, roll = 0, yaw = 0;
    let press = 0;                              // wanted squash (-) or stretch (+)
    let actionK = 0;
    let activeKind: NonNullable<typeof this.action>['kind'] | null = null;
    let activeStyle: AttackJointStyle = 'kick_charge';
    let activePower = 1;
    const arc = (k: number, a: number, b: number) => (k > a && k < b ? Math.sin(((k - a) / (b - a)) * Math.PI) : 0);
    const ease = (k: number, a: number, b: number) => THREE.MathUtils.smootherstep(k, a, b);

    const a = this.action;
    if (a) {
      if (this.hitStop > 0) this.hitStop -= dt;
      else a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      actionK = k;
      activeKind = a.kind;
      activeStyle = a.jointStyle;
      activePower = a.power;
      const sideX = -a.dir.z, sideZ = a.dir.x;

      if (a.kind === 'entrance') {
        // Drops out of the ball's light, lands with its whole weight, then announces itself
        const fall = 1 - ease(k, 0, 0.24);
        const roar = arc(k, 0.40, 0.92);
        offY = fall * fall * (0.85 + 0.3 * light) + arc(k, 0.27, 0.42) * 0.10 * light;
        press = fall * 0.12 - arc(k, 0.21, 0.40) * (0.17 + 0.05 * heft) + roar * 0.07 * a.power;
        pitch = arc(k, 0.20, 0.42) * 0.10 - roar * 0.17 * a.power;
        yaw = Math.sin(k * 44) * 0.022 * roar;
      } else if (a.kind === 'physical') {
        // Load → launch → contact → spring home. How it travels depends on what it strikes with.
        const load = ease(k, 0, 0.15) * (1 - ease(k, 0.17, 0.26));
        const go = ease(k, 0.17, 0.40), home = ease(k, 0.52, 0.94);
        const reach = go * (1 - home);
        const lunge = reach * (2.15 + 0.35 * light) * Math.min(1.12, a.power) - load * 0.34;
        offX = a.dir.x * lunge; offZ = a.dir.z * lunge;
        const smack = arc(k, 0.39, 0.56), hopBack = arc(k, 0.56, 0.92);
        offY = hopBack * (0.34 * light + 0.10);
        press = -load * 0.13 + arc(k, 0.18, 0.38) * 0.10 - smack * 0.13 - arc(k, 0.88, 1) * 0.07;
        pitch = -load * 0.13 + arc(k, 0.17, 0.50) * 0.24 - hopBack * 0.10;
        if (a.jointStyle === 'tail_strike') {
          // One full turn, the tail arriving with the blow
          yaw = -load * 0.55 + ease(k, 0.20, 0.52) * Math.PI * 2;
          pitch *= 0.4; offY += arc(k, 0.20, 0.52) * 0.22;
        } else if (a.jointStyle === 'claw_punch') {
          yaw = load * 0.52 - smack * 0.62; roll = load * 0.10 - smack * 0.14;
          offY += arc(k, 0.17, 0.42) * 0.26;
        } else if (a.jointStyle === 'bite_fang') {
          // Low, then up and over in a pounce
          offY += arc(k, 0.16, 0.44) * (0.62 * light + 0.22) - load * 0.05;
          pitch += arc(k, 0.28, 0.50) * 0.22;
        } else if (a.jointStyle === 'wing_strike') {
          offY += arc(k, 0.12, 0.50) * 0.75; roll = arc(k, 0.20, 0.56) * 0.62; yaw = -arc(k, 0.20, 0.56) * 0.35;
        } else {
          // Head-down charge; a heavy body shoulders through instead of bouncing
          offY += arc(k, 0.17, 0.42) * 0.14 * (1 + light);
          pitch += smack * (0.16 + 0.10 * heft);
          const weave = Math.sin(k * 26) * 0.05 * reach * light;
          offX += sideX * weave; offZ += sideZ * weave;
        }
      } else if (a.kind === 'combo') {
        const enter = ease(k, 0, 0.16), retreat = 1 - ease(k, 0.82, 1);
        const forward = enter * retreat;
        const weave = Math.sin(k * Math.PI * 8) * 0.30 * forward * a.power;
        const strike = Math.abs(Math.sin(k * Math.PI * 4));
        const lunge = (2.0 + strike * 0.34) * forward * a.power;
        offX = a.dir.x * lunge + sideX * weave;
        offZ = a.dir.z * lunge + sideZ * weave;
        offY = strike * 0.22 * forward * a.power;
        press = (strike - 0.55) * 0.14 * forward;
        pitch = 0.12 * forward + strike * 0.10;
        yaw = Math.sin(k * Math.PI * 8) * 0.34 * forward;
        roll = -Math.sin(k * Math.PI * 8) * 0.13 * forward;
      } else if (a.kind === 'flight') {
        const gather = Math.min(1, k / 0.16);
        const dive = Math.max(0, Math.min(1, (k - 0.16) / 0.42));
        const recoil = Math.max(0, Math.min(1, (k - 0.58) / 0.14));
        const recover = Math.max(0, Math.min(1, (k - 0.72) / 0.28));
        const divePose = Math.sin(dive * Math.PI * 0.5) * (1 - recoil);
        pitch = gather * 0.10 - divePose * 0.56 + recover * 0.46;
        roll = Math.sin(k * Math.PI * 5) * (0.07 + divePose * 0.09) * (1 - recover);
        yaw = Math.sin(k * Math.PI * 3) * 0.07 * (1 - recover);
        offY = Math.sin(gather * Math.PI) * 0.12 + Math.sin(recoil * Math.PI) * 0.15;
      } else if (a.kind === 'special') {
        // Draws the power in and up, plants itself, and is pushed back by what it lets go
        const charge = ease(k, 0, 0.34) * (1 - ease(k, 0.36, 0.44));
        const fire = ease(k, 0.36, 0.44) * (1 - ease(k, 0.78, 1));
        const kick = arc(k, 0.38, 0.62);
        const push = (-charge * 0.26 + arc(k, 0.36, 0.52) * 0.40 - fire * 0.20 * (1 - 0.5 * heft)) * a.power;
        offX = a.dir.x * push; offZ = a.dir.z * push;
        const tremble = Math.sin(this.t * 58) * (charge * charge * 0.012 + fire * 0.016);
        offX += sideX * tremble; offZ += sideZ * tremble;
        offY = charge * 0.08 * light;
        press = charge * 0.09 - kick * 0.14;
        pitch = -charge * 0.22 + fire * 0.15 + kick * 0.06;
      } else if (a.kind === 'status') {
        // Two springy beats and a turn of the shoulders: a display, not a strike
        const beat = Math.abs(Math.sin(k * Math.PI * 2)), env = 1 - ease(k, 0.86, 1);
        offY = beat * (0.10 + 0.20 * light) * env;
        press = (beat - 0.45) * 0.15 * env;
        yaw = Math.sin(k * Math.PI * 4) * 0.22 * env;
        roll = Math.sin(k * Math.PI * 4) * 0.07 * env;
        pitch = -arc(k, 0.1, 0.9) * 0.08;
      } else if (a.kind === 'cheer') {
        const jump = Math.abs(Math.sin(k * Math.PI * 3)) * (1 - ease(k, 0.9, 1));
        offY = jump * (0.09 + 0.30 * light);
        press = (jump - 0.4) * 0.17 * (1 - ease(k, 0.92, 1));
        yaw = Math.sin(k * Math.PI * 3) * 0.26;
        pitch = -jump * 0.12;
      } else if (a.kind === 'hit') {
        // Knocked off its line, caught by a back step, then shaken off
        const p = a.power * (1.12 - 0.42 * heft);
        const thrown = ease(k, 0, 0.16) * (1 - ease(k, 0.42, 0.96));
        const shake = Math.sin(k * 30) * Math.pow(1 - k, 1.6);
        offX = a.dir.x * 0.66 * thrown * p + sideX * shake * 0.07 * p;
        offZ = a.dir.z * 0.66 * thrown * p + sideZ * shake * 0.07 * p;
        offY = arc(k, 0.02, 0.30) * 0.20 * p * light;
        press = -arc(k, 0, 0.16) * 0.16 * p + arc(k, 0.16, 0.40) * 0.07 - arc(k, 0.40, 0.62) * 0.06;
        pitch = -0.30 * arc(k, 0, 0.44) * p + 0.10 * arc(k, 0.42, 0.8);
        roll = shake * 0.10 * p + this.fallSide * 0.16 * arc(k, 0.02, 0.5) * p;
      } else if (a.kind === 'faint') {
        // Sways, the legs give, the body goes over and comes to rest with one small bounce
        const sway = arc(k, 0, 0.30), sink = ease(k, 0.12, 0.40), over = ease(k, 0.30, 0.66);
        const drop = over * over, bounce = arc(k, 0.66, 0.80) * 0.075 + arc(k, 0.80, 0.90) * 0.022;
        roll = this.fallSide * ((drop - bounce) * Math.PI * 0.47 - sway * 0.10);
        pitch = (sink * 0.16 - sway * 0.05) * (1 - drop * 0.8);
        yaw = this.fallSide * -0.30 * over;
        press = -sink * 0.10 * (1 - over) - arc(k, 0.62, 0.78) * 0.13 - ease(k, 0.86, 1) * 0.05;
      }

      if (!this.impactFired && this.onImpact && k >= this.impactAt) {
        this.impactFired = true;
        if (a.kind === 'physical') this.hitStop = 0.05 + 0.035 * a.power;
        this.onImpact();
        this.onImpact = null;
      }
      if (k >= 1) {
        if (a.kind !== 'faint') {
          this.action = null;
          this.state = 'idle';
          this.play('idle');
          activeKind = null;
        } else {
          a.t = a.dur;
        }
      }
    } else {
      // ── Waiting ──
      const rate = 1.32 - 0.62 * heft + tired * 0.5;
      const breath = Math.sin(this.t * 2.05 * rate + this.phase);
      const shift = Math.sin(this.t * 0.62 * rate + this.phase * 1.7), settle = Math.sin(this.t * 0.27 + this.phase * 2.3);
      press = breath * (0.017 + 0.010 * light + 0.020 * tired);
      offX = shift * 0.035 * (1 - 0.4 * tired); roll = -shift * 0.022;
      pitch = 0.012 * breath + tired * 0.13;
      yaw = settle * 0.055 + Math.sin(this.t * 1.15 + this.phase) * 0.018;
      if (flying) { offY = (Math.sin(this.t * 2.3 * rate + this.phase) + 1) * 0.045; roll += Math.sin(this.t * 1.1 + this.phase) * 0.03; }
      this.nextFidget -= dt;
      if (!this.fidget && this.nextFidget <= 0) {
        const n = Math.random();
        const kind = tired > 0.25 ? 'lean' : n < 0.26 * (0.5 + light) ? 'hop' : n < 0.50 ? 'shake' : n < 0.72 ? 'paw' : n < 0.88 ? 'roar' : 'lean';
        this.fidget = { kind, t: 0, dur: { hop: 0.95, shake: 0.80, roar: 1.25, paw: 1.0, lean: 1.8 }[kind] * (0.9 + heft * 0.3) };
        this.nextFidget = 4.5 + Math.random() * 6;
      }
      const f = this.fidget;
      if (f) {
        f.t += dt;
        const k = Math.min(1, f.t / f.dur), env = arc(k, 0, 1);
        if (f.kind === 'hop') {
          const j = Math.abs(Math.sin(k * Math.PI * 2));
          offY += j * (0.05 + 0.19 * light); press += (j - 0.45) * 0.17 * env; yaw += Math.sin(k * Math.PI * 2) * 0.10;
        } else if (f.kind === 'shake') {
          const w = Math.sin(k * 40) * env; roll += w * 0.095; yaw += w * 0.10; press -= env * 0.035;
        } else if (f.kind === 'roar') { pitch -= env * 0.13; press += env * 0.055; }
        else if (f.kind === 'paw') { pitch += env * 0.07; yaw += env * 0.13 * this.fallSide; }
        else { offX += env * 0.07 * this.fallSide; roll -= env * 0.055 * this.fallSide; pitch += env * 0.05; press -= env * 0.02; }
        if (k >= 1) this.fidget = null;
      }
    }

    // Weight lives in a spring: every landing gives, rebounds and settles
    const stiff = 34 - 12 * heft, h = Math.min(dt, 1 / 30);
    this.stretchVel += ((press - this.stretch) * stiff * stiff - this.stretchVel * 2 * 0.55 * stiff) * h;
    this.stretch = THREE.MathUtils.clamp(this.stretch + this.stretchVel * h, -0.22, 0.18);

    // Rest exactly on the ground whatever the tilt
    const lift = scale * hullLift(this.hull, pitch, roll);
    this.root.position.set(offX, Math.max(this.baseY, this.baseY + offY) * (activeKind === 'faint' ? 1 - ease(actionK, 0.3, 0.66) * (flying ? 1 : 0) : 1) + lift, offZ);
    this.root.rotation.set(pitch, this.facing + yaw, roll);

    // Authored clips deform on their own; skeletons take only a little volume change before joints shear
    const give = this.clips ? 0.35 : 1, sy = 1 + this.stretch * give, sxz = 1 / Math.sqrt(sy);
    this.root.scale.set(scale * sxz, scale * sy, scale * sxz);

    if (this.jointRig) {
      if (activeKind === 'entrance') {
        this.jointRig.applyEntrance(actionK, activePower > 1.1, this.hasActiveClipFor('idle'));
      } else if (activeKind === 'hit') {
        this.jointRig.applyHit(actionK, activePower, this.hasActiveClipFor('hit'));
      } else if (activeKind === 'faint') {
        this.jointRig.applyFaint(actionK, this.hasActiveClipFor('faint'));
      } else if (activeKind === 'cheer') {
        this.jointRig.applyEntrance(0.24 + 0.5 * Math.abs(Math.sin(actionK * Math.PI * 1.5)), false, this.hasActiveClipFor('idle'));
      } else if (!activeKind && this.fidget && this.fidget.kind === 'roar') {
        this.jointRig.applyEntrance(0.22 + 0.56 * Math.min(1, this.fidget.t / this.fidget.dur), false, this.hasActiveClipFor('idle'));
      } else if (!activeKind && this.fidget && this.fidget.kind === 'paw') {
        this.jointRig.applyAttack('claw_punch', Math.min(1, this.fidget.t / this.fidget.dur), 0.7, this.hasActiveClipFor('idle'));
      } else if (activeKind) {
        this.jointRig.applyAttack(activeStyle, actionK, activePower, this.hasActiveClipFor('attack'));
      } else {
        this.jointRig.applyIdle(this.t, this.phase, this.hasActiveClipFor('idle'));
      }
      const posedBy: AnimState = activeKind === 'hit' || activeKind === 'faint' ? activeKind
        : activeKind && activeKind !== 'entrance' && activeKind !== 'cheer' ? 'attack' : 'idle';
      if (this.hasActiveClipFor(posedBy)) this.jointRig.resetSprings();
      else this.jointRig.settle(dt);
    }
  }

  /** Face a direction (world space, y ignored). */
  setFacing(yaw: number): void { this.facing = yaw; }
  get busy(): boolean { return !!this.action; }
  get isFainted(): boolean { return this.state === 'faint'; }
}

/** A few hundred body points in the model's own space, before any battle scaling. */
function sampleHull(root: THREE.Object3D): Float32Array {
  const pts: number[] = [], v = new THREE.Vector3(), m = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh && x.visible && x.geometry?.attributes.position) meshes.push(x); });
  const total = meshes.reduce((n, x) => n + x.geometry.attributes.position.count, 0);
  const step = Math.max(1, Math.floor(total / 420));
  for (const x of meshes) {
    m.multiplyMatrices(inv, x.matrixWorld);
    const pos = x.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += step) {
      if ((x as THREE.SkinnedMesh).isSkinnedMesh) x.getVertexPosition(i, v); else v.fromBufferAttribute(pos, i);
      v.applyMatrix4(m);
      if (Number.isFinite(v.x + v.y + v.z)) pts.push(v.x, v.y, v.z);
    }
  }
  return new Float32Array(pts);
}

const depths: number[] = [];
/** How far a body tilted about its feet dips below them, ignoring the odd whisker or tail tip. */
function hullLift(hull: Float32Array, pitch: number, roll: number): number {
  if (hull.length < 30 || Math.abs(pitch) + Math.abs(roll) < 0.015) return 0;
  // Y of R = Rx(pitch)·Rz(roll) applied to the point (yaw turns about the upright axis in between)
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  depths.length = 0;
  for (let i = 0; i < hull.length; i += 3) depths.push(cp * (sr * hull[i] + cr * hull[i + 1]) - sp * hull[i + 2]);
  depths.sort((a, b) => a - b);
  return Math.max(0, -depths[Math.floor(depths.length * 0.045)]);
}
