import * as THREE from 'three';
import { schoolTrainer } from './SchoolTrainer';
import { bakeJoint } from './ModelBatch';
import { toonMat } from './Props';

/** Walk-cycle head roll (rad) and neck pivot height. */
const HEAD_ROLL = 0.011;
const NECK_Y = 0.74;

const SKIN = 0xf0c8a0;
const BACKPACK = 0xe86fa0;

/** Keyframed limb pose for choreographed 3D battle intros, cutscenes & Poké Ball throws. */
import { FaceRig } from './FaceRig';
import { beginSurfaces, endSurfaces, Surf } from './CharacterSurface';
import { coatTails, drape, girdle, hairShell, lock, sculptFace, sculptHand, tailor, type Ring } from './CharacterSculpt';
import { performanceProfile } from './PerformanceProfile';

export interface ChoreoPose {
  armLX?: number; armLZ?: number; armLY?: number; elbowL?: number; wristLX?: number;
  armRX?: number; armRZ?: number; armRY?: number; elbowR?: number; wristRX?: number;
  legLX?: number; legRX?: number; kneeLX?: number; kneeRX?: number;
  torsoTilt?: number;    // lean, rotation.z
  torsoTwist?: number;   // rotation.y
  headTilt?: number;
  headTurn?: number;
  hop?: number;          // vertical offset of the whole figure
  spin?: number;         // yaw added on top of the facing direction
}

export interface PlayerModel {
  group: THREE.Group;
  /** Expression and lip-sync controls. */
  face3D?: FaceRig;
  /** phase advances while moving; moving=false eases limbs back to rest. */
  setWalk(phase: number, moving: boolean, dt: number, speed?: number): void;
  /** smoothly turn to face a world-space direction (dx, dz). */
  face(dx: number, dz: number, dt: number): void;
  /** Drive the limbs directly from a keyframed pose. */
  setChoreo?(pose: ChoreoPose): void;
  /** World-space position of the right hand — where a thrown ball leaves from. */
  rightHandWorld?(out: THREE.Vector3): THREE.Vector3;
  /** The right hand/wrist node, so a held Poké Ball rides the hand until release. */
  rightHandAttach?(): THREE.Object3D;
  /** Optional vehicle pose used by the protagonist's true-3D bicycle. */
  setRiding?(riding: boolean): void;
  /** Water-mount pose: the hero sits on the Surf Pokémon instead of walking. */
  setSurfing?(surfing: boolean): void;
  /** Real-time field action pose: stealth crouch, 360° dodge roll, and overhand ball throw. */
  setHisuiAction?(crouch: boolean, dodgeRoll: number, throwAge: number): void;
}

function box(w: number, h: number, d: number, color: number): THREE.Mesh {
  const r = Math.max(0.002, Math.min(w, h) * 0.16);
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const bevel = Math.min(r * 0.45, d * 0.18);
  const depth = Math.max(0.001, d - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    steps: 1,
    curveSegments: 2,
    bevelEnabled: bevel > 0.001,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, toonMat(color));
}

function ellipsoid(w: number, h: number, d: number, color: number, detail = 14): THREE.Mesh {
  if (!performanceProfile().constrained) detail = Math.round(detail * (Math.max(w, h, d) > 0.09 ? 1.45 : 1));
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, detail, Math.max(8, detail - 4)), toonMat(color));
  mesh.scale.set(w, h, d);
  return mesh;
}

function capsule(w: number, h: number, d: number, color: number): THREE.Mesh {
  const radius = Math.max(0.008, Math.min(w, d) * 0.5);
  const body = Math.max(0.001, h - radius * 2);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, body, 6, 18), toonMat(color));
  mesh.scale.set(w / (radius * 2), 1, d / (radius * 2));
  return mesh;
}

function cylinder(rt: number, rb: number, h: number, color: number, segments = 10): THREE.Mesh {
  const round = Math.max(rt, rb) > 0.04 && segments > 8 && !performanceProfile().constrained ? 28 : segments;
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, round), toonMat(color));
}

function tube(color: number, radius: number, ...pts: [number, number, number][]): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 3, radius, 6, false), toonMat(color));
}

/** Head of a townsperson: the shared sculpted face plus the hair its profile asks for. */
function portrait(
  headArt: THREE.Group,
  skin: number,
  hair: number,
  width: number,
  opts: {
    iris?: number;
    girl?: boolean;
    /** Hat covers the crown: only the hair below it is made. */
    covered?: boolean;
    hooded?: boolean;
    style?: string;
    beard?: 'goatee' | 'full' | 'mustache';
    earrings?: number;
    eyesClosed?: boolean;
    hairHighlight?: number;
  } = {},
) {
  const girl = !!opts.girl, style = opts.style ?? (girl ? 'plain' : 'short');
  const head = new THREE.Group();
  head.position.y = 0.905;
  head.scale.x = width;
  headArt.add(head);
  const parts = sculptFace(head, { skin, hair, iris: opts.iris ?? 0x6b473b, girl, eyesClosed: opts.eyesClosed, beard: opts.beard });
  const own = (m: THREE.Mesh) => { m.userData.surf = Surf.hair; head.add(m); return m; };

  // Scalp volume under the strands
  const cap = own(opts.covered ? ellipsoid(0.268, 0.2, 0.24, hair, 14) : ellipsoid(0.292, 0.236, 0.272, hair, 18));
  cap.position.set(0, 0.05, -0.02);
  const long = style === 'long' || style === 'wild', bob = style === 'bob', tied = style === 'bun' || style === 'topknot' || style === 'braid' || style === 'twinbraids';
  if (long || bob) {
    const drape = own(ellipsoid(0.27, long ? 0.31 : 0.2, 0.12, hair, 16));
    drape.position.set(0, long ? -0.085 : -0.03, -0.082);
  }
  if (!opts.hooded) hairShell(head, hair, {
    center: [0, 0.045, -0.014], radii: opts.covered ? [0.134, 0.115, 0.13] : [0.152, 0.13, 0.148],
    front: (opts.covered && !girl) || style === 'pompadour' ? null : girl ? 0.034 : 0.042,
    side: long || bob ? -0.105 : tied ? -0.012 : girl ? -0.075 : -0.024,
    back: long ? -0.255 : bob ? -0.125 : tied ? -0.055 : girl ? -0.12 : -0.088,
    count: 17, from: opts.covered ? 1.12 : 0.1, sweep: girl ? 0.22 : 0.34,
    ragged: style === 'spiky' || style === 'wild' ? 0.06 : 0.028,
    flare: style === 'spiky' ? 0.12 : style === 'wild' ? 0.16 : bob ? 0.04 : 0,
    streak: opts.hairHighlight,
  });
  if (!opts.covered && (style === 'spiky' || style === 'wild')) {
    for (let i = 0; i < 11; i++) {
      const a = i * 2.39996, r = 0.03 + 0.085 * Math.sqrt(i / 11), x = Math.cos(a) * r, z = Math.sin(a) * r - 0.01;
      const y = 0.045 + 0.13 * Math.sqrt(Math.max(0, 1 - (r / 0.152) ** 2));
      lock(head, hair, 0.03, [x * 0.7, y - 0.03, z * 0.7], [x * 1.05, y + 0.022, z * 1.05], [x * 1.55, y + 0.062 - r * 0.25, z * 1.5 - 0.012]);
    }
  }
  if (style === 'pompadour') {
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.027;
      lock(head, hair, 0.03, [x, 0.062, 0.118], [x * 1.1 + 0.006, 0.142, 0.158], [x * 0.95 + 0.012, 0.2 - Math.abs(x) * 0.4, 0.07], [x * 0.6, 0.165, -0.075]);
    }
  }
  if (style === 'bun' || style === 'topknot') {
    const top = style === 'topknot', r = top ? 0.054 : 0.076, y = top ? 0.196 : 0.16, z = top ? -0.01 : -0.085;
    own(ellipsoid(r * 1.9, r * 1.9, r * 1.9, hair, 16)).position.set(0, y, z);
    hairShell(head, hair, { center: [0, y, z], radii: [r, r, r], front: y - r, side: y - r, back: y - r, count: 9, sweep: 1, ragged: 0.01 });
  }
  if (style === 'braid' || style === 'twinbraids') {
    for (const side of style === 'braid' ? [1] : [-1, 1]) for (let i = 0; i < 6; i++) {
      // Plait: overlapping bundles that cross over each other
      const x = side * 0.112, y = -0.035 - i * 0.041, z = style === 'braid' ? -0.075 : 0.042, k = i % 2 ? 1 : -1, w = 0.028 - i * 0.0022;
      own(ellipsoid(w * 1.9, 0.062, w * 1.7, hair, 12)).position.set(x + k * 0.011, y, z);
      head.children[head.children.length - 1].rotation.z = k * 0.55;
    }
  }
  if (opts.earrings !== undefined) for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0032, 8, 18), toonMat(opts.earrings));
    ring.userData.surf = Surf.metal;
    ring.position.set(side * 0.139, -0.066, 0.004);
    ring.rotation.y = Math.PI / 2;
    head.add(ring);
  }
  bakeJoint(head);
  headArt.scale.set(1.17, 1.06, 1.17);
  for (const part of headArt.children) part.position.y -= 0.030;
  bakeJoint(headArt);
  return new FaceRig(parts, (hair % 97) * 0.071 + Math.random() * 3);
}

export function buildPlayerModel(design: 'boy' | 'girl'): PlayerModel {
  return schoolTrainer(design, touringBike);
}

function touringBike() {
  // Onnuri royal-navy & brass touring road cycle
  const bike = new THREE.Group();
  bike.visible = false;
  const wheelMaterial = toonMat(0x282320);
  const rimMaterial = toonMat(0xd6a84c);
  const bikeMaterial = toonMat(0x28436c);
  const wheels: THREE.Group[] = [];
  for (const z of [-0.34, 0.34]) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.028, 7, 18), wheelMaterial);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(0, 0.245, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.011, 5, 16), rimMaterial);
    rim.rotation.y = Math.PI / 2;
    rim.position.copy(tire.position);
    const hub = new THREE.Group();
    hub.position.copy(tire.position);
    tire.position.setScalar(0);
    rim.position.setScalar(0);
    hub.add(tire, rim);
    for (let i = 0; i < 9; i++) {
      const spoke = cylinder(0.0032, 0.0032, 0.43, 0xb88b3c, 5);
      spoke.rotation.x = (Math.PI * i) / 9;
      hub.add(spoke);
    }
    bakeJoint(hub);
    bike.add(hub);
    wheels.push(hub);
  }
  const frameTube = (a: THREE.Vector3, b: THREE.Vector3, radius = 0.019, mat = bikeMaterial) => {
    const delta = b.clone().sub(a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), 7), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    bike.add(mesh);
  };
  const crank = new THREE.Vector3(0, 0.295, 0.012);
  const seatPost = new THREE.Vector3(0, 0.544, -0.065);
  const handle = new THREE.Vector3(0, 0.703, 0.289);
  frameTube(new THREE.Vector3(0, 0.245, -0.34), crank);
  frameTube(new THREE.Vector3(0, 0.245, 0.34), crank);
  frameTube(crank, seatPost);
  frameTube(seatPost, handle);
  frameTube(handle, new THREE.Vector3(0, 0.245, 0.34), 0.016, rimMaterial);
  const seat = box(0.165, 0.038, 0.094, 0x3b2820);
  seat.position.copy(seatPost);
  bike.add(seat);
  const bar = box(0.43, 0.026, 0.026, 0xd8aa4c);
  bar.position.copy(handle);
  bike.add(bar);
  const pedal = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 5, 12), rimMaterial);
  pedal.rotation.y = Math.PI / 2;
  pedal.position.copy(crank);
  bike.add(pedal);
  for (const side of [-1, 1]) {
    const rear = new THREE.Vector3(side * 0.043, 0.245, -0.34);
    frameTube(rear, seatPost, 0.013);
    frameTube(rear, crank, 0.013);
    frameTube(new THREE.Vector3(side * 0.037, 0.245, 0.34), handle, 0.015);
    const grip = box(0.095, 0.042, 0.045, 0xf0e6d0);
    grip.position.set(side * 0.19, 0.703, 0.289);
    bike.add(grip);
  }
  for (const z of [-0.34, 0.34]) {
    for (let i = 0; i <= 18; i++) {
      const a = (i - 9) * 0.141;
      const guard = box(0.098, 0.022, 0.048, 0x243a62);
      guard.position.set(0, 0.245 + 0.272 * Math.cos(a), z + 0.272 * Math.sin(a));
      guard.rotation.x = a;
      const stripe = box(0.018, 0.006, 0.045, 0xe8bc4e);
      stripe.position.set(0, 0.245 + 0.285 * Math.cos(a), z + 0.285 * Math.sin(a));
      stripe.rotation.x = a;
      bike.add(guard, stripe);
    }
  }
  const tail = box(0.125, 0.08, 0.048, 0x4b2e19);
  tail.position.set(0, 0.432, -0.555);
  const lens = box(0.096, 0.052, 0.042, 0xffe092);
  lens.position.set(0, 0.432, -0.575);
  bike.add(tail, lens);
  bakeJoint(bike);
  return { bike, wheels, crank };
}

type BodyShape = 'slim' | 'average' | 'broad' | 'heroic';
type OutfitStyle =
  | 'stage'      // champion's black-and-gold stage uniform
  | 'trainer'
  | 'uniform'
  | 'coat'
  | 'robe'
  | 'hanbok'
  | 'armor'
  | 'winter'
  | 'puffer'
  | 'suit'
  | 'sailor'
  | 'tactical'
  | 'vest'
  | 'martial'
  | 'swim';
type HairStyle =
  | 'short'
  | 'pompadour'
  | 'spiky'
  | 'bob'
  | 'long'
  | 'bun'
  | 'twinbraids'
  | 'braid'
  | 'topknot'
  | 'wild';
type HatStyle =
  | 'beret'
  | 'wide'
  | 'crown'
  | 'hwagwan'
  | 'hood'
  | 'helmet'
  | 'mask'
  | 'cap'
  | 'hardhat'
  | 'sailor'
  | 'satgat'
  | 'beanie'
  | 'headband';
type LowerStyle = 'trousers' | 'shorts' | 'skirt' | 'ruffled-skirt' | 'stockings' | 'coveralls' | 'swim';
type ShoeStyle = 'sneakers' | 'boots' | 'rainboots' | 'ribbon-boots' | 'loafers' | 'sandals' | 'barefoot';
type BackProp = 'hiking-pack' | 'jigae' | 'tactical-pack' | 'daypack' | 'greatsword';
type HeldProp =
  | 'staff'
  | 'sword'
  | 'lantern'
  | 'cane'
  | 'pickaxe'
  | 'fishing-rod'
  | 'bug-net'
  | 'ski-poles'
  | 'sickle'
  | 'camera'
  | 'fan';

export interface CharacterProfile {
  gender?: 'boy' | 'girl';
  skin?: number;
  iris?: number;
  hair: number;
  hairHighlight?: number;
  eyesClosed?: boolean;
  outfit: number;
  secondary: number;
  accent: number;
  trousers?: number;
  shoes?: number;
  body?: BodyShape;
  outfitStyle?: OutfitStyle;
  lowerStyle?: LowerStyle;
  shoeStyle?: ShoeStyle;
  hairStyle?: HairStyle;
  hat?: HatStyle;
  hatColor?: number;
  cape?: number;
  wingCloak?: boolean;
  foliageMantle?: boolean;
  saekdong?: boolean;
  openChest?: boolean;
  gengarEmblem?: boolean;
  diamondVest?: boolean;
  hipSword?: boolean;
  fur?: number;
  glasses?: boolean | 'sunglasses' | 'goggles';
  scarf?: number;
  beard?: 'goatee' | 'full' | 'mustache';
  earrings?: number;
  hairClip?: number;
  backProp?: BackProp;
  prop?: HeldProp;
  emblem?: number;
  kneepads?: boolean;
  height?: number;
}

const DEFAULT_PROFILE: CharacterProfile = {
  hair: 0x231d1b,
  outfit: 0x3b4862,
  secondary: 0xf4f4f0,
  accent: 0xc93542,
  trousers: 0x2d323c,
  shoes: 0x202228,
  body: 'average',
  outfitStyle: 'trainer',
  lowerStyle: 'trousers',
  shoeStyle: 'sneakers',
  hairStyle: 'short',
};

/** Complete 3D character profiles matched directly to all 130+ authored 2D NPC
 *  illustrations in `public/assets/npc/`, 14 trainer classes, and town/story cast. */
