import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyProductionMaterials } from './ModelMaterials';
import { performanceProfile } from './PerformanceProfile';
import type { ModelExtent } from '../data/SpriteScale';
import bundledManifestJson from '../../public/assets/models3d/manifest.json';

// The starter remasters are shipped with the game and remain discoverable even
// if the manifest itself is unavailable. This lets their local GLB attempt reach
// a definitive ready/failed state instead of silently substituting pixel art.
const CORE_LOCAL_MODELS = ['thanatoat', 'banderado', 'pipetiger'] as const;

/** Every registered creature GLB is authoritative on every device. Device
 * budgets may reduce cache size and effects, but must never change a Pokémon
 * from 3D to 2D and create a mixed visual presentation. */
function modelAllowedHere(key: string): boolean {
  return manifest?.has(normalizeKey(key)) === true;
}

// ── Production GLB model registry ───────────────────────────────────────────
// Approved true-3D creature models shipped with the game are listed in
// `public/assets/models3d/manifest.json`. Two entry forms are supported:
//
//   { "models": ["vipour", { "key": "munkain", "rotY": 90, "scale": 0.8 }] }
//
// Every entry loads only the vendored file assets/models3d/<key>.glb. Remote or
// generated CDN URLs are intentionally never used at runtime. Object entries
// retain optional orientation and scale corrections for their local GLB.
//
// Battle sprites automatically use a listed model instead of the relief-
// extruded art. A missing manifest still probes the three bundled starter GLBs.

type Entry = string | {
  key: string;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  scale?: number;
  lightweight?: boolean;
  generated?: boolean;
  proceduralVolumetric?: boolean;
  offsetX?: number;
  offsetZ?: number;
  companionOnly?: boolean;
  optimized?: boolean;
  source?: string;
};

/** A loaded model plus any animation clips baked into the GLB. */
export interface LoadedModel {
  group: THREE.Group;
  animations: THREE.AnimationClip[];
  /** Posed bounding size of the normalized model (height ≈ 1). Presentation
   *  layers use it to keep long or sprawling bodies from reading oversized. */
  extent: ModelExtent;
}

/** Registry value: where to load the GLB and optional orientation/size fixes. */
interface ModelSpec {
  rot?: { x: number; y: number; z: number }; // degrees, baked before normalization
  scale?: number;                           // normalized height (1 = default); <1 shrinks the model
  lightweight?: boolean;                    // safe to decode on memory-limited mobile devices
  generated?: boolean;                      // reproducible procedural GLB, not hand-authored
  proceduralVolumetric?: boolean;           // closed colour-mesh sculpture, never a 2D card
  // Per-species nudge on its battle/overworld mark, in model heights (so it
  // scales with the creature). +Z is the direction the model faces, so a
  // negative offsetZ seats a species further back from the viewer. Authored by
  // hand per Pokémon; absent means "leave exactly where the geometry lands".
  offsetX?: number;
  offsetZ?: number;
  // Rough artwork-relief model: good enough to walk beside the player, not good
  // enough for the battle camera. Battles use the species' 2D sprite instead.
  companionOnly?: boolean;
  source?: string;                          // provenance, e.g. 'pokemon-3d-api' for borrowed models
}

let manifest: Map<string, ModelSpec> | null = null;   // key → spec
/** Preload requests that arrived before the manifest resolved. */
const pendingPreloads = new Set<string>();
let manifestLoading = false;
const models = new Map<string, LoadedModel | 'loading' | 'failed'>();
const modelUse = new Map<string, number>();
const modelPins = new Map<string, number>();
const modelFailures = new Map<string, { at: number; attempts: number; permanent: boolean }>();
let useClock = 0;
const loader = new GLTFLoader();
const assetUrl = (path: string): string => new URL(path, document.baseURI).toString();
let dracoReady = false;

/** Where the Draco decoder is served from. Copied out of three's package into
 *  `public/` so ONE path works in the dev server, in a production build, and
 *  under the GitHub Pages sub-path alike. */
const DRACO_PATH = 'assets/draco/';

/**
 * Pokémon 3D API models use KHR_draco_mesh_compression. Configure the shared
 * decoder lazily so Node-based audits can import this module without a DOM and
 * so the ~750 KB decoder is fetched only when a compressed GLB is requested.
 *
 * The decoder path is set EXPLICITLY. DRACOLoader's defaults resolve against
 * `import.meta.url` inside three's own package, which the dev server does not
 * serve — the request 404s, the dev server answers 404s with index.html, and
 * DRACOLoader then builds its worker out of that HTML. The result is the
 * infamous `Uncaught SyntaxError: Unexpected token '<'` from a blob: URL, which
 * fired for exactly those species whose GLB happens to be Draco-compressed.
 */
function ensureDracoDecoder(): void {
  if (dracoReady) return;
  const draco = new DRACOLoader();
  draco.setDecoderPath(assetUrl(DRACO_PATH));
  draco.setWorkerLimit(performanceProfile().mobile ? 1 : 2);
  loader.setDRACOLoader(draco);
  dracoReady = true;
  // Verify in the background. The decoder now lives at a path this project
  // controls, so this should always pass; if a deployment ever serves something
  // else there, detach the loader rather than let every later compressed model
  // spawn a worker built out of an HTML error page.
  void dracoDecoderUsable().then(usable => {
    if (usable) return;
    draco.dispose();
    loader.setDRACOLoader(null as unknown as DRACOLoader);
    dracoDisabled = true;
  });
}

/** True once a broken decoder has been detached; compressed models then fail
 *  cleanly and their owners fall back to 2D artwork. */
let dracoDisabled = false;
export function dracoUnavailable(): boolean { return dracoDisabled; }

/**
 * Confirm the decoder really is JavaScript before any compressed GLB is handed
 * to it.
 *
 * The failure this guards against is silent and fatal: a wrong path returns an
 * HTML error page with HTTP 200, DRACOLoader wraps it in a Worker, and the
 * SyntaxError surfaces asynchronously inside that worker where no caller can
 * catch it. One cheap fetch up front turns that into a normal missing-model
 * fallback (the partner simply uses its artwork instead).
 */
let dracoProbe: Promise<boolean> | null = null;
function dracoDecoderUsable(): Promise<boolean> {
  if (dracoProbe) return dracoProbe;
  dracoProbe = fetch(assetUrl(DRACO_PATH + 'draco_wasm_wrapper.js'))
    .then(async response => {
      if (!response.ok) return false;
      // An HTML fallback page is the exact thing that broke the worker.
      const head = (await response.text()).slice(0, 400).trimStart();
      const usable = !head.startsWith('<');
      if (!usable) {
        console.warn('[engine3d] Draco decoder path served HTML, not JS —'
          + ' compressed models will fall back to 2D artwork.');
      }
      return usable;
    })
    .catch(() => false);
  return dracoProbe;
}

/**
 * Remove LATERAL root motion from a model's clips.
 *
 * Every battler and follower is placed by the game: the battle mirror parks it on
 * an arena anchor, the companion parks it on the trail. A clip that also animates
 * its own root translation fights that, and the model walks away from the spot it
 * was placed on — which is why PokéAPI-sourced species drifted off their platform
 * while the blob shadow (drawn at the anchor) stayed behind. The project's own
 * generated models have no such tracks, so the bug only ever showed on borrowed
 * ones.
 *
 * Only X and Z are frozen. Y is deliberately preserved so a hover or a breathing
 * bob still reads; it is the horizontal drift that breaks placement.
 */
function stripRootMotion(scene: THREE.Object3D, clips: THREE.AnimationClip[], key: string): void {
  if (!clips.length) return;
  // Root motion lives on the scene itself or on the single rig node directly
  // under it ("Armature", "RootNode", …). Bone tracks sit deeper and must be
  // left completely alone — they are the animation.
  const rootNames = new Set<string>();
  if (scene.name) rootNames.add(scene.name);
  for (const child of scene.children) if (child.name) rootNames.add(child.name);

  let stripped = 0;
  for (const clip of clips) {
    for (const track of clip.tracks) {
      if (!track.name.endsWith('.position')) continue;
      const node = track.name.slice(0, -'.position'.length);
      if (!rootNames.has(node)) continue;
      const v = track.values;
      if (v.length < 3) continue;
      const x0 = v[0], z0 = v[2];
      let moved = false;
      for (let i = 0; i < v.length; i += 3) {
        if (v[i] !== x0 || v[i + 2] !== z0) moved = true;
        v[i] = x0;
        v[i + 2] = z0;
      }
      if (moved) stripped++;
    }
  }
  if (stripped) {
    console.info(`[engine3d] "${key}": froze lateral root motion on ${stripped} track(s) so it stays on its anchor.`);
  }
}

