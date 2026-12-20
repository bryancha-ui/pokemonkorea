import Phaser from 'phaser';
import * as THREE from 'three';
import { addStadiumBackdrop3D } from './BattleBackdrop3D';
import {
  addFlameBrazier,
  addHanokStadiumColumn,
  addKoreanSilkLantern,
  addKoreanStoneLantern,
  addPbrCrystalCluster,
  addStratifiedBoulder,
  makeAnimatedLavaSurface,
  makeAnimatedWaterSurface,
  makeIndoorCourtPBR,
  mixHex,
  pbrGlowMat,
  pbrMetalMat,
  pbrStoneMat,
  pbrWoodMat,
  registerArenaAnimator,
} from './BattleSurfacePBR';

type ArenaFamily = 'gym' | 'hanbando' | 'northern' | 'lab';
type ArenaMotif =
  | 'shadow' | 'dojo' | 'lantern' | 'tide' | 'forest' | 'storm' | 'quarry' | 'frost'
  | 'crane' | 'forge' | 'wind' | 'spirit' | 'idol'
  | 'stone' | 'fortress' | 'tiger' | 'throne' | 'research';

export interface BattleArenaTheme {
  family: ArenaFamily;
  motif: ArenaMotif;
  floor: number;
  floorAlt: number;
  wall: number;
  trim: number;
  accent: number;
}

const GYM_THEMES: Record<string, BattleArenaTheme> = {
  capitol:  { family: 'gym', motif: 'shadow',  floor: 0x1a1a2e, floorAlt: 0x222242, wall: 0x0c0c20, trim: 0x3b1260, accent: 0xb65cff },
  baekdu:   { family: 'gym', motif: 'dojo',    floor: 0x8c6b44, floorAlt: 0x9b774d, wall: 0x4a3b2e, trim: 0x623e1e, accent: 0xff944d },
  geumgang: { family: 'gym', motif: 'lantern', floor: 0x251a3a, floorAlt: 0x31234c, wall: 0x150e24, trim: 0x522e64, accent: 0xffb2e0 },
  haean:    { family: 'gym', motif: 'tide',    floor: 0x133c5e, floorAlt: 0x1c4e76, wall: 0x0b263a, trim: 0x1e6084, accent: 0x8ae4ff },
  forest:   { family: 'gym', motif: 'forest',  floor: 0x1f3c20, floorAlt: 0x284e26, wall: 0x0f2612, trim: 0x3d602a, accent: 0xa4e86e },
  sunrise:  { family: 'gym', motif: 'storm',   floor: 0x16223e, floorAlt: 0x1f3154, wall: 0x0c1428, trim: 0x2e4074, accent: 0xffe856 },
  dolmoe:   { family: 'gym', motif: 'quarry',  floor: 0x4c4740, floorAlt: 0x5a544c, wall: 0x2c2822, trim: 0x6e685e, accent: 0xd6b884 },
  seorae:   { family: 'gym', motif: 'frost',   floor: 0xd2e8f4, floorAlt: 0xddf1fb, wall: 0x3c5466, trim: 0xa8d4ec, accent: 0xffffff },
};

const HANBANDO_THEMES: Record<string, BattleArenaTheme> = {
  'e4-gyeoul':         { family: 'hanbando', motif: 'crane',  floor: 0x243948, floorAlt: 0x314d60, wall: 0x101a25, trim: 0x587a90, accent: 0xa4e4ff },
  'e4-hwageum':        { family: 'hanbando', motif: 'forge',  floor: 0x31353d, floorAlt: 0x3e444d, wall: 0x15181d, trim: 0x68727e, accent: 0xffa64d },
  'e4-baram':          { family: 'hanbando', motif: 'wind',   floor: 0x263d3e, floorAlt: 0x325355, wall: 0x102424, trim: 0x547870, accent: 0xaeead0 },
  'e4-saleum':         { family: 'hanbando', motif: 'spirit', floor: 0x392e4a, floorAlt: 0x483a5e, wall: 0x191324, trim: 0x6e5682, accent: 0xe4b6ff },
  'champion-hwangeum': { family: 'hanbando', motif: 'idol',   floor: 0x151528, floorAlt: 0x25213c, wall: 0x090914, trim: 0x622c56, accent: 0xffd852 },
};

const NORTHERN_THEMES: Record<string, BattleArenaTheme> = {
  'rival-5':          { family: 'northern', motif: 'fortress', floor: 0x464950, floorAlt: 0x565b64, wall: 0x181a20, trim: 0x747b86, accent: 0xe4c052 },
  'north-seorak':     { family: 'northern', motif: 'stone',    floor: 0x423e3a, floorAlt: 0x4e4842, wall: 0x181716, trim: 0x706250, accent: 0xcfae6e },
  'north-hanseol':    { family: 'northern', motif: 'frost',    floor: 0x354650, floorAlt: 0x425965, wall: 0x131c22, trim: 0x668898, accent: 0xc4ecff },
  'north-cheolgang':  { family: 'northern', motif: 'fortress', floor: 0x373b42, floorAlt: 0x454b53, wall: 0x121418, trim: 0x6c7480, accent: 0xd4dae4 },
  'north-baekho':     { family: 'northern', motif: 'tiger',    floor: 0x42384e, floorAlt: 0x4e425e, wall: 0x191420, trim: 0x6e5680, accent: 0xdcb4ff },
  'north-taewang':    { family: 'northern', motif: 'throne',   floor: 0x36343a, floorAlt: 0x444148, wall: 0x121216, trim: 0x7c6826, accent: 0xffd84e },
  'eosa-pyeongseong': { family: 'northern', motif: 'fortress', floor: 0x4b4c52, floorAlt: 0x5a5c64, wall: 0x1a1c22, trim: 0x7e848e, accent: 0xdeba4e },
};

const SUDO_LAB_THEME: BattleArenaTheme = {
  family: 'lab', motif: 'research',
  floor: 0xbac4d6, floorAlt: 0xdbe4f0, wall: 0xe2e8f4,
  trim: 0x72829a, accent: 0x55ddcc,
};