const CHARACTER_PROFILES: Record<string, CharacterProfile> = {
  // ── Seolbong summit school ──
  seolbong_master:    { skin: 0xe8c49a, hair: 0xe9e4dc, outfit: 0x2f3a52, secondary: 0xd8c39a, accent: 0x1d2433, trousers: 0x2a3244, outfitStyle: 'martial', hairStyle: 'topknot', beard: 'full', body: 'broad', prop: 'staff', scarf: 0x8c2f2a, height: 1.05 },
  seolbong_sensei:    { gender: 'girl', skin: 0xd9a97a, hair: 0x2a2320, outfit: 0xf2efe6, secondary: 0x1d2433, accent: 0x8c2f2a, trousers: 0x232a36, outfitStyle: 'martial', hairStyle: 'bun', body: 'average', scarf: 0x2f5f8f },
  seolbong_swordsman: { skin: 0xf0c8a0, hair: 0x1c1a19, outfit: 0x3d4f6b, secondary: 0xe6e2d8, accent: 0xd8b45a, outfitStyle: 'martial', hairStyle: 'topknot', body: 'heroic', prop: 'sword', height: 1.06 },
  seolbong_monk:      { skin: 0xc98f5e, hair: 0x3a2c22, outfit: 0x9a5a2a, secondary: 0xd8a44a, accent: 0x6b3a18, outfitStyle: 'robe', hairStyle: 'short', body: 'average', prop: 'lantern' },
  seolbong_elder:     { skin: 0xdcb98f, hair: 0xf0ece4, outfit: 0x4a4f6a, secondary: 0xcdc6b6, accent: 0x6f7590, outfitStyle: 'robe', hairStyle: 'long', beard: 'goatee', body: 'slim', glasses: true, prop: 'staff' },
  seolbong_disciple_a:{ skin: 0xf2cfa6, hair: 0x241f1c, outfit: 0xf4f1e8, secondary: 0x2f3a52, accent: 0xffffff, trousers: 0xe8e3d8, outfitStyle: 'martial', hairStyle: 'short', body: 'slim' },
  seolbong_disciple_b:{ gender: 'girl', skin: 0xc98f5e, hair: 0x14100e, outfit: 0xf4f1e8, secondary: 0x2f3a52, accent: 0xd8b45a, trousers: 0xe8e3d8, outfitStyle: 'martial', hairStyle: 'braid', body: 'slim' },
  seolbong_disciple_c:{ skin: 0xe8c49a, hair: 0x5a3a20, outfit: 0xf4f1e8, secondary: 0x2f3a52, accent: 0x3f8f5a, trousers: 0xe8e3d8, outfitStyle: 'martial', hairStyle: 'spiky', body: 'average' },
  seolbong_disciple_d:{ gender: 'girl', skin: 0xa9713f, hair: 0x100d0c, outfit: 0xf4f1e8, secondary: 0x2f3a52, accent: 0x8c2f2a, trousers: 0xe8e3d8, outfitStyle: 'martial', hairStyle: 'bun', body: 'average' },
  seolbong_disciple_e:{ skin: 0xf0c8a0, hair: 0x6a4a22, outfit: 0xf4f1e8, secondary: 0x2f3a52, accent: 0x2f5f8f, trousers: 0xe8e3d8, outfitStyle: 'martial', hairStyle: 'wild', body: 'slim' },
  seolbong_fighter_a: { skin: 0xd9a97a, hair: 0x241f1c, outfit: 0xb03a32, secondary: 0x2a2f38, accent: 0xf0e6cc, trousers: 0x2a2f38, outfitStyle: 'martial', hat: 'headband', hatColor: 0xf0e6cc, hairStyle: 'spiky', body: 'broad', height: 1.05 },
  seolbong_fighter_b: { skin: 0xf2cfa6, hair: 0x2f4a8a, outfit: 0x2f5f8f, secondary: 0x2a2f38, accent: 0xf0e6cc, trousers: 0x2a2f38, outfitStyle: 'martial', hairStyle: 'bob', body: 'broad', height: 1.05 },
  seolbong_guide:     { skin: 0xc98f5e, hair: 0x3a2c22, outfit: 0x3f6b4a, secondary: 0xd8c39a, accent: 0xd8b45a, outfitStyle: 'winter', hairStyle: 'short', body: 'average', hat: 'wide', scarf: 0xb03a32, backProp: 'hiking-pack' },
  seolbong_keeper:    { gender: 'girl', skin: 0xe8c49a, hair: 0x4a3524, outfit: 0x8a5a34, secondary: 0xf0e6cc, accent: 0x5f4326, outfitStyle: 'hanbok', hairStyle: 'bun', body: 'average' },
  seolbong_bather:    { gender: 'girl', skin: 0xf0c8a0, hair: 0x1c1a19, outfit: 0xdfe8ee, secondary: 0x9ec7dd, accent: 0xf2f7fb, outfitStyle: 'robe', hairStyle: 'bun', body: 'average', scarf: 0xf2f7fb },
  seolbong_smith:     { skin: 0xa9713f, hair: 0x2a2320, outfit: 0x4a4038, secondary: 0x8a5a34, accent: 0xd86a2a, outfitStyle: 'vest', hairStyle: 'wild', beard: 'full', body: 'broad', height: 1.05 },

  // ── Pokémon Center, Mart, Dept Store, Home & Town Cast ──
  center_nurse:            { gender: 'girl', skin: 0xf6d4b8, hair: 0xd95b82, outfit: 0xfbf8f6, secondary: 0xf39ab4, accent: 0xd9385a, trousers: 0xfbf8f6, shoes: 0xf48aa6, outfitStyle: 'uniform', lowerStyle: 'skirt', hat: 'headband', hatColor: 0xffffff, hairStyle: 'bun', body: 'slim' },
  center_clerk:            { skin: 0xf0c8a0, hair: 0x27241f, outfit: 0x2f8c58, secondary: 0xd9f1e2, accent: 0xf0c94e, trousers: 0x26323a, outfitStyle: 'uniform', hat: 'cap', hatColor: 0x2f8c58, hairStyle: 'short' },
  center_pc_attendant:     { skin: 0xf0c8a0, hair: 0x18243b, outfit: 0x315dc0, secondary: 0xdbe8ff, accent: 0x70d6f2, trousers: 0x222c3c, outfitStyle: 'suit', hairStyle: 'short', glasses: true },
  'dept-clerk-girl':       { gender: 'girl', skin: 0xf5d2b4, hair: 0x3d2a24, outfit: 0x32649a, secondary: 0xf5f7fb, accent: 0xf0c44e, trousers: 0x284a72, shoes: 0x242834, outfitStyle: 'suit', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'bob', body: 'slim' },
  'dept-receptionist-girl':{ gender: 'girl', skin: 0xf7d6ba, hair: 0x2b2024, outfit: 0x8e3b5e, secondary: 0xf9eff4, accent: 0xe8c468, trousers: 0x722d4a, shoes: 0x2a2028, outfitStyle: 'suit', lowerStyle: 'skirt', shoeStyle: 'loafers', hat: 'beret', hatColor: 0x8e3b5e, hairStyle: 'bun', body: 'slim' },
  'dept-collector-boy':    { skin: 0xedc49c, hair: 0x463428, outfit: 0x62547c, secondary: 0xeae4f4, accent: 0xd9a848, trousers: 0x363242, outfitStyle: 'vest', hairStyle: 'short', glasses: true, backProp: 'daypack' },
  player_mom:              { gender: 'girl', skin: 0xf6d5ba, hair: 0x3c2824, outfit: 0xc95f76, secondary: 0xfaf2ea, accent: 0xe8b86a, trousers: 0x4c5872, shoes: 0x523832, outfitStyle: 'hanbok', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'bun', body: 'slim' },
  npc_kisun:               { skin: 0xdca87c, hair: 0x585c62, outfit: 0x2b4a78, secondary: 0xf4f7fb, accent: 0xe2b848, trousers: 0x24344e, shoes: 0x22262e, outfitStyle: 'sailor', shoeStyle: 'boots', hat: 'sailor', hatColor: 0xf4f7fb, beard: 'goatee', body: 'broad', height: 1.05 },
  harabeoji:               { skin: 0xdcb892, hair: 0xe8e4dc, eyesClosed: true, outfit: 0x7a6852, secondary: 0xf2ead8, accent: 0x5a4834, trousers: 0x5e5242, shoes: 0x3e3228, outfitStyle: 'hanbok', hairStyle: 'topknot', beard: 'full', prop: 'cane', height: 0.98 },
  gym_guide:               { skin: 0xedc29a, hair: 0x362a24, outfit: 0x2f548a, secondary: 0xf5f7fb, accent: 0xf0c248, trousers: 0x2a3242, shoes: 0x242832, outfitStyle: 'suit', glasses: 'sunglasses', hairStyle: 'spiky' },
  receptionist:            { gender: 'girl', skin: 0xf6d6bc, hair: 0x2c2226, outfit: 0x344a88, secondary: 0xf8f8fc, accent: 0xf0c64e, trousers: 0x283868, shoes: 0x242632, outfitStyle: 'suit', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'bun', body: 'slim' },
  reporter:                { gender: 'girl', skin: 0xf5d4ba, hair: 0x422c26, outfit: 0xc8425e, secondary: 0xfaf6f8, accent: 0xf2c854, trousers: 0x2e3446, shoes: 0x282630, outfitStyle: 'suit', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'bob', prop: 'camera', body: 'slim' },
  villager_a:              { skin: 0xf0c8a0, hair: 0x2e231e, outfit: 0x4c6e8e, secondary: 0xedf2f7, accent: 0xd99b4e, trousers: 0x333a44, outfitStyle: 'coat', hairStyle: 'short' },
  villager_b:              { gender: 'girl', skin: 0xf6d4b6, hair: 0x483026, outfit: 0xc96b63, secondary: 0xfaf0e8, accent: 0xe8c06e, trousers: 0x48566e, outfitStyle: 'vest', lowerStyle: 'skirt', hairStyle: 'bob', body: 'slim' },
  villager_c:              { skin: 0xebbfa0, hair: 0x23242a, outfit: 0x567a5c, secondary: 0xeceadd, accent: 0xc97b42, trousers: 0x3b3a36, outfitStyle: 'trainer', hat: 'cap', hatColor: 0x567a5c, hairStyle: 'short', backProp: 'daypack' },
  fisher:                  { skin: 0xdba87c, hair: 0x36322e, outfit: 0x4d6458, secondary: 0xc8c2a8, accent: 0xd88c3a, trousers: 0x38443e, shoes: 0x2b2e2a, outfitStyle: 'vest', shoeStyle: 'rainboots', hat: 'satgat', prop: 'fishing-rod' },
  merchant:                { skin: 0xebc29a, hair: 0x3c2c22, outfit: 0x8a5838, secondary: 0xf4ead8, accent: 0xd8a648, trousers: 0x3e352e, outfitStyle: 'hanbok', hairStyle: 'bun' },

  // ── 14 Procedural Trainer Class Keys (`trncls-*` & `trnclass-*`) ──
  'trncls-acetrainer':     { skin: 0xedc49e, hair: 0x2c3852, outfit: 0x3c6296, secondary: 0xf0f4fa, accent: 0xf0c248, trousers: 0x2e4c78, shoes: 0x202e42, outfitStyle: 'coat', shoeStyle: 'boots', hairStyle: 'spiky', height: 1.03 },
  'trncls-beauty':         { gender: 'girl', skin: 0xf8dcc8, hair: 0x48322e, outfit: 0x8a6856, secondary: 0xf8f2e4, accent: 0xe8b86a, trousers: 0xf2eed8, shoes: 0x342e26, outfitStyle: 'suit', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'long', earrings: 0xf0c864, body: 'slim', height: 1.03 },
  'trncls-bugcatcher':     { skin: 0xedc29a, hair: 0x28221c, outfit: 0x948664, secondary: 0x647c48, accent: 0x78a848, trousers: 0x8a7050, shoes: 0x4e3422, outfitStyle: 'vest', lowerStyle: 'shorts', hat: 'satgat', backProp: 'daypack', prop: 'bug-net', body: 'slim', height: 0.92 },
  'trncls-fisherman':      { skin: 0xd8a276, hair: 0x3c463e, outfit: 0x546856, secondary: 0xd2ccb4, accent: 0xe08434, trousers: 0x4e6050, shoes: 0x3c382e, outfitStyle: 'vest', shoeStyle: 'rainboots', hat: 'satgat', prop: 'fishing-rod' },
  'trncls-galacticgrunt':  { skin: 0xdfc0a4, hair: 0x2c2a2e, outfit: 0x363a44, secondary: 0x222c3c, accent: 0x5698c8, trousers: 0x2c3038, shoes: 0x242830, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'hood', hatColor: 0x383c46, emblem: 0x589ed0, kneepads: true, height: 1.03 },
  'trncls-hiker':          { skin: 0xdca67c, hair: 0x2e241e, outfit: 0x7c5838, secondary: 0x887c58, accent: 0xc8a468, trousers: 0x765638, shoes: 0x463020, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'cap', hatColor: 0x8c7652, scarf: 0xc4a478, backProp: 'hiking-pack', prop: 'cane', body: 'broad', height: 1.05 },
  'trncls-pokemonranger':  { skin: 0xe2b28a, hair: 0x342c26, outfit: 0x48563c, secondary: 0xc8ba96, accent: 0xd84838, trousers: 0x8e7454, shoes: 0x4e3c2c, outfitStyle: 'uniform', shoeStyle: 'boots', hat: 'cap', hatColor: 0x48563c, backProp: 'daypack', height: 1.04 },
  'trncls-ruinmaniac':     { skin: 0xdca67c, hair: 0x4a3626, outfit: 0x8c7250, secondary: 0xd8c8a4, accent: 0xc89442, trousers: 0x6a5438, shoes: 0x423020, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'wide', hatColor: 0x7c6444, backProp: 'hiking-pack', prop: 'pickaxe' },
  'trncls-sailor':         { skin: 0xd8a276, hair: 0x283240, outfit: 0x263852, secondary: 0xf4f8fc, accent: 0xe0b444, trousers: 0x242a34, shoes: 0x242428, outfitStyle: 'sailor', shoeStyle: 'boots', hat: 'sailor', hatColor: 0xf4f8fc, body: 'broad', height: 1.04 },
  'trncls-scientist':      { skin: 0xefd0b4, hair: 0x2a2c34, outfit: 0xf2f4f8, secondary: 0x384862, accent: 0x5898c8, trousers: 0x2e323e, shoes: 0x24262c, outfitStyle: 'coat', glasses: true, hairStyle: 'short' },
  'trncls-swimmer':        { skin: 0xe6b48a, hair: 0x1e2026, outfit: 0x2c5282, secondary: 0x64c2e8, accent: 0xf2c848, trousers: 0x264670, shoes: 0x2c3440, outfitStyle: 'swim', lowerStyle: 'swim', shoeStyle: 'sandals', glasses: 'goggles', hairStyle: 'spiky', body: 'broad' },
  'trncls-veteran':        { skin: 0xdca880, hair: 0x86888e, outfit: 0x344658, secondary: 0x686c74, accent: 0xd4a64c, trousers: 0x24262c, shoes: 0x423c30, outfitStyle: 'coat', shoeStyle: 'boots', beard: 'goatee', hairStyle: 'short', body: 'broad', height: 1.06 },
  'trncls-worker':         { skin: 0xdca67c, hair: 0x2c2826, outfit: 0xd06824, secondary: 0xd8dde4, accent: 0xf0cc34, trousers: 0xb85822, shoes: 0x3c322e, outfitStyle: 'tactical', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xf0cc32, kneepads: true, prop: 'pickaxe', body: 'broad', height: 1.04 },
  'trncls-youngster':      { skin: 0xf2caa6, hair: 0x2a2420, outfit: 0x344068, secondary: 0xf4f4f6, accent: 0xe8483c, trousers: 0x38485c, shoes: 0x424656, outfitStyle: 'trainer', lowerStyle: 'shorts', hat: 'cap', hatColor: 0xe8483c, backProp: 'daypack', body: 'slim', height: 0.9 },

  // ── Elite Four & Champion (2D illustration verified!) ──
  npc_gyeoul:   { gender: 'girl', skin: 0xf7e4dc, iris: 0x7ba4c4, hair: 0xe6ecf4, outfit: 0xf0f7fc, secondary: 0xb8d8ec, accent: 0x6ea4c8, trousers: 0xdcebf6, shoes: 0xc4d8e8, outfitStyle: 'hanbok', hairStyle: 'bun', body: 'slim' },
  npc_hwageum:  { skin: 0xe8c098, hair: 0x2c302c, outfit: 0x5c765c, secondary: 0x344238, accent: 0xd4b056, trousers: 0x2c342e, shoes: 0x1e2220, outfitStyle: 'armor', hairStyle: 'topknot', body: 'heroic', height: 1.07 },
  npc_baram:    { skin: 0xf2d6c2, iris: 0x6898b8, hair: 0xe8eef4, outfit: 0x8298ac, secondary: 0x4a382c, accent: 0x5c8eb8, trousers: 0x242834, shoes: 0x1c222a, outfitStyle: 'coat', hairStyle: 'spiky', cape: 0x8fa4b4, wingCloak: true, body: 'slim', height: 1.04 },
  npc_saleum:   { gender: 'girl', skin: 0xf5d4bc, hair: 0x241a16, outfit: 0xf7f2ee, secondary: 0xb42834, accent: 0xe6b846, trousers: 0xa22632, shoes: 0x344288, outfitStyle: 'hanbok', hairStyle: 'bun', hat: 'hwagwan', saekdong: true, prop: 'fan', body: 'slim' },
  npc_hwangeum: { skin: 0xe8b588, iris: 0xc88928, hair: 0x282046, hairHighlight: 0x3a3060, outfit: 0x1b1d24, secondary: 0xf5f6f8, accent: 0xe5b93c, trousers: 0x1c1e25, shoes: 0xf1f1ee, body: 'average', outfitStyle: 'stage', hairStyle: 'short', height: 1.06 },

  // ── 8 Gym Leaders (100% matched to 2D illustrations!) ──
  npc_jin:      { skin: 0xd9b38c, hair: 0x222026, eyesClosed: true, outfit: 0x4b4c48, secondary: 0x181920, accent: 0xd8dce8, trousers: 0x1b1d28, shoes: 0x222328, outfitStyle: 'coat', hairStyle: 'short', hat: 'beret', hatColor: 0x1a1b20, earrings: 0x16171c, gengarEmblem: true, body: 'slim', height: 1.02 },
  npc_byeoksan: { skin: 0xe0b286, hair: 0x322e2c, hairHighlight: 0x9a9aa0, outfit: 0xf4f0e6, secondary: 0x242428, accent: 0x1a1a1e, trousers: 0xf0ece2, shoes: 0xe0b286, outfitStyle: 'martial', shoeStyle: 'barefoot', openChest: true, hairStyle: 'short', body: 'heroic', height: 1.08 },
  npc_namsun:   { skin: 0xd9a273, iris: 0x4a2e20, hair: 0x562c1c, outfit: 0x6b6fa2, secondary: 0x862c4a, accent: 0xf2a6c4, trousers: 0x64689a, shoes: 0xf2adc4, outfitStyle: 'suit', shoeStyle: 'loafers', hairStyle: 'pompadour', beard: 'goatee', emblem: 0xf6acc8, body: 'broad', height: 1.05 },
  npc_harang:   { skin: 0xdca878, hair: 0x4a3222, outfit: 0x233868, secondary: 0xd6ecfa, accent: 0x6ec4ea, trousers: 0x82aed0, shoes: 0x6a4028, outfitStyle: 'suit', shoeStyle: 'boots', hairStyle: 'pompadour', glasses: 'sunglasses', body: 'broad', height: 1.04 },
  npc_noksaek:  { gender: 'girl', skin: 0xead0b6, hair: 0xd2d6ce, outfit: 0x768e50, secondary: 0x44623c, accent: 0x5c7a3e, trousers: 0x888a62, shoes: 0x5a4632, outfitStyle: 'robe', shoeStyle: 'sandals', hairStyle: 'long', hat: 'hood', hatColor: 0x6f884c, foliageMantle: true, prop: 'staff', height: 0.96 },
  npc_beonge:   { skin: 0xedc09a, hair: 0x4a3728, outfit: 0xf4c42c, secondary: 0x2e3438, accent: 0xffe86e, trousers: 0x364652, shoes: 0xecbe2e, outfitStyle: 'puffer', shoeStyle: 'rainboots', hairStyle: 'wild', hairClip: 0xf8e266, body: 'average', height: 1.03 },
  npc_sandol:   { skin: 0xe2b28e, hair: 0x2c3632, eyesClosed: true, outfit: 0xd8cfa8, secondary: 0xc2b68c, accent: 0x9cd8e8, trousers: 0xd4ca9e, shoes: 0xd8d0b0, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hairStyle: 'bob', body: 'average', height: 0.98 },
  npc_yeona:    { gender: 'girl', skin: 0xf9e2d8, iris: 0x4e94d4, hair: 0xe6f0f6, outfit: 0xf6fafe, secondary: 0xc8d8e6, accent: 0x8cd4f4, trousers: 0x243452, shoes: 0xf4f8fc, outfitStyle: 'puffer', lowerStyle: 'stockings', shoeStyle: 'ribbon-boots', hairStyle: 'bun', hairClip: 0x8ee0ff, scarf: 0x263c64, body: 'slim', height: 1.02 },

  // ── Professor Song, Team Suri & 노스단 Leaders / Officers (2D art verified!) ──
  npc_song:      { skin: 0xebc49e, hair: 0x4a4e54, hairHighlight: 0xeeeff2, outfit: 0x7a8899, secondary: 0xf6f7fa, accent: 0xb22832, trousers: 0x383c44, shoes: 0x26282e, outfitStyle: 'coat', hairStyle: 'spiky', beard: 'goatee', diamondVest: true, glasses: true, height: 1.05 },
  npc_ryeo:      { gender: 'girl', skin: 0xead0bc, hair: 0x82848c, outfit: 0x1c2028, secondary: 0x343b46, accent: 0xb22834, trousers: 0x1a1d24, shoes: 0x16181e, outfitStyle: 'tactical', shoeStyle: 'boots', hairStyle: 'short', emblem: 0xb22834, body: 'slim', height: 1.03 },
  npc_suri:      { gender: 'girl', skin: 0xe8ccb8, hair: 0xc6c8ce, outfit: 0x6c7078, secondary: 0x262a32, accent: 0x8e2430, trousers: 0x20232a, shoes: 0x181a20, outfitStyle: 'suit', shoeStyle: 'boots', hairStyle: 'long', cape: 0x323640, body: 'slim', height: 1.05 },
  npc_chaeyeon:  { gender: 'girl', skin: 0xf4d6c2, hair: 0x1c1a20, outfit: 0x20222a, secondary: 0xb02636, accent: 0xd85a68, trousers: 0x1c1e26, shoes: 0x181820, outfitStyle: 'coat', lowerStyle: 'stockings', shoeStyle: 'boots', hairStyle: 'bob', body: 'slim', height: 1.02 },
  npc_mubaek:    { skin: 0xdca882, hair: 0xb2b6be, outfit: 0x1c2026, secondary: 0x323842, accent: 0xa4acb8, trousers: 0x181c22, shoes: 0x14161a, outfitStyle: 'coat', shoeStyle: 'boots', hairStyle: 'short', body: 'broad', height: 1.08 },
  npc_seollan:   { gender: 'boy', skin: 0xead2c4, hair: 0xc8cdd4, outfit: 0x1e262e, secondary: 0x34424e, accent: 0x9ec8dc, trousers: 0x1c222a, shoes: 0x1a2026, outfitStyle: 'winter', shoeStyle: 'boots', hairStyle: 'short', fur: 0xf0f5f8, body: 'broad', height: 1.05 },
  npc_sovereign: { skin: 0xead0ba, hair: 0xb8bcc2, outfit: 0x181a20, secondary: 0x2c2028, accent: 0xe2b84e, trousers: 0x16181e, shoes: 0x262028, outfitStyle: 'robe', hairStyle: 'short', beard: 'full', hat: 'crown', cape: 0x221a22, body: 'broad', height: 1.08 },

  // ── Northern Eosa Chiefs (어사대장) & Northern League (2D art verified!) ──
  npc_eosajang:     { skin: 0xc68c64, hair: 0x3c261c, outfit: 0xa83036, secondary: 0x282c32, accent: 0xdca84a, trousers: 0x363032, shoes: 0x3c2a26, outfitStyle: 'coat', shoeStyle: 'boots', hairStyle: 'short', fur: 0xf0eadc, backProp: 'greatsword', hipSword: true, prop: 'lantern', body: 'broad', height: 1.06 },
  '어사대장 해민':     { skin: 0xdca87e, hair: 0x343236, outfit: 0x382824, secondary: 0x5c3e32, accent: 0xd4a44c, trousers: 0x2a282c, shoes: 0x26201e, outfitStyle: 'coat', hat: 'wide', hatColor: 0x242226, hairStyle: 'topknot', cape: 0x2e3c52, prop: 'sword', body: 'broad', height: 1.06 },
  npc_haegang:      { skin: 0xe8be96, hair: 0x282a30, outfit: 0xf4f0ec, secondary: 0x2c4e78, accent: 0x62a8d8, trousers: 0xeeece8, shoes: 0x22262e, outfitStyle: 'hanbok', hairStyle: 'long', cape: 0x2a4c74, prop: 'staff', height: 1.06 },
  npc_gapcheol:     { skin: 0xdca880, hair: 0x686c48, outfit: 0x9e2c32, secondary: 0x32363c, accent: 0xd8b052, trousers: 0x24262a, shoes: 0x7e282c, outfitStyle: 'armor', hairStyle: 'long', hat: 'helmet', fur: 0xe1d2b8, prop: 'sword', body: 'heroic', height: 1.08 },
  npc_mukyeong:     { skin: 0xead4c4, hair: 0x4c4448, outfit: 0x4e464c, secondary: 0x2e2a32, accent: 0x9c88b4, trousers: 0x3a343c, shoes: 0x2a262c, outfitStyle: 'robe', hat: 'wide', hatColor: 0x2c2830, hairStyle: 'long', prop: 'lantern', body: 'slim', height: 1.04 },
  npc_amrok:        { skin: 0xf0d8c8, hair: 0x22262e, outfit: 0x224466, secondary: 0xd8ecf8, accent: 0x7cc4e8, trousers: 0x1e3854, shoes: 0x142234, outfitStyle: 'winter', hairStyle: 'short', fur: 0xe8f4fc, cape: 0x1c344e, prop: 'sword', body: 'broad', height: 1.06 },
  npc_seolwon:      { skin: 0xead0b8, hair: 0xbcbcaa, outfit: 0x968668, secondary: 0x5e6252, accent: 0xd8b45c, trousers: 0x5e6852, shoes: 0x4a3c2e, outfitStyle: 'robe', hairStyle: 'long', fur: 0xebe6d8, prop: 'staff', height: 1.05 },
  npc_jeongan:      { skin: 0xecd2be, hair: 0x201e26, outfit: 0x443458, secondary: 0x22202e, accent: 0xd8b054, trousers: 0x2c223c, shoes: 0x1c1a22, outfitStyle: 'hanbok', hat: 'crown', hairStyle: 'topknot', cape: 0x302442, height: 1.06 },
  npc_gwang:        { skin: 0xe0b28c, hair: 0x525256, outfit: 0x26181a, secondary: 0x54262c, accent: 0xd8a84c, trousers: 0x1e1416, shoes: 0x5e2834, outfitStyle: 'armor', hairStyle: 'wild', cape: 0x6e1e28, prop: 'sword', body: 'heroic', height: 1.09 },
  npc_salmu:        { gender: 'girl', skin: 0xf2d8ca, hair: 0xd4c8cc, outfit: 0x725c9e, secondary: 0x22202c, accent: 0xb8324c, trousers: 0x38343c, shoes: 0x201e26, outfitStyle: 'coat', hairStyle: 'long', glasses: true, scarf: 0xa32236, body: 'slim', height: 1.03 },
  npc_jito:         { skin: 0xdca87e, hair: 0x3c3832, outfit: 0x3e3c36, secondary: 0x9e3c3c, accent: 0xc84838, trousers: 0x32302c, shoes: 0x201e1c, outfitStyle: 'robe', hairStyle: 'short', prop: 'lantern', body: 'broad', height: 1.06 },
  npc_dosadae:      { gender: 'girl', skin: 0xf4dce0, hair: 0xdcb8c4, outfit: 0x483e46, secondary: 0x6e4854, accent: 0xc23c50, trousers: 0x3c343a, shoes: 0x2c262a, outfitStyle: 'hanbok', hairStyle: 'long', hat: 'wide', hatColor: 0x28242c, prop: 'staff', body: 'slim', height: 1.03 },
  npc_jinnok:       { skin: 0xd8b898, hair: 0x48784e, outfit: 0x32583e, secondary: 0x9e3c3c, accent: 0xc4423c, trousers: 0x2c4a36, shoes: 0x38342a, outfitStyle: 'robe', hairStyle: 'wild', hat: 'mask', prop: 'staff', height: 1.05 },
  npc_seorak:       { skin: 0xdca67c, hair: 0x9e8472, outfit: 0x5c402c, secondary: 0x362820, accent: 0xc29654, trousers: 0x3c3830, shoes: 0x2e2016, outfitStyle: 'armor', hairStyle: 'wild', fur: 0xbcae92, body: 'heroic', height: 1.09 },
  npc_hanseol:      { gender: 'girl', skin: 0xf8e4de, hair: 0xecf0f4, outfit: 0xeaf4f8, secondary: 0xaad4e6, accent: 0x6aaec8, trousers: 0xe2eef4, shoes: 0xe6f0f6, outfitStyle: 'winter', hairStyle: 'braid', fur: 0xf6fcfd, body: 'slim', height: 1.02 },
  npc_cheolgang:    { skin: 0xdca884, hair: 0x262628, outfit: 0x242830, secondary: 0x4a505a, accent: 0x982a34, trousers: 0x1e2026, shoes: 0x181a1e, outfitStyle: 'armor', hairStyle: 'short', cape: 0x6e2028, body: 'broad', height: 1.07 },
  npc_baekho:       { skin: 0xead0b8, hair: 0xeeeff4, outfit: 0x3e3458, secondary: 0x282436, accent: 0xd8b45c, trousers: 0x22222a, shoes: 0x383846, outfitStyle: 'armor', shoeStyle: 'boots', hairStyle: 'spiky', cape: 0xf4f2ec, fur: 0xf6f4ee, body: 'heroic', height: 1.09 },
  npc_taewang:      { skin: 0xe0b690, hair: 0xeeeeea, outfit: 0x2e3036, secondary: 0x4e3624, accent: 0xc8a254, trousers: 0x202226, shoes: 0x4a3424, outfitStyle: 'armor', shoeStyle: 'boots', hairStyle: 'long', beard: 'full', fur: 0xf2efe8, cape: 0x2c2e34, body: 'heroic', height: 1.09 },

  // ── Gym Trainers & Disciples (18 named portraits) ──
  'gym trainer Haedo':     { skin: 0xe6b88e, hair: 0x242636, outfit: 0x3e668e, secondary: 0xd8eef8, accent: 0x64b8e8, trousers: 0x242838, shoes: 0x3c6494, outfitStyle: 'trainer', hairStyle: 'spiky' },
  gym_trainer_Byungchan:   { skin: 0xe4b48a, hair: 0x2e3040, outfit: 0x24586c, secondary: 0xcceaf4, accent: 0x58c4e0, trousers: 0x222642, shoes: 0x324658, outfitStyle: 'uniform', glasses: 'goggles', hairStyle: 'short' },
  'gym trainer Junho':     { skin: 0xf2ccb0, hair: 0x8e6c7e, outfit: 0xf0cadc, secondary: 0xffffff, accent: 0xc46894, trousers: 0x7c6e92, shoes: 0x8e8086, outfitStyle: 'suit', hairStyle: 'short', body: 'slim' },
  gym_trainer_boram:       { gender: 'girl', skin: 0xf7d8c4, hair: 0x462436, outfit: 0xfad6e8, secondary: 0x9c5278, accent: 0xf08ab8, trousers: 0xe894b8, shoes: 0xa45074, outfitStyle: 'vest', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'bob', body: 'slim' },
  gym_trainer_areum:       { gender: 'girl', skin: 0xf6d6c0, hair: 0x3c383a, outfit: 0xc84234, secondary: 0xf8eedc, accent: 0xe4b84c, trousers: 0xd0a850, shoes: 0xf6ecea, outfitStyle: 'hanbok', hairStyle: 'bun', body: 'slim' },
  'gym trainer Nunsong':   { gender: 'girl', skin: 0xf6ded4, hair: 0x4e3e40, outfit: 0x62c4cc, secondary: 0xf2f8fc, accent: 0x9ce8f4, trousers: 0x264456, shoes: 0xeef8fc, outfitStyle: 'puffer', shoeStyle: 'boots', scarf: 0xf4f8fc, hairStyle: 'bob', body: 'slim' },
  'attendant Baram':       { skin: 0xf0d2be, hair: 0x303242, outfit: 0xa8bccd, secondary: 0xf2f7fb, accent: 0x5c8eb2, trousers: 0xc4d6db, shoes: 0x6e7282, outfitStyle: 'winter', scarf: 0x486e8e, hairStyle: 'short' },
  'gym trainer daehwi':    { skin: 0xebc098, hair: 0x303e50, outfit: 0x26385a, secondary: 0xf4d44c, accent: 0xffe25a, trousers: 0x223250, shoes: 0x243246, outfitStyle: 'trainer', hairStyle: 'spiky' },
  'gym trainer seongwoo':  { skin: 0xe8bc94, hair: 0x2e2e32, outfit: 0x5c6068, secondary: 0xeec43c, accent: 0xffdf58, trousers: 0x303240, shoes: 0x222228, outfitStyle: 'coat', glasses: true, hairStyle: 'short' },
  'gym trainer bawoo':     { skin: 0xdca87c, hair: 0x8e8072, outfit: 0x6a5846, secondary: 0x9e8c6a, accent: 0xd4aa58, trousers: 0x72645e, shoes: 0x646258, outfitStyle: 'vest', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xd8a838, hairStyle: 'short', body: 'broad' },
  'gym trainer doran':     { skin: 0xe6ba92, hair: 0x302e30, outfit: 0x585a5e, secondary: 0x8c8478, accent: 0xc8a25a, trousers: 0x626e70, shoes: 0x323234, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hairStyle: 'short' },
  'gym trainer taeguk':    { skin: 0xe2b288, hair: 0x282628, outfit: 0xf2efe6, secondary: 0x2e2e32, accent: 0xb83232, trousers: 0x2c2c28, shoes: 0x2c2a26, outfitStyle: 'martial', hat: 'headband', hatColor: 0xb83232, hairStyle: 'spiky', body: 'broad' },
  gym_trainer_nari:        { gender: 'girl', skin: 0xf4d2b8, hair: 0x3e2e2e, outfit: 0xf0f6f8, secondary: 0x303238, accent: 0xc83a48, trousers: 0x324262, shoes: 0x6e7076, outfitStyle: 'martial', hairStyle: 'bun', body: 'slim' },
  'gym trainer minho':     { skin: 0xebc29c, hair: 0x2e2c2a, outfit: 0x427444, secondary: 0xc8dcb8, accent: 0x86b858, trousers: 0x544434, shoes: 0x423224, outfitStyle: 'vest', hat: 'cap', hatColor: 0x427444, hairStyle: 'short' },
  gym_traner_chungha:      { gender: 'girl', skin: 0xf2d0b6, hair: 0x302220, outfit: 0x465836, secondary: 0xdce6c8, accent: 0x8cb85c, trousers: 0x746446, shoes: 0x343224, outfitStyle: 'hanbok', hairStyle: 'braid', body: 'slim' },
  'disciple baekho':       { skin: 0xe6ba92, hair: 0x3c3a32, outfit: 0x527496, secondary: 0xe8f0f8, accent: 0xd4ac54, trousers: 0x4e6e90, shoes: 0x5e4e3e, outfitStyle: 'martial', hairStyle: 'topknot' },
  'disciple miru':         { gender: 'girl', skin: 0xf2ceb2, hair: 0x524030, outfit: 0x446696, secondary: 0xeaf2fa, accent: 0x78b8e0, trousers: 0x82868e, shoes: 0x243446, outfitStyle: 'martial', hairStyle: 'bun', body: 'slim' },
  'disciple cheon':        { skin: 0xe4b68c, hair: 0x2c2c30, outfit: 0x243658, secondary: 0xdce6f4, accent: 0x629cd0, trousers: 0x22242a, shoes: 0x16181c, outfitStyle: 'martial', hairStyle: 'short', prop: 'sword' },

  // ── Hikers & Mountaineers (6 portraits) ──
  hiker_Cheol:     { skin: 0xdca67c, hair: 0x2e241e, outfit: 0x7c5838, secondary: 0x887c58, accent: 0xc8a468, trousers: 0x765638, shoes: 0x463020, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'cap', hatColor: 0x8c7652, scarf: 0xc4a478, backProp: 'hiking-pack', prop: 'cane', body: 'broad', height: 1.05 },
  hiker_baekho:    { skin: 0xd8a278, hair: 0x48443c, outfit: 0x747454, secondary: 0x9c9272, accent: 0xc8863c, trousers: 0x545242, shoes: 0x382820, outfitStyle: 'coat', shoeStyle: 'boots', hat: 'cap', hatColor: 0x6c6c4e, beard: 'full', backProp: 'hiking-pack', prop: 'cane', body: 'broad', height: 1.06 },
  hiker_baekcheol: { skin: 0xdca47a, hair: 0x36302c, outfit: 0x566846, secondary: 0xa82828, accent: 0xd8b058, trousers: 0x363638, shoes: 0x443224, outfitStyle: 'puffer', shoeStyle: 'boots', hat: 'beanie', hatColor: 0x447486, beard: 'goatee', backProp: 'hiking-pack', prop: 'cane', body: 'broad', height: 1.05 },
  hiker_cheolho:   { skin: 0xd8a074, hair: 0x4e3222, outfit: 0x785636, secondary: 0x987850, accent: 0xd49a44, trousers: 0x6c5036, shoes: 0x463222, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'cap', hatColor: 0x6a4c30, backProp: 'hiking-pack', prop: 'cane', body: 'broad', height: 1.05 },
  hiker_daljae:    { skin: 0xdca67c, hair: 0x686058, outfit: 0x745436, secondary: 0x9a8666, accent: 0xc49448, trousers: 0x624432, shoes: 0x443222, outfitStyle: 'coat', shoeStyle: 'boots', hat: 'wide', hatColor: 0x7c684c, beard: 'full', backProp: 'hiking-pack', prop: 'cane', body: 'broad', height: 1.05 },
  hiker_bawoo:     { skin: 0xd69e72, hair: 0x4e3e30, outfit: 0x4c3a28, secondary: 0x766046, accent: 0xc8984c, trousers: 0x5e4834, shoes: 0x36241e, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'cap', hatColor: 0x584634, beard: 'goatee', backProp: 'hiking-pack', prop: 'cane', body: 'broad', height: 1.06 },

  // ── Miners, Diggers, Workers, Prospector & Engineers ──
  miner_gapdol:          { skin: 0xdca880, hair: 0x8e9298, outfit: 0xd86e28, secondary: 0xc8ced6, accent: 0xf0c838, trousers: 0xd06824, shoes: 0x38322c, outfitStyle: 'tactical', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xe8be32, kneepads: true, prop: 'pickaxe', body: 'average', height: 1.03 },
  miner_gwang:           { skin: 0xd49c72, hair: 0x36302c, outfit: 0x684834, secondary: 0xc4b89e, accent: 0xe8be38, trousers: 0x362824, shoes: 0x2e2420, outfitStyle: 'vest', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xe2b830, beard: 'goatee', kneepads: true, prop: 'pickaxe', body: 'broad', height: 1.06 },
  Digger_baru:           { skin: 0xd69e74, hair: 0x4e322e, outfit: 0x5c4836, secondary: 0x8c7456, accent: 0xe0aa38, trousers: 0x463632, shoes: 0x3c2c20, outfitStyle: 'vest', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xd87a28, glasses: 'goggles', kneepads: true, prop: 'pickaxe', body: 'broad', height: 1.04 },
  worker_cheol:          { skin: 0xdca67c, hair: 0x2c2826, outfit: 0xd06824, secondary: 0xd8dde4, accent: 0xf0cc34, trousers: 0xb85822, shoes: 0x3c322e, outfitStyle: 'tactical', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xf0cc32, kneepads: true, body: 'broad', height: 1.04 },
  'steelworker cheolsu': { skin: 0xd49e76, hair: 0x3a3a3e, outfit: 0x526272, secondary: 0xc8a064, accent: 0xe88c2c, trousers: 0x42464c, shoes: 0x2e2622, outfitStyle: 'tactical', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xe2a82e, glasses: 'goggles', kneepads: true, body: 'heroic', height: 1.06 },
  engineer_cheolsu:      { skin: 0xe0ae84, hair: 0x262426, outfit: 0x9c6842, secondary: 0xd8dee6, accent: 0xf0c234, trousers: 0x6e6e62, shoes: 0x303032, outfitStyle: 'vest', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xf0c430, backProp: 'tactical-pack', body: 'average', height: 1.04 },
  'snow worker deok':    { skin: 0xe2b28c, hair: 0x323c48, outfit: 0x34689c, secondary: 0xdcecf8, accent: 0xf29c2c, trousers: 0x445446, shoes: 0x3e322e, outfitStyle: 'puffer', shoeStyle: 'boots', hat: 'beanie', hatColor: 0xd86e28, glasses: 'goggles', scarf: 0xf0c244, body: 'broad', height: 1.05 },
  'prospector Sunny':    { gender: 'girl', skin: 0xf2ceb2, hair: 0x483430, outfit: 0x426678, secondary: 0xe6d6b4, accent: 0xe8b43c, trousers: 0x484636, shoes: 0x463424, outfitStyle: 'vest', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xecc038, backProp: 'daypack', prop: 'pickaxe', body: 'slim' },

  // ── Fishers, Anglers, Sailors & Ferry Crew ──
  angler_miyeon:      { gender: 'girl', skin: 0xf2ccb0, hair: 0x523e3c, outfit: 0x9c8a66, secondary: 0xeaf4f8, accent: 0x4aa4b8, trousers: 0x425658, shoes: 0x443424, outfitStyle: 'vest', shoeStyle: 'rainboots', hat: 'cap', hatColor: 0x4aa4b8, prop: 'fishing-rod', body: 'slim' },
  'fisher Baram':     { skin: 0xd8a276, hair: 0x3c463e, outfit: 0x546856, secondary: 0xd2ccb4, accent: 0xe08434, trousers: 0x4e6050, shoes: 0x3c382e, outfitStyle: 'vest', shoeStyle: 'rainboots', hat: 'cap', hatColor: 0x465c4a, prop: 'fishing-rod', body: 'average' },
  fisher_bora:        { gender: 'girl', skin: 0xf0cab0, hair: 0x1c1c22, outfit: 0x2a3442, secondary: 0xd8ecf4, accent: 0x48b8d0, trousers: 0x344638, shoes: 0x24282c, outfitStyle: 'vest', shoeStyle: 'rainboots', hat: 'cap', hatColor: 0x2a3442, prop: 'fishing-rod', body: 'slim' },
  fisher_dohun:       { skin: 0xd8a074, hair: 0x32302e, outfit: 0x685844, secondary: 0x2e3236, accent: 0xd87c32, trousers: 0x363426, shoes: 0x483c2e, outfitStyle: 'vest', shoeStyle: 'rainboots', hat: 'wide', hatColor: 0x7c6a4c, prop: 'fishing-rod', body: 'broad' },
  fisherman_dalsu:    { skin: 0xd49a6e, hair: 0x544434, outfit: 0x6a5844, secondary: 0xc8be9e, accent: 0xd88838, trousers: 0x444436, shoes: 0x303230, outfitStyle: 'vest', shoeStyle: 'rainboots', hat: 'satgat', beard: 'goatee', prop: 'fishing-rod', body: 'broad' },
  'sailor Baek':      { skin: 0xd8a276, hair: 0xc8ccd2, outfit: 0x38506e, secondary: 0xf2f6fa, accent: 0xe2b848, trousers: 0x5c5a4e, shoes: 0x64422a, outfitStyle: 'sailor', shoeStyle: 'boots', hat: 'sailor', hatColor: 0x2e425e, beard: 'full', body: 'broad', height: 1.05 },
  'sailor Manho':     { skin: 0xd69e72, hair: 0x282c34, outfit: 0x263852, secondary: 0xf4f8fc, accent: 0xe0b444, trousers: 0x46382a, shoes: 0x242428, outfitStyle: 'sailor', shoeStyle: 'boots', hat: 'sailor', hatColor: 0x243650, beard: 'mustache', body: 'broad', height: 1.05 },
  sailor_geumdol:     { skin: 0xdca478, hair: 0x303842, outfit: 0x324c5c, secondary: 0xf2f6fa, accent: 0xdcb044, trousers: 0x262a30, shoes: 0x343230, outfitStyle: 'sailor', shoeStyle: 'boots', hat: 'sailor', hatColor: 0xf2f6fa, body: 'broad' },
  sailor_yeongho:     { skin: 0xe0aa80, hair: 0x283240, outfit: 0x244674, secondary: 0xf4f8fc, accent: 0xe4bc4c, trousers: 0x222832, shoes: 0x242428, outfitStyle: 'sailor', shoeStyle: 'boots', hat: 'sailor', hatColor: 0x244674, body: 'average' },
  boatswain_dukman:   { skin: 0xd2986c, hair: 0x585e64, outfit: 0x3c5268, secondary: 0xf0f4f8, accent: 0xe6bc4a, trousers: 0x2e3238, shoes: 0x5e3e2a, outfitStyle: 'sailor', shoeStyle: 'boots', hat: 'sailor', hatColor: 0x28384c, beard: 'full', body: 'heroic', height: 1.07 },
  beauty_sora:        { gender: 'girl', skin: 0xf8dcc8, hair: 0x48322e, outfit: 0x8a6856, secondary: 0xf8f2e4, accent: 0xe8b86a, trousers: 0xf2eed8, shoes: 0x342e26, outfitStyle: 'suit', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'long', earrings: 0xf0c864, body: 'slim', height: 1.03 },

  // ── Paddy Farmers ──
  'paddy farmer deok':   { skin: 0xd69c6e, hair: 0x2c2826, outfit: 0x4c7094, secondary: 0xc6d4d8, accent: 0xc4a262, trousers: 0x62503e, shoes: 0x3e403a, outfitStyle: 'hanbok', shoeStyle: 'rainboots', hat: 'satgat', backProp: 'jigae', prop: 'sickle', body: 'average', height: 1.02 },
  'paddy farmer deoksu': { skin: 0xd2986a, hair: 0x3c3632, outfit: 0x625444, secondary: 0xd8d0be, accent: 0xc49e58, trousers: 0x9c8264, shoes: 0x483e32, outfitStyle: 'hanbok', shoeStyle: 'rainboots', hat: 'satgat', beard: 'goatee', backProp: 'jigae', prop: 'sickle', body: 'average', height: 1.02 },

  // ── Skiers & Swimmers ──
  'skier nunbyeol': { gender: 'girl', skin: 0xf6dcd0, hair: 0x342c30, outfit: 0xb8363a, secondary: 0xf4f6fa, accent: 0xf2c84c, trousers: 0x242834, shoes: 0xc4d4e0, outfitStyle: 'puffer', shoeStyle: 'boots', hat: 'beanie', hatColor: 0xb8363a, glasses: 'goggles', prop: 'ski-poles', body: 'slim' },
  'skier yuna':     { gender: 'girl', skin: 0xf7dcd0, hair: 0x3c2a24, outfit: 0x3eb4c8, secondary: 0xd8443c, accent: 0xf4c848, trousers: 0x2c3e5e, shoes: 0xbcd0da, outfitStyle: 'puffer', shoeStyle: 'boots', hat: 'beanie', hatColor: 0xa67854, glasses: 'goggles', hairStyle: 'twinbraids', backProp: 'daypack', prop: 'ski-poles', body: 'slim', height: 0.96 },
  swimmer_haram:    { skin: 0xe6b48a, hair: 0x1e2026, outfit: 0x2c5282, secondary: 0x64c2e8, accent: 0xf2c848, trousers: 0x264670, shoes: 0x2c3440, outfitStyle: 'swim', lowerStyle: 'swim', shoeStyle: 'sandals', glasses: 'goggles', hairStyle: 'spiky', body: 'broad' },
  swimmer_miho:     { gender: 'girl', skin: 0xf6d4bc, hair: 0x46322c, outfit: 0x346ca4, secondary: 0x8ce2f8, accent: 0xff8aa8, trousers: 0x346ca4, shoes: 0x8c705e, outfitStyle: 'swim', lowerStyle: 'swim', shoeStyle: 'sandals', hairStyle: 'bun', hairClip: 0xff94b2, body: 'slim' },
  swimmer_yura:     { gender: 'girl', skin: 0xf6d6be, hair: 0x3c2c34, outfit: 0x385e9c, secondary: 0xeaf6fc, accent: 0x74d4f2, trousers: 0x385e9c, shoes: 0xd8e8f0, outfitStyle: 'swim', lowerStyle: 'swim', shoeStyle: 'sandals', hairStyle: 'long', body: 'slim' },

  // ── Ace Trainers, Rangers, Black Belts, Dragon Tamer, Bug Catcher & Youngsters ──
  ace_trainer_Dawon:   { skin: 0xedc49e, hair: 0x2c3852, outfit: 0x3c6296, secondary: 0xf0f4fa, accent: 0xf0c248, trousers: 0x2e4c78, shoes: 0x202e42, outfitStyle: 'coat', shoeStyle: 'boots', hairStyle: 'spiky', height: 1.03 },
  ace_trainer_Hakryun: { skin: 0xe8be98, hair: 0x28282e, outfit: 0x2e3038, secondary: 0xd8dce4, accent: 0xc83842, trousers: 0x6a6e76, shoes: 0x202226, outfitStyle: 'coat', shoeStyle: 'boots', hairStyle: 'short', height: 1.04 },
  ace_trainer_jihu:    { skin: 0xebc29c, hair: 0x2c2a2e, outfit: 0x5c6068, secondary: 0x262a34, accent: 0x48a8d8, trousers: 0x4e525a, shoes: 0x202226, outfitStyle: 'trainer', shoeStyle: 'boots', hairStyle: 'spiky', height: 1.03 },
  ace_trainer_seorin:  { gender: 'girl', skin: 0xf6d8c4, hair: 0x28262e, outfit: 0x262836, secondary: 0xe8ecf4, accent: 0x58b4e4, trousers: 0x585c66, shoes: 0x202228, outfitStyle: 'coat', lowerStyle: 'stockings', shoeStyle: 'boots', hairStyle: 'long', body: 'slim', height: 1.02 },
  ranger_hyunwoo:      { skin: 0xe2b28a, hair: 0x342c26, outfit: 0x48563c, secondary: 0xc8ba96, accent: 0xd84838, trousers: 0x8e7454, shoes: 0x4e3c2c, outfitStyle: 'uniform', shoeStyle: 'boots', hat: 'cap', hatColor: 0x48563c, backProp: 'daypack', height: 1.04 },
  'black belt museon': { skin: 0xdca67c, hair: 0x242224, outfit: 0x323442, secondary: 0xeeece4, accent: 0x18181c, trousers: 0x383232, shoes: 0x202024, outfitStyle: 'martial', hat: 'headband', hatColor: 0xf2efe6, hairStyle: 'spiky', body: 'heroic', height: 1.06 },
  'Black belt mujin':  { skin: 0xe0ac82, hair: 0x242222, outfit: 0xf6f2ec, secondary: 0x222226, accent: 0x18181c, trousers: 0xf2eee6, shoes: 0x242220, outfitStyle: 'martial', hat: 'headband', hatColor: 0x1c1c20, hairStyle: 'spiky', body: 'heroic', height: 1.06 },
  'dragon tamer yunho':{ skin: 0xe8be98, hair: 0x222228, outfit: 0x1a283c, secondary: 0x8e2632, accent: 0xd8ac4c, trousers: 0x182234, shoes: 0x1e2026, outfitStyle: 'armor', cape: 0x7e202c, hairStyle: 'spiky', height: 1.05 },
  bug_catcher_bumseok: { skin: 0xedc29a, hair: 0x28221c, outfit: 0x948664, secondary: 0x647c48, accent: 0x78a848, trousers: 0x8a7050, shoes: 0x4e3422, outfitStyle: 'vest', lowerStyle: 'shorts', hat: 'satgat', backProp: 'daypack', prop: 'bug-net', body: 'slim', height: 0.92 },
  'Youngster Junho':   { skin: 0xf2caa6, hair: 0x2a2420, outfit: 0x344068, secondary: 0xf4f4f6, accent: 0xe8483c, trousers: 0x38485c, shoes: 0x424656, outfitStyle: 'trainer', lowerStyle: 'shorts', hat: 'cap', hatColor: 0xe8483c, backProp: 'daypack', body: 'slim', height: 0.9 },
  'youngter Jinho':    { skin: 0xf0c8a2, hair: 0x2c2420, outfit: 0x383e5c, secondary: 0xf2d254, accent: 0x4488a8, trousers: 0x726452, shoes: 0x4e3e30, outfitStyle: 'trainer', lowerStyle: 'shorts', hat: 'cap', hatColor: 0x44788c, backProp: 'daypack', body: 'slim', height: 0.9 },
  'school kid yujin':  { gender: 'girl', skin: 0xf4d2b8, hair: 0x2c2c32, outfit: 0x364458, secondary: 0xf6f6f8, accent: 0xc83c4c, trousers: 0x323644, shoes: 0x7c7e84, outfitStyle: 'uniform', lowerStyle: 'skirt', hairStyle: 'bob', glasses: true, backProp: 'daypack', body: 'slim', height: 0.91 },

  // ── 노스단 & Team Suri Operatives ──
  '노스단 Grunt':         { skin: 0xdfc0a4, hair: 0x2c2a2e, outfit: 0x363a44, secondary: 0x222c3c, accent: 0x5698c8, trousers: 0x2c3038, shoes: 0x242830, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'hood', hatColor: 0x383c46, emblem: 0x589ed0, kneepads: true, height: 1.04 },
  '노스단 admin':         { skin: 0xe4c6ae, hair: 0x2a2830, outfit: 0x222430, secondary: 0x382430, accent: 0xc43240, trousers: 0x1c1e26, shoes: 0x181a20, outfitStyle: 'coat', shoeStyle: 'boots', cape: 0x2c202a, emblem: 0xc43240, height: 1.06 },
  '노스단 soldier':       { skin: 0xdcb898, hair: 0x282c30, outfit: 0x343a40, secondary: 0x465258, accent: 0x5898c4, trousers: 0x2e363c, shoes: 0x22262a, outfitStyle: 'armor', shoeStyle: 'boots', hat: 'helmet', kneepads: true, body: 'broad', height: 1.06 },
  '노스단 sentry':        { skin: 0xdcb898, hair: 0x24242c, outfit: 0x303442, secondary: 0x20222a, accent: 0x5898c8, trousers: 0x2a2e38, shoes: 0x1e2026, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'hood', hatColor: 0x2e3240, glasses: 'goggles', kneepads: true, height: 1.05 },
  '노스단 digger':        { skin: 0xd8a882, hair: 0x2c2826, outfit: 0x283648, secondary: 0x445466, accent: 0xd8682c, trousers: 0x324050, shoes: 0x202226, outfitStyle: 'tactical', lowerStyle: 'coveralls', shoeStyle: 'boots', hat: 'hardhat', hatColor: 0xb85228, kneepads: true, prop: 'pickaxe', height: 1.04 },
  '노스단 courier Cheol': { skin: 0xe0ba96, hair: 0x424248, outfit: 0x262836, secondary: 0x363a52, accent: 0x62a4d4, trousers: 0x222430, shoes: 0x282a32, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'cap', hatColor: 0x282c3c, glasses: 'goggles', backProp: 'tactical-pack', kneepads: true },
  '노스단 scout garam':   { skin: 0xe2bc98, hair: 0x242426, outfit: 0x4e5044, secondary: 0x6c6e58, accent: 0x62a2cc, trousers: 0x484a3e, shoes: 0x2e2c22, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'hood', hatColor: 0x4a4c40, backProp: 'tactical-pack', kneepads: true },
  '노스단 scout hyeol':   { skin: 0xe0b894, hair: 0x38383c, outfit: 0x32343a, secondary: 0x22242a, accent: 0xb83844, trousers: 0x2c2e34, shoes: 0x24262a, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'hood', hatColor: 0x32343a, scarf: 0x8e2832, kneepads: true },
  '노스단 scout ryun':    { gender: 'girl', skin: 0xecd0ba, hair: 0x485464, outfit: 0x3c4046, secondary: 0x282c34, accent: 0x62a4d0, trousers: 0x36383e, shoes: 0x2c2e32, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'hood', hatColor: 0x3c4046, kneepads: true, body: 'slim' },
  'Watchtower Sentry':  { skin: 0xdcb48e, hair: 0x2c2c30, outfit: 0x525448, secondary: 0x727470, accent: 0xc8a24c, trousers: 0x646664, shoes: 0x48483c, outfitStyle: 'winter', shoeStyle: 'boots', hat: 'helmet', fur: 0xc8c6bc, body: 'broad', height: 1.06 },
  'team suri grunt':    { gender: 'girl', skin: 0xdba87e, hair: 0x222026, outfit: 0x2c2e34, secondary: 0x1e2026, accent: 0x8e56b8, trousers: 0x26282e, shoes: 0x1e2024, outfitStyle: 'tactical', shoeStyle: 'boots', hat: 'hood', hatColor: 0x2c2e34, glasses: 'goggles', backProp: 'tactical-pack', emblem: 0x9c62cc, kneepads: true, body: 'slim', height: 1.02 },

  // ── Bird Keepers, Campers, Herders, Picnicker, Occult/Psychic & Town Classes ──
  'Bird keeper Sora':     { gender: 'girl', skin: 0xf2ceb2, hair: 0x523424, outfit: 0x34485c, secondary: 0x786242, accent: 0x62a8c8, trousers: 0x443426, shoes: 0x342420, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'cap', hatColor: 0x34485c, scarf: 0xd8c49e, body: 'slim' },
  'bird keeper Suna':     { gender: 'girl', skin: 0xf2ccb0, hair: 0x443222, outfit: 0x283a4e, secondary: 0x64503c, accent: 0x74b8d8, trousers: 0x342624, shoes: 0x322220, outfitStyle: 'coat', shoeStyle: 'boots', hat: 'beret', hatColor: 0x283a4e, hairStyle: 'long', body: 'slim' },
  'camper Doha':          { skin: 0xebc098, hair: 0x5c3e28, outfit: 0x5a3826, secondary: 0xc89a5c, accent: 0xd86e34, trousers: 0x926444, shoes: 0x342420, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'cap', hatColor: 0xaa7844, backProp: 'hiking-pack', height: 0.96 },
  'Camper Dohyeon':       { skin: 0xebc098, hair: 0x4a3222, outfit: 0x964626, secondary: 0xe6c89c, accent: 0xe88a38, trousers: 0x845434, shoes: 0x342420, outfitStyle: 'vest', lowerStyle: 'shorts', shoeStyle: 'boots', hat: 'cap', hatColor: 0x966642, backProp: 'hiking-pack', height: 0.97 },
  'camper Boksun':        { gender: 'girl', skin: 0xf0c8a6, hair: 0x262222, outfit: 0x9c4626, secondary: 0xee7c36, accent: 0xf4c44e, trousers: 0x646446, shoes: 0x342420, outfitStyle: 'puffer', shoeStyle: 'boots', hat: 'beanie', hatColor: 0xee7c36, backProp: 'hiking-pack', body: 'slim', height: 0.97 },
  'Herder Poksil':        { gender: 'girl', skin: 0xead0b8, hair: 0x8c8a7c, outfit: 0x585646, secondary: 0xc8bea6, accent: 0xb87442, trousers: 0x463834, shoes: 0x423230, outfitStyle: 'hanbok', hat: 'headband', hatColor: 0xc8bea6, hairStyle: 'bun', prop: 'staff', height: 0.96 },
  'picknicker Yena':      { gender: 'girl', skin: 0xf8dac4, hair: 0x643424, outfit: 0xfcf2ee, secondary: 0xe8889a, accent: 0xf26d85, trousers: 0xffffff, shoes: 0x765442, outfitStyle: 'vest', lowerStyle: 'skirt', hairStyle: 'twinbraids', hat: 'wide', hatColor: 0xe8cfa0, backProp: 'daypack', body: 'slim', height: 0.96 },
  'Hex Maniac Boryeong':  { gender: 'girl', skin: 0xf8e8e2, iris: 0x7a7666, hair: 0x3c3e38, outfit: 0xa4747c, secondary: 0xf2e8d4, accent: 0xc83e3c, trousers: 0x285260, shoes: 0x644838, outfitStyle: 'vest', lowerStyle: 'ruffled-skirt', shoeStyle: 'boots', hat: 'headband', hatColor: 0x8c7662, hairStyle: 'bob', body: 'slim', height: 0.98 },
  'Medium Yeong':         { gender: 'girl', skin: 0xf4ded8, hair: 0x483c4c, outfit: 0x44568a, secondary: 0xd8dff2, accent: 0x9878c8, trousers: 0x5264a6, shoes: 0xb4a4b6, outfitStyle: 'hanbok', hairStyle: 'long', prop: 'lantern', body: 'slim' },
  'Psychic Myoja':        { gender: 'girl', skin: 0xf2d8d0, hair: 0x302234, outfit: 0x463458, secondary: 0x746088, accent: 0xb87ce8, trousers: 0x323044, shoes: 0x423244, outfitStyle: 'robe', hairStyle: 'long', body: 'slim' },
  'Rich Boy Hojun':       { skin: 0xf4d2b4, hair: 0x524030, outfit: 0x6e7076, secondary: 0xf8f8fa, accent: 0xc83844, trousers: 0x4e5056, shoes: 0x322420, outfitStyle: 'suit', shoeStyle: 'loafers', hairStyle: 'pompadour', body: 'slim', height: 0.96 },
  'Scholar-Trainer Hyeonu':{ skin: 0xefd0b4, hair: 0x222226, outfit: 0x323446, secondary: 0xf2f2f6, accent: 0x7c9ec8, trousers: 0x2e3040, shoes: 0x2c2c30, outfitStyle: 'suit', shoeStyle: 'loafers', glasses: true, hairStyle: 'short', body: 'slim' },
  'veteran munseok':      { skin: 0xdca880, hair: 0x86888e, outfit: 0x344658, secondary: 0x686c74, accent: 0xd4a64c, trousers: 0x24262c, shoes: 0x423c30, outfitStyle: 'coat', shoeStyle: 'boots', beard: 'goatee', hairStyle: 'short', body: 'broad', height: 1.06 },
  'veteran Seolla':       { gender: 'girl', skin: 0xecd0bc, hair: 0xc8bcbc, outfit: 0x968668, secondary: 0x5e6254, accent: 0xd8b058, trousers: 0x627256, shoes: 0x524232, outfitStyle: 'coat', shoeStyle: 'boots', hairStyle: 'bun', scarf: 0x62343a, height: 1.03 },
  'aroma lady Jiyeon':    { gender: 'girl', skin: 0xf8dac4, hair: 0x44322e, outfit: 0x7a9662, secondary: 0xfaf4e6, accent: 0xf09cb4, trousers: 0xe2dec4, shoes: 0x464232, outfitStyle: 'hanbok', lowerStyle: 'skirt', shoeStyle: 'loafers', hairStyle: 'long', hairClip: 0xffa6c2, body: 'slim' },
  'photographer seulgi':  { gender: 'girl', skin: 0xf4d2b8, hair: 0x242226, outfit: 0x383c4c, secondary: 0xe8e4d8, accent: 0xd86e3c, trousers: 0x344456, shoes: 0x342422, outfitStyle: 'vest', shoeStyle: 'boots', hat: 'beret', hatColor: 0x383c4c, backProp: 'daypack', prop: 'camera', body: 'slim' },
  'shade trainer yuna':   { gender: 'girl', skin: 0xf2d8d2, hair: 0x302234, outfit: 0x1c1c2c, secondary: 0x3c2c4e, accent: 0x9468c4, trousers: 0x302242, shoes: 0x2c203c, outfitStyle: 'coat', lowerStyle: 'skirt', shoeStyle: 'boots', hairStyle: 'bob', body: 'slim' },
  'shadow trainer Jaemin':{ skin: 0xead0c2, hair: 0x222028, outfit: 0x423256, secondary: 0x201e2c, accent: 0x8e62c0, trousers: 0x222030, shoes: 0x2e203e, outfitStyle: 'coat', hat: 'hood', hatColor: 0x362848, hairStyle: 'short', body: 'slim' },
  'shadow trainer miso':  { gender: 'girl', skin: 0xf2d8d0, hair: 0x423252, outfit: 0x242234, secondary: 0x48365c, accent: 0xa472d4, trousers: 0x423254, shoes: 0x302240, outfitStyle: 'coat', lowerStyle: 'stockings', shoeStyle: 'boots', hairStyle: 'long', body: 'slim' },
};