interface RepairEyeSpec {
  /** Socket centre on the bare side of the face (source-mesh space). */
  pos: [number, number, number];
  /** Outward direction of the eye at that socket. */
  normal: [number, number, number];
  /** Radius of the painted pupil it copies. */
  radius: number;
  /** Optional angry/arched brow stroke as painted over the original eye. */
  brow?: { tilt: number };
  /** Light ring around the pupil, when the painted eye has one. */
  sclera?: number;
}

const MISSING_EYE_REPAIRS: Readonly<Record<string, RepairEyeSpec>> = {
  // 모란잉꼬 (2026-12-23): both eyes are now sculpted in the GLB itself, so its old
  // painted-on eye must stay gone or it would double up.
};

function buildRepairEye(spec: RepairEyeSpec): THREE.Group {
  const root = new THREE.Group();
  root.name = '__missingEyeRepair';
  const socket = new THREE.Group();
  socket.position.set(...spec.pos);
  socket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...spec.normal).normalize());
  const r = spec.radius;
  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(r, 18, 12),
    new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.3 }),
  );
  pupil.scale.z = 0.35;
  const shine = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.34, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  shine.position.set(-r * 0.32, r * 0.36, r * 0.3);
  shine.scale.z = 0.4;
  socket.add(pupil, shine);
  if (spec.sclera !== undefined) {
    const ring = new THREE.Mesh(
      new THREE.SphereGeometry(r * 1.45, 18, 12),
      new THREE.MeshStandardMaterial({ color: spec.sclera, roughness: 0.45 }),
    );
    ring.scale.z = 0.22;
    ring.position.z = -r * 0.12;
    pupil.position.z = r * 0.12;
    socket.add(ring);
  }
  if (spec.brow) {
    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(r * 2.6, r * 0.42, r * 0.3),
      new THREE.MeshStandardMaterial({ color: 0x241414, roughness: 0.5 }),
    );
    brow.position.set(0, r * 1.45, r * 0.05);
    brow.rotation.z = spec.brow.tilt;
    socket.add(brow);
  }
  root.add(socket);
  return root;
}

// Clip-less serpent rigs are exported in their bind pose: a perfectly straight
// body balanced on the tip of its tail. In battle Dratini and Dragonair read as
// a thin vertical pole. Bend the tail chain so it lies back along the ground
// and the neck rises in a gentle S — their familiar resting pose — before the
// model is measured and normalized. Angles are degrees about the world X axis
// (+ swings a downward-hanging bone toward -Z, i.e. behind the creature).
const SERPENT_REST_POSES: Readonly<Record<string, ReadonlyArray<readonly [string, number]>>> = {
  '147': [['Tail1', 28], ['Tail2', 28], ['Tail3', 25], ['Tail5', -15], ['Tail6', -15], ['Spine1', 10], ['Spine3', -8]],
  '148': [['Tail1', 25], ['Tail2', 25], ['Tail3', 25], ['Tail4', 20], ['Tail6', -15], ['Tail8', -20], ['Spine1', 10], ['Spine4', -8]],
  // Aurorus (아마루르가) ships in a horizontal T-tail bind pose (Tail01..08 stretched
  // straight back at y≈2.66), inflating its Z-span and shrinking its normalized height.
  // Drape the tail downward in a natural sauropod S-curve above the ground plane.
  '699': [['Tail01', -16], ['Tail02', -14], ['Tail03', -12], ['Tail04', -8], ['Tail05', 8], ['Tail06', 12], ['Tail07', 12]],
};

