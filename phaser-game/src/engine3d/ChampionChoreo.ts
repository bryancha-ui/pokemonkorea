import type { ChoreoPose } from './CharacterModel';

// ── Champion Hwangeum's stage routine ────────────────────────────────────────
// The Golden One is an idol before he is a battler, so he opens a Championship
// match with two restrained stage gestures, then the ball. Keeping his feet,
// torso and facing planted prevents the old full-body dance from vibrating as
// different animation systems competed for the same rig.
//
// The track is TIME-keyed rather than beat-indexed, because a throw is not
// evenly spaced. Real throwing motion is slow to gather, explosively fast
// through release, then decelerates over a long follow-through — roughly
// 700ms of windup against 80ms of whip. Uniform beats are exactly what made
// the first version read as a puppet waving its arm.
//
// The throw follows the kinetic chain that makes a thrown ball look thrown:
//   weight back → front foot strides → HIPS open first → torso uncoils →
//   shoulder → elbow leads while the forearm still trails → forearm whips
//   through → release → follow-through across the body.
// The elbow lag is the important part: the forearm is still laid back at the
// moment the elbow is already driving forward, and it snaps through late.
//
// Purely presentational. No battle state is read or written here.

export const BALL_APPEARS = 2.80;   // he produces the ball into his hand
export const RELEASE_T    = 3.50;   // it leaves his fingers
export const ROUTINE_LENGTH = 4.30;

type Ease = 'smooth' | 'snap' | 'settle';

interface Key { t: number; ease?: Ease; pose: ChoreoPose }

const KEYS: Key[] = [
  // ── simple stage gestures: fixed feet, no hops or spins ──
  { t: 0.00, pose: { armLX: 0.05, armRX: -0.05, elbowL: -0.12, elbowR: -0.12 } },
  // A measured one-arm salute, then back to neutral.
  { t: 0.60, pose: { armRX: -1.35, armRZ: -0.28, elbowR: -0.45, armLX: 0.12, elbowL: -0.18, headTurn: -0.08 } },
  { t: 1.05, pose: { armLX: 0.05, armRX: -0.05, elbowL: -0.12, elbowR: -0.12 } },
  // Open both arms to the audience, then settle before the throw.
  { t: 1.65, pose: { armLX: -0.38, armLZ: 0.72, elbowL: -0.28, armRX: -0.38, armRZ: -0.72, elbowR: -0.28 } },
  { t: 2.15, pose: { armLX: 0.05, armRX: -0.05, elbowL: -0.12, elbowR: -0.12 } },

  // ── the throw ──
  // Smooth, grounded kinetic chain without micro-hops or abrupt 50ms spin whips.
  { t: 2.80, pose: { armRX: -0.88, armRZ: 0.18, elbowR: -1.75, armLX: -0.72, armLZ: -0.14, elbowL: -1.5, torsoTwist: 0.12, headTurn: -0.06, spin: 0.18 } },
  { t: 3.06, pose: { armRX: 0.46, armRZ: -0.52, elbowR: -1.18, armLX: -1.35, armLZ: -0.18, elbowL: -0.16, torsoTwist: 0.34, torsoTilt: 0.08, legRX: -0.22, legLX: 0.10, headTurn: -0.11, spin: 0.34 } },
  { t: 3.28, ease: 'settle', pose: { armRX: 1.38, armRZ: -0.82, armRY: -0.20, elbowR: -1.48, armLX: -1.48, armLZ: -0.26, elbowL: -0.12, torsoTwist: 0.48, torsoTilt: 0.14, legRX: -0.32, legLX: 0.24, headTurn: -0.13, spin: 0.42 } },
  { t: 3.40, pose: { armRX: 0.72, armRZ: -0.84, armRY: -0.10, elbowR: -1.82, armLX: -0.88, armLZ: 0.04, elbowL: -0.55, torsoTwist: 0.08, torsoTilt: 0.08, legLX: 0.36, legRX: -0.20, spin: 0.24 } },
  { t: 3.50, ease: 'snap', pose: { armRX: -1.52, armRZ: -0.18, elbowR: -0.12, armLX: -0.12, armLZ: 0.30, elbowL: -1.15, torsoTwist: -0.38, torsoTilt: -0.10, legLX: 0.30, legRX: -0.08, headTurn: 0.05, spin: -0.06 } },
  { t: 3.74, pose: { armRX: -0.45, armRZ: 0.62, armRY: 0.22, elbowR: -0.85, armLX: 0.24, armLZ: 0.38, elbowL: -0.52, torsoTwist: -0.52, torsoTilt: -0.18, legLX: 0.20, legRX: -0.32, headTurn: 0.10, spin: -0.18 } },
  { t: 4.02, ease: 'settle', pose: { armRX: -0.32, armRZ: 0.16, elbowR: -0.38, armLX: 0.08, armLZ: 0.14, elbowL: -0.24, torsoTwist: -0.14, torsoTilt: -0.04, legLX: 0.04, spin: -0.06 } },
  // proud stand
  { t: 4.30, pose: { armLX: 0.05, armRX: -0.05, elbowL: -0.12, elbowR: -0.12 } },
];

const FIELDS: (keyof ChoreoPose)[] = [
  'armLX', 'armLZ', 'armLY', 'elbowL',
  'armRX', 'armRZ', 'armRY', 'elbowR',
  'legLX', 'legRX', 'torsoTilt', 'torsoTwist',
  'headTilt', 'headTurn', 'hop', 'spin',
];

/** Ease in and out — the default, for dance poses that land and hold. */
function smooth(t: number): number { return t * t * t * (t * (t * 6 - 15) + 10); }
/** Fast out of the previous pose — used through the whip so the arm reads as
 *  accelerating rather than sliding. */
function snap(t: number): number { return 1 - Math.pow(1 - t, 2.6); }
/** Slow, weighted arrival — for the coil and the recovery. */
function settle(t: number): number { return 1 - Math.pow(1 - t, 3.4); }

function applyEase(kind: Ease | undefined, t: number): number {
  return kind === 'snap' ? snap(t) : kind === 'settle' ? settle(t) : smooth(t);
}

/**
 * Sample the routine at `t` seconds.
 * `release` is true on exactly the frame the ball leaves his hand;
 * `ballInHand` covers the window where it must be visible in his grip.
 */
export function sampleChampionIntro(t: number, prevT: number): {
  pose: ChoreoPose; release: boolean; ballInHand: boolean; done: boolean;
} {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
  const a = KEYS[i], b = KEYS[i + 1] ?? KEYS[KEYS.length - 1];
  const span = Math.max(1e-4, b.t - a.t);
  const k = applyEase(b.ease, Math.min(1, Math.max(0, (t - a.t) / span)));

  const pose: ChoreoPose = {};
  for (const f of FIELDS) {
    const av = a.pose[f] ?? 0, bv = b.pose[f] ?? 0;
    if (av !== 0 || bv !== 0) pose[f] = av + (bv - av) * k;
  }
  return {
    pose,
    release: prevT < RELEASE_T && t >= RELEASE_T,
    ballInHand: t >= BALL_APPEARS && t < RELEASE_T,
    done: t >= ROUTINE_LENGTH,
  };
}