function inferProfileFromKey(key: string, fallbackGender: 'boy' | 'girl'): Partial<CharacterProfile> {
  const k = key.toLowerCase().replace(/^trnclass-/, 'trncls-');
  if (k in CHARACTER_PROFILES) return CHARACTER_PROFILES[k];
  if (k.includes('nurse') || k.includes('간호')) return CHARACTER_PROFILES.center_nurse;
  if (k.includes('clerk') || k.includes('mart') || k.includes('점원')) return CHARACTER_PROFILES.center_clerk;
  if (k.includes('mom') || k.includes('엄마')) return CHARACTER_PROFILES.player_mom;
  if (k.includes('kisun') || k.includes('기선') || k.includes('captain')) return CHARACTER_PROFILES.npc_kisun;
  if (k.includes('harabeoji') || k.includes('할아버지') || k.includes('elder')) return CHARACTER_PROFILES.harabeoji;
  if (k.includes('reception')) return CHARACTER_PROFILES.receptionist;
  if (k.includes('reporter')) return CHARACTER_PROFILES.reporter;
  if (k.includes('guide')) return CHARACTER_PROFILES.gym_guide;
  if (k.includes('acetrainer') || k.includes('ace_trainer') || k.includes('ace trainer')) return CHARACTER_PROFILES['trncls-acetrainer'];
  if (k.includes('beauty') || k.includes('lady') || k.includes('aroma')) return CHARACTER_PROFILES['trncls-beauty'];
  if (k.includes('bugcatcher') || k.includes('bug_catcher') || k.includes('bug')) return CHARACTER_PROFILES['trncls-bugcatcher'];
  if (k.includes('hiker')) return CHARACTER_PROFILES.hiker_Cheol;
  if (k.includes('ruin') || k.includes('archaeolog')) return CHARACTER_PROFILES['trncls-ruinmaniac'];
  if (k.includes('miner') || k.includes('digger')) return CHARACTER_PROFILES.miner_gapdol;
  if (k.includes('worker') || k.includes('engineer') || k.includes('stonemason') || k.includes('quarry')) return CHARACTER_PROFILES.worker_cheol;
  if (k.includes('sailor') || k.includes('boatswain')) return CHARACTER_PROFILES['sailor Baek'];
  if (k.includes('fisher') || k.includes('angler')) return CHARACTER_PROFILES['fisher Baram'];
  if (k.includes('farmer')) return CHARACTER_PROFILES['paddy farmer deok'];
  if (k.includes('skier') || k.includes('skater')) return CHARACTER_PROFILES['skier yuna'];
  if (k.includes('swimmer')) return fallbackGender === 'girl' ? CHARACTER_PROFILES.swimmer_miho : CHARACTER_PROFILES.swimmer_haram;
  if (k.includes('노스단') || k.includes('nosdan') || k.includes('galactic')) return CHARACTER_PROFILES['노스단 Grunt'];
  if (k.includes('suri')) return CHARACTER_PROFILES['team suri grunt'];
  if (k.includes('black belt') || k.includes('martial')) return CHARACTER_PROFILES['Black belt mujin'];
  if (k.includes('ranger')) return CHARACTER_PROFILES.ranger_hyunwoo;
  if (k.includes('scientist') || k.includes('scholar')) return CHARACTER_PROFILES['trncls-scientist'];
  if (k.includes('veteran') || k.includes('inspector') || k.includes('warden') || k.includes('judge')) return CHARACTER_PROFILES['trncls-veteran'];
  if (k.includes('youngster') || k.includes('child') || k.includes('youth')) return CHARACTER_PROFILES['trncls-youngster'];
  if (k.includes('camper') || k.includes('picnic')) return CHARACTER_PROFILES['Camper Dohyeon'];
  if (k.includes('hex') || k.includes('medium') || k.includes('psychic')) return CHARACTER_PROFILES['Hex Maniac Boryeong'];
  return {};
}