function smoothStep01(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Milotic (350.glb) ships as a skinless vertical stick along Y (-4.28..2.53).
 *  Map its spine onto a smooth C1 coiled S-curve while keeping the head, eyes
 *  and mouth (s >= 0.83) completely rigid and facing +Z. */
function deformMiloticSerpentPose(scene: THREE.Object3D): void {
  if (scene.userData.__miloticCoiled) return;
  scene.userData.__miloticCoiled = true;
  const y0 = -4.28;
  const y1 = 2.53;
  const L = y1 - y0;
  const STEPS = 320;
  const cx = new Float64Array(STEPS + 1);
  const cy = new Float64Array(STEPS + 1);
  const cz = new Float64Array(STEPS + 1);
  const alphaAt = (s: number): number => {
    if (s >= 0.83) return 0;
    const base = 1.32 * (1 - smoothStep01(0.34, 0.72, s));
    const arch = -0.24 * smoothStep01(0.54, 0.70, s) * (1 - smoothStep01(0.72, 0.83, s));
    return base + arch;
  };
  const betaAt = (s: number): number => {
    if (s >= 0.83) return 0;
    return -2.1 * (1 - smoothStep01(0.0, 0.36, s))
      + 1.25 * smoothStep01(0.10, 0.42, s) * (1 - smoothStep01(0.48, 0.76, s))
      - 0.28 * smoothStep01(0.55, 0.70, s) * (1 - smoothStep01(0.72, 0.83, s));
  };
  const ds = L / STEPS;
  for (let i = 1; i <= STEPS; i++) {
    const sMid = (i - 0.5) / STEPS;
    const a = alphaAt(sMid);
    const b = betaAt(sMid);
    cx[i] = cx[i - 1] + Math.sin(a) * Math.sin(b) * ds;
    cy[i] = cy[i - 1] + Math.cos(a) * ds;
    cz[i] = cz[i - 1] + Math.sin(a) * Math.cos(b) * ds;
  }
  scene.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const norm = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const s = Math.max(0, Math.min(1, (y - y0) / L));
      const f = s * STEPS;
      const i0 = Math.min(STEPS - 1, Math.floor(f));
      const t = f - i0;
      const a = alphaAt(s);
      const b = betaAt(s);
      const extra = y > y1 ? (y - y1) : y < y0 ? (y - y0) : 0;
      const tx = Math.sin(a) * Math.sin(b);
      const ty = Math.cos(a);
      const tz = Math.sin(a) * Math.cos(b);
      const px = cx[i0] + (cx[i0 + 1] - cx[i0]) * t + extra * tx;
      const py = cy[i0] + (cy[i0 + 1] - cy[i0]) * t + extra * ty;
      const pz = cz[i0] + (cz[i0 + 1] - cz[i0]) * t + extra * tz;
      const rx = Math.cos(b), ry = 0, rz = -Math.sin(b);
      const fx = Math.cos(a) * Math.sin(b), fy = -Math.sin(a), fz = Math.cos(a) * Math.cos(b);
      pos.setXYZ(i, px + x * rx + z * fx, py + x * ry + z * fy, pz + x * rz + z * fz);
      if (norm) {
        const ox = norm.getX(i), oy = norm.getY(i), oz = norm.getZ(i);
        norm.setXYZ(
          i,
          ox * rx + oy * tx + oz * fx,
          ox * ry + oy * ty + oz * fy,
          ox * rz + oy * tz + oz * fz,
        );
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}

/** Steelix (208.glb) ships laid out flat along Z (-4.50..4.68, height 1.66),
 *  which caused span-limiting to pancake it against the floor. Coil its tail on
 *  the ground and rear its armored torso steeply upward with its iron head & eyes
 *  (s >= 0.82) rigid and glaring forward at lofty height. */
function deformSteelixRearedPose(scene: THREE.Object3D): void {
  if (scene.userData.__steelixReared) return;
  scene.userData.__steelixReared = true;
  const z0 = -4.50;
  const z1 = 4.68;
  const L = z1 - z0;
  const yMid = 0.82;
  const STEPS = 320;
  const cx = new Float64Array(STEPS + 1);
  const cy = new Float64Array(STEPS + 1);
  const cz = new Float64Array(STEPS + 1);
  const thetaAt = (s: number): number => {
    if (s >= 0.82) return -0.06;
    const lowRise = 0.14 * (1 - smoothStep01(0.36, 0.50, s));
    const rearUp = 1.24 * smoothStep01(0.34, 0.54, s) * (1 - smoothStep01(0.70, 0.81, s));
    const headTilt = -0.06 * smoothStep01(0.76, 0.82, s);
    return lowRise + rearUp + headTilt;
  };
  const betaAt = (s: number): number => {
    if (s >= 0.82) return 0;
    return -1.95 * (1 - smoothStep01(0.0, 0.34, s))
      + 1.15 * smoothStep01(0.12, 0.40, s) * (1 - smoothStep01(0.48, 0.76, s));
  };
  const ds = L / STEPS;
  for (let i = 1; i <= STEPS; i++) {
    const sMid = (i - 0.5) / STEPS;
    const th = thetaAt(sMid);
    const b = betaAt(sMid);
    cx[i] = cx[i - 1] + Math.cos(th) * Math.sin(b) * ds;
    cy[i] = cy[i - 1] + Math.sin(th) * ds;
    cz[i] = cz[i - 1] + Math.cos(th) * Math.cos(b) * ds;
  }
  scene.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const norm = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const s = Math.max(0, Math.min(1, (z - z0) / L));
      const f = s * STEPS;
      const i0 = Math.min(STEPS - 1, Math.floor(f));
      const t = f - i0;
      const th = thetaAt(s);
      const b = betaAt(s);
      const extra = z > z1 ? (z - z1) : z < z0 ? (z - z0) : 0;
      const tx = Math.cos(th) * Math.sin(b);
      const ty = Math.sin(th);
      const tz = Math.cos(th) * Math.cos(b);
      const px = cx[i0] + (cx[i0 + 1] - cx[i0]) * t + extra * tx;
      const py = cy[i0] + (cy[i0 + 1] - cy[i0]) * t + extra * ty;
      const pz = cz[i0] + (cz[i0 + 1] - cz[i0]) * t + extra * tz;
      const dyLocal = y - yMid;
      const rx = Math.cos(b), ry = 0, rz = -Math.sin(b);
      const ux = -Math.sin(th) * Math.sin(b), uy = Math.cos(th), uz = -Math.sin(th) * Math.cos(b);
      pos.setXYZ(i, px + x * rx + dyLocal * ux, py + x * ry + dyLocal * uy, pz + x * rz + dyLocal * uz);
      if (norm) {
        const ox = norm.getX(i), oy = norm.getY(i), oz = norm.getZ(i);
        norm.setXYZ(
          i,
          ox * rx + oy * ux + oz * tx,
          ox * ry + oy * uy + oz * ty,
          ox * rz + oy * uz + oz * tz,
        );
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}

/** Rayquaza (384.glb) ships as a 24.5-unit straight rod with a 0.22-radius
 *  noodle torso. Radially thicken its serpentine trunk and ring fins while
 *  keeping head/horns/arms crisp, then coil its spine and 15-segment tail in a
 *  3D sky-dragon S-spiral so it towers with true legendary presence. */
function sculptAndCoilRayquaza(scene: THREE.Object3D): void {
  if (scene.userData.__rayquazaCoiled) return;
  scene.userData.__rayquazaCoiled = true;

  scene.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const bodyBlend = smoothStep01(-5.45, -4.35, y);
      if (bodyBlend <= 0) continue;
      const tailTaper = 1 - 0.28 * smoothStep01(1.65, 3.28, y);
      const girth = 1 + 0.85 * bodyBlend * tailTaper;
      pos.setXYZ(i, x * girth, y, z * girth);
    }
    pos.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });

  scene.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Bone>();
  scene.traverse(o => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); });
  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const parentWorld = new THREE.Quaternion();
  const bendX = new THREE.Quaternion();
  const bendY = new THREE.Quaternion();
  const bendWorld = new THREE.Quaternion();

  const plan3D: ReadonlyArray<readonly [string, number, number]> = [
    // Rear chest & arms proudly skyward, then arch neck so head glares forward
    ['Spine1', -30, 6],
    ['Spine2', -26, 6],
    ['Neck1', 16, -5],
    ['Neck2', 22, -4],
    ['Head', 22, -3],
    // Sweep 15-bone tail into a compact, wide 3D S-coil behind the torso
    ['Tail1', -14, 24],
    ['Tail2', -14, 26],
    ['Tail3', -10, 26],
    ['Tail4', 6, 22],
    ['Tail5', 16, 14],
    ['Tail6', 22, -16],
    ['Tail7', 22, -26],
    ['Tail8', 16, -28],
    ['Tail9', 8, -26],
    ['Tail10', -10, -18],
    ['Tail11', -16, 14],
    ['Tail12', -16, 22],
    ['Tail13', -10, 22],
    ['Tail14', 8, 16],
  ];
  for (const [name, degX, degY] of plan3D) {
    const bone = bones.get(name);
    if (!bone?.parent) continue;
    bone.parent.getWorldQuaternion(parentWorld);
    bendX.setFromAxisAngle(axisX, THREE.MathUtils.degToRad(degX));
    bendY.setFromAxisAngle(axisY, THREE.MathUtils.degToRad(degY));
    bendWorld.copy(bendY).multiply(bendX);
    const local = parentWorld.clone().invert().multiply(bendWorld).multiply(parentWorld);
    bone.quaternion.premultiply(local);
    bone.updateMatrixWorld(true);
  }
}

function applySerpentRestPose(scene: THREE.Object3D, key: string): void {
  if (key === '384') {
    sculptAndCoilRayquaza(scene);
    return;
  }
  const plan = SERPENT_REST_POSES[key];
  if (!plan) return;
  scene.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Bone>();
  scene.traverse(o => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); });
  const axis = new THREE.Vector3(1, 0, 0);
  const parentWorld = new THREE.Quaternion();
  const bend = new THREE.Quaternion();
  for (const [name, deg] of plan) {
    const bone = bones.get(name);
    if (!bone?.parent) continue;
    // Express a world-space bend in the bone's parent space, then apply it.
    bone.parent.getWorldQuaternion(parentWorld);
    bend.setFromAxisAngle(axis, THREE.MathUtils.degToRad(deg));
    const local = parentWorld.clone().invert().multiply(bend).multiply(parentWorld);
    bone.quaternion.premultiply(local);
    bone.updateMatrixWorld(true);
  }
}

/** Feldaconda (비얌마담, feldaconda.glb) was reconstructed from a 3/4 portrait
 *  with a wide dark hat brim pitched steeply downward over her brow. Smoothly
 *  tilt the upper neck, head and hat brim upward (-12° about X above the white
 *  collar) so elevated 3D battle and showcase cameras see her eyes and face. */
function deformFeldacondaHeadPose(scene: THREE.Object3D): void {
  if (scene.userData.__feldacondaHeadLifted) return;
  scene.userData.__feldacondaHeadLifted = true;
  let y0 = Infinity;
  let y1 = -Infinity;
  scene.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  });
  const spanY = y1 - y0;
  if (!Number.isFinite(spanY) || spanY < 0.01) return;
  const yPivot = y0 + 0.52 * spanY;
  const zPivot = 0.06;
  const maxTiltRad = THREE.MathUtils.degToRad(-12);

  scene.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const norm = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const s = (y - y0) / spanY;
      const w = smoothStep01(0.46, 0.62, s);
      if (w <= 0) continue;
      const ang = maxTiltRad * w;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dy = y - yPivot;
      const dz = pos.getZ(i) - zPivot;
      pos.setY(i, yPivot + dy * ca - dz * sa);
      pos.setZ(i, zPivot + dy * sa + dz * ca);
      if (norm) {
        const oy = norm.getY(i);
        const oz = norm.getZ(i);
        norm.setY(i, oy * ca - oz * sa);
        norm.setZ(i, oy * sa + oz * ca);
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}

