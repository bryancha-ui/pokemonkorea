import { runningFoot, type FootPose } from './RunGait';
import * as T from 'three';
import { bakeJoint } from './ModelBatch';
import { beginSurfaces, endSurfaces, Surf } from './CharacterSurface';
import { faceLine, facePatch, hairShell, joint, line, lock, oval, part, sculptFace, sculptHand, tailor, type Ring } from './CharacterSculpt';
import type { ChoreoPose, PlayerModel } from './CharacterModel';
import { FaceRig } from './FaceRig';

type Cycle = () => { bike: T.Group; wheels: T.Group[]; crank: T.Vector3 };
const ink = 0x231f2b,
  hair = 0x353638,
  white = 0xfffaf4,
  rose = 0xe89ab0,
  wine = 0x8b2635;

/**
 * Sculpted head & uncovered charcoal hair matched directly to official 2D
 * Korean school trainer art (`trainer_boy.png` & `trainer_girl.png`):
 *   • Boy: parted natural dark-charcoal hair with layered brow fringe & ahoge
 *   • Girl: uncovered dark-charcoal bangs, soft cheek-framing locks, and round
 *     low-mid back hair bun!
 */
function portrait(head: T.Group, girl: boolean, skin: number) {
  const shade = girl ? hair : 0x313235;
  const face = sculptFace(head, { skin, hair: shade, iris: girl ? 0x7d5248 : 0x5f4a40, girl });

  // Full uncovered charcoal hair volume + subtle specular sheen band
  oval(head, shade, 0, 0.058, -0.048, 0.322, 0.288, 0.256);
  oval(head, shade, 0, 0.108, 0.004, 0.32, 0.214, 0.302);
  for (const s of [-1, 1]) {
    lock(
      head,
      shade,
      0.038,
      [s * 0.107, 0.107, 0.053],
      [s * 0.133, 0.054, 0.036],
      [s * 0.127, -0.004, 0.04],
      [s * 0.114, girl ? -0.138 : -0.064, girl ? 0.098 : 0.053],
    );
    for (let i = 0; i < 4; i++) {
      const x = (0.024 + i * 0.032) * s;
      lock(
        head,
        i % 2 ? shade : 0x2d2e32,
        0.036,
        [x * 0.69, 0.125, -0.088],
        [x, 0.059, -0.137 + i * 0.008],
        [x, -0.014, -0.109 + i * 0.008],
        [x * 0.74, -0.106 + i * 0.012, -0.06],
      );
    }
  }
  lock(
    head,
    shade,
    0.052,
    [-0.068, 0.146, 0.054],
    [-0.061, 0.111, 0.108],
    [-0.009, 0.074, 0.149],
    [girl ? -0.024 : 0.023, girl ? 0.044 : 0.003, 0.148],
  );
  lock(head, shade, 0.054, [-0.039, 0.16, 0.073], [0.027, 0.118, 0.135], [0.083, 0.074, 0.123], [0.119, 0.025, 0.094]);
  lock(
    head,
    shade,
    0.038,
    [-0.062, 0.134, 0.08],
    [-0.108, 0.082, 0.08],
    [-0.126, 0.043, 0.065],
    [-0.138, -0.004, 0.044],
  );
  lock(head, shade, 0.022, [-0.016, 0.178, 0], [girl ? -0.055 : 0.05, 0.198, 0], [girl ? -0.058 : 0.032, 0.236, 0.01]);
  hairShell(head, shade, {
    center: [0, 0.075, -0.026], radii: [0.153, 0.137, 0.146],
    front: null, side: girl ? -0.03 : -0.02, back: girl ? -0.06 : -0.105, count: 24, sweep: 0.3, ragged: 0.03, flare: girl ? 0 : 0.03,
  });
  // Crown: long strands sweep from the parting into the fringe
  for (let i = 0; i < 9; i++) {
    const x = -0.105 + i * 0.027, k = Math.abs(i - 3) * 0.006;
    lock(head, i % 3 ? shade : 0x2b2c30, 0.024,
      [-0.03 + x * 0.25, 0.212, -0.02], [-0.02 + x * 0.62, 0.196 - k, 0.07], [x + 0.004, 0.142 - k, 0.128], [x + 0.016, 0.078 - (i % 2) * 0.016, 0.137 - Math.abs(x) * 0.32]);
  }

  if (girl) {
    // Girl's round low-mid back hair bun & subtle burgundy hair tie (`trainer_girl.png`)
    oval(head, wine, 0, -0.024, -0.152, 0.108, 0.108, 0.095);
    oval(head, shade, 0, -0.028, -0.205, 0.176, 0.168, 0.16);
    hairShell(head, shade, { center: [0, -0.028, -0.205], radii: [0.09, 0.087, 0.083], front: -0.085, side: -0.09, back: -0.085, count: 11, sweep: 0.9, ragged: 0.012 });
  }
  return new FaceRig(face, girl ? 0 : 1.54);
}