/** Champion Hwangeum: the shared rig in his black-and-gold stage uniform. */
export const buildHwangeumModel = (): PlayerModel => buildCharacterModel('npc_hwangeum');

/**
 * Build a 2D-illustration-faithful, 18-joint articulated true-3D model for any
 * named trainer, Gym Leader, Elite Four, Eosa Chief, villain, or town NPC:
 *   • Articulated joints: Pelvis (`rig`), Torso/Spine (`torso`), Neck/Head (`head`),
 *     Eyes (`blink`), Left/Right Shoulders (`armL`/`armR`), Elbows (`foreL`/`foreR`),
 *     Wrists (`handL`/`handR` + hand-held prop joint!), Hips (`legL`/`legR`),
 *     Knees (`shinL`/`shinR`), Ankles (`footL`/`footR`), plus secondary
 *     `capeJoint` and `skirtJoint` follow-through!
 */
export function buildCharacterModel(
  key: string,
  fallbackDesign: 'boy' | 'girl' = 'boy',
  profile?: Partial<CharacterProfile>,
): PlayerModel {
  const normKey = key.normalize('NFC').replace(/^trnclass-/, 'trncls-').replace('champion-hwangeum', 'npc_hwangeum');
  if (normKey === 'trainer_boy' || normKey === 'trainer_girl') {
    return buildPlayerModel(normKey === 'trainer_girl' ? 'girl' : 'boy');
  }

  const fallback: CharacterProfile = fallbackDesign === 'girl'
    ? { ...DEFAULT_PROFILE, gender: 'girl', hairStyle: 'bun', lowerStyle: 'skirt', body: 'slim', accent: BACKPACK }
    : { ...DEFAULT_PROFILE, gender: 'boy' };
  const p: CharacterProfile = {
    ...fallback,
    ...inferProfileFromKey(normKey, fallbackDesign),
    ...(CHARACTER_PROFILES[normKey] ?? CHARACTER_PROFILES[key] ?? {}),
    ...(profile ?? {}),
  };

  const girl = p.gender === 'girl' || (p.gender === undefined && fallbackDesign === 'girl' && !(normKey in CHARACTER_PROFILES));
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  const width = p.body === 'heroic' ? 1.1 : p.body === 'broad' ? 1.05 : p.body === 'slim' ? 0.94 : 1;
  const skin = p.skin ?? (girl ? 0xf6d5bc : SKIN);
  const trousers = p.trousers ?? (p.outfitStyle === 'martial' ? 0xeee9df : 0x2a2e36);
  const shoes = p.shoes ?? 0x202228;
  const lowerStyle = p.lowerStyle ?? (p.outfitStyle === 'swim' ? 'swim' : 'trousers');
  const shoeStyle = p.shoeStyle ?? (p.outfitStyle === 'armor' ? 'boots' : 'sneakers');

  beginSurfaces([
    [p.fur, Surf.knit], [p.scarf, Surf.knit], [p.outfitStyle === 'armor' ? p.secondary : undefined, Surf.metal], [p.outfitStyle === 'armor' ? p.outfit : undefined, Surf.leather],
    [p.hat === 'beanie' ? p.hatColor : undefined, Surf.knit], [p.hat === 'hardhat' || p.hat === 'helmet' ? p.hatColor : undefined, Surf.leather],
    [p.hat === 'crown' || p.outfitStyle === 'stage' ? p.accent : undefined, Surf.metal],
    ...[0x22242a, 0x282a32, 0x4a3626, 0x62442c, 0x7c5432, 0x5c4632, 0x8a643c, 0x7c5634, 0x6e4a2c, 0x26282e, 0x24262e, 0x242830, 0x2c3038, 0x161820, 0x6e5034, 0xe84238, 0x242022].map((c) => [c, Surf.leather] as const),
    [shoes, Surf.leather], [p.hair, Surf.hair], [skin, Surf.skin],
  ]);

  const LEG = girl ? 1.30 : 1.27;
  const upper = new THREE.Group();
  upper.position.y = (0.41 - 0.025) * (LEG - 1);
  rig.add(upper);

  // ── 3-Joint Articulated Legs (Hip → Knee → Ankle/Foot) ──
  const legL = new THREE.Group(), legR = new THREE.Group();
  const shinL = new THREE.Group(), shinR = new THREE.Group();
  const footL = new THREE.Group(), footR = new THREE.Group();
  for (const [leg, shin, foot, off] of [
    [legL, shinL, footL, -0.074],
    [legR, shinR, footR, 0.074],
  ] as [THREE.Group, THREE.Group, THREE.Group, number][]) {
    const bareThigh = lowerStyle === 'swim';
    const bareCalf = lowerStyle === 'shorts' || lowerStyle === 'skirt' || lowerStyle === 'ruffled-skirt' || lowerStyle === 'swim';
    const thighColor = bareThigh ? trousers : lowerStyle === 'stockings' || lowerStyle === 'skirt' || lowerStyle === 'ruffled-skirt' ? skin : trousers;
    const calfColor = bareCalf ? skin : trousers;

    const wT = (lowerStyle === 'shorts' ? 1.12 : 1) * width, bare = thighColor === skin;
    tailor(leg, thighColor, [
      [0.05, 0.03 * wT, 0.034 * wT], [0.012, 0.058 * wT, 0.066 * wT], [-0.05, 0.057 * wT, 0.064 * wT],
      [-0.12, 0.052 * wT, 0.058 * wT], [-0.178, (bare ? 0.044 : 0.051) * wT, (bare ? 0.05 : 0.056) * wT], [-0.2, 0.034 * wT, 0.038 * wT], [-0.204, 0.001, 0.001],
    ]);
    if (lowerStyle === 'shorts') {
      const cuff = cylinder(0.064 * width, 0.068 * width, 0.036, trousers, 10);
      cuff.position.y = -0.165;
      leg.add(cuff);
    }

    shin.position.y = -0.18;
    // Knee, then a calf that swells and narrows (bare) or trouser cloth that breaks at the hem
    tailor(shin, calfColor, bareCalf || calfColor === skin
      ? [[0.03, 0.028 * width, 0.03 * width], [0.004, 0.044 * width, 0.049 * width], [-0.05, 0.045 * width, 0.05 * width, -0.004], [-0.1, 0.038 * width, 0.042 * width, -0.003], [-0.15, 0.034 * width, 0.038 * width], [-0.156, 0.001, 0.001]]
      : [[0.03, 0.034 * width, 0.036 * width], [0.004, 0.051 * width, 0.056 * width], [-0.06, 0.05 * width, 0.056 * width], [-0.12, 0.053 * width, 0.06 * width], [-0.146, 0.056 * width, 0.063 * width], [-0.152, 0.054 * width, 0.061 * width], [-0.153, 0.001, 0.001]]);
    if (p.outfitStyle === 'stage') {
      const s = off < 0 ? -1 : 1;
      for (const [g, y0, y1, r0, r1] of [[leg, 0.004, -0.178, 0.059, 0.052], [shin, 0.004, -0.146, 0.052, 0.057]] as const) g.add(tube(p.accent, 0.0075, [s * r0, y0, 0.002], [s * (r0 + r1) / 2, (y0 + y1) / 2, 0.002], [s * r1, y1, 0.002]));
    }
    if (p.kneepads || lowerStyle === 'coveralls') {
      const pad = box(0.076 * width, 0.066, 0.045, p.kneepads ? 0x3b4048 : p.secondary);
      pad.position.set(0, -0.012, 0.052);
      shin.add(pad);
      if (lowerStyle === 'coveralls') {
        const refl = cylinder(0.056 * width, 0.056 * width, 0.024, 0xd8dee6, 10);
        refl.position.y = -0.11;
        shin.add(refl);
      }
    } else if (bareCalf && shoeStyle !== 'sandals' && shoeStyle !== 'barefoot') {
      const sock = cylinder(0.049 * width, 0.047 * width, 0.045, 0xf2f0ea, 10);
      sock.position.y = -0.128;
      shin.add(sock);
    }

    // Boot shafts stay on shin, articulated foot pivots at ankle (`y = -0.16`)
    if (shoeStyle === 'rainboots') {
      const shaft = cylinder(0.062 * width, 0.056 * width, 0.12, shoes, 10);
      shaft.position.set(0, -0.10, 0.005);
      shin.add(shaft);
    } else if (shoeStyle === 'ribbon-boots') {
      const shaft = cylinder(0.068 * width, 0.056 * width, 0.115, shoes, 12);
      shaft.position.set(0, -0.105, 0.008);
      for (const s of [-1, 1]) {
        const bow = ellipsoid(0.042, 0.028, 0.022, p.scarf ?? 0x243452);
        bow.position.set(s * 0.022, -0.082, 0.068);
        bow.rotation.z = s * 0.28;
        shin.add(bow);
      }
      shin.add(shaft);
    } else if (shoeStyle === 'boots') {
      const shaft = cylinder(0.058 * width, 0.055 * width, 0.088, shoes, 10);
      shaft.position.set(0, -0.115, 0.004);
      shin.add(shaft);
      if (p.fur !== undefined && (p.outfitStyle === 'winter' || p.outfitStyle === 'armor')) {
        const furTop = new THREE.Mesh(new THREE.TorusGeometry(0.056 * width, 0.018, 6, 12), toonMat(p.fur));
        furTop.rotation.x = Math.PI / 2;
        furTop.position.set(0, -0.072, 0.004);
        shin.add(furTop);
      }
    }

    foot.position.set(0, -0.16, 0);
    if (shoeStyle === 'barefoot') {
      // Sculpted martial-artist bare foot + ankle + toe row (`npc_byeoksan.png`)
      const instep = ellipsoid(0.112 * width, 0.056, 0.174, skin);
      instep.position.set(0, -0.008, 0.024);
      foot.add(instep);
      for (let ti = -1.5; ti <= 1.5; ti += 1) {
        const toe = ellipsoid(0.024 * width, 0.024, 0.036, skin, 8);
        toe.position.set(ti * 0.022 * width, -0.018, 0.105 - Math.abs(ti) * 0.004);
        foot.add(toe);
      }
    } else if (shoeStyle === 'sandals') {
      const fMesh = ellipsoid(0.116 * width, 0.052, 0.172, skin);
      fMesh.position.set(0, -0.004, 0.024);
      const sole = box(0.12 * width, 0.022, 0.18, shoes);
      sole.position.set(0, -0.022, 0.024);
      const strap = box(0.122 * width, 0.018, 0.042, p.accent);
      strap.position.set(0, 0.008, 0.032);
      foot.add(fMesh, sole, strap);
    } else {
      const fMesh = ellipsoid(0.132 * width, 0.076, 0.186, shoes);
      fMesh.position.set(0, 0, 0.026);
      const soleColor = shoeStyle === 'loafers' ? 0x2a201c : shoeStyle === 'sneakers' ? 0xf2f2f0 : 0x1e1c1c;
      const sole = ellipsoid(0.138 * width, 0.028, 0.194, soleColor);
      sole.position.set(0, -0.024, 0.026);
      foot.add(fMesh, sole);
      if (p.outfitStyle === 'stage') {
        for (const s of [-1, 1]) { const panel = ellipsoid(0.05, 0.062, 0.088, p.accent); panel.position.set(s * 0.046, 0.004, 0.0); foot.add(panel); }
        const ankle = cylinder(0.052, 0.058, 0.05, p.accent, 14), tongue = ellipsoid(0.052, 0.07, 0.03, p.secondary);
        ankle.position.set(0, 0.034, -0.008); tongue.position.set(0, 0.046, 0.052); tongue.rotation.x = -0.5; foot.add(ankle, tongue);
        for (let i = 0; i < 3; i++) { const lace = ellipsoid(0.052 - i * 0.006, 0.009, 0.013, 0xb4b8c0); lace.position.set(0, 0.044 - i * 0.008, 0.062 + i * 0.022); foot.add(lace); }
      }
      if (shoeStyle === 'loafers' && p.emblem !== undefined) {
        const bow = ellipsoid(0.048, 0.022, 0.026, p.accent);
        bow.position.set(0, 0.028, 0.068);
        foot.add(bow);
      }
    }

    bakeJoint(foot);
    shin.add(foot);
    bakeJoint(shin);
    leg.add(shin);
    leg.position.set(off * width, 0.41, 0);
    bakeJoint(leg);
    // Longer in the leg: bones and cloth stretch together, so knees and ankles still bend cleanly
    for (const j3 of [leg, shin]) for (const c of j3.children) { c.position.y *= LEG; if (c instanceof THREE.Mesh) c.geometry.scale(1, LEG, 1); }
    leg.position.y = 0.025 + (0.41 - 0.025) * LEG;
    rig.add(leg);
  }

  // ── Torso, Secondary Skirt/Coat Joint & Secondary Cape Joint ──
  const torso = new THREE.Group();
  const skirtJoint = new THREE.Group();
  skirtJoint.position.set(0, 0.46, 0);
  const capeJoint = new THREE.Group();
  capeJoint.position.set(0, 0.73, -0.105);

  const torsoW = (p.outfitStyle === 'puffer' ? 0.38 : girl ? 0.325 : 0.35) * width;
  const girth = torsoW / 0.35, deep = p.outfitStyle === 'puffer' ? 1.14 : 1, waist = girl ? 0.9 : 0.97;
  // Shoulders fall away from the neck; the chest carries down into the waist
  const build: Ring[] = [
    [0.790, 0.050, 0.046], [0.776, 0.074 * girth, 0.058], [0.758, 0.114 * girth, 0.071 * deep], [0.732, 0.149 * girth, 0.084 * deep], [0.700, 0.164 * girth, 0.096 * deep],
    [0.64, 0.163 * girth, 0.103 * deep], [0.56, 0.158 * girth * waist, 0.101 * deep], [0.49, 0.152 * girth * waist, 0.097 * deep],
    [0.43, 0.152 * girth, 0.097 * deep], [0.405, 0.148 * girth, 0.094 * deep], [0.403, 0.001, 0.001],
  ];
  const torsoMesh = tailor(torso, p.outfitStyle === 'vest' ? p.secondary : p.outfit, build, 0, 36);
  const tone = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
  const lay = (c: number, rows: [number, number, number][], off?: number) => drape(torso, build, c, rows, off);
  const mirror = (c: number, rows: [number, number, number][], off?: number) => { lay(c, rows, off); lay(c, rows.map(([y, a, b]) => [y, -b, -a] as [number, number, number]), off); };
  const stud = (x: number, y: number, c: number, r = 0.0085) => { const b = drape(torso, build, c, [[y + r, x - r * 0.6, x + r * 0.6], [y + r * 0.4, x - r, x + r], [y - r * 0.4, x - r, x + r], [y - r, x - r * 0.6, x + r * 0.6]], 0.016); b.userData.surf = Surf.metal; };
  /** Shirt in the opening, folded lapels either side. */
  const openFront = (shirt: number, lapel: number, low = 0.50) => {
    lay(shirt, [[0.768, -0.046, 0.046], [0.70, -0.045, 0.045], [0.60, -0.028, 0.028], [low, -0.004, 0.004]], 0.005);
    mirror(lapel, [[0.768, 0.034, 0.070], [0.715, 0.036, 0.098], [0.690, 0.036, 0.082], [0.60, 0.022, 0.050], [low, 0.002, 0.016]], 0.012);
  };
  const neckMesh = cylinder(0.062, 0.07, 0.112, skin);
  neckMesh.position.y = 0.772;
  const hem = ellipsoid(0.295 * width, 0.12, 0.18, p.outfitStyle === 'swim' && girl ? skin : p.outfit);
  hem.position.y = 0.43;
  torso.add(neckMesh, hem);

  // Skirts & Lower Robes attached to articulated `skirtJoint` for natural stride sway!
  if (lowerStyle === 'skirt') {
    tailor(skirtJoint, trousers, [[0.012, 0.13 * width, 0.105], [-0.06, 0.158 * width, 0.135], [-0.15, 0.194 * width, 0.172], [-0.203, 0.21 * width, 0.19], [-0.206, 0.001, 0.001]], 0.05);
  } else if (lowerStyle === 'ruffled-skirt') {
    for (let tier = 0; tier < 3; tier++) {
      const rTop = (0.125 + tier * 0.036) * width;
      const rBot = (0.175 + tier * 0.044) * width;
      const frill = cylinder(rTop, rBot, 0.115, tier === 2 ? p.secondary : trousers, 16);
      frill.position.y = -0.05 - tier * 0.095;
      skirtJoint.add(frill);
    }
  }

  // Outfit-specific upper tailoring matched to 2D illustrations
  if (p.outfitStyle === 'puffer' || p.outfitStyle === 'winter') {
    lay(p.secondary, [[0.74, -0.038, 0.038], [0.60, -0.030, 0.030], [0.47, -0.014, 0.014]], 0.004);
    lay(tone(p.outfit, 0.72), [[0.74, 0.036, 0.047], [0.47, 0.013, 0.023]], 0.012);
    const puffSkirt = cylinder(0.165 * width, 0.228 * width, 0.26, p.outfit, 14);
    puffSkirt.position.y = -0.08;
    skirtJoint.add(puffSkirt);
    const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.118 * width, 0.042, 6, 14), toonMat(p.fur ?? p.outfit));
    hoodCollar.rotation.x = Math.PI / 2;
    hoodCollar.position.set(0, 0.748, -0.012);
    torso.add(hoodCollar);
    for (const y of [0.5, 0.59, 0.68]) {
      const quilt = new THREE.Mesh(new THREE.TorusGeometry(0.165 * width, 0.012, 5, 14), toonMat(p.outfit));
      quilt.rotation.x = Math.PI / 2;
      quilt.scale.z = 0.65;
      quilt.position.y = y;
      torso.add(quilt);
    }
  } else if (p.outfitStyle === 'suit') {
    openFront(p.secondary, p.glasses === 'sunglasses' ? p.accent : tone(p.outfit, 0.80), 0.53);
    lay(p.accent, [[0.752, -0.012, 0.012], [0.735, -0.015, 0.015], [0.725, -0.008, 0.008], [0.60, -0.017, 0.017], [0.565, -0.002, 0.002]], 0.014);
    for (const y of [0.512, 0.472]) stud(0.012, y, tone(p.outfit, 0.45));
    girdle(torso, build, tone(p.outfit, 0.86), 0.42, 0.022, 0.006);
  } else if (p.outfitStyle === 'stage') {
    const gold = p.accent, vest = 0x272a33, royal = 0x2f56a0;
    // Double-breasted waistcoat over a roll neck, shown between the open jacket fronts
    lay(vest, [[0.772, -0.050, 0.050], [0.70, -0.058, 0.058], [0.56, -0.052, 0.052], [0.425, -0.046, 0.046]], 0.004);
    lay(tone(vest, 0.72), [[0.735, 0.020, 0.028], [0.66, -0.004, 0.004], [0.60, -0.030, -0.022]], 0.008);
    for (const y of [0.695, 0.61, 0.555, 0.50]) for (const s of [-1, 1]) stud(s * 0.031, y, gold, 0.0078);
    // Lapels: white piping, then a black facing, then the gold front edge down to the hem
    mirror(p.secondary, [[0.752, 0.056, 0.108], [0.708, 0.060, 0.122], [0.640, 0.062, 0.092], [0.590, 0.056, 0.066]], 0.011);
    mirror(tone(p.outfit, 1.35), [[0.746, 0.060, 0.100], [0.708, 0.065, 0.113], [0.642, 0.066, 0.086], [0.598, 0.059, 0.066]], 0.016);
    mirror(gold, [[0.602, 0.053, 0.069], [0.50, 0.053, 0.068], [0.425, 0.050, 0.066]], 0.015);
    for (const y of [0.565, 0.505, 0.450]) stud(-0.082, y, gold, 0.0085);
    girdle(torso, build, gold, 0.412, 0.016, 0.009);
    // Belt at the opening, and a tail of piping up the back
    lay(gold, [[0.448, -0.047, 0.047], [0.422, -0.046, 0.046]], 0.010);
    const buckle = box(0.040, 0.030, 0.012, 0xdce3ec); buckle.position.set(0, 0.435, 0.112); buckle.userData.surf = Surf.metal; torso.add(buckle);
    torso.add(tube(gold, 0.006, [0, 0.735, -0.088], [0, 0.60, -0.108], [0, 0.42, -0.102]));
    // Stand collar flared open, royal blue inside with a gold rim
    for (const s of [-1, 1]) {
      const rows = 7, pos: number[] = [], idx: number[] = [], rim: [number, number, number][] = [];
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, a = Math.PI - t * 2.42, flare = t * t;
        const x0 = Math.sin(a) * 0.080, z0 = Math.cos(a) * 0.066 + 0.002, x1 = Math.sin(a) * (0.092 + 0.034 * flare), z1 = Math.cos(a) * (0.076 + 0.022 * flare) + 0.004, y1 = 0.842 - 0.012 * flare;
        pos.push(s * x0, 0.752 - 0.022 * flare, z0, s * x1, y1, z1); rim.push([s * x1, y1, z1]);
        if (i) { const b = i * 2; idx.push(b - 2, b, b - 1, b, b + 1, b - 1); }
      }
      for (const [c, off] of [[royal, 0], [p.outfit, 0.006]] as const) {
        const g = new THREE.BufferGeometry(), out = pos.slice();
        if (off) for (let i = 0; i < out.length; i += 3) { const n = Math.hypot(out[i], out[i + 2]) || 1; out[i] *= 1 + off / n; out[i + 2] *= 1 + off / n; }
        g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setIndex((off ? s > 0 : s < 0) ? idx.slice().reverse() : idx); g.computeVertexNormals();
        torso.add(new THREE.Mesh(g, toonMat(c)));
      }
      torso.add(tube(gold, 0.0055, ...rim), tube(gold, 0.0055, rim[rows], [s * Math.sin(Math.PI - 2.42) * 0.080, 0.730, Math.cos(Math.PI - 2.42) * 0.066 + 0.010]));
      // Epaulette: a stiff board with braid and a button
      const board = new THREE.Group(); board.position.set(s * 0.118, 0.752, 0); board.rotation.z = -s * 0.36;
      const plate = ellipsoid(0.104, 0.024, 0.090, gold); board.add(plate);
      for (const z of [-0.026, 0, 0.026]) board.add(tube(tone(gold, 0.72), 0.0042, [-0.044, 0.010, z], [0, 0.0135, z], [0.044, 0.010, z]));
      torso.add(board);
    }
    // Two chains swing from the collar to the pin on his chest
    for (const [drop, x0, x1, n] of [[0.655, -0.074, 0.070, 13], [0.588, -0.086, 0.094, 18]] as const) for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = 0.728 - (0.728 - drop) * Math.sin(Math.PI * t) - (drop < 0.6 ? 0.026 * t : 0);
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.0082, 0.0029, 5, 9), toonMat(gold));
      link.position.set(x, y, 0.106 + 0.010 * Math.sin(Math.PI * t) - 0.55 * x * x * 4); link.rotation.set(i % 2 ? 1.1 : 0, i % 2 ? 0.5 : 0, Math.cos(Math.PI * t) * 0.9); torso.add(link);
    }
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.017), toonMat(gold)); pin.scale.set(1.35, 0.8, 0.5); pin.position.set(0.094, 0.702, 0.096); torso.add(pin);
  } else if (p.outfitStyle === 'sailor') {
    lay(p.secondary, [[0.768, -0.060, 0.060], [0.62, -0.064, 0.064], [0.44, -0.058, 0.058]], 0.005);
    for (let sy = 0.49; sy <= 0.70; sy += 0.036) lay(0x2a4870, [[sy + 0.007, -0.059, 0.059], [sy - 0.007, -0.059, 0.059]], 0.009);
    coatTails(skirtJoint, p.outfit, [[0.05, 0.158 * width, 0.106], [-0.04, 0.17 * width, 0.128], [-0.16, 0.19 * width, 0.158]], 0.36);
    mirror(tone(p.outfit, 0.82), [[0.768, 0.046, 0.078], [0.70, 0.056, 0.112], [0.61, 0.058, 0.082], [0.45, 0.056, 0.070]], 0.013);
    for (const by of [0.49, 0.555, 0.62]) for (const bx of [-0.090, 0.090]) stud(bx, by, p.accent);
  } else if (p.outfitStyle === 'tactical') {
    lay(p.secondary, [[0.74, -0.070, 0.090], [0.64, -0.082, 0.104], [0.49, -0.070, 0.092]], 0.010);
    lay(p.accent, [[0.74, -0.022, -0.010], [0.49, -0.022, -0.010]], 0.016);
    girdle(torso, build, 0x22242a, 0.455, 0.042, 0.012);
    const buckle = box(0.046, 0.034, 0.014, 0x9aa4b2);
    buckle.position.set(0, 0.455, 0.112);
    torso.add(buckle);
    for (const side of [-1, 1]) {
      const pouch = box(0.052, 0.064, 0.048, 0x282a32);
      pouch.position.set(side * 0.155 * width, 0.445, 0.02);
      torso.add(pouch);
    }
  } else if (p.outfitStyle === 'vest') {
    // A cut waistcoat over the shirt: open neck, stitched pockets, hem over the belt
    const shell = build.filter(([y]) => y < 0.735 && y > 0.44).map(([y, w, d]) => [y, w * (y > 0.71 ? 0.93 : 1.035), d + 0.007] as Ring);
    tailor(torso, p.outfit, [[0.752, 0.092 * girth, 0.069], ...shell, [0.448, 0.158 * girth, 0.104], [0.446, 0.146 * girth, 0.092]], 0, 36);
    lay(p.secondary, [[0.770, -0.050, 0.050], [0.70, -0.044, 0.044], [0.62, -0.022, 0.022], [0.565, -0.002, 0.002]], 0.012);
    mirror(tone(p.outfit, 0.78), [[0.765, 0.044, 0.060], [0.70, 0.040, 0.055], [0.62, 0.018, 0.032], [0.565, 0.000, 0.012]], 0.017);
    mirror(tone(p.outfit, 0.86), [[0.545, 0.052, 0.112], [0.540, 0.050, 0.114], [0.488, 0.054, 0.110]], 0.016);
    mirror(tone(p.outfit, 0.70), [[0.549, 0.050, 0.114], [0.536, 0.050, 0.114]], 0.020);
    for (const y of [0.535, 0.495, 0.458]) stud(0, y, p.accent, 0.0075);
    girdle(torso, build, 0x4a3626, 0.428, 0.026, 0.010);
  } else if (p.outfitStyle === 'coat') {
    coatTails(skirtJoint, p.outfit, [[0.07, 0.158 * width, 0.106], [-0.02, 0.17 * width, 0.13], [-0.13, 0.196 * width, 0.165], [-0.25, 0.222 * width, 0.196]]);
    openFront(p.diamondVest ? 0x2c3038 : p.secondary, p.gengarEmblem ? p.outfit : tone(p.outfit, 0.80), 0.46);
    if (!p.gengarEmblem) mirror(p.accent, [[0.768, 0.030, 0.037], [0.70, 0.032, 0.038], [0.60, 0.019, 0.025], [0.47, 0.001, 0.006]], 0.015);
    if (p.diamondVest) {
      // Professor Song's signature charcoal vest with 4 red diamonds + high white collar & red tie (`npc_song.webp`)
      const collar = cylinder(0.072, 0.078, 0.048, 0xf6f7fa, 12);
      collar.position.set(0, 0.735, 0.015);
      const tie = box(0.028, 0.09, 0.02, p.accent);
      tie.position.set(0, 0.68, 0.11);
      torso.add(collar, tie);
      for (const [dx, dy] of [[-0.028, 0.61], [0.028, 0.61], [-0.028, 0.55], [0.028, 0.55]] as const) {
        const dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), toonMat(p.accent));
        dia.scale.set(0.85, 1.25, 0.35);
        dia.position.set(dx, dy, 0.112);
        torso.add(dia);
      }
    }
    if (p.gengarEmblem) {
      // Leader Jin's iconic white Gengar-grin graphic on black turtleneck (`npc_jin.png`)
      for (const sx of [-1, 1]) {
        const eyeTri = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.032, 3), toonMat(0xf0f4fc));
        eyeTri.position.set(sx * 0.032, 0.635, 0.112);
        eyeTri.rotation.z = sx * 0.55;
        torso.add(eyeTri);
      }
      const grin = box(0.076, 0.02, 0.012, 0xf0f4fc);
      grin.position.set(0, 0.592, 0.112);
      torso.add(grin);
    }
  } else if (p.outfitStyle === 'robe' || p.outfitStyle === 'hanbok') {
    // Gathered cloth: deep folds that open toward the hem
    tailor(skirtJoint, p.outfitStyle === 'hanbok' && p.saekdong ? p.trousers ?? p.secondary : p.outfit, [
      [0.1, 0.16 * width, 0.115], [0.04, 0.186 * width, 0.15], [-0.08, 0.232 * width, 0.212], [-0.2, 0.27 * width, 0.262], [-0.292, 0.29 * width, 0.288], [-0.3, 0.284 * width, 0.282], [-0.302, 0.001, 0.001],
    ], 0.06);
    if (p.saekdong) {
      // Elite Four Saleum's royal gold-embroidered crimson front panel (`스란치마`, `npc_saleum.png`)
      const goldPanel = box(0.135 * width, 0.34, 0.025, p.accent);
      goldPanel.position.set(0, -0.10, 0.205);
      skirtJoint.add(goldPanel);
    }
    // Overlapping collar (깃) with its white strip (동정), left over right
    lay(p.secondary, [[0.770, 0.026, 0.056], [0.70, -0.006, 0.030], [0.63, -0.040, 0.000], [0.60, -0.054, -0.016]], 0.010);
    lay(p.secondary, [[0.770, -0.056, -0.026], [0.70, -0.030, 0.006], [0.63, 0.002, 0.042], [0.585, 0.024, 0.066]], 0.015);
    mirror(0xfaf8f2, [[0.772, 0.024, 0.032], [0.725, 0.006, 0.014]], 0.020);
    girdle(torso, build, p.accent, p.outfitStyle === 'hanbok' ? 0.575 : 0.515, 0.040, 0.010);
    if (p.outfitStyle === 'hanbok') {
      // Ribbon ties (고름): a flat bow loop and two long tails
      lock(torso, p.accent, 0.017, [0.030, 0.602, 0.112], [0.064, 0.622, 0.118], [0.084, 0.596, 0.114], [0.042, 0.594, 0.118]);
      lock(torso, p.accent, 0.017, [0.030, 0.604, 0.116], [0.024, 0.52, 0.128], [0.034, 0.41, 0.142], [0.030, 0.33, 0.160]);
      lock(torso, tone(p.accent, 0.86), 0.015, [0.034, 0.602, 0.114], [0.050, 0.53, 0.126], [0.056, 0.45, 0.140], [0.062, 0.40, 0.150]);
    }
  } else if (p.outfitStyle === 'martial') {
    if (p.openChest) {
      // Leader Byeoksan's muscular open chest framed by thick charcoal dobok lapels (`npc_byeoksan.png`)
      const chestSkin = ellipsoid(0.13 * width, 0.20, 0.04, skin, 10);
      chestSkin.position.set(0, 0.635, 0.092);
      torso.add(chestSkin);
    }
    if (p.openChest) mirror(p.secondary, [[0.772, 0.030, 0.062], [0.68, 0.052, 0.086], [0.58, 0.040, 0.072], [0.49, 0.004, 0.034]], 0.014);
    else {
      lay(p.secondary, [[0.770, 0.026, 0.060], [0.68, -0.018, 0.022], [0.58, -0.066, -0.026], [0.50, -0.098, -0.062]], 0.010);
      lay(p.secondary, [[0.770, -0.060, -0.026], [0.68, -0.022, 0.018], [0.58, 0.026, 0.066], [0.50, 0.062, 0.098]], 0.015);
    }
    girdle(torso, build, p.accent, 0.468, 0.040, 0.012);
    const knot = ellipsoid(0.044, 0.036, 0.030, p.accent);
    knot.position.set(0.012, 0.468, 0.116);
    torso.add(knot);
    for (const [x, end] of [[-0.022, 0.31], [0.040, 0.335]] as const) lock(torso, p.accent, 0.015, [0.012, 0.462, 0.118], [x * 0.7, 0.42, 0.126], [x, end, 0.122]);
  } else if (p.outfitStyle === 'swim') {
    if (!girl) {
      torsoMesh.material = toonMat(skin);
    } else {
      const strap = box(0.22 * width, 0.04, 0.18, p.secondary);
      strap.position.y = 0.69;
      torso.add(strap);
    }
  } else {
    lay(p.secondary, [[0.770, -0.046, 0.046], [0.725, -0.028, 0.028], [0.690, -0.003, 0.003]], 0.006);
    mirror(tone(p.outfit, 0.82), [[0.772, 0.036, 0.074], [0.735, 0.030, 0.082], [0.705, 0.008, 0.040]], 0.014);
    lay(p.accent, [[0.690, -0.009, 0.009], [0.42, -0.009, 0.009]], 0.009);
    mirror(tone(p.outfit, 0.84), [[0.520, 0.060, 0.120], [0.512, 0.060, 0.120]], 0.012);
    for (const y of [0.545, 0.60, 0.655]) stud(0, y, 0xffd074, 0.0075);
    girdle(torso, build, p.secondary, 0.415, 0.022, 0.007);
  }

  if (p.foliageMantle) {
    // Leader Noksaek's leafy green foliage shoulder mantle (`npc_noksaek.png`)
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const leaf = ellipsoid(0.11 * width, 0.045, 0.13, i % 2 === 0 ? 0x4c7634 : 0x689444, 8);
      leaf.position.set(Math.sin(ang) * 0.155 * width, 0.725, Math.cos(ang) * 0.10);
      leaf.rotation.set(Math.cos(ang) * 0.32, ang, -Math.sin(ang) * 0.32);
      torso.add(leaf);
    }
  }

  if (p.emblem !== undefined) {
    const crest = ellipsoid(0.052, 0.052, 0.018, p.emblem);
    crest.position.set(0.068 * width, 0.645, 0.108);
    torso.add(crest);
  }

  if (p.outfitStyle === 'armor') {
    // Breastplate over lamellar rows
    tailor(torso, p.secondary, build.filter(([y]) => y < 0.745 && y > 0.47).map(([y, w, d]) => [y, w * 1.05 + 0.006, d + 0.018 + 0.010 * Math.sin((y - 0.47) / 0.27 * Math.PI)] as Ring), 0, 36).userData.surf = Surf.metal;
    for (const y of [0.655, 0.60, 0.545, 0.49]) girdle(torso, build, tone(p.secondary, 0.66), y, 0.012, 0.030);
    mirror(p.accent, [[0.735, 0.050, 0.062], [0.62, 0.070, 0.082]], 0.034);
    for (const x of [-0.21 * width, 0.21 * width]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.095 * width, 8, 6), toonMat(p.outfit));
      pad.scale.y = 0.65;
      pad.position.set(x, 0.725, 0);
      torso.add(pad);
    }
    // Joseon lamellar scale tassets (`두정갑` skirt plates for Hwageum, Taewang, Baekho)
    for (const sx of [-1, 1]) {
      const tasset = box(0.125 * width, 0.15, 0.18, p.outfit);
      tasset.position.set(sx * 0.095 * width, -0.05, 0.01);
      skirtJoint.add(tasset);
    }
  }

  if (p.hipSword) {
    const scabbard = box(0.032, 0.48, 0.042, 0x242022);
    scabbard.position.set(-0.175 * width, 0.36, -0.04);
    scabbard.rotation.x = 0.52;
    torso.add(scabbard);
  }

  // Articulated Cape / Winged Cloak attached to `capeJoint`!
  if (p.cape !== undefined) {
    const cape = cylinder(0.15 * width, 0.285 * width, 0.54, p.cape, 12);
    cape.scale.z = 0.28;
    cape.position.set(0, -0.24, -0.025);
    capeJoint.add(cape);
    if (p.wingCloak) {
      // Elite Four Baram's two-tone feathered hawk-wing cloak (`npc_baram.png`)
      for (const sx of [-1, 1]) {
        for (let f = 0; f < 4; f++) {
          const feather = ellipsoid(0.068, 0.26 - f * 0.03, 0.028, f % 2 === 0 ? 0x627c94 : 0xd8e4ee, 8);
          feather.position.set(sx * (0.14 + f * 0.048) * width, -0.18 - f * 0.04, -0.03);
          feather.rotation.z = sx * (0.28 + f * 0.12);
          capeJoint.add(feather);
        }
      }
    }
  }

  if (p.fur !== undefined && p.outfitStyle !== 'puffer' && p.outfitStyle !== 'winter') {
    const fur = new THREE.Mesh(new THREE.TorusGeometry(0.185 * width, 0.048, 6, 12), toonMat(p.fur));
    fur.rotation.x = Math.PI / 2;
    fur.position.y = 0.755;
    torso.add(fur);
  }
  if (p.scarf !== undefined) {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.125 * width, 0.042, 6, 14), toonMat(p.scarf));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.762;
    const tailA = box(0.062, 0.25, 0.028, p.scarf);
    tailA.position.set(-0.055, 0.61, 0.112);
    tailA.rotation.z = 0.08;
    torso.add(scarf, tailA);
    if (p.hairClip !== undefined) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.034), toonMat(p.hairClip));
      gem.scale.set(0.85, 1.35, 0.45);
      gem.position.set(-0.058, 0.50, 0.126);
      torso.add(gem);
    }
  }

  // Backpacks & Back-Strapped Weapons
  if (p.backProp === 'hiking-pack') {
    const pack = box(0.27 * width, 0.36, 0.17, 0x6e5034);
    pack.position.set(0, 0.61, -0.17);
    const roll = cylinder(0.062, 0.062, 0.31 * width, 0x868264, 10);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.81, -0.165);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 6, 12), toonMat(0xc8b07a));
    rope.rotation.y = Math.PI / 2;
    rope.position.set(-0.145 * width, 0.63, -0.16);
    torso.add(pack, roll, rope);
  } else if (p.backProp === 'greatsword') {
    // Eosajang's massive diagonal back-strapped greatsword (`npc_eosajang.png`)
    const gsGroup = new THREE.Group();
    gsGroup.position.set(0.02, 0.64, -0.135);
    gsGroup.rotation.z = -0.52;
    const gsBlade = box(0.072, 0.78, 0.024, 0x3c4048);
    const gsGuard = box(0.18, 0.036, 0.044, p.accent);
    gsGuard.position.y = 0.28;
    const gsHilt = cylinder(0.018, 0.02, 0.18, 0x4e3222, 8);
    gsHilt.position.y = 0.38;
    gsGroup.add(gsBlade, gsGuard, gsHilt);
    torso.add(gsGroup);
  } else if (p.backProp === 'jigae') {
    const basket = cylinder(0.145 * width, 0.11 * width, 0.3, 0xa8824e, 10);
    basket.position.set(0, 0.62, -0.175);
    const sheaf = cylinder(0.07, 0.07, 0.44 * width, 0xdcb85c, 8);
    sheaf.rotation.z = Math.PI / 2;
    sheaf.position.set(0, 0.77, -0.18);
    for (const s of [-1, 1]) {
      const frame = cylinder(0.016, 0.018, 0.46, 0x6e4c2c, 6);
      frame.position.set(s * 0.11 * width, 0.63, -0.12);
      torso.add(frame);
    }
    torso.add(basket, sheaf);
  } else if (p.backProp === 'tactical-pack' || p.backProp === 'daypack') {
    const packColor = p.backProp === 'tactical-pack' ? (p.emblem ?? 0x383a48) : p.accent;
    const pack = ellipsoid(0.24 * width, 0.28, 0.15, packColor, 12);
    pack.position.set(0, 0.59, -0.145);
    const pocket = ellipsoid(0.19 * width, 0.14, 0.08, p.secondary, 10);
    pocket.position.set(0, 0.54, -0.195);
    torso.add(pack, pocket);
  }

  bakeJoint(skirtJoint);
  for (const c of skirtJoint.children) if (c instanceof THREE.Mesh) c.geometry.scale(1, 1 + (LEG - 1) * (lowerStyle === 'skirt' ? 0.4 : 1.1), 1);
  bakeJoint(capeJoint);
  torso.add(skirtJoint, capeJoint);
  upper.add(torso);

  // ── 3-Joint Articulated Arms (Shoulder → Elbow → Wrist/Hand) ──
  const armL = new THREE.Group(), armR = new THREE.Group();
  const foreL = new THREE.Group(), foreR = new THREE.Group();
  const handL = new THREE.Group(), handR = new THREE.Group();
  const ELBOW_Y = -0.13;
  const bareForearm = p.outfitStyle === 'swim' || p.openChest || (p.outfitStyle === 'vest' && lowerStyle === 'shorts');
  const sleeveColor = p.outfitStyle === 'swim' ? skin : p.outfitStyle === 'vest' ? p.secondary : p.outfit;
  const lowerSleeveColor = p.gengarEmblem ? p.secondary : (bareForearm ? skin : sleeveColor);

  for (const [arm, fore, handNode, off] of [
    [armL, foreL, handL, -(torsoW * 0.5 - 0.004)],
    [armR, foreR, handR, torsoW * 0.5 - 0.004],
  ] as [THREE.Group, THREE.Group, THREE.Group, number][]) {
    const upperW = (p.outfitStyle === 'puffer' ? 0.122 : p.outfitStyle === 'hanbok' || p.outfitStyle === 'robe' ? 0.124 : 0.098) * width;
    const u = upperW * 0.5;
    tailor(arm, sleeveColor, [
      [0.040, 0.001, 0.001], [0.037, u * 0.34, u * 0.42], [0.028, u * 0.62, u * 0.74], [0.012, u * 0.86, u * 0.98], [-0.012, u * 0.98, u * 1.10], [-0.045, u * 0.98, u * 1.08], [-0.09, u * 0.89, u * 0.98], [-0.135, u * 0.84, u * 0.92], [-0.155, u * 0.56, u * 0.64], [-0.157, 0.001, 0.001],
    ]);

    if (p.saekdong) {
      // Saleum's iconic Korean Saekdong rainbow sleeve stripes (`npc_saleum.png`)
      const stripes = [0xd83842, 0xf2c844, 0x3e9c64, 0x3864b4];
      stripes.forEach((sc, idx) => {
        const band = cylinder(upperW * 0.56, upperW * 0.56, 0.024, sc, 10);
        band.position.y = -0.025 - idx * 0.026;
        arm.add(band);
      });
    }

    const l = bareForearm ? 0.039 : u * 0.95, wide = p.outfitStyle === 'hanbok' || p.outfitStyle === 'robe' ? 1.22 : 1;
    tailor(fore, lowerSleeveColor, [
      [0.036, 0.001, 0.001], [0.028, l * 0.7, l * 0.78], [0.004, l * 0.96, l * 1.06], [-0.045, l * 0.94, l * 1.04], [-0.092, l * (bareForearm ? 0.72 : 0.92 * wide), l * (bareForearm ? 0.8 : wide)], [-0.104, l * (bareForearm ? 0.64 : 0.94 * wide), l * (bareForearm ? 0.7 : 1.02 * wide)], [-0.106, 0.001, 0.001],
    ]);
    const side = off < 0 ? -1 : 1;

    if (p.outfitStyle === 'stage') {
      for (const y of [-0.066, -0.088]) { const stripe = cylinder(l * 1.03, l * 1.02, 0.011, p.accent, 18); stripe.scale.z = 1.09; stripe.position.y = y; fore.add(stripe); }
      // Rank chevron on the outside of the arm
      arm.add(tube(p.accent, 0.0045, [side * u * 0.93, -0.046, -0.024], [side * u * 0.99, -0.064, 0], [side * u * 0.93, -0.046, 0.024]), tube(p.accent, 0.0045, [side * u * 0.89, -0.068, -0.024], [side * u * 0.95, -0.086, 0], [side * u * 0.89, -0.068, 0.024]));
    } else if (!bareForearm) {
      const cuffCol = p.fur !== undefined && p.outfitStyle === 'winter' ? p.fur
        : p.glasses === 'sunglasses' ? p.accent : p.secondary;
      const cuff = cylinder(l * wide * 1.04, l * wide * 1.02, 0.02, cuffCol);
      cuff.scale.z = 1.09;
      cuff.position.y = -0.099;
      fore.add(cuff);
    }

    handNode.position.y = -0.124;
    sculptHand(handNode, skin, side, 0.026, 0.98 * width);

    fore.position.y = ELBOW_Y;
    arm.add(fore);
    fore.add(handNode);
    arm.position.set(off, 0.712, 0);
    upper.add(arm);
  }

  // ── Sculpted Neck-Pivoted Head, Hairstyles, Eyewear & 2D-Faithful Headwear ──
  const head = new THREE.Group();
  head.position.set(0, NECK_Y, 0);
  const headArt = new THREE.Group();
  headArt.position.y = -NECK_Y;
  head.add(headArt);

  const coveredCrown = p.hat === 'hood' || p.hat === 'hardhat' || p.hat === 'cap' || p.hat === 'beanie' || p.hat === 'sailor' || p.hat === 'satgat' || p.hat === 'helmet' || p.hat === 'beret' || p.hat === 'wide';
  if (p.hairClip !== undefined) {
    const clip = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), toonMat(p.hairClip));
    clip.scale.set(1.15, 0.85, 0.45);
    clip.position.set(0.078 * width, 1.045, 0.065);
    clip.rotation.z = -0.35;
    headArt.add(clip);
  }

  // Eyewear & Goggles
  if (p.glasses === 'sunglasses') {
    for (const side of [-1, 1]) {
      const lens = ellipsoid(0.082, 0.056, 0.018, 0x1c222e, 10);
      lens.position.set(side * 0.054 * width, 0.902, 0.123);
      lens.rotation.y = side * 0.28;
      headArt.add(lens);
    }
    const bridge = box(0.036, 0.01, 0.012, 0xc8a858);
    bridge.position.set(0, 0.908, 0.128);
    headArt.add(bridge);
  } else if (p.glasses === 'goggles') {
    const goggleY = p.hat === 'beanie' || p.hat === 'hood' || p.hat === 'hardhat' ? 0.995 : 0.905;
    const goggleZ = goggleY > 0.95 ? 0.125 : 0.124;
    const strap = cylinder(0.152 * width, 0.152 * width, 0.034, 0x24262e, 14);
    strap.position.y = goggleY;
    const frame = box(0.185 * width, 0.064, 0.036, 0xf2f4f8);
    frame.position.set(0, goggleY, goggleZ);
    const lens = box(0.162 * width, 0.046, 0.04, p.emblem ?? 0xf4a838);
    lens.position.set(0, goggleY, goggleZ + 0.004);
    headArt.add(strap, frame, lens);
  } else if (p.glasses) {
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0065, 5, 12), toonMat(0x242830));
      lens.position.set(side * 0.053 * width, 0.902, 0.123);
      lens.rotation.y = side * 0.26;
      headArt.add(lens);
    }
    const bridge = box(0.032, 0.009, 0.01, 0x242830);
    bridge.position.set(0, 0.904, 0.127);
    headArt.add(bridge);
  }

  // Headwear matched to 2D portraits
  const hatColor = p.hatColor ?? p.outfit;
  if (p.hat === 'beret') {
    const band = cylinder(0.145 * width, 0.142 * width, 0.032, 0x18191e, 14);
    band.position.set(0, 1.015, 0.005);
    const puff = ellipsoid(0.33 * width, 0.105, 0.31, hatColor, 14);
    puff.position.set(-0.024, 1.052, -0.005);
    puff.rotation.z = 0.17;
    headArt.add(band, puff);
  } else if (p.hat === 'hwagwan') {
    // Elite Four Saleum's ornate golden Korean Hwagwan crown + crimson gems & hanging side tassels (`npc_saleum.png`)
    const base = cylinder(0.125 * width, 0.135 * width, 0.095, 0xe8b842, 12);
    base.position.set(0, 1.075, 0.005);
    const crest = box(0.19 * width, 0.085, 0.032, 0xf6ce58);
    crest.position.set(0, 1.135, 0.025);
    const gem = ellipsoid(0.036, 0.036, 0.022, 0xd82838, 8);
    gem.position.set(0, 1.11, 0.068);
    headArt.add(base, crest, gem);
    for (const s of [-1, 1]) {
      const drop = cylinder(0.008, 0.008, 0.19, 0xd82838, 6);
      drop.position.set(s * 0.142 * width, 0.94, 0.02);
      const pearl = ellipsoid(0.026, 0.026, 0.026, 0xf6ce58, 8);
      pearl.position.set(s * 0.142 * width, 0.84, 0.02);
      headArt.add(drop, pearl);
    }
  } else if (p.hat === 'cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.156 * width, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      toonMat(hatColor),
    );
    dome.position.set(0, 0.975, -0.004);
    const visor = cylinder(0.138 * width, 0.142 * width, 0.018, hatColor, 12);
    visor.scale.set(0.92, 1, 0.72);
    visor.position.set(0, 0.982, 0.098);
    visor.rotation.x = 0.16;
    headArt.add(dome, visor);
  } else if (p.hat === 'hardhat') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.166 * width, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.54),
      toonMat(hatColor),
    );
    dome.position.set(0, 0.978, -0.004);
    const brim = cylinder(0.184 * width, 0.192 * width, 0.018, hatColor, 16);
    brim.scale.z = 1.08;
    brim.position.set(0, 0.98, 0.012);
    const rib = box(0.036, 0.09, 0.28, hatColor);
    rib.position.set(0, 1.09, 0);
    const lampMount = box(0.056, 0.052, 0.036, 0x2c3038);
    lampMount.position.set(0, 1.025, 0.158);
    const lampLens = ellipsoid(0.042, 0.042, 0.022, 0xfff6c4, 10);
    lampLens.position.set(0, 1.025, 0.176);
    headArt.add(dome, brim, rib, lampMount, lampLens);
  } else if (p.hat === 'sailor') {
    const band = cylinder(0.148 * width, 0.146 * width, 0.046, 0x1c2432, 14);
    band.position.set(0, 1.0, 0);
    const goldBand = cylinder(0.15 * width, 0.15 * width, 0.014, 0xe4bc4c, 14);
    goldBand.position.set(0, 0.992, 0.002);
    const top = cylinder(0.182 * width, 0.148 * width, 0.058, hatColor, 14);
    top.position.set(0, 1.048, -0.006);
    top.rotation.x = -0.08;
    const visor = cylinder(0.138 * width, 0.142 * width, 0.016, 0x161820, 12);
    visor.scale.set(0.92, 1, 0.58);
    visor.position.set(0, 0.982, 0.096);
    visor.rotation.x = 0.22;
    headArt.add(band, goldBand, top, visor);
  } else if (p.hat === 'satgat') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.35 * width, 0.17, 18), toonMat(0xcbb074));
    cone.position.set(0, 1.075, -0.005);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.345 * width, 0.012, 5, 18), toonMat(0x9e8048));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.992, -0.005);
    headArt.add(cone, rim);
  } else if (p.hat === 'beanie') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.162 * width, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55),
      toonMat(hatColor),
    );
    dome.position.set(0, 0.978, -0.006);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.148 * width, 0.028, 6, 16), toonMat(p.accent));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.99, -0.004);
    headArt.add(dome, cuff);
    if (girl) {
      for (const s of [-1, 1]) {
        const ear = ellipsoid(0.056, 0.056, 0.048, hatColor, 8);
        ear.position.set(s * 0.115 * width, 1.11, -0.01);
        headArt.add(ear);
      }
    }
  } else if (p.hat === 'headband') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.17 * width, 0.0165, 10, 36), toonMat(hatColor));
    band.rotation.x = Math.PI / 2 + 0.12;
    band.position.set(0, 0.995, 0.002);
    headArt.add(band);
  } else if (p.hat === 'wide') {
    const brim = cylinder(0.25 * width, 0.25 * width, 0.022, hatColor, 16);
    brim.position.y = 1.035;
    const crown = cylinder(0.105 * width, 0.135 * width, 0.145, hatColor, 12);
    crown.position.y = 1.115;
    headArt.add(brim, crown);
  } else if (p.hat === 'crown') {
    const crown = cylinder(0.105 * width, 0.125 * width, 0.11, p.accent, 8);
    crown.position.y = 1.085;
    headArt.add(crown);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 4), toonMat(p.accent));
      spike.position.set(Math.sin(a) * 0.105 * width, 1.155, Math.cos(a) * 0.105);
      headArt.add(spike);
    }
  } else if (p.hat === 'hood') {
    const backDome = ellipsoid(0.355 * width, 0.32, 0.31, hatColor, 14);
    backDome.position.set(0, 0.945, -0.038);
    const peak = ellipsoid(0.29 * width, 0.11, 0.25, hatColor, 12);
    peak.position.set(0, 1.055, 0.018);
    headArt.add(backDome, peak);
    for (const side of [-1, 1]) {
      const cheekCowl = capsule(0.068 * width, 0.22, 0.15, hatColor);
      cheekCowl.position.set(side * 0.148 * width, 0.915, 0.012);
      cheekCowl.rotation.z = side * 0.12;
      headArt.add(cheekCowl);
    }
  } else if (p.hat === 'helmet') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.172 * width, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      toonMat(p.secondary),
    );
    dome.position.y = 0.995;
    const band = box(0.29 * width, 0.044, 0.24, p.accent);
    band.position.set(0, 0.985, 0.008);
    headArt.add(dome, band);
  } else if (p.hat === 'mask') {
    const mask = box(0.19 * width, 0.165, 0.024, 0xb89a68);
    mask.position.set(0, 0.905, 0.132);
    headArt.add(mask);
    for (const ex of [-0.052, 0.052]) {
      const slit = box(0.034, 0.018, 0.012, 0x18201a);
      slit.position.set(ex, 0.915, 0.146);
      headArt.add(slit);
    }
  }

  const face3D = portrait(headArt, skin, p.hair, width, {
    iris: p.iris,
    girl,
    covered: coveredCrown,
    hooded: p.hat === 'hood',
    style: p.hairStyle,
    beard: p.beard,
    earrings: p.earrings,
    eyesClosed: p.eyesClosed,
    hairHighlight: p.hairHighlight,
  });

  // ── Signature 2D-Portrait Props Rigged Directly to Articulated `handR` / `handL`! ──
  if (p.prop === 'ski-poles') {
    for (const [hNode, s] of [[handL, -1], [handR, 1]] as [THREE.Group, number][]) {
      const pole = cylinder(0.011, 0.01, 0.72, 0xd8e0e8, 6);
      pole.position.set(s * 0.02, -0.22, 0.05);
      pole.rotation.x = 0.22;
      const ring = cylinder(0.042, 0.042, 0.012, 0x2c323c, 8);
      ring.position.set(s * 0.02, -0.52, -0.02);
      hNode.add(pole, ring);
    }
  } else if (p.prop === 'camera') {
    const camBody = box(0.12, 0.082, 0.068, 0x24262e);
    camBody.position.set(0, 0.62, 0.142);
    const camLens = cylinder(0.03, 0.032, 0.048, 0x485260, 10);
    camLens.rotation.x = Math.PI / 2;
    camLens.position.set(0, 0.62, 0.185);
    torso.add(camBody, camLens);
  } else if (p.prop === 'fan') {
    // Elite Four Saleum's open painted Korean folding fan (`부채`, `npc_saleum.png`)
    const fanRoot = new THREE.Group();
    fanRoot.position.set(0, -0.015, 0.045);
    for (let fi = -3; fi <= 3; fi++) {
      const blade = box(0.032, 0.19, 0.008, Math.abs(fi) >= 2 ? 0xb82836 : 0xf6eed8);
      blade.position.set(Math.sin(fi * 0.2) * 0.08, 0.08 * Math.cos(fi * 0.2), fi * 0.001);
      blade.rotation.z = -fi * 0.2;
      fanRoot.add(blade);
    }
    fanRoot.rotation.set(-0.35, 0.25, -0.2);
    bakeJoint(fanRoot);
    handR.add(fanRoot);
  } else if (p.prop) {
    // Rigged directly to right hand (`handR`) so every staff, lantern, sword,
    // cane, pickaxe, fishing rod, bug net, and sickle swings naturally with the arm!
    const propRoot = new THREE.Group();
    propRoot.position.set(0.015, -0.01, 0.025);
    if (p.prop === 'staff') {
      const pole = cylinder(0.018, 0.019, 0.88, 0x62442c, 7);
      pole.position.set(0, 0.14, 0.03);
      const headSpiral = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.018, 6, 12), toonMat(0x62442c));
      headSpiral.position.set(0, 0.60, 0.03);
      const gem = ellipsoid(0.042, 0.048, 0.042, 0x76d86a, 8);
      gem.position.set(0, 0.60, 0.03);
      propRoot.add(pole, headSpiral, gem);
    } else if (p.prop === 'lantern') {
      const handle = cylinder(0.013, 0.013, 0.16, 0x26282e, 6);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(0, 0, 0.08);
      const chain = cylinder(0.007, 0.007, 0.10, 0x363a42, 6);
      chain.position.set(0, -0.05, 0.15);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.055, 6), toonMat(0x26282e));
      roof.position.set(0, -0.10, 0.15);
      const lamp = box(0.105, 0.135, 0.105, 0xffd45e);
      lamp.position.set(0, -0.175, 0.15);
      propRoot.add(handle, chain, roof, lamp);
    } else if (p.prop === 'cane') {
      const shaft = cylinder(0.017, 0.015, 0.56, 0x6e4a2c, 7);
      shaft.position.set(0, -0.22, 0.04);
      const crook = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.016, 6, 12, Math.PI), toonMat(0x6e4a2c));
      crook.position.set(0, 0.06, 0.02);
      propRoot.add(shaft, crook);
    } else if (p.prop === 'pickaxe') {
      const handle = cylinder(0.017, 0.019, 0.58, 0x7c5432, 7);
      handle.position.set(0, 0.14, 0.04);
      handle.rotation.x = 0.35;
      const pick = tube(0x8e96a2, 0.02, [-0.16, 0.38, 0.14], [0, 0.42, 0.14], [0.16, 0.37, 0.14]);
      propRoot.add(handle, pick);
    } else if (p.prop === 'fishing-rod') {
      const rod = tube(0x5c4632, 0.013, [0, -0.04, 0], [0.02, 0.38, 0.18], [0.03, 0.82, 0.44]);
      const bobber = ellipsoid(0.042, 0.042, 0.042, 0xe84238, 8);
      bobber.position.set(0.03, 0.56, 0.44);
      propRoot.add(rod, bobber);
    } else if (p.prop === 'bug-net') {
      const pole = cylinder(0.015, 0.016, 0.68, 0x8a643c, 6);
      pole.position.set(0, 0.20, 0.05);
      pole.rotation.x = 0.22;
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 14), toonMat(0xd0d6de));
      hoop.position.set(0, 0.56, 0.13);
      const meshBag = ellipsoid(0.2, 0.2, 0.22, 0xeaf6f4, 10);
      meshBag.position.set(0, 0.56, 0.04);
      propRoot.add(pole, hoop, meshBag);
    } else if (p.prop === 'sickle') {
      const handle = cylinder(0.016, 0.018, 0.24, 0x7c5634, 6);
      handle.position.set(0, 0.04, 0.04);
      handle.rotation.x = 0.5;
      const blade = tube(0x9ca6b2, 0.014, [0, 0.12, 0.09], [0.06, 0.18, 0.16], [0.01, 0.22, 0.25]);
      propRoot.add(handle, blade);
    } else {
      // Sword gripped in right hand angled forward/down
      const blade = box(0.032, 0.58, 0.018, 0xd7dce0);
      blade.position.set(0, 0.28, 0.12);
      blade.rotation.x = 0.42;
      const guard = box(0.14, 0.032, 0.044, p.accent);
      guard.position.set(0, 0.02, 0.01);
      guard.rotation.x = 0.42;
      propRoot.add(blade, guard);
    }
    bakeJoint(propRoot);
    handR.add(propRoot);
  }

  for (const joint of [handL, handR, armL, armR, foreL, foreR, torso]) bakeJoint(joint);
  upper.add(head);
  rig.scale.setScalar((p.height ?? 1) * 0.94);
  endSurfaces();

  // Idle pose bias for characters holding staffs/lanterns/fans so they hold them with poise!
  const restRightArmX = p.prop === 'lantern' ? -0.48
    : p.prop === 'fan' ? -0.62
      : p.prop === 'staff' || p.prop === 'fishing-rod' || p.prop === 'bug-net' ? -0.28
        : 0;
  const restRightForeX = p.prop === 'lantern' ? -0.58
    : p.prop === 'fan' ? -0.78
      : p.prop ? -0.32
        : -0.11;

  let yaw = 0, targetYaw = 0, turnBank = 0, restEase = 0, runEase = 0, idleClock = (skin % 17) * 0.37;
  let hisuiCrouch = 0, hisuiDodge = 0, hisuiThrow = -1;
  return {
    group,
    face3D,
    setHisuiAction(crouch: boolean, dodgeRoll: number, throwAge: number) {
      hisuiCrouch = crouch ? 1 : 0;
      hisuiDodge = dodgeRoll;
      hisuiThrow = throwAge;
    },
    setWalk(phase: number, moving: boolean, dt: number, speed = 0) {
      face3D.update(dt);
      idleClock += dt;
      restEase = THREE.MathUtils.damp(restEase, moving ? 1 : 0, 11, dt);
      runEase = THREE.MathUtils.damp(runEase, moving ? THREE.MathUtils.smoothstep(speed, 4.25, 5.4) : 0, 9.5, dt);
      const sWave = Math.sin(phase);
      const cWave = Math.cos(phase);

      // 3-joint legs (hip, knee, ankle)
      const legAmp = THREE.MathUtils.lerp(0.52, 0.84, runEase) * restEase;
      legL.rotation.x = sWave * legAmp - hisuiCrouch * 0.55;
      legR.rotation.x = -sWave * legAmp - hisuiCrouch * 0.55;
      const kneeAmp = THREE.MathUtils.lerp(0.42, 0.94, runEase) * restEase;
      shinL.rotation.x = Math.max(0, -cWave) * kneeAmp + hisuiCrouch * 0.92;
      shinR.rotation.x = Math.max(0, cWave) * kneeAmp + hisuiCrouch * 0.92;
      footL.rotation.x = (-sWave * 0.22 - shinL.rotation.x * 0.24) * restEase;
      footR.rotation.x = (sWave * 0.22 - shinR.rotation.x * 0.24) * restEase;

      // 3-joint arms (shoulder, elbow, wrist) with poised prop holding
      const armAmp = THREE.MathUtils.lerp(0.40, 0.80, runEase) * restEase;
      const propDampen = p.prop && p.prop !== 'camera' ? 0.55 : 1.0;
      armL.rotation.x = -sWave * armAmp;
      armL.rotation.z = -0.085 - 0.03 * runEase * restEase;
      armR.rotation.x = THREE.MathUtils.lerp(restRightArmX, restRightArmX * 0.4 + sWave * armAmp * propDampen, restEase);
      armR.rotation.z = 0.085 + 0.03 * runEase * restEase;

      const baseElbow = THREE.MathUtils.lerp(0.15, 0.92, runEase);
      foreL.rotation.x = THREE.MathUtils.lerp(-0.11, -baseElbow - Math.max(0, sWave) * 0.16, restEase);
      foreR.rotation.x = THREE.MathUtils.lerp(restRightForeX, -baseElbow * propDampen + restRightForeX * 0.35 - Math.max(0, -sWave) * 0.14, restEase);
      handL.rotation.x = sWave * 0.12 * restEase;
      handR.rotation.x = -sWave * 0.10 * propDampen * restEase;

      if (hisuiThrow >= 0 && hisuiThrow < 0.38) {
        const tp = hisuiThrow / 0.38;
        armR.rotation.x = -2.15 + tp * 2.85;
        foreR.rotation.x = -0.85 + tp * 0.72;
        handR.rotation.x = -0.35 + tp * 0.75;
      }

      const breathe = Math.sin(idleClock * 2.15) * (1 - restEase * 0.7) * 0.009;
      const idleLookYaw = Math.sin(idleClock * 0.92) * (1 - restEase) * 0.045;

      torso.rotation.x = THREE.MathUtils.lerp(0.022, 0.155, runEase) * restEase + hisuiCrouch * 0.34;
      torso.rotation.y = -sWave * THREE.MathUtils.lerp(0.068, 0.14, runEase) * restEase;
      torso.rotation.z = -sWave * 0.022 * restEase;

      // Secondary cape & skirt/robe follow-through physics!
      capeJoint.rotation.x = 0.04 + THREE.MathUtils.lerp(0.08, 0.34, runEase) * restEase + Math.sin(idleClock * 1.8) * 0.025;
      capeJoint.rotation.y = sWave * 0.07 * restEase;
      skirtJoint.rotation.x = -THREE.MathUtils.lerp(0.025, 0.10, runEase) * restEase;
      skirtJoint.rotation.z = sWave * 0.032 * restEase;

      if (hisuiDodge > 0) {
        rig.position.y = 0.28 + Math.sin(hisuiDodge * Math.PI) * 0.16;
        rig.rotation.x = hisuiDodge * Math.PI * 2;
      } else {
        rig.rotation.x = 0;
        const walkBob = 0.011 * (1 - Math.cos(phase * 2)) * 0.5;
        const runBob = 0.028 * Math.max(0, Math.sin(phase * 2 - 0.35));
        rig.position.y = THREE.MathUtils.lerp(walkBob, runBob, runEase) * restEase - hisuiCrouch * 0.14;
      }
      rig.position.x = -sWave * 0.009 * restEase;

      torso.scale.y = 1 + breathe;
      head.rotation.z = sWave * HEAD_ROLL * restEase - turnBank * 0.3;
      head.rotation.x = -torso.rotation.x * 0.8 + breathe * 1.2 + face3D.headPitch;
      head.rotation.y = -torso.rotation.y * 0.65 + idleLookYaw * (1 - face3D.talk);
      head.rotation.z += face3D.headRoll;
      if (face3D.talk > 0.01) {
        // Conversational hand beats with the free hand while standing
        const beat = 0.5 + 0.5 * Math.sin(idleClock * 3.7) * Math.sin(idleClock * 1.3 + 1);
        const g = face3D.talk * (1 - restEase);
        armL.rotation.x -= g * (0.22 + 0.22 * beat);
        armL.rotation.z -= g * 0.10;
        foreL.rotation.x -= g * (0.55 + 0.5 * beat);
        handL.rotation.x -= g * 0.25 * beat;
      }
      // Standing is never still: weight settles on one leg, then the other, and the hands find something to do
      const still = (1 - restEase) * (hisuiCrouch || hisuiDodge > 0 ? 0 : 1);
      if (still > 0.01) {
        const lean = Math.tanh(Math.sin(idleClock * 0.23 + (skin % 11)) * 2.6) * still;
        rig.position.x += lean * 0.014;
        upper.rotation.z = -lean * 0.026; upper.position.x = lean * 0.008;
        torso.rotation.y += lean * 0.05;
        head.rotation.z += lean * 0.032;
        legL.rotation.z = Math.max(0, lean) * -0.05; legR.rotation.z = Math.min(0, lean) * -0.05;
        shinL.rotation.x += Math.max(0, lean) * 0.13; shinR.rotation.x += Math.max(0, -lean) * 0.13;
        legL.rotation.x -= Math.max(0, lean) * 0.07; legR.rotation.x -= Math.max(0, -lean) * 0.07;
        const quiet = still * (1 - face3D.talk), turn = idleClock / 7.5, beatNo = Math.floor(turn), f = turn - beatNo;
        const act = Math.abs(Math.floor(Math.sin(beatNo * 12.9 + skin) * 43758)) % 6;
        const g = quiet * THREE.MathUtils.smoothstep(f, 0.12, 0.26) * (1 - THREE.MathUtils.smoothstep(f, 0.62, 0.78));
        const free = !p.prop;
        if (act === 0) { armL.rotation.x += 0.10 * g; armL.rotation.z -= 0.52 * g; armL.rotation.y += 0.5 * g; foreL.rotation.x -= 1.25 * g; foreL.rotation.z += 0.62 * g; }          // hand on hip
        else if (act === 1 && free) { armR.rotation.x -= 1.02 * g; armR.rotation.z -= 0.12 * g; foreR.rotation.x -= 1.62 * g; head.rotation.x += 0.05 * g; head.rotation.y += 0.10 * g; }   // thinking, hand to chin
        else if (act === 2) { head.rotation.y += 0.50 * g * Math.sin(f * 9); }                                                                                       // looks about
        else if (act === 3 && free) { for (const [a, e, s3] of [[armL, foreL, -1], [armR, foreR, 1]] as const) { a.rotation.x += 0.36 * g; a.rotation.z += s3 * 0.05 * g; e.rotation.x -= 0.42 * g; e.rotation.z -= s3 * 0.55 * g; } } // hands behind the back
        else if (act === 4) { torso.rotation.x -= 0.05 * g; head.rotation.x -= 0.10 * g; }                                                                           // stretches up
      } else { upper.rotation.z = 0; upper.position.x = 0; legL.rotation.z = legR.rotation.z = 0; }
      head.position.y = NECK_Y + breathe * 0.45;
    },
    setChoreo(pose: ChoreoPose) {
      armL.rotation.x = pose.armLX ?? 0; armL.rotation.z = pose.armLZ ?? 0;
      armL.rotation.y = pose.armLY ?? 0; foreL.rotation.x = pose.elbowL ?? 0;
      handL.rotation.x = pose.wristLX ?? 0;
      armR.rotation.x = pose.armRX ?? 0; armR.rotation.z = pose.armRZ ?? 0;
      armR.rotation.y = pose.armRY ?? 0; foreR.rotation.x = pose.elbowR ?? 0;
      handR.rotation.x = pose.wristRX ?? 0;
      legL.rotation.x = pose.legLX ?? 0; legR.rotation.x = pose.legRX ?? 0;
      shinL.rotation.x = pose.kneeLX ?? 0; shinR.rotation.x = pose.kneeRX ?? 0;
      footL.rotation.x = 0; footR.rotation.x = 0;
      torso.rotation.x = 0;
      torso.rotation.z = pose.torsoTilt ?? 0; torso.rotation.y = pose.torsoTwist ?? 0;
      capeJoint.rotation.x = 0.08 + Math.abs(pose.torsoTwist ?? 0) * 0.35;
      capeJoint.rotation.y = -(pose.torsoTwist ?? 0) * 0.4;
      skirtJoint.rotation.z = -(pose.torsoTilt ?? 0) * 0.5;
      face3D.update(1 / 60);
      head.rotation.x = 0;
      head.rotation.z = pose.headTilt ?? 0; head.rotation.y = pose.headTurn ?? 0;
      rig.position.y = pose.hop ?? 0;
      group.rotation.y = yaw + (pose.spin ?? 0);
    },
    rightHandWorld(out: THREE.Vector3) {
      handR.updateWorldMatrix(true, false);
      return out.set(0, 0, 0).applyMatrix4(handR.matrixWorld);
    },
    rightHandAttach() { return handR; },
    face(dx: number, dz: number, dt: number) {
      if (Math.abs(dx) + Math.abs(dz) > 0.001) targetYaw = Math.atan2(dx, dz);
      let d = targetYaw - yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const step = d * Math.min(1, dt * 12);
      yaw += step;
      turnBank = THREE.MathUtils.damp(turnBank, THREE.MathUtils.clamp(-d * 0.10, -0.09, 0.09), 10, dt);
      group.rotation.y = yaw;
      group.rotation.z = turnBank;
    },
  };
}