/** Blazekunk (불스컹, blazekunk.glb) was reconstructed from a 2D illustration that
 *  included artist ground-sketch boundary strokes below the paws, producing two
 *  disconnected 3D bars floating along the ground plane (`comp[9]` & `comp[12]`).
 *  Strip disconnected ground-plane fragments before normalization so zero ground
 *  boundary lines appear and the silhouette centers cleanly on its four paws. */
function stripBlazekunkGroundArtifacts(scene: THREE.Object3D): void {
  if (scene.userData.__blazekunkGroundCleaned) return;
  scene.userData.__blazekunkGroundCleaned = true;
  scene.updateMatrixWorld(true);

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    const idx = geo.getIndex();
    if (!pos || !idx || pos.count < 10) return;

    const count = pos.count;
    const iArr = idx.array;
    const v = new THREE.Vector3();
    const worldPts = new Float32Array(count * 3);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      worldPts[i * 3] = v.x;
      worldPts[i * 3 + 1] = v.y;
      worldPts[i * 3 + 2] = v.z;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
    const H = maxY - minY;
    if (!Number.isFinite(H) || H < 1e-4) return;

    const keyToRep = new Map<string, number>();
    const vertRep = new Int32Array(count);
    let repCount = 0;
    for (let i = 0; i < count; i++) {
      const k = `${Math.round(worldPts[i * 3] * 1e5)},${Math.round(worldPts[i * 3 + 1] * 1e5)},${Math.round(worldPts[i * 3 + 2] * 1e5)}`;
      let rep = keyToRep.get(k);
      if (rep === undefined) {
        rep = repCount++;
        keyToRep.set(k, rep);
      }
      vertRep[i] = rep;
    }
    const parent = Int32Array.from({ length: repCount }, (_, i) => i);
    const find = (x: number): number => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const union = (a: number, b: number): void => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };
    for (let t = 0; t + 2 < iArr.length; t += 3) {
      union(vertRep[iArr[t]], vertRep[iArr[t + 1]]);
      union(vertRep[iArr[t + 1]], vertRep[iArr[t + 2]]);
    }

    const compStats = new Map<number, { n: number; maxY: number }>();
    for (let i = 0; i < count; i++) {
      const r = find(vertRep[i]);
      const wy = worldPts[i * 3 + 1];
      const cur = compStats.get(r);
      if (cur) {
        cur.n++;
        if (wy > cur.maxY) cur.maxY = wy;
      } else {
        compStats.set(r, { n: 1, maxY: wy });
      }
    }

    let mainRoot = -1;
    let mainCount = 0;
    for (const [r, st] of compStats) {
      if (st.n > mainCount) {
        mainCount = st.n;
        mainRoot = r;
      }
    }
    const groundCutoffY = minY + 0.16 * H;
    const dropRoots = new Set<number>();
    for (const [r, st] of compStats) {
      if (r !== mainRoot && st.n < mainCount * 0.05 && st.maxY < groundCutoffY) {
        dropRoots.add(r);
      }
    }
    if (!dropRoots.size) return;

    const kept: number[] = [];
    for (let t = 0; t + 2 < iArr.length; t += 3) {
      const r0 = find(vertRep[iArr[t]]);
      if (dropRoots.has(r0)) continue;
      kept.push(iArr[t], iArr[t + 1], iArr[t + 2]);
    }
    if (kept.length > 0 && kept.length < iArr.length) {
      geo.setIndex(kept);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    }
  });
}

/** Repair small, known reconstruction defects without replacing the authored
 * model. These caps are attached before normalization, so battle and companion
 * views share the same corrected face. */
function repairSpeciesModel(scene: THREE.Object3D, key: string): void {
  applySerpentRestPose(scene, key);
  if (key === 'blazekunk') {
    stripBlazekunkGroundArtifacts(scene);
    return;
  }
  if (key === 'feldaconda') {
    deformFeldacondaHeadPose(scene);
    return;
  }
  if (key === 'squirrel2') {
    if (!scene.userData.__squirrel2Volumized) {
      scene.userData.__squirrel2Volumized = true;
      scene.traverse(obj => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (!pos) return;
        for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * 1.48);
        pos.needsUpdate = true;
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
      });
    }
    return;
  }
  const missingEye = MISSING_EYE_REPAIRS[key];
  if (missingEye) {
    if (scene.getObjectByName('__missingEyeRepair')) return;
    scene.add(buildRepairEye(missingEye));
    return;
  }

  if (key === '35') {
    if (scene.getObjectByName('__clefairyEyeRepair')) return;

    // Clefairy's source atlas maps both eyes through one narrow, mirrored strip.
    // One half can disappear after Draco/texture sampling at gameplay distance.
    // Overlay a matched pair of shallow curved eyes at the authored sockets.
    const root = new THREE.Group();
    root.name = '__clefairyEyeRepair';
    const eyeGeometry = new THREE.SphereGeometry(0.030, 16, 12);
    const shineGeometry = new THREE.SphereGeometry(0.006, 8, 6);
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x24151d, roughness: 0.42 });
    const shineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyes = [
      { position: [-0.067, 0.390, 0.199], normal: [-0.24, 0.02, 0.97] },
      { position: [0.067, 0.390, 0.199], normal: [0.24, 0.02, 0.97] },
    ] as const;

    for (const spec of eyes) {
      const normal = new THREE.Vector3(...spec.normal).normalize();
      const socket = new THREE.Group();
      socket.position.fromArray(spec.position);
      socket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

      const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
      eye.scale.set(0.62, 1, 0.25);
      eye.position.z = 0.004;
      const shine = new THREE.Mesh(shineGeometry, shineMaterial);
      shine.position.set(-0.005, 0.008, 0.017);
      socket.add(eye, shine);
      root.add(socket);
    }
    scene.add(root);
    return;
  }

  if (key === '350') {
    deformMiloticSerpentPose(scene);
    return;
  }

  if (key === '208') {
    deformSteelixRearedPose(scene);
    return;
  }

  if (key === '226') {
    // Mantine's N64-derived UVs are negative (u in [-2.48..-0.52]) and rely on
    // GL_MIRRORED_REPEAT, whereas 226.glb exported ClampToEdgeWrapping (33071),
    // clamping both eyes and facial markings to solid blue (0, 0). Restore
    // MirroredRepeatWrapping and overlay crisp symmetric 3D eyes on both sockets.
    scene.traverse(obj => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        for (const val of Object.values(mat)) {
          if (val instanceof THREE.Texture) {
            val.wrapS = THREE.MirroredRepeatWrapping;
            val.wrapT = THREE.MirroredRepeatWrapping;
            val.needsUpdate = true;
          }
        }
      }
    });
    if (!scene.getObjectByName('__mantineEyeRepair')) {
      const root = new THREE.Group();
      root.name = '__mantineEyeRepair';
      const scleraGeo = new THREE.SphereGeometry(2.05, 16, 12);
      const irisGeo = new THREE.SphereGeometry(1.38, 14, 10);
      const pupilGeo = new THREE.SphereGeometry(0.95, 12, 8);
      const shineGeo = new THREE.SphereGeometry(0.42, 8, 6);
      const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf6f9fc, roughness: 0.4 });
      const irisMat = new THREE.MeshStandardMaterial({ color: 0x7a1f28, roughness: 0.38 });
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.32 });
      const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const sockets = [
        { position: [-10.67, 2.72, 21.38], normal: [-0.57, 0.66, 0.49] },
        { position: [10.67, 2.72, 21.38], normal: [0.57, 0.66, 0.49] },
      ] as const;
      for (const spec of sockets) {
        const normal = new THREE.Vector3(...spec.normal).normalize();
        const socket = new THREE.Group();
        socket.position.fromArray(spec.position);
        socket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        const sclera = new THREE.Mesh(scleraGeo, scleraMat);
        sclera.scale.set(0.92, 1.08, 0.24);
        sclera.position.z = 0.08;
        const iris = new THREE.Mesh(irisGeo, irisMat);
        iris.scale.set(0.9, 1.04, 0.24);
        iris.position.set(0, 0.06, 0.30);
        const pupil = new THREE.Mesh(pupilGeo, pupilMat);
        pupil.scale.set(0.9, 1.02, 0.24);
        pupil.position.set(0, 0.02, 0.46);
        const shine = new THREE.Mesh(shineGeo, shineMat);
        shine.scale.set(1, 1, 0.3);
        shine.position.set(-0.34, 0.42, 0.66);
        socket.add(sclera, iris, pupil, shine);
        root.add(socket);
      }
      scene.add(root);
    }
    return;
  }

  if (key === '83') {
    // Farfetch'd (83.glb) exported all three materials (Body, Eye, Iris) with
    // alphaMode: BLEND and doubleSided: true, disabling depthWrite and making
    // its plumage render translucent/hollow. Restore solid opaque rendering on
    // Body and crisp alpha-cutout decals on the eyes/irises.
    scene.traverse(obj => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const isEyePart = /eye|iris/i.test(`${mesh.name} ${(Array.isArray(mesh.material) ? mesh.material[0]?.name : mesh.material.name) ?? ''}`);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
        if (isEyePart) {
          mat.alphaTest = 0.25;
          mat.side = THREE.DoubleSide;
          mat.polygonOffset = true;
          mat.polygonOffsetFactor = -1;
          mat.polygonOffsetUnits = -1;
        } else {
          mat.alphaTest = 0;
          mat.side = THREE.FrontSide;
        }
        mat.needsUpdate = true;
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
    return;
  }
  // 물총새 (2026-12-23): the GLB now has matching eyes on both sides; the old
  // paired-eye overlay was removed with that repair.
}