const GYM_KEY: Record<string, string> = {
  'capitol-jin': 'capitol',
  'baekdu-byeoksan': 'baekdu',
  'geumgang-namsun': 'geumgang',
  'haean-harang': 'haean',
  'forest-noksaek': 'forest',
  'sunrise-beonge': 'sunrise',
  'dolmoe-sandol': 'dolmoe',
  'seorae-yeona': 'seorae',
};

const NOSDAN_THEME: BattleArenaTheme = {
  family: 'northern', motif: 'fortress',
  floor: 0x2c303c, floorAlt: 0x363c4a, wall: 0x151720, trim: 0x404754, accent: 0xe0364e,
};
const NOSDAN_RETURN_SCENES = new Set(['NosdanHideoutScene', 'SamjiyonAjitRoadScene']);

const FERRY_CABIN_THEME: BattleArenaTheme = {
  family: 'lab', motif: 'tide',
  floor: 0x72553d, floorAlt: 0x85664a, wall: 0xdce5f0, trim: 0x3d5b78, accent: 0x72d6ff,
};
const FERRY_INTERIOR_SCENES = new Set([
  'FerryCorridorScene', 'FerryRoomAScene', 'FerryRoomBScene', 'FerryRoomCScene',
]);

const GYM_RETURN_SCENE: Record<string, string> = {
  CapitolGymScene: 'capitol',
  CapitolGymMirrorRoomScene: 'capitol',
  CapitolGymVeilRoomScene: 'capitol',
  CapitolGymSanctumScene: 'capitol',
  BaekduGymScene: 'baekdu',
  GeumgangGymScene: 'geumgang',
  HaeanGymScene: 'haean',
  ForestGymScene: 'forest',
  SunriseGymScene: 'sunrise',
  DolmoeGymScene: 'dolmoe',
  SeoraeGymScene: 'seorae',
};

export function resolveBattleArenaTheme(scene: Phaser.Scene): BattleArenaTheme | undefined {
  if (scene.scene.key === 'GymLeaderBattleScene') return GYM_THEMES.capitol;
  if (scene.scene.key !== 'TrainerBattleScene') return undefined;

  const trainerKey = String(scene.registry.get('trainerKey') ?? '');
  const returnScene = String(scene.registry.get('trainerReturnScene') ?? '');
  if (trainerKey === 'rival-3' || returnScene === 'SudoLabScene') return SUDO_LAB_THEME;
  if (HANBANDO_THEMES[trainerKey]) return HANBANDO_THEMES[trainerKey];
  if (NORTHERN_THEMES[trainerKey]) return NORTHERN_THEMES[trainerKey];
  const gymKey = GYM_KEY[trainerKey];
  if (gymKey) return GYM_THEMES[gymKey];

  if (NOSDAN_RETURN_SCENES.has(returnScene)) return NOSDAN_THEME;
  if (FERRY_INTERIOR_SCENES.has(returnScene)) return FERRY_CABIN_THEME;
  if (returnScene === 'PokemonLeagueScene') return HANBANDO_THEMES['e4-gyeoul'];
  if (returnScene === 'NorthernColiseumScene') return NORTHERN_THEMES['north-seorak'];
  const returnGym = GYM_RETURN_SCENE[returnScene];
  return returnGym ? GYM_THEMES[returnGym] : undefined;
}

function box(
  root: THREE.Object3D,
  size: [number, number, number],
  color: number,
  pos: [number, number, number],
  rotZ = 0,
  metalness = 0.14,
  roughness = 0.56,
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.position.set(...pos);
  mesh.rotation.z = rotZ;
  root.add(mesh);
  return mesh;
}

function cylinder(
  root: THREE.Object3D,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: number,
  pos: [number, number, number],
  sides = 14,
  metalness = 0.16,
  roughness = 0.5,
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, sides), mat);
  mesh.position.set(...pos);
  root.add(mesh);
  return mesh;
}

function glowSphere(root: THREE.Object3D, color: number, pos: [number, number, number], radius = 0.16): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 9), pbrGlowMat(color, 1.35));
  mesh.position.set(...pos);
  root.add(mesh);
  return mesh;
}

function floorRing(root: THREE.Object3D, x: number, z: number, color: number, radius = 1.62): void {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.026, 8, 56), pbrGlowMat(color, 1.1));
  ring.rotation.x = Math.PI / 2;
  ring.scale.z = 0.14;
  ring.position.set(x, 0.003, z);
  root.add(ring);
}

function wallRing(root: THREE.Object3D, x: number, y: number, color: number, radius: number, z = -6.82): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.062, 10, 48), pbrGlowMat(color, 1.25));
  ring.position.set(x, y, z);
  root.add(ring);
  return ring;
}

function ceremonialBanner(root: THREE.Object3D, x: number, fabricColor: number, accent: number, crossed = false): void {
  const goldMat = pbrMetalMat(accent, 0.26, 0.82);
  const fabricMat = new THREE.MeshStandardMaterial({ color: fabricColor, roughness: 0.72, metalness: 0.06 });

  // Ornate crossbar rod + finial spheres
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.34, 10), goldMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(x, 4.16, -6.72);
  root.add(rod);
  for (const dx of [-0.7, 0.7]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), goldMat);
    finial.position.set(x + dx, 4.16, -6.72);
    root.add(finial);
  }

  // Main hanging silk banner + bottom V-tail trim
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.45, 0.05), fabricMat);
  cloth.position.set(x, 2.9, -6.76);
  const border = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.52, 0.03), goldMat);
  border.position.set(x, 2.9, -6.78);
  root.add(border, cloth);

  if (crossed) {
    box(root, [0.12, 1.9, 0.06], accent, [x - 0.18, 2.9, -6.72], -0.32, 0.75, 0.28);
    box(root, [0.12, 1.9, 0.06], accent, [x + 0.18, 2.9, -6.72], 0.32, 0.75, 0.28);
  } else {
    box(root, [0.11, 1.75, 0.06], accent, [x, 2.92, -6.72], 0, 0.75, 0.28);
    const crest = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 24), pbrGlowMat(accent, 1.15));
    crest.position.set(x, 3.22, -6.71);
    root.add(crest);
  }
}