/**
 * 2D-faithful Korean student backpacks:
 *   • Girl (`trainer_girl.png`): pastel-pink & charcoal-black arched daypack
 *   • Boy (`trainer_boy.png`): white & sky-blue curved athletic sling pack
 */
function schoolBag(g: T.Group, girl: boolean) {
  const bag = joint(g, 0, 0.188, -0.132);
  if (girl) {
    oval(bag, 0x26272c, 0, 0.004, 0, 0.258, 0.308, 0.156);
    oval(bag, rose, 0, -0.015, -0.036, 0.228, 0.256, 0.118);
    oval(bag, 0x232429, 0, -0.072, -0.072, 0.194, 0.132, 0.068);
    line(bag, 0xf7bfd0, 0.0055, [-0.082, -0.024, -0.104], [0, 0.016, -0.108], [0.082, -0.024, -0.104]);
    for (const s of [-1, 1]) {
      line(
        g,
        0x26272c,
        0.014,
        [s * 0.098, 0.244, -0.125],
        [s * 0.112, 0.338, -0.025],
        [s * 0.116, 0.272, 0.075],
        [s * 0.102, 0.118, 0.085],
        [s * 0.124, 0.082, -0.055],
      );
    }
  } else {
    // Boy's sleek white & sky-blue curved diagonal sling pack (`trainer_boy.png`)
    oval(bag, 0xf4f7fb, 0.012, 0.006, 0, 0.246, 0.304, 0.152, -0.12);
    oval(bag, 0x62a8dc, 0.016, -0.012, -0.042, 0.208, 0.248, 0.104, -0.12);
    oval(bag, 0x2b3340, 0.014, 0.055, -0.075, 0.156, 0.042, 0.058, -0.12);
    // Diagonal padded white/charcoal sling strap across chest from left shoulder to right hip
    line(
      g,
      0x2c3038,
      0.0155,
      [-0.106, 0.265, -0.118],
      [-0.114, 0.342, -0.018],
      [-0.082, 0.268, 0.088],
      [0.012, 0.175, 0.098],
      [0.104, 0.085, 0.076],
      [0.122, 0.075, -0.068],
    );
    oval(g, 0xf2f5fa, -0.052, 0.236, 0.096, 0.042, 0.092, 0.022, 0.62);
  }
  bakeJoint(bag);
  return bag;
}

const MODEL_SCALE = 0.84;