export type ModelLoadStatus = 'unavailable' | 'idle' | 'loading' | 'ready' | 'failed';

/** Distinguish an in-flight load from a confirmed failure. A registered model
 * remains 3D-only in both states; callers use 2D only for `unavailable`. */
export function modelLoadStatus(key: string): ModelLoadStatus {
  const k = normalizeKey(key);
  if (!manifest) return manifestLoading ? 'loading' : 'unavailable';
  if (!manifest.has(k)) return 'unavailable';
  if (!modelAllowedHere(k)) return 'failed';
  const state = models.get(k);
  if (state === 'loading') return 'loading';
  if (state === 'failed') return 'failed';
  if (state) return 'ready';
  return 'idle';
}

function markModelFailure(key: string, permanent: boolean): void {
  const previous = modelFailures.get(key);
  modelFailures.set(key, {
    at: Date.now(),
    attempts: (previous?.attempts ?? 0) + 1,
    permanent,
  });
  models.set(key, 'failed');
}

/** Shared scene-detail/cache budget. Creature registry entries deliberately
 * bypass this gate so device class can never change a Pokémon from 3D to 2D;
 * props and cache sizing still use it to protect mobile WebGL contexts. */
export function allowsHeavy3DAssets(): boolean {
  if (typeof navigator === 'undefined') return true;
  // `?touch=1` is the project's deterministic mobile QA shell; honour the same
  // scene-detail gate there as on a physical phone so performance tests exercise
  // the same prop and cache budgets as physical hardware.
  if (performanceProfile().mobile) return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) return false;
  const ipadDesktopMode = /Macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1;
  if (ipadDesktopMode || /iPhone|iPad|iPod|Android|Mobile/i.test(nav.userAgent)) return false;
  return true;
}

/** Phaser texture keys sometimes carry a battle prefix (e.g. "wild-foxgeist"). */
/** True once the model manifest has been fetched (successfully or not), so
 *  callers can tell "no GLB for this key" apart from "manifest still loading".
 *  Without that distinction a caller cannot know when to give up waiting. */
export function manifestReady(): boolean {
  return manifest !== null;
}

export function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/^(wild|enemy|foe|ally|player|te|api|gym|owned)-/, '');
}

/** Bumped whenever per-species manifest corrections change, so no browser can
 *  keep serving a stale copy of the registry. */
const MANIFEST_VERSION = '2026-12-20a';

/** Cache-busting tag appended to every local model file URL. GitHub Pages lets
 *  browsers reuse an asset for 10 minutes without revalidating, so a GLB that is
 *  replaced under the same file name kept showing the old model. Bump this
 *  whenever a shipped .glb is regenerated in place. */
export const MODEL_ASSET_VERSION = '2026-12-23-onnuri-v6';

function parseManifestEntries(entries: readonly Entry[]): Map<string, ModelSpec> {
  const m = new Map<string, ModelSpec>();
  for (const e of entries) {
    if (typeof e === 'string') m.set(normalizeKey(e), {});
    else if (e && e.key) {
      const rot = (e.rotX || e.rotY || e.rotZ)
        ? { x: e.rotX ?? 0, y: e.rotY ?? 0, z: e.rotZ ?? 0 }
        : undefined;
      m.set(normalizeKey(e.key), {
        rot,
        scale: e.scale,
        lightweight: e.lightweight === true,
        generated: e.generated === true,
        proceduralVolumetric: e.proceduralVolumetric === true,
        offsetX: typeof e.offsetX === 'number' ? e.offsetX : undefined,
        offsetZ: typeof e.offsetZ === 'number' ? e.offsetZ : undefined,
        companionOnly: e.companionOnly === true,
        source: e.source,
      });
    }
  }
  return m;
}

// Hydrate synchronously at module load from the bundled manifest so Frame 0 of
// every map and battle knows every registered 3D species with zero network wait.
if (bundledManifestJson?.models?.length) {
  manifest = parseManifestEntries(bundledManifestJson.models as unknown as Entry[]);
}

/** Fetch attempts before settling for the bundled core registry. */
const MANIFEST_ATTEMPTS = 3;
let manifestAttempts = 0;

export function primeManifest(): void {
  if (manifest || manifestLoading) {
    if (manifest && pendingPreloads.size) flushPendingPreloads();
    return;
  }
  manifestLoading = true;
  fetch(assetUrl(`assets/models3d/manifest.json?v=${MANIFEST_VERSION}`), { cache: 'no-cache' })
    .then(r => {
      if (!r.ok) throw new Error(`manifest HTTP ${r.status}`);
      return r.json();
    })
    .then((j: { models?: Entry[] } | null) => {
      if (!j?.models?.length) throw new Error('manifest empty');
      manifest = parseManifestEntries(j.models);
      flushPendingPreloads();
      // GLBs remain lazy: only a Pokémon entering a scene is decoded. Its 2D
      // sprite stays hidden during that request to preserve visual consistency.
    })
    .catch((error) => {
      // One failed fetch used to be permanent: the 3-key core registry became the
      // answer for the whole session, so all 137 original Pokémon reported "no
      // model" and rendered as artwork instead of their shipped GLBs. A cold
      // cache, a service-worker miss or a dropped mobile connection is usually
      // transient, so retry with backoff before settling for the core registry.
      manifestAttempts++;
      manifestLoading = false;
      if (manifestAttempts < MANIFEST_ATTEMPTS) {
        console.warn(`[engine3d] model manifest fetch failed (attempt ${manifestAttempts}); retrying:`, error);
        globalThis.setTimeout(primeManifest, 1200 * manifestAttempts);
        return;
      }
      console.warn('[engine3d] model manifest unavailable; using the bundled core 3D registry:', error);
      manifest = new Map(CORE_LOCAL_MODELS.map(key => [key, {}]));
      flushPendingPreloads();
    })
    .finally(() => { manifestLoading = false; });
}

/** True for auto-generated colour-sculpture GLBs (the companion-generator
 *  output, flagged `generated`/`proceduralVolumetric` in the manifest). They are
 *  lumpy vertex-painted approximations of the artwork they were derived from,
 *  so presentation layers may prefer the creature's real 2D art over them. */
export function isGeneratedSculpture(key: string): boolean {
  const spec = manifest?.get(normalizeKey(key));
  return spec?.generated === true || spec?.proceduralVolumetric === true;
}

/** True for rough follower-only models: battles must keep the 2D sprite. */
export function isCompanionOnlyModel(key: string): boolean {
  return manifest?.get(normalizeKey(key))?.companionOnly === true;
}

export function hasModel(key: string): boolean {
  const k = normalizeKey(key);
  // Report manifest intent independently of load state. A registered key is
  // always a 3D presentation; only an absent key may use its original sprite.
  return !!manifest && manifest.has(k);
}

