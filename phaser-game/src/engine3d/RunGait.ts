/**
 * Foot path of one running stride, as seen from the hip.
 *
 * A run is not a faster walk: each foot is on the ground for only a quarter of
 * the stride, there are two moments when both feet are in the air, and the free
 * leg folds up behind the body before the knee drives through. A sine wave can't
 * describe that, so the ankle follows keyed positions instead and two-bone IK
 * bends the knee to reach them.
 */

/** Share of a stride that one foot spends on the ground. */
export const RUN_CONTACT = 0.26;

/** u: 0 = foot strike … RUN_CONTACT = toe-off … 1 = next strike. */
const KEYS: ReadonlyArray<readonly [u: number, z: number, lift: number, pitch: number]> = [
  [0.000, 0.135, 0.000, -0.08],   // strikes just ahead of the hip, toes a touch up
  [0.080, 0.005, 0.000, 0.00],    // flat and loaded
  [0.170, -0.150, 0.014, 0.24],   // heel peels
  [0.260, -0.292, 0.078, 0.78],   // toe-off behind the body
  [0.375, -0.335, 0.196, 1.18],   // follow-through
  [0.510, -0.172, 0.292, 1.26],   // heel folded under the seat
  [0.650, 0.060, 0.256, 0.80],    // knee drives through
  [0.800, 0.246, 0.160, 0.20],    // shin unfolds
  [0.925, 0.222, 0.046, -0.14],   // foot starts back before it lands
];

export interface FootPose { z: number; lift: number; pitch: number }

function sample(u: number, channel: 1 | 2 | 3): number {
  const n = KEYS.length;
  let i = n - 1;
  while (i > 0 && KEYS[i][0] > u) i--;
  const at = (k: number): [number, number] => {
    const wrap = Math.floor(k / n), key = KEYS[k - wrap * n];
    return [key[0] + wrap, key[channel]];
  };
  const [u0, p0] = at(i - 1), [u1, p1] = at(i), [u2, p2] = at(i + 1), [u3, p3] = at(i + 2);
  const span = u2 - u1, t = (u - u1) / span;
  const m1 = ((p2 - p0) / (u2 - u0)) * span, m2 = ((p3 - p1) / (u3 - u1)) * span;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2 + (t3 - t2) * m2;
}

/** `phase` in radians; the foot passes under the hip near 0, as in the walk cycle. */
export function runningFoot(phase: number, out: FootPose): FootPose {
  const turn = phase / (Math.PI * 2) + RUN_CONTACT / 2;
  const u = turn - Math.floor(turn);
  out.z = sample(u, 1);
  out.lift = Math.max(0, sample(u, 2));
  out.pitch = sample(u, 3);
  return out;
}

/** Radians of stride per second. Runs keep gaining cadence, so feet slide less. */
export function strideRate(speed: number): number {
  const base = 3.1 + speed * 1.52;
  return base < 14 ? base : Math.min(17.4, 14 + (base - 14) * 0.9);
}