export function schoolTrainer(design: 'girl' | 'boy', createBike: Cycle): PlayerModel {
  const girl = design === 'girl',
    skin = girl ? 0xffdbc5 : 0xf5cea6,
    blazer = 0x6f7278,
    blazerDark = 0x565960,
    knitVest = 0x2d2f34,
    boyTrousers = 0x3d3230,
    girlSkirt = 0x4b3b42;

  const group = new T.Group(),
    rig = joint(group),
    torso = joint(rig, 0, 0.606, 0),
    head = joint(torso, 0, 0.531, 0.006);
  rig.scale.setScalar(MODEL_SCALE);
  beginSurfaces([
    [skin, Surf.skin], [hair, Surf.hair], [0x313235, Surf.hair], [knitVest, Surf.knit],
    [0x26272c, Surf.leather], [0x232429, Surf.leather], [0x2b3340, Surf.leather], [0x2c3038, Surf.leather], [0x2c2e34, Surf.leather], [0x22242a, Surf.leather],
    [0x26282e, Surf.leather], [0x24262c, Surf.leather], [0xe6e8ee, Surf.leather], [0xc8342e, Surf.leather],
  ]);
  const face3D = portrait(head, girl, skin);

  // Tailored Korean slate-grey school blazer (`#6f7278`) over crisp white dress shirt
  tailor(torso, blazer, [
    [0.349, 0.056, 0.046],
    [0.324, 0.138, 0.079],
    [0.294, 0.158, 0.089],
    [0.196, 0.136, 0.091],
    [0.082, 0.126, 0.086],
    [-0.018, 0.142, 0.098],
    [-0.042, 0.14, 0.1],
    [-0.044, 0.001, 0.001],
  ]);
  oval(torso, skin, 0, 0.374, 0, 0.102, 0.128, 0.095);

  // White dress shirt V-front & boy's charcoal V-neck knit vest
  oval(torso, white, 0, 0.278, 0.052, 0.116, 0.154, 0.084);
  if (!girl) {
    oval(torso, knitVest, 0, 0.184, 0.056, 0.128, 0.21, 0.086);
    oval(torso, white, 0, 0.285, 0.062, 0.096, 0.112, 0.072);
  }

  // Crisp white shirt collar points + tailored slate blazer lapels
  for (const side of [-1, 1]) {
    line(
      torso,
      white,
      0.012,
      [side * 0.054, 0.344, 0.048],
      [side * 0.036, 0.304, 0.086],
      [side * 0.014, 0.292, 0.09],
    );
    line(
      torso,
      blazerDark,
      0.0115,
      [side * 0.076, 0.326, 0.066],
      [side * 0.062, 0.218, 0.091],
      [side * 0.044, 0.088, 0.092],
    );
  }

  // Burgundy-wine school tie (boy) or bow ribbon (girl) (`#8b2635`)
  oval(torso, wine, 0, 0.296, 0.094, 0.034, 0.03, 0.022);
  if (girl) {
    for (const s of [-1, 1]) {
      oval(torso, wine, s * 0.032, 0.296, 0.093, 0.046, 0.028, 0.018, -s * 0.28);
      lock(
        torso,
        wine,
        0.016,
        [s * 0.012, 0.288, 0.094],
        [s * 0.026, 0.238, 0.097],
        [s * 0.034, 0.194, 0.095],
      );
    }
  } else {
    lock(
      torso,
      wine,
      0.021,
      [0, 0.288, 0.095],
      [0, 0.222, 0.098],
      [0, 0.156, 0.095],
    );
  }

  // Front blazer buttons + iconic left-chest Poké Ball school crest!
  for (const by of [0.118, 0.056]) {
    oval(torso, 0x26282e, 0, by, 0.097, 0.018, 0.018, 0.01);
  }
  oval(torso, 0xc8342e, 0.076, 0.226, 0.089, 0.034, 0.034, 0.012);
  oval(torso, white, 0.076, 0.219, 0.09, 0.032, 0.017, 0.012);
  oval(torso, 0x22242a, 0.076, 0.226, 0.092, 0.035, 0.006, 0.012);
  oval(torso, white, 0.076, 0.226, 0.094, 0.011, 0.011, 0.012);

  const bag = schoolBag(torso, girl);
  const hem = joint(rig, 0, 0.661, 0);

  if (girl) {
    // Girl's dark plum-brown pleated school skirt (`#4b3b42`)
    tailor(
      hem,
      girlSkirt,
      [
        [0.012, 0.118, 0.092],
        [-0.045, 0.148, 0.115],
        [-0.145, 0.184, 0.146],
        [-0.195, 0.194, 0.154],
        [-0.198, 0.001, 0.001],
      ],
      0.048,
    );
  } else {
    // Boy's clean tailored blazer lower skirt/hip overlap
    tailor(
      hem,
      blazer,
      [
        [0.01, 0.122, 0.094],
        [-0.042, 0.134, 0.104],
        [-0.092, 0.138, 0.108],
        [-0.095, 0.001, 0.001],
      ],
      0.008,
    );
  }

  let rightForeRef: T.Group | null = null;
  const limbs = [-1, 1].map((side) => {
    const arm = joint(torso, side * 0.156, 0.296),
      fore = joint(arm, 0, -0.174),
      leg = joint(rig, side * 0.072, 0.604),
      calf = joint(leg, 0, -0.279),
      shoe = joint(calf, 0, -0.265);
    if (side > 0) rightForeRef = fore;

    // Tailored slate-grey blazer sleeves + white shirt cuff edge + dark cuff buttons
    tailor(arm, blazer, [
      [0.044, 0.001, 0.001],
      [0.038, 0.032, 0.032],
      [0.015, 0.049, 0.049],
      [-0.055, 0.051, 0.053],
      [-0.168, 0.047, 0.049],
      [-0.202, 0.025, 0.025],
    ]);
    tailor(fore, blazer, [
      [0.04, 0.02, 0.02],
      [0.015, 0.044, 0.045],
      [-0.136, 0.039, 0.041],
      [-0.148, 0.001, 0.001],
    ]);
    oval(fore, white, 0, -0.146, 0, 0.079, 0.024, 0.082);
    oval(fore, 0x24262c, side * 0.038, -0.118, -0.012, 0.012, 0.012, 0.012);
    oval(fore, 0x24262c, side * 0.038, -0.132, -0.012, 0.012, 0.012, 0.012);
    sculptHand(fore, skin, side, -0.152, 1);

    if (girl) {
      // Bare legs + crisp white crew socks (`trainer_girl.png`)
      tailor(leg, skin, [
        [0.033, 0.026, 0.03],
        [0.003, 0.056, 0.062],
        [-0.135, 0.053, 0.058],
        [-0.245, 0.046, 0.05],
        [-0.298, 0.038, 0.04],
      ]);
      tailor(calf, skin, [
        [0.039, 0.024, 0.03],
        [0.003, 0.046, 0.05],
        [-0.115, 0.043, 0.047],
        [-0.142, 0.038, 0.042],
        [-0.145, 0.001, 0.001],
      ]);
      tailor(calf, white, [
        [-0.125, 0.044, 0.048],
        [-0.195, 0.039, 0.043],
        [-0.232, 0.038, 0.042],
        [-0.236, 0.001, 0.001],
      ]);
    } else {
      // Boy's tailored espresso-brown school trousers (`#3d3230`, `trainer_boy.png`)
      tailor(leg, boyTrousers, [
        [0.033, 0.028, 0.033],
        [0.003, 0.062, 0.07],
        [-0.125, 0.061, 0.068],
        [-0.235, 0.055, 0.06],
        [-0.298, 0.045, 0.048],
      ]);
      tailor(calf, boyTrousers, [
        [0.039, 0.026, 0.034],
        [0.003, 0.053, 0.058],
        [-0.105, 0.05, 0.054],
        [-0.212, 0.047, 0.051],
        [-0.235, 0.046, 0.05],
        [-0.238, 0.001, 0.001],
      ]);
    }

    // Rounded knee: fills the gap that opens between thigh and shin in a deep bend
    oval(calf, girl ? skin : boyTrousers, 0, 0.004, 0.003, girl ? 0.087 : 0.099, girl ? 0.094 : 0.104, girl ? 0.096 : 0.108);

    // Crisp white Korean athletic sneakers + rubber outsole + twin black side stripes
    oval(shoe, 0x2c2e34, 0, -0.041, 0.028, 0.106, 0.026, 0.192);
    oval(shoe, white, 0, -0.014, 0.026, 0.101, 0.062, 0.182);
    oval(shoe, 0xe6e8ee, 0, -0.02, 0.088, 0.088, 0.038, 0.064);
    for (const sz of [0.008, 0.038]) {
      line(
        shoe,
        0x22242a,
        0.0055,
        [side * 0.048, -0.002, sz - 0.016],
        [side * 0.049, -0.028, sz + 0.018],
      );
    }

    for (const j of [arm, fore, leg, calf, shoe]) bakeJoint(j);
    const pedal = joint(rig);
    const board = part(pedal, new T.BoxGeometry(0.128, 0.023, 0.073), 0x5c3a21, 0, 0, 0);
    board.position.y = -0.061;
    part(pedal, new T.BoxGeometry(0.105, 0.015, 0.02), 0xe6b84c, 0, -0.06, -0.036);
    bakeJoint(pedal);
    return { side, arm, fore, leg, calf, shoe, pedal };
  });

  for (const j of [head, torso, hem]) bakeJoint(j);
  endSurfaces();

  let vehicle: ReturnType<Cycle> | undefined,
    riding = false,
    surfing = false;
  let yaw = 0,
    turnBank = 0,
    amount = 0,
    run = 0,
    crouchEase = 0,
    crouchTarget = 0,
    dodgeRollAmt = 0,
    throwAgeSec = -1,
    clock = girl ? 0 : 1.54,
    angle = 0.32,
    cycle = 0,
    lastSpeed = 0,
    drive = 0;
  const runFoot: FootPose = { z: 0, lift: 0, pitch: 0 };

  return {
    group,
    face3D,
    setHisuiAction(crouch, dodgeRoll, throwAge) {
      crouchTarget = crouch ? 1 : 0;
      dodgeRollAmt = dodgeRoll;
      throwAgeSec = throwAge;
    },
    setRiding(on) {
      riding = on;
      if (on && !vehicle) {
        vehicle = createBike();
        rig.add(vehicle.bike);
      }
      if (vehicle) vehicle.bike.visible = on;
    },
    setSurfing(on) {
      surfing = on;
      if (vehicle) vehicle.bike.visible = riding && !on;
    },
    face(dx, dz, dt) {
      if (Math.abs(dx) + Math.abs(dz) < 0.0001) {
        turnBank = T.MathUtils.damp(turnBank, 0, 10, dt);
        group.rotation.z = turnBank;
        return;
      }
      const diff = Math.atan2(dx, dz) - yaw;
      const wrapped = Math.atan2(Math.sin(diff), Math.cos(diff));
      const step = wrapped * (1 - Math.exp(-dt * 16));
      yaw += step;
      // Subtle athletic corner-banking lean into turns when running/cycling!
      const targetBank = T.MathUtils.clamp(-wrapped * 0.18 * (0.35 + run), -0.2, 0.2);
      turnBank = T.MathUtils.damp(turnBank, targetBank, 11, dt);
      group.rotation.y = yaw;
      group.rotation.z = turnBank;
    },
    setChoreo(pose: ChoreoPose) {
      const lArm = limbs[0], rArm = limbs[1];
      lArm.arm.rotation.set(pose.armLX ?? 0, pose.armLY ?? 0, pose.armLZ ?? 0);
      lArm.fore.rotation.set(pose.elbowL ?? 0, 0, 0);
      rArm.arm.rotation.set(pose.armRX ?? 0, pose.armRY ?? 0, pose.armRZ ?? 0);
      rArm.fore.rotation.set(pose.elbowR ?? 0, 0, 0);
      lArm.leg.rotation.set(pose.legLX ?? 0, 0, 0);
      rArm.leg.rotation.set(pose.legRX ?? 0, 0, 0);
      lArm.calf.rotation.set(0, 0, 0);
      rArm.calf.rotation.set(0, 0, 0);
      lArm.shoe.rotation.set(0, 0, 0);
      rArm.shoe.rotation.set(0, 0, 0);
      torso.rotation.set(0, pose.torsoTwist ?? 0, pose.torsoTilt ?? 0);
      head.rotation.set(0, pose.headTurn ?? 0, pose.headTilt ?? 0);
      rig.position.set(0, pose.hop ?? 0, 0);
      group.rotation.y = yaw + (pose.spin ?? 0);
    },
    rightHandWorld(out: T.Vector3) {
      if (!rightForeRef) return out.set(0, 1.0, 0);
      rightForeRef.updateWorldMatrix(true, false);
      return out.set(0, -0.188, 0).applyMatrix4(rightForeRef.matrixWorld);
    },
    rightHandAttach() {
      return rightForeRef ?? torso;
    },
    setWalk(phase, moving, dt, speed = 0) {
      clock += dt;
      const mounted = riding || surfing;
      crouchEase = T.MathUtils.damp(crouchEase, mounted ? 0 : crouchTarget, 12, dt);
      const sneak = mounted ? 0 : crouchEase;
      amount = T.MathUtils.damp(amount, moving ? 1 : 0, 12, dt);
      const targetRun = moving && !mounted && sneak < 0.25 ? T.MathUtils.smoothstep(speed, 4.15, 5.45) : 0;
      run = T.MathUtils.damp(run, targetRun, 9.5, dt);

      if (moving) {
        angle += dt * (7.5 + speed * 0.45);
        cycle = phase;
      } else {
        // Settle stride phase smoothly toward neutral stance so legs never freeze mid-split
        const nearestPi = Math.round(cycle / Math.PI) * Math.PI;
        cycle = T.MathUtils.damp(cycle, nearestPi, 9, dt);
      }

      // Lean into the first strides and sit back when braking
      const push = T.MathUtils.clamp(((moving ? speed : 0) - lastSpeed) / Math.max(dt, 0.004), -24, 24);
      lastSpeed = moving ? speed : 0;
      drive = T.MathUtils.damp(drive, mounted ? 0 : push * 0.0105, 9, dt);

      const sinC = Math.sin(cycle);
      const cosC = Math.cos(cycle);
      const wave = sinC * amount;

      // Natural human gait vertical trajectory:
      //   • Walk: inverted-pendulum rise over mid-stance (cos(2*cycle) < 0 → highest at single-leg pass, lowest at double support)
      //   • Run: sinks onto the loaded leg at mid-stance, highest while both feet are in the air
      const walkVertical = 0.011 * (-Math.cos(2 * cycle));
      const runVertical = -0.032 * Math.cos(2 * cycle - 0.12);
      const gaitBob = T.MathUtils.lerp(walkVertical, runVertical, run) * amount;
      // Subtle lateral hip weight shift over stance foot (`side > 0` right stance when sinC < 0)
      const lateralHipSway = -sinC * T.MathUtils.lerp(0.011, 0.006, run) * amount * (1 - sneak * 0.5);

      const basePelvisY = T.MathUtils.lerp(0.592, 0.57, run * amount) - sneak * 0.142;
      const y = surfing ? 0.88 / MODEL_SCALE : riding ? 0.606 : basePelvisY + gaitBob;
      const z = riding ? -0.064 : 0.018 * run * amount + sneak * 0.032;

      // Relaxed upright posture when walking (0.024 rad ≈ 1.4°), athletic forward drive when sprinting (0.175 rad ≈ 10°)
      const tilt = riding
        ? 0.305
        : surfing
          ? 0.12
          : sneak * 0.34 + (T.MathUtils.lerp(0.024, 0.2, run) + 0.022 * run * Math.cos(2 * cycle - 0.5)) * amount + drive;
      const idleBreath = (1 - amount * 0.75) * Math.sin(clock * 2.15);
      const idleWeightShift = (1 - amount) * Math.sin(clock * 0.95) * 0.006;

      torso.position.set(lateralHipSway + idleWeightShift, y + 0.004 * idleBreath, z);
      const torsoTwist = T.MathUtils.lerp(0.088, 0.23, run);
      const torsoRoll = T.MathUtils.lerp(0.026, 0.048, run);
      torso.rotation.set(
        tilt,
        -torsoTwist * wave + (throwAgeSec >= 0 ? (0.35 - throwAgeSec / 0.38) * 0.55 : 0),
        -torsoRoll * wave + idleWeightShift * 1.4,
      );

      // Head horizon stabilization: counter-rotates torso pitch/twist/roll so gaze stays level & natural
      head.rotation.set(
        face3D.headPitch - tilt * 0.86 + 0.014 * Math.sin(clock * 2.0) + 0.02 * run * amount * Math.cos(2 * cycle - 0.9),
        torsoTwist * 0.88 * wave + 0.032 * (1 - amount * 0.7) * Math.sin(clock * 1.08),
        torsoRoll * 0.78 * wave - turnBank * 0.35,
      );

      // Secondary lag on backpack
      const bagBounce = T.MathUtils.lerp(Math.sin(2 * cycle - 0.72), -Math.cos(2 * cycle - 1.05), run) * amount;
      bag.position.set(0, 0.188 + (0.0035 + 0.011 * run) * bagBounce, -0.132 - 0.005 * run * Math.max(0, -bagBounce));
      bag.rotation.set(
        (0.022 + 0.055 * run) * bagBounce - 0.04 * run * amount,
        0.032 * run * wave,
        -0.028 * run * wave,
      );

      // Pleated skirt / blazer hem follow-through
      hem.position.set(lateralHipSway + idleWeightShift, y + 0.055, z);
      hem.rotation.set(
        mounted ? -0.82 : -T.MathUtils.lerp(0.028, girl ? 0.34 : 0.115, run) * amount - sneak * 0.2,
        T.MathUtils.lerp(0.068, girl ? 0.34 : 0.13, run) * wave,
        T.MathUtils.lerp(0.022, 0.042, run) * wave,
      );
      hem.scale.set(mounted ? 1.14 : 1, 1, mounted ? 1.29 : 1 + amount * T.MathUtils.lerp(0.055, girl ? 0.46 : 0.135, run));

      face3D.update(dt);
      if (vehicle && riding) for (const wheel of vehicle.wheels) wheel.rotation.x = angle * 2.3;

      if (!mounted && dodgeRollAmt > 0) {
        const arc = Math.sin(dodgeRollAmt * Math.PI);
        rig.position.set(0, 0.34 * arc, 0);
        rig.rotation.x = dodgeRollAmt * Math.PI * 2;
      } else {
        rig.position.set(0, 0, 0);
        rig.rotation.x = 0;
      }

      for (const { side, arm, fore, leg, calf, shoe, pedal } of limbs) {
        pedal.visible = riding;
        const legPhase = cycle + (side > 0 ? 0 : Math.PI);
        const s = Math.sin(legPhase);
        const c = Math.cos(legPhase);
        const armSwing = s * amount;

        if (mounted) {
          arm.rotation.set(-0.78, 0, side * 0.095);
          fore.rotation.set(-0.99, 0, 0);
        } else if (dodgeRollAmt > 0) {
          arm.rotation.set(-1.15, 0, side * 0.16);
          fore.rotation.set(-1.35, 0, 0);
        } else if (side > 0 && throwAgeSec >= 0 && throwAgeSec < 0.38) {
          const tp = T.MathUtils.clamp(throwAgeSec / 0.38, 0, 1);
          arm.rotation.set(-2.25 + tp * 2.95, -0.18 + tp * 0.25, 0.22);
          fore.rotation.set(-0.95 + tp * 0.78, 0, 0);
        } else {
          // Relaxed natural arm pendulum while walking; compact 95° bent-elbow pump while sprinting!
          const armAmp = T.MathUtils.lerp(0.38, 0.86, run) * (1 - sneak * 0.35);
          const armBias = T.MathUtils.lerp(0.03, 0.14, run) * amount - sneak * 0.25;
          // Note: arm swings forward when `armSwing < 0` (`arm.rotation.x < 0`? Wait: `-armSwing * armAmp` -> forward when `armSwing > 0`!)
          // Bend elbow naturally MORE on forward swing (`armSwing > 0`) and extend smoothly on backswing (`armSwing < 0`)!
          const forwardArm = Math.max(0, armSwing);
          const backArm = Math.max(0, -armSwing);
          const walkElbow = -0.16 - 0.18 * forwardArm + 0.08 * backArm;
          // The elbow closes as the fist comes up and opens as it drives past the hip
          const runElbow = -1.62 - 0.34 * s + 0.1 * c;
          const targetElbow = T.MathUtils.lerp(walkElbow, runElbow, run) - sneak * 0.35;

          const crossYaw = -side * T.MathUtils.lerp(0.04, 0.24, run) * forwardArm - side * 0.05 * run * amount;
          const shoulderOut = side * (0.072 + 0.042 * run * amount + 0.02 * run * Math.abs(armSwing) + sneak * 0.05);
          const runArm = (0.2 - 0.8 * Math.sin(legPhase - 0.1) - 0.07 * Math.sin(2 * legPhase)) * amount;
          arm.rotation.set(
            T.MathUtils.lerp(-armSwing * armAmp + armBias, runArm, run),
            crossYaw - side * 0.16 * run * amount,
            shoulderOut,
          );
          fore.rotation.set(T.MathUtils.lerp(-0.11 - sneak * 0.38, targetElbow, amount), 0, -side * 0.04 * run * amount);
        }

        leg.position.set(
          lateralHipSway + idleWeightShift + side * (mounted ? 0.095 : 0.069 + sneak * 0.014),
          y - 0.008 * c * run * amount,
          z - 0.02 * s * run * amount,
        );
        let dy: number;
        let dz: number;
        let anklePitch = 0;

        if (mounted) {
          dy = (riding ? 0.295 + 0.066 * side * Math.sin(angle) : 0.54) + 0.069 - y;
          dz = (riding ? 0.012 + 0.066 * side * Math.cos(angle) : 0.174) - z;
          if (riding) pedal.position.set(leg.position.x, y + dy, z + dz);
        } else if (dodgeRollAmt > 0) {
          dy = -0.24;
          dz = 0.12;
        } else {
          // 2-bone IK foot target with authentic heel-recovery curl in sprint & crisp heel-to-toe roll in walk
          const swingGate = Math.max(0, -c);
          const earlySwing = Math.max(0, s) * swingGate;   // toe-off → mid-swing heel fold
          const lateSwing = Math.max(0, -s) * swingGate;     // mid-swing → heel strike extension

          const foot = runningFoot(legPhase, runFoot);
          const walkZ = -0.188 * (1 - sneak * 0.22) * s - 0.025 * earlySwing;
          dz = T.MathUtils.lerp(walkZ, foot.z - leg.position.z, run) * amount - side * sneak * 0.032;

          const walkLift = 0.078 * swingGate + 0.028 * earlySwing;
          const footLift = T.MathUtils.lerp(walkLift, foot.lift, run) * amount;
          dy = 0.055 + footLift - leg.position.y;

          // Dorsiflexion (+ toes up) before heel strike; plantarflexion (- toes point) on push-off!
          const pushOffToe = Math.max(0, s) * (1 - 0.3 * swingGate) * 0.28;
          const heelStrikeDorsi = -lateSwing * 0.26 - Math.max(0, -s) * Math.max(0, c) * 0.11;
          anklePitch = T.MathUtils.lerp(pushOffToe + heelStrikeDorsi, foot.pitch, run) * amount;
        }

        let r = Math.hypot(dy, dz);
        const maxReach = mounted ? 0.54 : 0.536;
        if (r > maxReach) {
          const scale = maxReach / r;
          dy *= scale;
          dz *= scale;
          r = maxReach;
        }
        r = Math.max(0.16, r);
        const bend = Math.acos(T.MathUtils.clamp((r * r + 0.279 ** 2 - 0.265 ** 2) / (2 * r * 0.279), -1, 1));
        leg.rotation.x = Math.atan2(-dz, -dy) - bend;
        // Running feet land close to the centre line
        leg.rotation.z = -lateralHipSway * 0.45 - side * 0.06 * run * amount;
        calf.rotation.x =
          Math.PI - Math.acos(T.MathUtils.clamp((0.279 ** 2 + 0.265 ** 2 - r * r) / (2 * 0.279 * 0.265), -1, 1));
        shoe.rotation.x = -(leg.rotation.x + calf.rotation.x) + anklePitch;
      }
    },
  };
}