function segment(
  root: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
  color: number,
  width = 0.055,
): THREE.Mesh {
  const delta = to.clone().sub(from);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(width, width, delta.length(), 8), pbrGlowMat(color, 1.55));
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());
  root.add(mesh);
  return mesh;
}

/** Angled stadium floodlight rigs on the high outer flanks so the central
 *  3D coliseum panorama stays wide open while casting authentic stadium flair. */
function addStadiumFloodlightTowers(root: THREE.Group, theme: BattleArenaTheme): void {
  const trussMat = pbrMetalMat(mixHex(theme.trim, 0x1e2430, 0.45), 0.36, 0.76);
  for (const side of [-1, 1]) {
    const x = side * 8.45;
    const z = -6.72;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.56, 0.32), trussMat);
    housing.position.set(x, 5.28, z);
    housing.rotation.y = side * -0.36;
    housing.rotation.x = 0.24;
    root.add(housing);

    for (const dx of [-0.38, 0, 0.38]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), pbrGlowMat(0xfff7e2, 1.9));
      lamp.position.set(x + dx * 0.85, 5.24, z + 0.16);
      root.add(lamp);
    }
  }
}

function addRoomShell(root: THREE.Group, theme: BattleArenaTheme): void {
  // High-res PBR championship court floor + stepped foundation plinth
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 14),
    makeIndoorCourtPBR(theme),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -0.4;
  root.add(floor);

  const plinthMat = pbrStoneMat(mixHex(theme.floor, 0x05060a, 0.42), 0.68);
  const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.42, 14.5), plinthMat);
  baseSlab.position.set(0, -0.22, -0.4);
  root.add(baseSlab);

  const wallMat = pbrStoneMat(theme.wall, 0.66);
  const trimMat = pbrMetalMat(theme.trim, 0.40, 0.45);
  const accentGlow = pbrGlowMat(theme.accent, 1.15);

  if (theme.family === 'lab') {
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18.4, 5.8, 0.34), wallMat);
    backWall.position.set(0, 2.78, -7.25);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.34, 5.8, 14.4), wallMat);
    leftWall.position.set(-9.15, 2.78, -0.4);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.34, 5.8, 14.4), wallMat);
    rightWall.position.set(9.15, 2.78, -0.4);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.22, 0.48), accentGlow);
    crown.position.set(0, 5.55, -7.05);
    root.add(backWall, leftWall, rightWall, crown);
  } else {
    // Open-air championship coliseum parapet wall (1.48 m) + glowing stadium LED ribbon
    const backParapet = new THREE.Mesh(new THREE.BoxGeometry(18.4, 1.44, 0.38), wallMat);
    backParapet.position.set(0, 0.62, -7.25);
    const leftParapet = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.44, 14.4), wallMat);
    leftParapet.position.set(-9.15, 0.62, -0.4);
    const rightParapet = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.44, 14.4), wallMat);
    rightParapet.position.set(9.15, 0.62, -0.4);

    const backCoping = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.14, 0.54), trimMat);
    backCoping.position.set(0, 1.38, -7.18);
    const ledRibbon = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.085, 0.44), accentGlow);
    ledRibbon.position.set(0, 1.22, -7.04);

    root.add(backParapet, leftParapet, rightParapet, backCoping, ledRibbon);
    addStadiumFloodlightTowers(root, theme);
    addStadiumBackdrop3D(root, theme);
  }

  const kickboard = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.18, 0.48), trimMat);
  kickboard.position.set(0, 0.10, -7.04);
  root.add(kickboard);

  // Leader's beveled ceremonial dais and authoritative combatant floor seals
  // (pad y=-0.017 and ring y=0.003 are strictly preserved so lower Pokémon feet never clip).
  const daisUpper = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.24, 1.96), trimMat);
  daisUpper.position.set(1.8, 0.04, -5.65);
  const daisGlowStep = new THREE.Mesh(new THREE.BoxGeometry(7.55, 0.10, 2.28), accentGlow);
  daisGlowStep.position.set(1.8, -0.06, -5.65);
  root.add(daisUpper, daisGlowStep);

  const padMat = new THREE.MeshStandardMaterial({
    color: theme.floorAlt,
    roughness: 0.34,
    metalness: 0.18,
  });
  for (const [x, z] of [[-1.78, 0.42], [2.0, -2.4]] as const) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.62, 0.036, 48), padMat);
    pad.position.set(x, -0.017, z);
    root.add(pad);
    floorRing(root, x, z, theme.accent);
    floorRing(root, x, z, mixHex(theme.accent, 0xffffff, 0.45), 1.26);
  }

  // Sculpted Hanok-Stadium colonnade pillars on the outer flanks (keeping center sightline open!)
  const shaftColor = theme.family === 'northern'
    ? mixHex(theme.wall, 0xd8dce4, 0.28)
    : theme.family === 'hanbando'
      ? mixHex(theme.trim, 0x8b2929, 0.35)
      : theme.trim;
  const plinthColor = mixHex(theme.floor, 0x9aa0aa, 0.32);
  const columnPositions = theme.family === 'lab' ? [-8.35, 8.35] : [-7.6, -4.85, 4.85, 7.6];
  for (const x of columnPositions) {
    addHanokStadiumColumn(root, x, -6.76, 4.86, shaftColor, plinthColor, theme.trim, theme.accent);
  }

  // Flanking side lintel beams connecting the outer pair of columns on left and right
  // (leaving the central span [-4.85 .. +4.85] open to the sky & 3D coliseum dome!)
  if (theme.family !== 'lab') {
    const lintelColor = theme.family === 'northern' ? 0x52191c : theme.trim;
    for (const side of [-1, 1]) {
      box(root, [3.6, 0.28, 0.56], lintelColor, [side * 6.22, 5.04, -6.76], 0, 0.35, 0.45);
      box(root, [3.7, 0.09, 0.62], theme.accent, [side * 6.22, 4.88, -6.74], 0, 0.65, 0.25);
    }
  } else {
    box(root, [18.1, 0.30, 0.5], mixHex(theme.wall, 0xffffff, 0.16), [0, 5.15, -6.7], 0, 0.15, 0.5);
  }

  const accentLight = new THREE.PointLight(theme.accent, 1.4, 14, 2);
  accentLight.position.set(2.0, 4.6, -4.2);
  root.add(accentLight);
}

