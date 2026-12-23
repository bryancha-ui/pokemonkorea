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
    kind: MoveCategory | 'combo' | 'flight' | 'hit' | 'faint';
    jointStyle: AttackJointStyle;
    t: number;
    dur: number;
    dir: THREE.Vector3;
    power: number;
  } | null = null;
  private baseY = 0;
  private facing = 0;
  private footprintHalfW = 0.28;
  private footprintHalfD = 0.28;
  private onImpact: (() => void) | null = null;
  private impactAt = 0;
  private impactFired = false;

  constructor(root: THREE.Object3D, animations?: THREE.AnimationClip[]) {
    this.root = root;
    this.facing = root.rotation.y;
    const box = new THREE.Box3().setFromObject(root);
    if (!box.isEmpty()) {
      const sz = box.getSize(new THREE.Vector3());
      if (Number.isFinite(sz.x) && sz.x > 0) this.footprintHalfW = Math.min(0.95, Math.max(0.16, sz.x * 0.44));
      if (Number.isFinite(sz.z) && sz.z > 0) this.footprintHalfD = Math.min(0.95, Math.max(0.16, sz.z * 0.44));
    }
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
    const dur = category === 'physical' ? 0.62 : category === 'special' ? 0.74 : 0.56;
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
    this.impactAt = category === 'physical' ? 0.45 : 0.4;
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

  /** React to taking a hit with clean recoil without body squash distortion. */
  hit(power = 1): void {
    this.action = {
      kind: 'hit',
      jointStyle: 'kick_charge',
      t: 0,
      dur: 0.40,
      dir: new THREE.Vector3(0, 0, 1),
      power: Math.max(0.5, Math.min(1.35, power)),
    };
    this.state = 'hit';
    this.play('hit', true);
  }

  faint(): void {
    this.action = {
      kind: 'faint',
      jointStyle: 'kick_charge',
      t: 0,
      dur: 0.95,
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

    const idleSway = Math.sin(this.t * 1.1 + this.phase) * 0.022;

    let offX = 0, offZ = 0, offY = 0;
    let pitch = 0, roll = 0, yaw = 0;
    let actionK = 0;
    let activeKind: NonNullable<typeof this.action>['kind'] | null = null;
    let activeStyle: AttackJointStyle = 'kick_charge';
    let activePower = 1;

    const a = this.action;
    if (a) {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      actionK = k;
      activeKind = a.kind;
      activeStyle = a.jointStyle;
      activePower = a.power;

      if (a.kind === 'physical') {
        const wind = k < 0.24 ? Math.sin((k / 0.24) * Math.PI * 0.5) : 0;
        const surge = k >= 0.24 && k < 0.62
          ? Math.sin(((k - 0.24) / 0.38) * Math.PI * 0.5)
          : k >= 0.62
            ? Math.cos(((k - 0.62) / 0.38) * Math.PI * 0.5)
            : 0;
        const stepBack = wind * 0.22 * a.power;
        const lunge = Math.sin(Math.min(1, surge) * Math.PI * 0.5) * 1.24 * a.power;
        offX = a.dir.x * (lunge - stepBack);
        offZ = a.dir.z * (lunge - stepBack);
        offY = surge * 0.24 * a.power;
        pitch = wind * 0.08 - surge * 0.16;
      } else if (a.kind === 'combo') {
        const enter = k < 0.16 ? Math.sin((k / 0.16) * Math.PI * 0.5) : 1;
        const retreat = k > 0.82 ? Math.cos(((k - 0.82) / 0.18) * Math.PI * 0.5) : 1;
        const forward = Math.max(0, enter * retreat);
        const sideX = -a.dir.z, sideZ = a.dir.x;
        const weave = Math.sin(k * Math.PI * 8) * 0.20 * forward * a.power;
        const strike = Math.abs(Math.sin(k * Math.PI * 4));
        const lunge = (1.12 + strike * 0.22) * forward * a.power;
        offX = a.dir.x * lunge + sideX * weave;
        offZ = a.dir.z * lunge + sideZ * weave;
        offY = strike * 0.16 * forward * a.power;
        pitch = -0.12 * forward - strike * 0.06;
        yaw = Math.sin(k * Math.PI * 8) * 0.14 * forward;
        roll = -Math.sin(k * Math.PI * 8) * 0.06 * forward;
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
        const charge = k < 0.40 ? Math.sin((k / 0.40) * Math.PI * 0.5) : 0;
        const release = k >= 0.40 ? Math.sin(((k - 0.40) / 0.60) * Math.PI) : 0;
        const back = charge * 0.28 * a.power;
        const push = release * 0.44 * a.power;
        offX = a.dir.x * (push - back);
        offZ = a.dir.z * (push - back);
        offY = charge * 0.12;
        pitch = charge * 0.08 - release * 0.14;
      } else if (a.kind === 'status') {
        offY = Math.abs(Math.sin(k * Math.PI * 2)) * 0.20;
        yaw = Math.sin(k * Math.PI * 4) * 0.18;
      } else if (a.kind === 'hit') {
        const shake = Math.sin(k * Math.PI * 6) * (1 - k);
        offX = -a.dir.x * 0.30 * (1 - k) + shake * 0.09;
        offZ = -a.dir.z * 0.30 * (1 - k);
        pitch = 0.10 * (1 - k);
        roll = shake * 0.10;
      } else if (a.kind === 'faint') {
        const fall = k * k * (3 - 2 * k);
        roll = fall * Math.PI * 0.44;
        offY = 0;
      }

      if (!this.impactFired && this.onImpact && k >= this.impactAt) {
        this.impactFired = true;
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
    }

    const bobAmp = this.baseY > 0.05 ? 0.036 : 0.008;
    const bobSpeed = this.baseY > 0.05 ? 2.4 : 2.1;
    const positiveBob = this.action ? 0 : (Math.sin(this.t * bobSpeed + this.phase) + 1) * bobAmp;
    const tiltClearance = scale * (
      Math.abs(Math.sin(roll)) * this.footprintHalfW
      + Math.abs(Math.sin(pitch)) * this.footprintHalfD
    );
    const groundedY = Math.max(this.baseY, this.baseY + offY + positiveBob) + tiltClearance;
    this.root.position.set(offX, groundedY, offZ);
    this.root.rotation.set(pitch, this.facing + yaw + (this.action ? 0 : idleSway), roll);

    // Keep scale 100% uniform (isotropic) so rotated child bones never undergo
    // non-uniform parent scale shearing (S * R * S^-1).
    const uniformPulse = this.action ? 1 : 1 + Math.sin(this.t * 2.3 + this.phase) * 0.008;
    this.root.scale.setScalar(scale * uniformPulse);

    if (this.jointRig) {
      if (activeKind === 'hit') {
        this.jointRig.applyHit(actionK, activePower, this.hasActiveClipFor('hit'));
      } else if (activeKind === 'faint') {
        this.jointRig.applyFaint(actionK, this.hasActiveClipFor('faint'));
      } else if (activeKind) {
        this.jointRig.applyAttack(activeStyle, actionK, activePower, this.hasActiveClipFor('attack'));
      } else {
        this.jointRig.applyIdle(this.t, this.phase, this.hasActiveClipFor('idle'));
      }
    }
  }

  /** Face a direction (world space, y ignored). */
  setFacing(yaw: number): void { this.facing = yaw; }
  get busy(): boolean { return !!this.action; }
  get isFainted(): boolean { return this.state === 'faint'; }
}
