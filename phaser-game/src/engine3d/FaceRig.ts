import * as THREE from 'three';
import type { FaceMood } from '../systems/DialogueEmotion';

// ── Facial acting for the sculpted 3D people ─────────────────────────────────
// Eyes, brows and mouth are separate nodes. A mood sets target poses, speech
// drives visemes, and everything is damped so expressions flow into each other.

export interface FaceParts {
  eyes: THREE.Object3D;
  /** Closed lids, shown in place of the eyes at the bottom of a blink. */
  lids?: THREE.Object3D;
  brows: { node: THREE.Object3D; side: number; pivotX: number }[];
  /** Thin lip line: centre plus two corners that rise and fall. */
  lip: THREE.Object3D;
  corners: { node: THREE.Object3D; side: number }[];
  /** Dark mouth interior, hidden while the lips are closed. */
  cavity: THREE.Object3D;
  /** Characters drawn with permanently closed eyes keep them that way. */
  eyesClosed?: boolean;
}

interface Pose {
  /** Brow height, and tilt (+ = inner ends down, angry). */
  browY: number; browTilt: number;
  eye: number; smile: number; open: number; pitch: number;
}

const POSES: Record<FaceMood, Pose> = {
  neutral:    { browY: 0,       browTilt: 0,     eye: 1,    smile: 0.32, open: 0,    pitch: 0 },
  happy:      { browY: 0.006,   browTilt: -0.10, eye: 0.9, smile: 1,    open: 0.30, pitch: -0.05 },
  angry:      { browY: -0.009,  browTilt: 0.42,  eye: 0.80, smile: -0.8, open: 0.10, pitch: 0.08 },
  sad:        { browY: 0.002,   browTilt: -0.38, eye: 0.70, smile: -0.9, open: 0,    pitch: 0.16 },
  surprised:  { browY: 0.016,   browTilt: -0.12, eye: 1.18, smile: 0,    open: 0.85, pitch: -0.09 },
  worried:    { browY: 0.006,   browTilt: -0.30, eye: 1.02, smile: -0.5, open: 0.08, pitch: 0.05 },
  determined: { browY: -0.006,  browTilt: 0.26,  eye: 0.90, smile: 0.25, open: 0,    pitch: 0.02 },
};

const damp = THREE.MathUtils.damp;

export class FaceRig {
  /** Extra head pitch / roll the body rig adds on top of its own motion. */
  headPitch = 0;
  headRoll = 0;
  /** 0..1 smoothed speech energy, also used for hand gestures. */
  talk = 0;

  private mood: FaceMood = 'neutral';
  private speaking = false;
  private readonly now: Pose = { ...POSES.neutral };
  private readonly rest: Map<THREE.Object3D, THREE.Vector3>;
  private viseme = 0;
  private visemeGoal = 0;
  private visemeTimer = 0;
  private clock: number;
  private blinkIn: number;
  private blinkAge = 1;

  constructor(private readonly parts: FaceParts, seed = 0) {
    this.clock = seed;
    this.blinkIn = 0.6 + (seed % 3);
    this.rest = new Map([...parts.brows, ...parts.corners].map(p => [p.node, p.node.position.clone()]));
    this.update(1 / 60);
  }

  perform(mood: FaceMood, speaking: boolean): void {
    this.mood = mood;
    this.speaking = speaking;
  }

  update(dt: number): void {
    this.clock += dt;
    const { now, parts } = this;
    const goal = POSES[this.mood];
    // Eyes and brows react first, the mouth follows.
    now.browY = damp(now.browY, goal.browY, 13, dt);
    now.browTilt = damp(now.browTilt, goal.browTilt, 13, dt);
    now.eye = damp(now.eye, goal.eye, 15, dt);
    now.smile = damp(now.smile, goal.smile, 9, dt);
    now.open = damp(now.open, goal.open, 9, dt);
    now.pitch = damp(now.pitch, goal.pitch, 6, dt);
    this.talk = damp(this.talk, this.speaking ? 1 : 0, 9, dt);

    // Syllables: a new mouth opening every 70–150 ms, with occasional closures.
    this.visemeTimer -= dt;
    if (this.visemeTimer <= 0) {
      this.visemeTimer = 0.07 + Math.random() * 0.08;
      this.visemeGoal = this.speaking && Math.random() > 0.2 ? 0.3 + Math.random() * 0.7 : 0;
    }
    this.viseme = damp(this.viseme, this.visemeGoal, 28, dt);

    // Irregular blinks, sometimes double.
    this.blinkIn -= dt;
    this.blinkAge += dt;
    if (this.blinkIn <= 0) {
      this.blinkAge = 0;
      this.blinkIn = Math.random() < 0.16 ? 0.24 : 1.8 + Math.random() * 3.6;
    }
    const lid = this.blinkAge < 0.06 ? 1 - this.blinkAge / 0.06 : Math.min(1, (this.blinkAge - 0.06) / 0.10);
    if (!parts.eyesClosed) {
      // Squashing an eye flat reads as a glare, so a blink swaps to soft closed lids
      const shut = !!parts.lids && lid < 0.62;
      if (parts.lids) parts.lids.visible = shut;
      parts.eyes.visible = !shut;
      parts.eyes.scale.y = Math.max(0.06, now.eye * (parts.lids ? 0.8 + 0.2 * lid : lid));
    }

    const accent = this.talk * this.viseme * 0.005;       // brows bounce on stressed syllables
    for (const { node, side, pivotX } of parts.brows) {
      const angle = side * now.browTilt;
      const home = this.rest.get(node)!;
      node.rotation.z = angle;
      // Rotate about the brow itself, not the head's centre line.
      node.position.set(
        home.x + pivotX * (1 - Math.cos(angle)),
        home.y + now.browY + accent - pivotX * Math.sin(angle),
        home.z,
      );
    }
    const open = Math.min(1, now.open * (1 - this.talk * 0.6) + this.viseme * this.talk);
    parts.cavity.visible = open > 0.06;
    parts.cavity.scale.set(0.72 + 0.28 * Math.abs(now.smile) - open * 0.12, Math.max(0.05, open), 1);
    parts.lip.scale.x = 1 - open * 0.15;
    for (const { node, side } of parts.corners) {
      const home = this.rest.get(node)!;
      node.position.set(home.x + side * now.smile * 0.0025, home.y + now.smile * 0.0055 - open * 0.004, home.z);
      node.rotation.z = side * now.smile * 0.62;
    }
    this.headPitch = now.pitch + Math.sin(this.clock * 5.2) * 0.028 * this.talk;
    this.headRoll = Math.sin(this.clock * 2.3) * 0.03 * this.talk;
  }
}