/** True for GLBs borrowed wholesale from the Pokémon 3D API (numeric national-dex
 *  species). These are auto-centred on their bounding box, so tail-heavy species
 *  read as standing forward of their mark; the battle arena nudges them back. The
 *  game's own named models are hand-authored and left untouched. */
export function isBorrowedApiModel(key: string): boolean {
  return manifest?.get(normalizeKey(key))?.source === 'pokemon-3d-api';
}

/** The model's baked Y-orientation fix (manifest rotY) in radians, or 0. Callers
 *  that dynamically yaw a model (e.g. facePlayer3D) must subtract this so the
 *  baked-in front, not the raw GLB front, is what ends up aimed at the target. */
export function modelBaseYawRad(key: string): number {
  const spec = manifest?.get(normalizeKey(key));
  return spec?.rot ? THREE.MathUtils.degToRad(spec.rot.y) : 0;
}

/** The normalized height authored by the manifest (1 when no correction exists). */
export function modelNormalizedHeight(key: string): number {
  const scale = manifest?.get(normalizeKey(key))?.scale ?? 1;
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** Keep shared GLB geometry resident while a visible clone is using it.
 *
 * `getModel()` clones the object hierarchy but deliberately shares the large
 * geometry/material/texture allocations with the cached source. Every owner
 * that keeps a clone on screen must therefore pin it until that clone is
 * detached. This is especially important on mobile, where loading a third
 * model trims the cache down to two entries. */
export function pinModel(key: string): void {
  const normalized = normalizeKey(key);
  modelPins.set(normalized, (modelPins.get(normalized) ?? 0) + 1);
}

export function unpinModel(key: string): void {
  const normalized = normalizeKey(key);
  const count = modelPins.get(normalized) ?? 0;
  if (count <= 1) modelPins.delete(normalized);
  else modelPins.set(normalized, count - 1);
}

function flushPendingPreloads(): void {
  const keys = [...pendingPreloads];
  pendingPreloads.clear();
  for (const key of keys) preloadModel(key);
}

/**
 * Start downloading/decoding a model before anything needs to draw it.
 *
 * Registered Pokémon keep their battle mark EMPTY until the GLB is decoded, so
 * a model first requested at send-out appears visibly late. Callers that know
 * who is about to enter (the party, a trainer's roster, the route's wild
 * species) warm the cache here; it never clones and is safe to call repeatedly.
 */
export function preloadModel(key: string | undefined | null): void {
  if (!key) return;
  const k = normalizeKey(key);
  if (!manifest) {
    pendingPreloads.add(k);
    primeManifest();
    return;
  }
  if (!manifest.has(k)) return;
  const entry = models.get(k);
  if (entry === 'loading') return;
  if (entry && entry !== 'failed') { modelUse.set(k, ++useClock); return; }
  getModel(k);   // first call only starts the load and returns null
}

/**
 * Get a normalized clone of the model for `key` (height 1, feet at y=0)
 * together with its animation clips, or null while it loads / when unavailable.
 */
export function getModel(key: string): LoadedModel | null {
  const k = normalizeKey(key);
  if (!manifest || !manifest.has(k) || !modelAllowedHere(k)) return null;
  const spec = manifest.get(k)!;
  let entry = models.get(k);
  if (entry === 'loading') return null;
  if (entry === 'failed') {
    const failure = modelFailures.get(k);
    if (!failure || failure.permanent) return null;
    // A temporary 404/service-worker race or dropped mobile connection should
    // not poison this Pokémon for the rest of the session. Polling callers retry
    // with exponential backoff while the registered 3D slot stays reserved.
    const retryAfter = Math.min(60_000, 4_000 * 2 ** Math.min(4, failure.attempts - 1));
    if (Date.now() - failure.at < retryAfter) return null;
    models.delete(k);
    entry = undefined;
  }
  if (entry) {
    modelUse.set(k, ++useClock);
    return cloneNormalized(entry);
  }

  models.set(k, 'loading');
  ensureDracoDecoder();
  const localUrl = assetUrl(`assets/models3d/${k}.glb?v=${MODEL_ASSET_VERSION}`);
  const accept = (gltf: GLTF): boolean => {
      try {
        // Normalization (height→1, feet at y=0, centered) is baked onto an inner
        // wrapper — NOT the root — because the root's position/rotation/scale are
        // owned and overwritten every frame by CreatureAnimator. Baking it on the
        // root would let the animator wipe it, leaving the model at its raw GLB
        // scale and pivot (→ mis-sized and sunk into the ground).
        const inner = new THREE.Group();
        inner.add(gltf.scene);
        applyProductionMaterials(gltf.scene);
        repairSpeciesModel(gltf.scene, k);
        // Per-model orientation fix (manifest rotX/Y/Z degrees) — for models the
        // generator reconstructed lying down or facing the wrong way, applied
        // BEFORE normalize so the height/centering measure the upright pose.
        if (spec.rot) {
          gltf.scene.rotation.set(
            THREE.MathUtils.degToRad(spec.rot.x),
            THREE.MathUtils.degToRad(spec.rot.y),
            THREE.MathUtils.degToRad(spec.rot.z),
          );
        }
        // A skeleton with no clip to drive it stays in its bind pose, which needs
        // a different measurement (see normalizeBindPosed).
        const clips = gltf.animations ?? [];
        // Never replace the visible presentation with an empty/corrupt GLB. Empty
        // scenes previously normalized to Infinity and made that Pokémon vanish.
        if (!normalize(inner, spec.scale ?? 1, isBindPosed(gltf.scene, clips), spec, clips) || !isRenderableModel(inner)) {
          return false;
        }
        // Dev-only placement readout. Repeated "is the fix live?" rounds cost more
        // than one log line: this states, per species, which anchoring path ran
        // and what per-model correction was applied.
        if (import.meta.env.DEV) {
          console.info(`[engine3d] model "${k}" · ${isBindPosed(gltf.scene, clips) ? 'bind-posed' : 'posed'}`
            + ` · offsetX=${spec.offsetX ?? 0} offsetZ=${spec.offsetZ ?? 0}`);
        }
        const root = new THREE.Group();
        root.add(inner);
        stripRootMotion(gltf.scene, clips, k);
        models.set(k, { group: root, animations: clips, extent: measureExtent(root, spec.scale ?? 1) });
        modelFailures.delete(k);
        modelUse.set(k, ++useClock);
        trimModelCache(k);
        return true;
      } catch (err) {
        console.warn(`[engine3d] unusable creature model "${k}"; keeping its 3D-only slot hidden:`, err);
        return false;
      }
  };
  loader.load(
    localUrl,
    (gltf) => {
      if (!accept(gltf)) markModelFailure(k, true); // parsed, but structurally unusable
    },
    undefined,
    (error) => {
      console.warn(`[engine3d] local creature model "${k}" failed to load; keeping its 3D-only slot for retry.`, error);
      markModelFailure(k, false);         // a transient cache/service-worker miss may recover later
    },
  );
  return null;
}

// ── Bind-pose safety net ─────────────────────────────────────────────────────
// A skinned GLB with no animation clips has nothing to drive its skeleton, so it
// renders frozen in its BIND pose — arms straight out, legs splayed. That pose is
// an authoring artefact rather than how the creature stands, and measuring it
// breaks placement in two different ways depending on the species:
//   • the box grows sideways, so its centre no longer sits over the creature's
//     feet. The body drifts off its mark while the blob shadow — drawn at the
//     holder anchor — stays put, which is exactly the "shadow is right but the
//     Pokémon stands too far forward" symptom (Slowbro leaned 0.49 units).
//   • a raised crest or blade inflates the measured height, and because we scale
//     height→1 the whole creature shrinks (Gallade lost 15% of its size).
// Models carrying an animation clip, and plain static meshes, are authored in a
// real pose, so they keep the original box measurement untouched. On this roster
// that is 276 of 356 models; the 80 bind-posed ones are the set that misbehaved.
const SPIKE_TOLERANCE = 1.08;    // height inflation that counts as a thin spike
const SPIKE_PERCENTILE = 0.985;  // vertex height used in place of the absolute top
const MAX_SPIKE_GAIN = 1.25;     // most a spike trim may ever enlarge a model
const MAX_SAMPLES = 20000;       // cap the measurement cost on dense meshes
// How far the body centre must sit from the box centre, as a fraction of the
// model's height, before a normally-posed model is re-anchored onto its body.
// Below this the two agree and the model keeps its exact previous placement.
// Measured over the roster there is a clean gap here: models that already stand
// correctly reach 0.156 at worst (Bouffalant; Espeon 0.149, Sunflora 0.060) while
// the visibly forward-leaning ones start at 0.254 (Basculegion) and run to 1.281
// (Steelix). 0.20 sits in that gap, so only the leaners move.
const ANCHOR_DISAGREEMENT = 0.20;

// Height alone is a bad scale reference for a model authored lying down or with
// its wings spread flat: such a model has almost no height, so `1 / height` blows
// the whole creature up. Steelix's GLB lies lengthwise (5.5× longer than tall) and
// rendered 2047px wide on a 1280px canvas — it swallowed the entire arena. Falling
// back to the longest horizontal axis whenever that is what really governs the
// silhouette costs nothing for normal creatures: across this roster the median
// model measures 1.14 and the 90th percentile 1.94, so a 2.4 ceiling only moves the
// 18 genuine outliers (laid-out serpents and spread-wing birds).
const MAX_SPAN = 2.4;

/** Scale for `sizeScale` units tall, unless the model's length is what actually
 *  governs its silhouette — then fit the longest axis instead. */
function spanLimitedScale(sizeScale: number, height: number, longest: number): number {
  return sizeScale / Math.max(height, longest / MAX_SPAN);
}

/** True when nothing will ever pose this skeleton, so it renders in bind pose. */
function isBindPosed(root: THREE.Object3D, clips: readonly THREE.AnimationClip[]): boolean {
  if (clips.length > 0) return false;
  let skinned = false;
  root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true; });
  return skinned;
}