/** Ferry Passenger Cabin Interior (when fighting inside FerryCorridor / Room A–C). */
function addFerryCabinDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const mahogany = pbrWoodMat(0x5d3822, 0.42);
  const brass = pbrMetalMat(0xdca94e, 0.26, 0.86);

  // Lower mahogany wainscoting across the cabin wall
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.45, 0.12), mahogany);
  wainscot.position.set(0, 0.78, -7.04);
  const chairRail = new THREE.Mesh(new THREE.BoxGeometry(18.1, 0.11, 0.18), brass);
  chairRail.position.set(0, 1.52, -7.0);
  root.add(wainscot, chairRail);

  // Five glowing brass maritime portholes looking out onto sunlit ocean blue
  for (const x of [-6.0, -3.0, 0, 3.0, 6.0]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.08, 12, 32), brass);
    rim.position.set(x, 3.15, -6.96);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.58, 28), pbrGlowMat(0x6ad4ff, 1.05, 0.95));
    glass.position.set(x, 3.15, -6.99);
    const horizonBar = new THREE.Mesh(new THREE.CircleGeometry(0.56, 24, Math.PI, Math.PI), pbrGlowMat(0x1b6ea8, 0.85, 0.95));
    horizonBar.position.set(x, 3.14, -6.98);
    root.add(glass, horizonBar, rim);
  }

  // Warm cabin wall sconces
  for (const x of [-4.5, -1.5, 1.5, 4.5]) {
    cylinder(root, 0.08, 0.12, 0.24, 0xdca94e, [x, 3.05, -6.88], 10, 0.85, 0.26);
    glowSphere(root, 0xffe6ad, [x, 3.25, -6.86], 0.12);
  }
}

function addShadowSanctumDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const obsidian = pbrStoneMat(0x161226, 0.22, 0.35);
  for (const x of [-6.2, 6.2]) {
    // Faceted mirror monoliths on flanks
    const mono = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), obsidian);
    mono.scale.set(0.85, 2.25, 0.42);
    mono.position.set(x, 2.15, -6.15);
    root.add(mono);
    const halo = wallRing(root, x, 2.15, theme.accent, 0.92, -6.12);
    registerArenaAnimator(root, (t) => { halo.rotation.z = t * 0.45 * Math.sign(x); });
  }

  // Central counter-rotating arcane mirror astrolabe behind the Gym Leader
  const outer = wallRing(root, 1.6, 2.85, theme.accent, 1.38, -6.55);
  const inner = wallRing(root, 1.6, 2.85, mixHex(theme.accent, 0xffffff, 0.45), 0.92, -6.52);
  const core = glowSphere(root, 0xe2b8ff, [1.6, 2.85, -6.52], 0.20);
  registerArenaAnimator(root, (t) => {
    outer.rotation.z = t * 0.35;
    outer.rotation.y = Math.sin(t * 0.6) * 0.22;
    inner.rotation.z = -t * 0.58;
    inner.rotation.x = Math.cos(t * 0.7) * 0.24;
    core.position.y = 2.85 + Math.sin(t * 2.1) * 0.08;
  });

  addFlameBrazier(root, -3.6, -5.8, theme.accent, 0x261838, 0.92);
  addFlameBrazier(root, 6.8, -5.4, theme.accent, 0x261838, 0.92);
}

function addDojoDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  // Traditional Korean martial-arts hall (무도관): calligraphic banners, wooden weapon racks & fire braziers
  // while leaving the central rear view open to the 3D Hanok coliseum sky!
  ceremonialBanner(root, -6.2, 0xede3ce, 0x3b2313);
  ceremonialBanner(root, 6.2, 0xede3ce, 0x3b2313);

  const wood = pbrWoodMat(0x5c3a1e, 0.48);
  for (const side of [-1, 1]) {
    const rx = side * 6.35;
    // Wooden martial training staff rack on outer flanks
    const standL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.45), wood);
    standL.position.set(rx - 0.55, 0.68, -5.85);
    const standR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.45), wood);
    standR.position.set(rx + 0.55, 0.68, -5.85);
    root.add(standL, standR);
    for (const y of [0.48, 0.86, 1.22]) {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.65, 8), pbrWoodMat(0x8c5c32, 0.4));
      staff.rotation.z = Math.PI / 2;
      staff.position.set(rx, y, -5.75);
      root.add(staff);
    }
  }
  addFlameBrazier(root, -3.5, -5.85, theme.accent, 0x4c3524, 0.96);
  addFlameBrazier(root, 3.8, -5.85, theme.accent, 0x4c3524, 0.96);
}

function addLanternStageDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  // Traditional Korean 청사초롱 (red & royal-blue silk lanterns) swaying along a catenary curve
  const xs = [-7.0, -5.2, -3.4, -1.6, 1.6, 3.4, 5.2, 7.0];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const sag = 4.55 - (1 - Math.pow(Math.abs(x) / 7.5, 2)) * 0.42;
    const isCheongsa = i % 2 === 0;
    addKoreanSilkLantern(
      root,
      x,
      sag,
      -6.35,
      isCheongsa ? 0xd9385a : 0x3b6ee8,
      isCheongsa ? 0x3b6ee8 : 0xff9ec8,
      theme.accent,
      1.04,
    );
  }
  addKoreanStoneLantern(root, -6.2, -5.6, theme.accent, 0.92, 0x5c4a6e);
  addKoreanStoneLantern(root, 6.2, -5.6, theme.accent, 0.92, 0x5c4a6e);
}

function addTidePoolDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  // Animated GLSL rippling water basins flanking the championship floor + glowing pearl fountains
  for (const side of [-1, 1]) {
    const poolGeo = new THREE.PlaneGeometry(3.1, 11.4, 16, 32);
    poolGeo.rotateX(-Math.PI / 2);
    const pool = makeAnimatedWaterSurface(root, poolGeo, {
      deepColor: 0x0d4f7c,
      shallowColor: 0x46d2f5,
      foamColor: 0xe6fcff,
      innerShoreRadius: 0,
      opacity: 0.88,
    });
    pool.position.set(side * 6.95, 0.012, -0.4);
    root.add(pool);

    // Sculpted stone pool coping + pearl water-ring fountain at the back of each basin
    box(root, [3.3, 0.14, 11.6], theme.trim, [side * 6.95, 0.04, -0.4], 0, 0.25, 0.42);
    cylinder(root, 0.55, 0.72, 0.65, theme.trim, [side * 6.3, 0.32, -5.75], 16, 0.3, 0.35);
    const ring = wallRing(root, side * 6.3, 1.48, theme.accent, 0.68, -5.75);
    const pearl = glowSphere(root, 0xe8fbff, [side * 6.3, 1.48, -5.75], 0.20);
    registerArenaAnimator(root, (t) => {
      ring.rotation.y = t * 0.8 * side;
      pearl.position.y = 1.48 + Math.sin(t * 2.4 + side) * 0.09;
    });
  }
}

function addForestSanctuaryDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const bark = pbrWoodMat(0x4f341f, 0.68);
  const foliageA = new THREE.MeshStandardMaterial({ color: mixHex(theme.accent, 0x1b5220, 0.52), roughness: 0.74 });
  const foliageB = new THREE.MeshStandardMaterial({ color: mixHex(theme.accent, 0x2c7830, 0.36), roughness: 0.70 });

  for (const x of [-6.4, 6.4]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.54, 3.8, 10), bark);
    trunk.position.set(x, 1.9, -6.15);
    root.add(trunk);
    for (const [dx, dy, dz, r, mat] of [
      [0, 4.05, 0, 1.05, foliageA],
      [-0.65, 3.65, 0.25, 0.78, foliageB],
      [0.65, 3.72, 0.18, 0.82, foliageB],
    ] as const) {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      crown.position.set(x + dx, dy, -6.15 + dz);
      root.add(crown);
    }
  }
  addKoreanStoneLantern(root, -3.6, -5.9, theme.accent, 0.92, 0x6c7464);
  addKoreanStoneLantern(root, 3.8, -5.9, theme.accent, 0.92, 0x6c7464);
}

function addStormTeslaDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const steel = pbrMetalMat(0x3a4862, 0.30, 0.84);
  const copper = pbrMetalMat(0xd6863c, 0.26, 0.88);

  const arcs: THREE.Mesh[] = [];
  for (const x of [-6.2, -3.6, 3.8, 6.4]) {
    // High-voltage Tesla coil tower
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.48, 12), steel);
    base.position.set(x, 0.24, -6.05);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.05, 12), copper);
    core.position.set(x, 1.95, -6.05);
    root.add(base, core);

    for (const ry of [1.15, 1.85, 2.55]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 24), steel);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(x, ry, -6.05);
      root.add(coil);
    }
    const terminal = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.11, 10, 24), steel);
    terminal.rotation.x = Math.PI / 2;
    terminal.position.set(x, 3.48, -6.05);
    root.add(terminal);
    glowSphere(root, x < 0 ? theme.accent : 0x7ae2ff, [x, 3.72, -6.05], 0.16);
  }

  // Animated electric plasma arcs jumping between the left pair and right pair of Tesla coils
  for (const [x1, x2] of [[-6.2, -3.6], [3.8, 6.4]] as const) {
    const mid = (x1 + x2) * 0.5;
    const pts = [
      new THREE.Vector3(x1, 3.72, -6.05),
      new THREE.Vector3(mid - 0.35, 4.05, -6.0),
      new THREE.Vector3(mid + 0.28, 3.62, -6.0),
      new THREE.Vector3(x2, 3.72, -6.05),
    ];
    for (let i = 1; i < pts.length; i++) {
      arcs.push(segment(root, pts[i - 1], pts[i], theme.accent, 0.045));
    }
  }
  registerArenaAnimator(root, (t) => {
    const flash = 0.55 + 0.45 * Math.abs(Math.sin(t * 11.5));
    for (let i = 0; i < arcs.length; i++) {
      const m = arcs[i].material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 0.9 + flash * 1.4;
    }
  });
}

function addQuarryAndStoneDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  for (const [x, z, s] of [[-6.9, -5.5, 1.25], [-5.3, -6.0, 0.88], [5.4, -5.9, 0.92], [7.0, -5.4, 1.3]] as const) {
    addStratifiedBoulder(root, x, z, mixHex(theme.floorAlt, 0xffffff, 0.12), s, false);
  }
  addPbrCrystalCluster(root, -6.1, -5.6, theme.accent, 0.72);
  addPbrCrystalCluster(root, 6.2, -5.6, theme.accent, 0.72);
  ceremonialBanner(root, -3.5, theme.trim, theme.accent);
  ceremonialBanner(root, 3.7, theme.trim, theme.accent);
}