/** Rendered vertices in the space `Box3.setFromObject(root)` reports, with bone
 *  transforms applied — the geometry as the GPU draws it, not the untransformed
 *  bind-pose attribute. */
function sampleVertices(root: THREE.Group): THREE.Vector3[] {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  let total = 0;
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.visible === false) return;
    const pos = mesh.geometry?.getAttribute?.('position');
    if (!pos || pos.count < 3) return;
    meshes.push(mesh);
    total += pos.count;
  });
  const stride = Math.max(1, Math.ceil(total / MAX_SAMPLES));
  const out: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  for (const mesh of meshes) {
    const count = mesh.geometry.getAttribute('position').count;
    for (let i = 0; i < count; i += stride) {
      mesh.getVertexPosition(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) out.push(v.clone());
    }
  }
  return out;
}

/** Per-axis median of the sampled mesh — a robust stand-in for "where the body
 *  actually is". Unlike a bounding-box centre, which is only the midpoint of the
 *  two extremes, it ignores a back-swept tail, trailing fins or an outstretched
 *  wing — exactly the features that drag a creature off its mark. */
function bodyCentre(pts: readonly THREE.Vector3[]): { x: number; z: number } | null {
  if (pts.length < 3) return null;
  const xs = pts.map(p => p.x).sort((a, b) => a - b);
  const zs = pts.map(p => p.z).sort((a, b) => a - b);
  const x = xs[xs.length >> 1];
  const z = zs[zs.length >> 1];
  return (Number.isFinite(x) && Number.isFinite(z)) ? { x, z } : null;
}

/** Normalization for bind-posed models: size from a spike-tolerant height and a
 *  sprawl clamp, anchored on the body's median (its mass) instead of the box
 *  centre or the foot patch — so a leaning pose stands over its mark. */
function normalizeBindPosed(root: THREE.Group, sizeScale: number, spec: ModelSpec): boolean {
  const pts = sampleVertices(root);
  if (pts.length < 3) return false;
  const box = new THREE.Box3().setFromPoints(pts);
  const size = box.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y < 0.0001) return false;

  // A thin crest/antenna is a few dozen vertices; the body is thousands. Taking
  // a high percentile instead of the maximum ignores the spike but keeps a genuinely
  // tall creature tall.
  const ys = pts.map(p => p.y).sort((a, b) => a - b);
  const robustTop = ys[Math.min(ys.length - 1, Math.floor(ys.length * SPIKE_PERCENTILE))];
  const robustH = robustTop - box.min.y;
  // Bounded on purpose: trimming is only allowed to credit a spike with a fifth
  // of the model's height. Without the cap a serpentine model whose whole tail
  // sits in the top percentile got read as one big spike and grew 38%.
  const usableH = (robustH > 0.0001 && size.y / robustH > SPIKE_TOLERANCE)
    ? Math.max(robustH, size.y / MAX_SPIKE_GAIN)
    : size.y;

  const s = spanLimitedScale(sizeScale, usableH, Math.max(size.x, size.z));
  if (!Number.isFinite(s) || s <= 0) return false;

  // Anchor the DENSE BODY over the mark. The box centre is thrown off by splayed
  // bind-pose limbs, and the foot patch alone leaves a forward-leaning torso
  // (Slowbro, Gallade, Garchomp) hanging in front of the mark while its shadow
  // stays put. The per-axis MEDIAN sits in the bulk of the mesh, so a back-swept
  // tail, a thrown-out arm or a bowed head cannot drag the anchor off the body.
  // Anchor on the bounding-box centre — the SAME rule the static models use.
  // A per-axis median was tried here and is what pushed this whole group toward
  // the camera: the median lands wherever vertex density is highest, which on
  // these rigs is the densely-meshed head, so seating the head over the mark
  // shoved the body forward. Confirmed against play: every species reported too
  // far forward (Slowbro, Azumarill, Bibarel, Golduck) was on this path, and
  // every species reported correct (Bouffalant, Swellow, Whiscash, Quagsire) was
  // on the box path. Size corrections above still apply; only the anchor reverts.
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  if (![cx, cz, box.min.y].every(Number.isFinite)) return false;

  root.scale.setScalar(s);
  root.position.set(-cx * s, -box.min.y * s, -cz * s);
  applyAuthoredOffset(root, sizeScale, spec);
  root.updateMatrixWorld(true);
  return isRenderableModel(root);
}

/** Exact lowest world-space Y across all meshes, including un-strided static
 *  toes/claws and keyframed idle-clip stances so no part of a Pokémon sinks
 *  below y = 0 on the battlefield. */
function measureLowestFloorY(root: THREE.Group, clips: readonly THREE.AnimationClip[], fallbackMinY: number): number {
  let skinned = false;
  root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true; });
  if (!skinned) {
    // Non-skinned static meshes: scan every vertex without stride sub-sampling
    // so dense 50k+ vertex models never miss their lowest toe/claw vertex.
    root.updateMatrixWorld(true);
    let minY = Infinity;
    const v = new THREE.Vector3();
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.visible === false) return;
      const pos = mesh.geometry?.getAttribute?.('position');
      if (!pos || pos.count < 3) return;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (Number.isFinite(v.y) && v.y < minY) minY = v.y;
      }
    });
    return Number.isFinite(minY) ? minY : fallbackMinY;
  }

  const ptsMin = (pts: readonly THREE.Vector3[]) => (pts.length ? Math.min(...pts.map(p => p.y)) : Infinity);
  let floorY = ptsMin(sampleVertices(root));
  const idleClip = clips.find(c => /idle|breath|stand|rest|loop/i.test(c.name));
  if (idleClip && idleClip.duration > 0) {
    const savedQuats = new Map<THREE.Object3D, THREE.Quaternion>();
    const savedPos = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse(o => {
      savedQuats.set(o, o.quaternion.clone());
      savedPos.set(o, o.position.clone());
    });
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(idleClip);
    action.play();
    let animMinY = Infinity;
    for (const frac of [0, 0.2, 0.4, 0.6, 0.8]) {
      mixer.setTime(frac * idleClip.duration);
      root.updateMatrixWorld(true);
      root.traverse(o => {
        const sm = o as THREE.SkinnedMesh;
        if (sm.isSkinnedMesh && sm.skeleton) sm.skeleton.update();
      });
      const m = ptsMin(sampleVertices(root));
      if (m < animMinY) animMinY = m;
    }
    mixer.stopAllAction();
    root.traverse(o => {
      const q = savedQuats.get(o);
      const p = savedPos.get(o);
      if (q) o.quaternion.copy(q);
      if (p) o.position.copy(p);
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh && sm.skeleton) sm.skeleton.update();
    });
    root.updateMatrixWorld(true);
    if (Number.isFinite(animMinY)) floorY = animMinY;
  }
  return Number.isFinite(floorY) ? floorY : fallbackMinY;
}