function addFrostAndCraneDecor(root: THREE.Group, theme: BattleArenaTheme, crane = false): void {
  for (const [x, z, s] of [[-7.0, -5.8, 1.25], [-5.4, -6.0, 0.86], [5.5, -6.0, 0.9], [7.1, -5.8, 1.3]] as const) {
    addPbrCrystalCluster(root, x, z, theme.accent, s);
  }

  const halo = wallRing(root, 1.6, 2.95, theme.accent, crane ? 1.28 : 1.05, -6.45);
  if (crane) {
    // Sculpted layered celadon & ivory crane wing sculptures framing the celestial halo
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xf2faff, roughness: 0.25, metalness: 0.12 });
    const jadeMat = new THREE.MeshStandardMaterial({ color: 0x8ad6d0, roughness: 0.28, metalness: 0.18 });
    for (const side of [-1, 1]) {
      for (let f = 0; f < 4; f++) {
        const feather = new THREE.Mesh(
          new THREE.ConeGeometry(0.22 - f * 0.025, 2.15 - f * 0.22, 6),
          f % 2 === 0 ? wingMat : jadeMat,
        );
        feather.position.set(1.6 + side * (1.05 + f * 0.28), 2.85 + f * 0.14, -6.48);
        feather.rotation.z = side * (0.88 + f * 0.16);
        root.add(feather);
      }
    }
    registerArenaAnimator(root, (t) => { halo.rotation.z = Math.sin(t * 0.8) * 0.18; });
  } else {
    const inner = wallRing(root, 1.6, 2.95, 0x9fe4ff, 0.68, -6.42);
    const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), pbrGlowMat(0xe8fbff, 1.35, 0.9));
    crystalCore.position.set(1.6, 2.95, -6.42);
    root.add(crystalCore);
    registerArenaAnimator(root, (t) => {
      halo.rotation.z = t * 0.32;
      inner.rotation.y = t * 0.65;
      crystalCore.rotation.y = -t * 0.9;
    });
  }
}

function addForgeDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const darkIron = pbrMetalMat(0x282c32, 0.42, 0.78);
  const steel = pbrMetalMat(0x5a626c, 0.32, 0.84);

  for (const x of [-6.2, 6.2]) {
    // Royal Korean blast-furnace (대장간 용광로) with animated molten magma chamber
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.25, 0.92), darkIron);
    body.position.set(x, 1.15, -6.25);
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 2.65, 12), steel);
    flue.position.set(x, 3.45, -6.32);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.42, 12), darkIron);
    hood.position.set(x, 2.42, -6.25);
    root.add(body, flue, hood);

    const lavaMouthGeo = new THREE.PlaneGeometry(1.28, 0.88);
    const lavaMouth = makeAnimatedLavaSurface(root, lavaMouthGeo, 1);
    lavaMouth.position.set(x, 0.86, -5.77);
    root.add(lavaMouth);

    const forgeLight = new THREE.PointLight(0xff7426, 1.4, 9, 2);
    forgeLight.position.set(x, 1.1, -5.1);
    root.add(forgeLight);
  }
  ceremonialBanner(root, -3.5, 0x34383f, theme.accent, true);
  ceremonialBanner(root, 3.7, 0x34383f, theme.accent, true);
  addFlameBrazier(root, -3.5, -5.6, 0xff7b29, 0x30343a, 0.95);
  addFlameBrazier(root, 3.7, -5.6, 0xff7b29, 0x30343a, 0.95);
}

function addWindSanctumDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const jade = pbrMetalMat(theme.accent, 0.28, 0.45);
  const rotors: THREE.Group[] = [];

  for (const x of [-6.2, -3.4, 1.6, 4.2, 6.6]) {
    const y = 2.85 + (Math.abs(x) > 5 ? 0.25 : 0);
    wallRing(root, x, y, theme.accent, 0.68, -6.45);
    const rotor = new THREE.Group();
    rotor.position.set(x, y, -6.42);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.58, 5), jade);
      const ang = (b * Math.PI) / 2;
      blade.position.set(Math.cos(ang) * 0.28, Math.sin(ang) * 0.28, 0);
      blade.rotation.z = ang - Math.PI * 0.35;
      rotor.add(blade);
    }
    const hub = glowSphere(root, 0xe8fff4, [0, 0, 0.03], 0.085);
    rotor.add(hub);
    root.add(rotor);
    rotors.push(rotor);
  }

  registerArenaAnimator(root, (t) => {
    for (let i = 0; i < rotors.length; i++) {
      rotors[i].rotation.z = t * (1.55 + (i % 2) * 0.4) * (i % 2 === 0 ? 1 : -1);
    }
  });
}

function addSpiritSanctumDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  for (const x of [-6.6, -4.4, -2.2, 1.6, 3.8, 6.2]) {
    addKoreanSilkLantern(
      root,
      x,
      4.2 + (Math.abs(x) % 2) * 0.22,
      -6.35,
      0x5a3480,
      theme.accent,
      theme.accent,
      0.98,
    );
  }
  const outer = wallRing(root, 1.6, 2.75, theme.accent, 1.32, -6.5);
  const inner = wallRing(root, 1.6, 2.75, mixHex(theme.accent, 0xffffff, 0.48), 0.82, -6.46);
  registerArenaAnimator(root, (t) => {
    outer.rotation.z = t * 0.24;
    inner.rotation.z = -t * 0.38;
  });
  addFlameBrazier(root, -3.6, -5.75, theme.accent, 0x352846, 0.94);
  addFlameBrazier(root, 6.2, -5.55, theme.accent, 0x352846, 0.94);
}

function addChampionIdolStageDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  // Multi-tiered gold-and-obsidian concert stage risers
  box(root, [11.6, 0.32, 2.35], theme.trim, [1.0, 0.28, -5.85], 0, 0.45, 0.32);
  box(root, [9.6, 0.28, 1.82], mixHex(theme.trim, theme.accent, 0.24), [1.4, 0.56, -6.05], 0, 0.55, 0.28);
  const riserEdge = new THREE.Mesh(new THREE.BoxGeometry(11.7, 0.07, 2.42), pbrGlowMat(theme.accent, 1.35));
  riserEdge.position.set(1.0, 0.44, -5.85);
  root.add(riserEdge);

  // Pulsing 3D LED Equalizer pillars on the left & right stage wings (keeping center coliseum vista open!)
  const eqBars: THREE.Mesh[] = [];
  const barColors = [0x66ccff, 0xff66cc, 0xffd54a, 0xa678ff];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const bx = side * (3.65 + i * 0.68);
      const col = barColors[i % barColors.length];
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.8, 0.14), pbrGlowMat(col, 1.25, 0.92));
      bar.position.set(bx, 2.35, -6.58);
      root.add(bar);
      eqBars.push(bar);
    }
  }

  // Sweeping volumetric concert spotlight cones
  const beams: THREE.Mesh[] = [];
  for (const [x, color] of [[-6.0, 0x66ccff], [-2.8, 0xff66cc], [4.2, 0xffd54a], [6.6, 0x9d72ff]] as const) {
    const beamMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.82, 5.6, 20, 1, true), beamMat);
    beam.position.set(x, 2.85, -4.1);
    beam.rotation.z = x < 0 ? -0.24 : 0.24;
    beam.userData.noShadow = true;
    root.add(beam);
    beams.push(beam);
    glowSphere(root, color, [x, 5.15, -6.55], 0.18);
  }

  registerArenaAnimator(root, (t) => {
    for (let i = 0; i < eqBars.length; i++) {
      const s = 0.55 + 0.55 * Math.abs(Math.sin(t * 3.4 + i * 0.85));
      eqBars[i].scale.y = s;
      eqBars[i].position.y = 1.45 + 0.9 * s;
    }
    for (let i = 0; i < beams.length; i++) {
      const baseTilt = i < 2 ? -0.22 : 0.22;
      beams[i].rotation.z = baseTilt + Math.sin(t * 1.25 + i * 1.4) * 0.14;
    }
  });
}

function addFortressDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const armorSteel = pbrMetalMat(0x464d56, 0.38, 0.68);
  const bannerFabric = theme.accent === 0xe0364e ? 0x24151c : 0x67171b;
  for (const x of [-6.35, -3.55, 3.75, 6.45]) {
    const bastion = new THREE.Mesh(new THREE.BoxGeometry(1.18, 3.45, 0.68), armorSteel);
    bastion.position.set(x, 1.72, -6.48);
    root.add(bastion);
    ceremonialBanner(root, x, bannerFabric, theme.accent);
  }
}

function addWhiteTigerSanctumDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  for (const x of [-6.3, -3.7, 3.9, 6.4]) {
    ceremonialBanner(root, x, 0xedeaf2, 0x2b2435, true);
  }
  const seal = wallRing(root, 1.6, 2.85, theme.accent, 1.28, -6.48);
  const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xf7f5fa, roughness: 0.26, metalness: 0.1 });
  for (const side of [-1, 1]) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.25, 10), ivoryMat);
    fang.position.set(1.6 + side * 0.52, 2.42, -6.44);
    fang.rotation.z = Math.PI + side * 0.12;
    root.add(fang);
  }
  registerArenaAnimator(root, (t) => { seal.rotation.z = Math.sin(t * 0.9) * 0.16; });
  addFlameBrazier(root, -3.6, -5.65, theme.accent, 0x352e42, 0.94);
  addFlameBrazier(root, 6.2, -5.5, theme.accent, 0x352e42, 0.94);
}

function addRoyalThroneDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  for (const x of [-6.3, -3.8, 4.8, 6.9]) ceremonialBanner(root, x, 0x68171c, theme.accent);

  const gold = pbrMetalMat(theme.accent, 0.24, 0.88);
  const lacquer = pbrWoodMat(0x5e1519, 0.34, 0.12);

  // Royal throne platform (어좌) + 5-panel gilded Ilwolobongdo folding screen behind Champion Taewang
  box(root, [3.1, 0.36, 1.9], theme.trim, [1.9, 0.42, -5.95], 0, 0.45, 0.36);
  for (let p = -2; p <= 2; p++) {
    const panelX = 1.9 + p * 0.62;
    const panelZ = -6.52 + Math.abs(p) * 0.06;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.35, 0.08), p === 0 ? lacquer : pbrStoneMat(0x1f2b3d, 0.45));
    panel.position.set(panelX, 1.82, panelZ);
    panel.rotation.y = -p * 0.12;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.42, 0.05), gold);
    frame.position.set(panelX, 1.82, panelZ - 0.03);
    frame.rotation.y = -p * 0.12;
    root.add(frame, panel);
  }
  // Throne seat & dragon armrests
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 0.88), lacquer);
  seat.position.set(1.9, 0.92, -5.98);
  root.add(seat);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.92), gold);
    arm.position.set(1.9 + side * 0.80, 1.18, -5.98);
    root.add(arm);
  }

  // Levitating rotating golden imperial crown emblem
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), pbrGlowMat(theme.accent, 1.45));
  crown.position.set(1.9, 3.48, -6.35);
  const crownHalo = wallRing(root, 1.9, 3.48, theme.accent, 0.62, -6.38);
  root.add(crown);
  registerArenaAnimator(root, (t) => {
    crown.rotation.y = t * 1.1;
    crown.position.y = 3.48 + Math.sin(t * 2.0) * 0.08;
    crownHalo.rotation.z = -t * 0.5;
  });

  addFlameBrazier(root, -0.4, -5.75, 0xffc84a, 0x6a521c, 0.98);
  addFlameBrazier(root, 4.1, -5.75, 0xffc84a, 0x6a521c, 0.98);
}

function addResearchLabDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  const DARK = 0x172438, FRAME = 0x66758a, BENCH = 0x96a3b5;
  const SCREEN = 0x55ddcc, RED = 0xdd4050, BLUE = 0x66ccff;

  for (const [cx, pinColor] of [[-4.35, RED], [4.35, 0x30343a]] as const) {
    box(root, [3.75, 2.28, 0.12], FRAME, [cx, 3.18, -6.98], 0, 0.45, 0.35);
    box(root, [3.48, 2.02, 0.08], DARK, [cx, 3.18, -6.9], 0, 0.15, 0.4);
    const route = [
      new THREE.Vector3(cx - 1.25, 2.62, -6.83),
      new THREE.Vector3(cx - 0.64, 3.38, -6.82),
      new THREE.Vector3(cx + 0.12, 3.0, -6.82),
      new THREE.Vector3(cx + 0.68, 3.66, -6.82),
      new THREE.Vector3(cx + 1.28, 3.16, -6.82),
    ];
    for (let i = 1; i < route.length; i++) segment(root, route[i - 1], route[i], mixHex(pinColor, 0xffffff, 0.3), 0.025);
    const pins: Array<[number, number]> = [
      [-1.18, 0.54], [-0.78, -0.34], [-0.2, 0.17], [0.32, -0.48], [0.76, 0.45], [1.2, -0.08],
    ];
    for (const [dx, dy] of pins) glowSphere(root, pinColor, [cx + dx, 3.18 + dy, -6.76], 0.055);
  }

  box(root, [1.62, 1.62, 0.18], FRAME, [0, 3.16, -6.92], 0, 0.5, 0.32);
  const screenMat = pbrGlowMat(SCREEN, 0.95, 0.94);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.34, 0.08), screenMat);
  screen.position.set(0, 3.16, -6.76);
  root.add(screen);
  for (let i = 0; i < 4; i++) {
    box(root, [0.78 - i * 0.1, 0.035, 0.035], i % 2 ? 0xe7ffff : 0x1b7380,
      [-0.18 + i * 0.06, 3.56 - i * 0.25, -6.69], i % 2 ? -0.15 : 0.12);
  }
  registerArenaAnimator(root, (t) => {
    screenMat.emissiveIntensity = 0.85 + Math.sin(t * 2.8) * 0.15;
  });

  for (const side of [-1, 1]) {
    const x = side * 5.55;
    box(root, [3.4, 0.18, 1.08], mixHex(BENCH, 0xffffff, 0.18), [x, 1.0, -5.95], 0, 0.55, 0.28);
    for (const leg of [-1.35, 1.35]) box(root, [0.16, 1.0, 0.16], FRAME, [x + leg, 0.5, -5.95], 0, 0.6, 0.3);
    box(root, [3.28, 0.62, 0.18], BENCH, [x, 0.67, -6.37], 0, 0.45, 0.35);

    const fluids = side < 0 ? [BLUE, 0xffdf78, 0xa1efa8] : [0xf0a6d8, SCREEN, 0xff9c70];
    for (let i = 0; i < 3; i++) {
      const bx = x - 0.7 + i * 0.7;
      const flask = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), pbrGlowMat(fluids[i], 0.9, 0.85));
      flask.scale.y = 1.25;
      flask.position.set(bx, 1.25, -5.78);
      root.add(flask);
      cylinder(root, 0.065, 0.075, 0.3, 0xdcecf3, [bx, 1.52, -5.78], 12, 0.15, 0.18);
    }
  }

  box(root, [1.25, 3.3, 0.52], 0x7b6146, [-7.55, 1.7, -6.45], 0, 0.08, 0.55);
  for (const y of [0.55, 1.25, 1.95, 2.65, 3.3]) box(root, [1.18, 0.09, 0.62], 0x4e3b2b, [-7.55, y, -6.38], 0, 0.08, 0.55);
  const bookColors = [0xc84b4b, 0x4f78c8, 0x55a66a, 0xd2a541, 0x9966b6];
  for (let i = 0; i < 10; i++) {
    box(root, [0.15, 0.43, 0.14], bookColors[i % bookColors.length],
      [-7.98 + (i % 5) * 0.22, 0.82 + Math.floor(i / 5) * 0.71, -6.05], (i % 3 - 1) * 0.04, 0.05, 0.65);
  }

  box(root, [1.28, 2.0, 0.72], 0xeaf0f7, [7.35, 1.04, -6.15], 0, 0.25, 0.32);
  box(root, [0.82, 0.66, 0.08], 0x26384d, [7.35, 1.44, -5.75], 0, 0.2, 0.25);
  box(root, [0.52, 0.12, 0.05], RED, [7.35, 1.44, -5.68]);
  box(root, [0.12, 0.52, 0.05], RED, [7.35, 1.44, -5.67]);
  for (const x of [7.05, 7.35, 7.65]) glowSphere(root, x === 7.35 ? SCREEN : BLUE, [x, 0.5, -5.74], 0.07);

  for (const x of [-5.4, -1.8, 1.8, 5.4]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 0.25), pbrGlowMat(0xf5fbff, 1.1));
    strip.position.set(x, 5.03, -5.95);
    root.add(strip);
    const light = new THREE.PointLight(0xdff7ff, 0.42, 8, 2);
    light.position.set(x, 4.75, -4.9);
    root.add(light);
  }
  const labAccent = new THREE.PointLight(theme.accent, 0.58, 9, 2);
  labAccent.position.set(0, 3.7, -5.3);
  root.add(labAccent);
}

function addMotifDecor(root: THREE.Group, theme: BattleArenaTheme): void {
  if (theme.family === 'lab' && theme.motif === 'tide') {
    addFerryCabinDecor(root, theme);
    return;
  }
  switch (theme.motif) {
    case 'shadow':
      addShadowSanctumDecor(root, theme);
      break;
    case 'dojo':
      addDojoDecor(root, theme);
      break;
    case 'lantern':
      addLanternStageDecor(root, theme);
      break;
    case 'tide':
      addTidePoolDecor(root, theme);
      break;
    case 'forest':
      addForestSanctuaryDecor(root, theme);
      break;
    case 'storm':
      addStormTeslaDecor(root, theme);
      break;
    case 'quarry':
    case 'stone':
      addQuarryAndStoneDecor(root, theme);
      break;
    case 'frost':
      addFrostAndCraneDecor(root, theme, false);
      break;
    case 'crane':
      addFrostAndCraneDecor(root, theme, true);
      break;
    case 'forge':
      addForgeDecor(root, theme);
      break;
    case 'wind':
      addWindSanctumDecor(root, theme);
      break;
    case 'spirit':
      addSpiritSanctumDecor(root, theme);
      break;
    case 'idol':
      addChampionIdolStageDecor(root, theme);
      break;
    case 'fortress':
      addFortressDecor(root, theme);
      break;
    case 'tiger':
      addWhiteTigerSanctumDecor(root, theme);
      break;
    case 'throne':
      addRoyalThroneDecor(root, theme);
      break;
    case 'research':
      addResearchLabDecor(root, theme);
      break;
  }
}

/** Build a high-detail PBR 3D battle arena around the authoritative combatant anchors. */
export function buildThemedBattleArena(root: THREE.Group, theme: BattleArenaTheme): void {
  addRoomShell(root, theme);
  addMotifDecor(root, theme);
}