/** Scale so the model is `sizeScale` units tall (default 1) with feet on y=0,
 *  centered. A sizeScale < 1 renders the creature proportionally smaller. */
function normalize(
  root: THREE.Group,
  sizeScale = 1,
  bindPosed = false,
  spec: ModelSpec = {},
  clips: readonly THREE.AnimationClip[] = [],
): boolean {
  if (!isRenderableModel(root) || !Number.isFinite(sizeScale) || sizeScale <= 0) return false;
  if (bindPosed) {
    if (normalizeBindPosed(root, sizeScale, spec)) return true;
    // Unusable vertex sample — reset and fall back to the plain box measurement
    // rather than leaving the model half-transformed.
    root.scale.setScalar(1);
    root.position.set(0, 0, 0);
    root.updateMatrixWorld(true);
  }
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (!Number.isFinite(size.y) || size.y < 0.0001) return false;
  const s = spanLimitedScale(sizeScale, size.y, Math.max(size.x, size.z));
  if (!Number.isFinite(s) || s <= 0) return false;
  root.scale.setScalar(s);
  root.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(root);
  if (box2.isEmpty() || !Number.isFinite(box2.min.y)) return false;
  const center = new THREE.Vector3();
  box2.getCenter(center);
  if (![center.x, center.y, center.z].every(Number.isFinite)) return false;

  // One anchor rule for every model: the bounding-box centre. Vertex-median and
  // ground-patch anchors were both tried here and both read worse in play — they
  // chase wherever the mesh is densest, which is usually the head, and that seats
  // the body forward. Per-species corrections belong in the manifest (offsetX /
  // offsetZ), where they can be judged one Pokémon at a time.
  root.position.x -= center.x;
  root.position.z -= center.z;
  // Ground on the exact posed/idle silhouette so neither dense static toes nor
  // animated idle frames ever dip below y = 0.
  const posedFloor = measureLowestFloorY(root, clips, box2.min.y);
  root.position.y -= Number.isFinite(posedFloor) ? posedFloor : box2.min.y;
  applyAuthoredOffset(root, sizeScale, spec);
  root.updateMatrixWorld(true);
  return isRenderableModel(root);
}

/** Posed size of a normalized model, measured from the vertices the GPU draws. */
function measureExtent(root: THREE.Group, sizeScale: number): ModelExtent {
  const pts = sampleVertices(root);
  const box = pts.length >= 3 ? new THREE.Box3().setFromPoints(pts) : new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  // Report proportions, not the manifest's authored height: a model shipped at
  // scale 0.4 is a small creature, not a thin one.
  const unit = Number.isFinite(sizeScale) && sizeScale > 0 ? sizeScale : 1;
  const safe = (v: number) => (Number.isFinite(v) && v > 0 ? v / unit : 1);
  return { x: safe(size.x), y: safe(size.y), z: safe(size.z) };
}

/** Apply the manifest's per-species nudge. Expressed in model heights so the
 *  same number means the same visual shift whatever the creature's real size. */
function applyAuthoredOffset(root: THREE.Group, sizeScale: number, spec: ModelSpec): void {
  const dx = Number.isFinite(spec.offsetX) ? (spec.offsetX as number) : 0;
  const dz = Number.isFinite(spec.offsetZ) ? (spec.offsetZ as number) : 0;
  if (!dx && !dz) return;
  root.position.x += dx * sizeScale;
  root.position.z += dz * sizeScale;
}

/** True only when a model has visible, non-empty mesh data and finite bounds. */
export function isRenderableModel(root: THREE.Object3D): boolean {
  let hasVisibleGeometry = false;
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.visible === false) return;
    const position = mesh.geometry?.getAttribute?.('position');
    if (!position || position.count < 3) return;
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.Material[];
    if (!mats.some(m => m && m.visible !== false && m.opacity > 0.001)) return;
    let parent: THREE.Object3D | null = mesh.parent;
    while (parent && parent !== root) {
      if (!parent.visible) return;
      parent = parent.parent;
    }
    hasVisibleGeometry = true;
  });
  if (!hasVisibleGeometry) return false;
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return false;
  const size = box.getSize(new THREE.Vector3());
  return [size.x, size.y, size.z].every(Number.isFinite)
    && Math.max(size.x, size.y, size.z) > 0.0001
    && Math.max(size.x, size.y, size.z) < 1_000_000;
}

/** Release GPU allocations between worlds. Memory-constrained devices also
 * evict decoded models: HTTP cache still avoids a network download if a model
 * reappears, while tens of MB of vertex arrays no longer accumulate in RAM. */
export function releaseModelGpuResources(): void {
  const evictDecoded = performanceProfile().constrained;
  for (const [key, entry] of models) {
    if (entry === 'loading' || entry === 'failed') continue;
    // A visible clone shares these exact GPU objects with the cached source.
    // Disposing a pinned entry makes that clone vanish even though it remains
    // attached to its battle/overworld scene graph.
    if ((modelPins.get(key) ?? 0) > 0) continue;
    disposeModelGpu(entry.group);
    if (evictDecoded) {
      models.delete(key);
      modelUse.delete(key);
    }
  }
}

function trimModelCache(except: string): void {
  // Sized for persistent cross-scene residency so party, wild encounters and
  // full trainer rosters stay decoded across map/battle transitions.
  const max = allowsHeavy3DAssets() ? 18 : 6;
  const loaded = [...models.entries()].filter(([, v]) => v !== 'loading' && v !== 'failed') as [string, LoadedModel][];
  while (loaded.length > max) {
    loaded.sort(([a], [b]) => (modelUse.get(a) ?? 0) - (modelUse.get(b) ?? 0));
    const victimIndex = loaded.findIndex(([key]) => key !== except && !(modelPins.get(key) ?? 0));
    if (victimIndex < 0) break;
    const [key, model] = loaded.splice(victimIndex, 1)[0];
    disposeModelGpu(model.group);
    models.delete(key);
    modelUse.delete(key);
  }
}

function disposeModelGpu(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    for (const mat of mats) {
      materials.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture && !value.userData.pkSharedDetailTexture) textures.add(value);
      }
    }
  });
  textures.forEach(t => t.dispose());
  materials.forEach(m => m.dispose());
  geometries.forEach(g => g.dispose());
}

function cloneNormalized(src: LoadedModel): LoadedModel {
  // SkeletonUtils.clone keeps skinned meshes bound to their own skeleton.
  //
  // It must be used for EVERY skinned model, not only animated ones. A naive
  // Object3D.clone copies the skeleton BY REFERENCE, so the clone renders
  // wherever the ORIGINAL's bones are — and the original lives in this cache at
  // the world origin, never added to the scene. Every skinned-but-clipless
  // species therefore drew at the arena's centre front, ignoring its holder,
  // anchor, targetH and manifest offsets alike (Slowbro, Bibarel, Gallade,
  // Azumarill, Golduck, Metagross), on both sides of the field, while static
  // meshes (Bouffalant, Swellow, Whiscash) and animated rigs (Espeon) placed
  // correctly. This single reference-copy was that whole positioning bug.
  let skinned = false;
  src.group.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true; });
  const c = (skinned || src.animations.length ? skeletonClone(src.group) : src.group.clone(true)) as THREE.Group;
  c.traverse(o => { o.userData.sharedGeo = true; o.userData.sharedMat = true; });
  return { group: c, animations: src.animations, extent: src.extent };
}
