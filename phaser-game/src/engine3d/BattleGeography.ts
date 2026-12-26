import { horizon } from './Atmosphere';
import { addOutdoorBackdrop3D } from './BattleBackdrop3D';
import {
  addFlameBrazier,
  addKoreanStoneLantern,
  addPbrCrystalCluster,
  addStratifiedBoulder,
  addSunbeamShafts,
  makeAnimatedLavaSurface,
  makeAnimatedWaterSurface,
  makeOutdoorGroundPBR,
  mixHex,
  pbrGlowMat,
  pbrMetalMat,
  pbrStoneMat,
  pbrWoodMat,
  registerArenaAnimator,
} from './BattleSurfacePBR';
import Phaser from 'phaser';
import * as THREE from 'three';
import { makeTurf } from './Turf';
import { makeGrassTufts, makePines, makeRocks, makeTrees } from './Props';
import type { EnvProfile } from './ThreeStage';

type Geography =
  | 'meadow' | 'woodland' | 'forest' | 'gorge' | 'mountain' | 'coast' | 'autumnCoast'
  | 'wetland' | 'ocean' | 'ferry' | 'coldPlateau' | 'snow' | 'snowForest'
  | 'volcano' | 'cave' | 'iceCave' | 'ruins' | 'haunted';

export interface OutdoorBattleTheme {
  geography: Geography;
  environment: EnvProfile;
  center: number;
  middle: number;
  edge: number;
  spot: number;
  rim: number;
  tree: number;
  rock: number;
  accent: number;
}

const THEMES: Record<Geography, OutdoorBattleTheme> = {
  meadow: {
    geography: 'meadow', environment: 'battle',
    center: 0x7cb95c, middle: 0x5c9e4a, edge: 0x43823b, spot: 0xbaa06c,
    rim: 0x7c7468, tree: 0x3e963c, rock: 0x8d8578, accent: 0xdcecad,
  },
  woodland: {
    geography: 'woodland', environment: 'battle',
    center: 0x68a24e, middle: 0x467e3d, edge: 0x2c6132, spot: 0xb69d70,
    rim: 0x635c4c, tree: 0x286838, rock: 0x777267, accent: 0x9edb76,
  },
  forest: {
    geography: 'forest', environment: 'battle',
    center: 0x4d8642, middle: 0x326832, edge: 0x184423, spot: 0x86714f,
    rim: 0x4f4c42, tree: 0x1f602d, rock: 0x5e6458, accent: 0x66e6c0,
  },
  gorge: {
    geography: 'gorge', environment: 'battle',
    center: 0x82a05a, middle: 0x6f8f4c, edge: 0x527040, spot: 0xb9a178,
    rim: 0x615a50, tree: 0x486d3d, rock: 0x756e64, accent: 0x57aee0,
  },
  mountain: {
    geography: 'mountain', environment: 'battle',
    center: 0x8ea258, middle: 0x74904a, edge: 0x55743c, spot: 0xb9a67f,
    rim: 0x686258, tree: 0x345e3b, rock: 0x7c7569, accent: 0xd8cfb0,
  },
  coast: {
    geography: 'coast', environment: 'battle',
    center: 0xe4d5a4, middle: 0xc3b889, edge: 0x889068, spot: 0xd9c58e,
    rim: 0x7b7264, tree: 0x3f7745, rock: 0x847c6e, accent: 0x4cb9e8,
  },
  autumnCoast: {
    geography: 'autumnCoast', environment: 'battle',
    center: 0xad9260, middle: 0x857852, edge: 0x5e6346, spot: 0xc5ad7a,
    rim: 0x6d6052, tree: 0xb84624, rock: 0x82786a, accent: 0xffb266,
  },
  wetland: {
    geography: 'wetland', environment: 'battle',
    center: 0x75a55b, middle: 0x57834e, edge: 0x38634a, spot: 0xa99b6a,
    rim: 0x54624e, tree: 0x3e7442, rock: 0x707467, accent: 0x55b5d8,
  },
  ocean: {
    geography: 'ocean', environment: 'battle',
    center: 0x5bc2ea, middle: 0x2d8ec9, edge: 0x185f9a, spot: 0x78c8e6,
    rim: 0x1d5584, tree: 0x3f7745, rock: 0x708294, accent: 0xd8f6ff,
  },
  ferry: {
    geography: 'ferry', environment: 'battle',
    center: 0xc59a63, middle: 0xa97c49, edge: 0x7b5533, spot: 0xcda873,
    rim: 0x5d432c, tree: 0x3f7745, rock: 0x707985, accent: 0xbfeaff,
  },
  coldPlateau: {
    geography: 'coldPlateau', environment: 'snow',
    center: 0x91a975, middle: 0x72885f, edge: 0x536954, spot: 0xc5c6aa,
    rim: 0x646c65, tree: 0x365b45, rock: 0x7a7972, accent: 0xe8f3f8,
  },
  snow: {
    geography: 'snow', environment: 'snow',
    center: 0xf2f7fb, middle: 0xdce7ef, edge: 0xb8cad6, spot: 0xcbd8df,
    rim: 0x7b8994, tree: 0x29533d, rock: 0x7f8b94, accent: 0x9edcff,
  },
  snowForest: {
    geography: 'snowForest', environment: 'snow',
    center: 0xe8f0f4, middle: 0xccdade, edge: 0x9fb6ad, spot: 0xc6d5d8,
    rim: 0x6e7b77, tree: 0x274936, rock: 0x77838a, accent: 0xa9ddff,
  },
  volcano: {
    geography: 'volcano', environment: 'cave',
    center: 0x5c4c46, middle: 0x3d3136, edge: 0x241d22, spot: 0x755f56,
    rim: 0x281f22, tree: 0x5d553c, rock: 0x453a3e, accent: 0xff5a24,
  },
  cave: {
    geography: 'cave', environment: 'cave',
    center: 0x60544b, middle: 0x433c36, edge: 0x29252b, spot: 0x78695c,
    rim: 0x2a262c, tree: 0x3a513c, rock: 0x5c534e, accent: 0xb29ad0,
  },
  iceCave: {
    geography: 'iceCave', environment: 'cave',
    center: 0xc4e8f4, middle: 0x86bcd2, edge: 0x47708a, spot: 0xd7edf4,
    rim: 0x3a566e, tree: 0x315c62, rock: 0x6e8f9e, accent: 0xbff4ff,
  },
  ruins: {
    geography: 'ruins', environment: 'battle',
    center: 0x808266, middle: 0x686c56, edge: 0x4b4f41, spot: 0x9a947c,
    rim: 0x5b564d, tree: 0x315b32, rock: 0x736d63, accent: 0xe2cfa4,
  },
  haunted: {
    geography: 'haunted', environment: 'cave',
    center: 0x554b5e, middle: 0x3d3646, edge: 0x26222e, spot: 0x6a5970,
    rim: 0x2a2533, tree: 0x314538, rock: 0x5c5364, accent: 0xc494ef,
  },
};

const SCENE_GEOGRAPHY: Record<string, Geography> = {
  RouteScene: 'meadow',
  Route2Scene: 'woodland',
  Route3Scene: 'gorge',
  Route4Scene: 'coast',
  Route5Scene: 'forest',
  Route6Scene: 'coast',
  ScholarsRoadScene: 'mountain',
  RyesongValleyScene: 'wetland',
  AhobiryongPassScene: 'mountain',
  ChilboHighlandsScene: 'autumnCoast',
  KaemaPlateauScene: 'coldPlateau',

  BaekduPassScene: 'snow',
  SeoraePassScene: 'snowForest',
  SacredPeakScene: 'snow',
  NorthernReachesScene: 'snowForest',
  SamjiyonAjitRoadScene: 'snowForest',

  SunriseCliff1Scene: 'coast',
  SunriseCliff2Scene: 'coast',
  SunriseCliff3Scene: 'coast',
  SijungCoastScene: 'coast',
  WonsanBeachScene: 'coast',
  NampoBeachScene: 'coast',
  OceanScene: 'ocean',
  FerryScene: 'ferry',
  FerryDepartScene: 'ferry',
  JejuPortScene: 'coast',
  JejuVentsPortScene: 'volcano',

  ForestShrineScene: 'forest',
  JejuVentScene: 'volcano',
  DolmoeMineScene: 'cave',
  HamhungMineScene: 'volcano',
  SinuijuIceCaveScene: 'iceCave',
  DolmoeRuinsScene: 'ruins',
  FogboundManorScene: 'haunted',
  NosdanHideoutScene: 'cave',

  RangrimFoothillsScene: 'mountain',
  RangrimCavernScene: 'cave',
  RangrimAltarScene: 'haunted',
  RangrimSnowfieldScene: 'snow',
  RangrimSummitScene: 'snow',

  WorldMapScene: 'meadow',
  PineNeedleTownScene: 'woodland',
  CapitolCityScene: 'meadow',
  BaekduCityScene: 'snow',
  HaeanCityScene: 'coast',
  ForestCityScene: 'forest',
  DolmoeCityScene: 'mountain',
  SeoraeTownScene: 'snow',
  SunriseCityScene: 'coast',
  JejuCityScene: 'coast',
  LeaguePlazaScene: 'mountain',
  PyeongseongCheckpointScene: 'mountain',
  KaesongCityScene: 'meadow',
  GeumgangCityScene: 'mountain',
  PyeongyangCityScene: 'meadow',
  NorthernPlazaScene: 'snow',
  NampoCityScene: 'coast',
  WonsanCityScene: 'coast',
  HamhungCityScene: 'mountain',
  ChongjinCityScene: 'autumnCoast',
  SinuijuCityScene: 'snow',
  SamjiyonCityScene: 'snowForest',
};

export function resolveOutdoorBattleTheme(scene: Phaser.Scene): OutdoorBattleTheme | undefined {
  if (scene.scene.key === 'RivalBattleScene') return THEMES.meadow;
  let returnScene = '';
  if (scene.scene.key === 'WildBattleScene') {
    returnScene = String(scene.registry.get('wildReturnScene') ?? '');
  } else if (scene.scene.key === 'TrainerBattleScene') {
    returnScene = String(scene.registry.get('trainerReturnScene') ?? '');
  } else {
    return undefined;
  }
  if (returnScene === 'OceanScene' || Boolean(scene.registry.get('playerSurfing'))) {
    return THEMES.ocean;
  }
  const geography = SCENE_GEOGRAPHY[returnScene];
  return geography ? THEMES[geography] : undefined;
}

function addPbrBox(
  root: THREE.Object3D,
  size: [number, number, number],
  mat: THREE.Material,
  pos: [number, number, number],
  rotY = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.position.set(...pos);
  mesh.rotation.y = rotY;
  root.add(mesh);
  return mesh;
}

/** Layered 3D terrace skirt & carved curbing stones so outdoor battlefields
 *  sit naturally inside a wider landscape instead of floating like a coin. */
function addTerracePerimeter(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const geo = theme.geography;
  if (geo === 'ocean') return;

  const rimMat = geo === 'ferry' ? pbrWoodMat(theme.rim, 0.5) : pbrStoneMat(theme.rim, 0.8);
  const rimCylinder = new THREE.Mesh(new THREE.CylinderGeometry(11.08, 11.75, 0.52, 64, 1, true), rimMat);
  rimCylinder.position.y = -0.27;
  root.add(rimCylinder);

  if (!['coast', 'autumnCoast', 'wetland', 'ferry', 'volcano'].includes(geo)) {
    const skirtMat = pbrStoneMat(mixHex(theme.edge, theme.rim, 0.45), 0.88);
    const skirt = new THREE.Mesh(new THREE.RingGeometry(10.95, 19.5, 64), skirtMat);
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = -0.16;
    root.add(skirt);
  }

  if (geo !== 'ferry') {
    const curbMat = pbrStoneMat(mixHex(theme.rock, 0xffffff, 0.10), 0.74);
    for (let i = 0; i < 22; i++) {
      const a = -Math.PI * 0.96 + (i / 21) * Math.PI * 0.92;
      const r = 10.92;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.34), curbMat);
      curb.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
      curb.rotation.y = -a + Math.PI * 0.5;
      root.add(curb);
    }
  }
}

/**
 * Pokémon Legends: Arceus (Hisui Survey Corps) wooden expedition waypost flags &
 * warm paper lanterns flanking outdoor wilderness battle clearings.
 * Kept strictly outside the foreground camera wedge and central rear horizon window.
 */
function addHisuiSurveyWayposts(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const geo = theme.geography;
  if (['ocean', 'ferry', 'volcano', 'cave', 'iceCave', 'haunted'].includes(geo)) return;

  const cedarMat = pbrWoodMat(0x68452a, 0.72);
  const stoneMat = pbrStoneMat(theme.rock, 0.78);
  const bannerMat = pbrWoodMat(0x273f6b, 0.84);
  const goldTrimMat = pbrMetalMat(0xe2b64c, 0.36, 0.65);
  const paperGlow = pbrGlowMat(0xffe19c, 1.35, 0.94);

  const banners: THREE.Mesh[] = [];
  for (const [wx, wz, yaw] of [
    [-9.1, -5.2, 0.48],
    [9.4, -4.6, -0.52],
  ] as const) {
    const waypost = new THREE.Group();
    waypost.position.set(wx, 0, wz);
    waypost.rotation.y = yaw;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.20, 8), stoneMat);
    plinth.position.y = 0.10;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.55, 8), cedarMat);
    mast.position.y = 1.34;
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.07), cedarMat);
    crossArm.position.set(0.26, 2.48, 0);

    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.28, 0.035), bannerMat);
    cloth.position.set(0.28, 1.78, 0);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldTrimMat);
    crest.scale.set(1, 1, 0.32);
    crest.position.set(0.28, 1.94, 0.025);

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 10), paperGlow);
    lantern.position.set(-0.18, 2.18, 0);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.10, 10), cedarMat);
    lanternCap.position.set(-0.18, 2.34, 0);

    waypost.add(plinth, mast, crossArm, cloth, crest, lantern, lanternCap);
    root.add(waypost);
    banners.push(cloth);
  }

  registerArenaAnimator(root, (t) => {
    for (let i = 0; i < banners.length; i++) {
      banners[i].rotation.z = Math.sin(t * 2.1 + i * 1.7) * 0.055;
      banners[i].rotation.y = Math.cos(t * 1.7 + i * 1.3) * 0.08;
    }
  });
}

function addAnimatedWaterSurround(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const isOcean = theme.geography === 'ocean';
  const isWetland = theme.geography === 'wetland';
  const isAutumn = theme.geography === 'autumnCoast';
  const waterGeo = new THREE.CircleGeometry(24, 72);
  waterGeo.rotateX(-Math.PI / 2);

  const water = makeAnimatedWaterSurface(root, waterGeo, {
    deepColor: isOcean ? 0x105b96 : isWetland ? 0x26656c : isAutumn ? 0x246b8e : 0x1b76ad,
    shallowColor: isOcean ? 0x3eb6e6 : isWetland ? 0x56a89c : isAutumn ? 0x5cb6c8 : 0x52cce8,
    foamColor: isAutumn ? 0xfff1dc : 0xeefbff,
    innerShoreRadius: isOcean ? 0 : 11.06,
    opacity: 0.94,
  });
  water.position.y = isOcean ? -0.02 : -0.11;
  root.add(water);
}

/** Korean traditional low stone-and-tile wall segments (돌담 / 기와담장) on flanks. */
function addKoreanTiledLowWalls(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const stone = pbrStoneMat(theme.rock, 0.78);
  const tile = pbrStoneMat(0x363b42, 0.58);
  for (const side of [-1, 1]) {
    const x = side * 7.8;
    const z = -6.7;
    const yaw = side * -0.42;
    addPbrBox(root, [2.6, 0.72, 0.36], stone, [x, 0.36, z], yaw);
    addPbrBox(root, [2.8, 0.14, 0.50], tile, [x, 0.78, z], yaw);
  }
}

/** Meadow & Woodland: Korean granite boundary pillars (석주), stone lanterns & sunbeams. */
function addMeadowAndWoodlandSetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  addKoreanStoneLantern(root, -6.9, -6.4, 0xffe4a0, 0.92, theme.rock);
  addKoreanStoneLantern(root, 7.2, -6.1, 0xffe4a0, 0.92, theme.rock);
  if (theme.geography === 'woodland') {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.4, 10), pbrWoodMat(0x563c26, 0.72));
    log.rotation.set(0.08, 0.4, Math.PI / 2);
    log.position.set(-7.6, 0.22, -3.8);
    root.add(log);
    addSunbeamShafts(root, [[-4.8, 3.2, -7.2], [1.8, 3.4, -8.2], [6.4, 3.2, -6.8]], 0xfff3c4, 0.065, -0.22);
  }
}

/** Sacred Forest: Korean shrine lanterns, carved wooden 장승 totems & emerald canopy beams. */
function addSacredForestSetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  addKoreanStoneLantern(root, -6.4, -6.6, 0x9effc8, 1.0, theme.rock);
  addKoreanStoneLantern(root, 6.7, -6.3, 0x9effc8, 1.0, theme.rock);
  const wood = pbrWoodMat(0x5c3c24, 0.65);
  const capMat = pbrWoodMat(0x3a2415, 0.7);
  const eyeGlow = pbrGlowMat(theme.accent, 1.2);
  for (const side of [-1, 1]) {
    const x = side * 8.2;
    const z = -4.9;
    const totem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.15, 8), wood);
    totem.position.set(x, 1.07, z);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 8), capMat);
    hat.position.set(x, 2.28, z);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), eyeGlow);
    gem.position.set(x - side * 0.18, 1.65, z + 0.16);
    root.add(totem, hat, gem);
  }
  addSunbeamShafts(root, [[-5.2, 3.3, -7.4], [0.8, 3.5, -8.4], [5.8, 3.3, -7.0]], 0xb8ffd8, 0.075, -0.20);
}

/** Mountain & Gorge: Stratified granite crags, Korean tiled stone walls, and animated gorge river. */
function addMountainAndGorgeSetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  for (const [x, z, s] of [[-8.8, -6.4, 1.55], [-6.5, -8.1, 1.25], [6.8, -7.9, 1.35], [8.9, -6.0, 1.65]] as const) {
    addStratifiedBoulder(root, x, z, theme.rock, s, false);
  }
  if (theme.geography === 'mountain') {
    addKoreanTiledLowWalls(root, theme);
  } else if (theme.geography === 'gorge') {
    const streamGeo = new THREE.RingGeometry(11.1, 16.5, 48, 2, Math.PI * 1.05, Math.PI * 0.9);
    streamGeo.rotateX(-Math.PI / 2);
    const stream = makeAnimatedWaterSurface(root, streamGeo, {
      deepColor: 0x1d6c8e,
      shallowColor: 0x62d0e8,
      foamColor: 0xf0fcff,
      innerShoreRadius: 11.15,
      opacity: 0.9,
    });
    stream.position.y = -0.10;
    root.add(stream);
  }
}

/** Wetland: Swaying 3D cattail reeds (갈대) & floating lotus lily pads on animated marsh water. */
function addWetlandSetPieces(root: THREE.Group): void {
  const stalkMat = pbrWoodMat(0x5c7c3e, 0.68);
  const headMat = pbrWoodMat(0x5a3820, 0.8);
  const padMat = pbrWoodMat(0x3f8848, 0.55);
  const lotusMat = pbrGlowMat(0xffb6d5, 0.65);

  const reeds: THREE.Group[] = [];
  for (const [bx, bz] of [[-8.6, -5.8], [-6.8, -7.8], [6.5, -8.0], [8.8, -5.4], [9.4, -2.2]] as const) {
    const cluster = new THREE.Group();
    cluster.position.set(bx, -0.05, bz);
    for (let k = 0; k < 5; k++) {
      const ox = (k - 2) * 0.18;
      const oz = ((k * 3) % 3 - 1) * 0.16;
      const h = 1.25 + (k % 3) * 0.25;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, h, 6), stalkMat);
      stalk.position.set(ox, h * 0.5, oz);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 7), headMat);
      head.position.set(ox, h - 0.16, oz);
      cluster.add(stalk, head);
    }
    root.add(cluster);
    reeds.push(cluster);
  }
  registerArenaAnimator(root, (t) => {
    for (let i = 0; i < reeds.length; i++) {
      reeds[i].rotation.z = Math.sin(t * 1.6 + i * 1.1) * 0.06;
    }
  });

  for (const [lx, lz] of [[-12.2, -3.5], [-10.5, -6.8], [10.8, -6.4], [12.4, -2.8]] as const) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.03, 14), padMat);
    pad.position.set(lx, -0.08, lz);
    const flower = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.20, 7), lotusMat);
    flower.position.set(lx, 0.02, lz);
    root.add(pad, flower);
  }
}

/** Coast, AutumnCoast & Ocean: Sculpted coastal sea-stacks rising from the animated surf. */
function addCoastalSeaStacks(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const spots: ReadonlyArray<readonly [number, number, number]> = theme.geography === 'ocean'
    ? [[-10.4, -7.2, 1.8], [10.8, -6.8, 2.0], [12.5, -2.0, 1.4]]
    : [[-11.8, -6.8, 1.9], [-8.4, -8.8, 1.3], [9.2, -8.5, 1.5], [12.4, -5.6, 2.1]];
  for (const [x, z, s] of spots) {
    addStratifiedBoulder(root, x, z, theme.rock, s, false);
  }
}

/** Passenger Ferry Upper Deck: PBR teak rails, white steel gunwales, lifebuoys, bollards & brass deck lamps. */
function addFerryDeckArchitecture(root: THREE.Group): void {
  const teak = pbrWoodMat(0x6d4728, 0.48);
  const whiteSteel = pbrMetalMat(0xf0f5fa, 0.34, 0.35);
  const chrome = pbrMetalMat(0xc4d0dc, 0.24, 0.82);
  const darkIron = pbrMetalMat(0x303842, 0.44, 0.72);
  const brass = pbrMetalMat(0xd9a84e, 0.28, 0.85);

  for (const x of [-8.7, 8.7]) {
    addPbrBox(root, [0.26, 0.44, 12.4], teak, [x, 0.22, -0.3]);
    addPbrBox(root, [0.14, 0.10, 12.2], teak, [x, 1.12, -0.3]);
    addPbrBox(root, [0.08, 0.08, 12.2], chrome, [x, 0.76, -0.3]);
    for (let z = -5.8; z <= 5.8; z += 1.45) {
      addPbrBox(root, [0.16, 1.12, 0.16], whiteSteel, [x, 0.56, z]);
    }
  }
  addPbrBox(root, [17.6, 0.44, 0.26], teak, [0, 0.22, -6.3]);
  addPbrBox(root, [17.5, 0.12, 0.16], teak, [0, 1.12, -6.3]);
  addPbrBox(root, [17.4, 0.08, 0.08], chrome, [0, 0.76, -6.3]);
  for (let x = -8.4; x <= 8.4; x += 1.4) {
    addPbrBox(root, [0.16, 1.12, 0.16], whiteSteel, [x, 0.56, -6.3]);
  }

  const redMat = new THREE.MeshStandardMaterial({ color: 0xe24434, roughness: 0.42 });
  const whiteBandMat = new THREE.MeshStandardMaterial({ color: 0xfafcff, roughness: 0.38 });
  for (const lx of [-4.6, 4.6]) {
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.115, 12, 28), redMat);
    buoy.position.set(lx, 0.78, -6.12);
    root.add(buoy);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.25, 0.25), whiteBandMat);
      band.position.set(lx + Math.cos(a) * 0.38, 0.78 + Math.sin(a) * 0.38, -6.12);
      band.rotation.z = a;
      root.add(band);
    }
  }
  for (const sx of [-7.4, 7.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.25, 10), brass);
    post.position.set(sx, 1.12, -6.15);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), pbrGlowMat(0xffe5a4, 1.45, 0.92));
    globe.position.set(sx, 2.32, -6.15);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 12), brass);
    cap.position.set(sx, 2.52, -6.15);
    root.add(post, globe, cap);

    for (const dx of [-0.22, 0.22]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.38, 10), darkIron);
      bollard.position.set(sx + dx, 0.19, -5.55);
      root.add(bollard);
    }
  }
}

/** Alpine Snow / SnowForest / ColdPlateau: Snow-capped boulders, stone cairns (돌무지), snow trail lanterns & ice crystals. */
function addAlpineSnowSetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  for (const [x, z, s] of [[-8.9, -6.4, 1.5], [-6.6, -8.2, 1.2], [7.0, -8.0, 1.3], [9.1, -5.8, 1.6]] as const) {
    addStratifiedBoulder(root, x, z, theme.rock, s, true);
  }
  if (theme.geography === 'coldPlateau') {
    const stone = pbrStoneMat(theme.rock, 0.78);
    for (const cx of [-6.2, 6.4]) {
      for (let tier = 0; tier < 5; tier++) {
        const r = 0.46 - tier * 0.075;
        const s = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), stone);
        s.scale.y = 0.62;
        s.position.set(cx, 0.18 + tier * 0.24, -6.8);
        root.add(s);
      }
    }
  } else {
    addKoreanStoneLantern(root, -6.6, -6.5, 0xffd896, 0.94, 0x9aa8b4);
    addKoreanStoneLantern(root, 6.9, -6.2, 0xffd896, 0.94, 0x9aa8b4);
    addPbrCrystalCluster(root, -7.8, -5.4, theme.accent, 0.65);
    addPbrCrystalCluster(root, 7.9, -4.9, theme.accent, 0.72);
  }
}

/** Volcano: Animated GLSL magma moat, obsidian spires, smoking fumarole vents & fiery uplight. */
function addVolcanoSetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const lavaRing = new THREE.RingGeometry(11.08, 18.5, 64);
  lavaRing.rotateX(-Math.PI / 2);
  const lava = makeAnimatedLavaSurface(root, lavaRing, 0.96);
  lava.position.y = -0.14;
  root.add(lava);

  const obsidian = pbrStoneMat(0x282024, 0.36, 0.22);
  for (const [x, z] of [[-6.8, -5.4], [-7.4, 3.6], [5.8, -6.2], [7.6, 3.4]] as const) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.68, 0.82, 8), obsidian);
    vent.position.set(x, 0.38, z);
    root.add(vent);
    const poolGeo = new THREE.CircleGeometry(0.31, 16);
    poolGeo.rotateX(-Math.PI / 2);
    const pool = makeAnimatedLavaSurface(root, poolGeo, 1);
    pool.position.set(x, 0.80, z);
    root.add(pool);
  }
  const light = new THREE.PointLight(theme.accent, 1.85, 16, 2);
  light.position.set(1.6, 2.4, -4.6);
  root.add(light);
}

/** Cave & IceCave: Columnar basalt/ice arch pillars, mine timber frames, crystal geodes & skylight rays. */
function addSubterraneanSetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const isIce = theme.geography === 'iceCave';
  for (let i = 0; i < 9; i++) {
    const x = -8 + i * 2;
    const isFlank = Math.abs(x) >= 6;
    const mat = isIce
      ? new THREE.MeshStandardMaterial({ color: 0x86c8e4, roughness: 0.18, metalness: 0.14 })
      : pbrStoneMat(i % 2 ? theme.rim : theme.rock, 0.82);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(isFlank ? 1.5 : 0.82, 1), mat);
    rock.scale.set(1.05, isFlank ? 1.65 : 0.68, 0.76);
    rock.position.set(x, isFlank ? 1.6 : 0.42, -9.2 - (i % 2) * 0.28);
    rock.rotation.set(i * 0.11, i * 0.37, i % 2 ? 0.08 : -0.06);
    root.add(rock);
  }
  for (const [x, scale] of [[-6.8, 1.15], [-3.4, 0.68], [3.6, 0.76], [6.8, 1.2]] as const) {
    const stalMat = isIce
      ? new THREE.MeshStandardMaterial({ color: 0xb4ecff, roughness: 0.14, transparent: true, opacity: 0.88 })
      : pbrStoneMat(theme.rim, 0.78);
    const stalactite = new THREE.Mesh(new THREE.ConeGeometry(0.38 * scale, 2.0 * scale, 7), stalMat);
    stalactite.rotation.z = Math.PI;
    stalactite.position.set(x, 4.5, -8.45);
    root.add(stalactite);
    addPbrCrystalCluster(root, x + (x < 0 ? 0.6 : -0.6), -7.6, theme.accent, (isIce ? 0.88 : 0.62) * scale);
  }
  if (isIce) {
    for (const [x, z, s] of [[-7.5, -5.6, 1.25], [-7.4, 3.6, 0.85], [6.0, -6.4, 1.1], [7.6, 4.4, 1.2]] as const) {
      addPbrCrystalCluster(root, x, z, theme.accent, s);
    }
  } else if (theme.geography === 'cave') {
    addSunbeamShafts(root, [[-3.8, 3.6, -8.2], [2.6, 3.8, -8.6]], 0xc8e6ff, 0.06, -0.18);
  }
  const glow = new THREE.PointLight(theme.accent, 2.1, 18, 2);
  glow.position.set(0.5, 3.4, -6.2);
  root.add(glow);
}

/** Ruins: Ancient Korean dolmens (고인돌), broken fluted stone temple pillars & bronze fire braziers. */
function addAncientRuinsSetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const granite = pbrStoneMat(theme.rock, 0.76);
  const capStone = pbrStoneMat(mixHex(theme.rock, theme.accent, 0.35), 0.72);
  for (const x of [-7.4, 7.4]) {
    addPbrBox(root, [0.52, 1.62, 0.64], granite, [x - 0.52, 0.81, -6.6]);
    addPbrBox(root, [0.52, 1.62, 0.64], granite, [x + 0.52, 0.81, -6.6]);
    const slab = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 1), capStone);
    slab.scale.set(1.35, 0.32, 0.88);
    slab.position.set(x, 1.76, -6.6);
    slab.rotation.z = x < 0 ? -0.05 : 0.05;
    root.add(slab);
  }
  for (const [cx, h] of [[-5.1, 2.15], [5.3, 1.75]] as const) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 12), granite);
    base.position.set(cx, 0.12, -7.1);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, h, 12), capStone);
    col.position.set(cx, 0.24 + h * 0.5, -7.1);
    root.add(base, col);
  }
  addFlameBrazier(root, -6.2, -5.2, 0xffb85c, 0x4c463e, 0.92);
  addFlameBrazier(root, 6.4, -5.2, 0xffb85c, 0x4c463e, 0.92);
  addSunbeamShafts(root, [[-2.4, 3.5, -8.0], [3.2, 3.5, -8.0]], 0xffeec2, 0.06, -0.22);
}

/** Haunted Manor & Altar: Carved dark-slate pillars, wrought-iron balustrade & violet spirit-flame braziers. */
function addHauntedSanctuarySetPieces(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const darkSlate = pbrStoneMat(0x282332, 0.72);
  const pillarMat = pbrStoneMat(0x3a3246, 0.68);
  addPbrBox(root, [16.2, 0.88, 0.36], darkSlate, [0, 0.44, -8.5]);
  for (const x of [-6.8, -3.9, 4.1, 7.0]) {
    addPbrBox(root, [0.58, 3.55, 0.58], pillarMat, [x, 1.78, -8.2]);
    addPbrBox(root, [0.78, 0.22, 0.78], darkSlate, [x, 3.62, -8.2]);
  }
  addFlameBrazier(root, -5.4, -6.3, theme.accent, 0x2c2636, 0.96);
  addFlameBrazier(root, 5.7, -6.3, theme.accent, 0x2c2636, 0.96);
  addKoreanStoneLantern(root, -7.8, -5.2, theme.accent, 0.92, 0x484056);
  addKoreanStoneLantern(root, 8.0, -5.0, theme.accent, 0.92, 0x484056);
}

function addScenery(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const trees = theme.geography === 'snow' || theme.geography === 'snowForest' || theme.geography === 'coldPlateau'
    ? makePines(34, theme.tree)
    : makeTrees(34, theme.tree);
  const rocks = makeRocks(30, theme.rock);
  const grass = makeGrassTufts(56, theme.geography === 'wetland' ? 0x6f8e4d : theme.middle);
  let seed = 8301;
  const rnd = (a: number, b: number) => a + (b - a) * (((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);

  let treeCount = 15;
  let rockCount = 11;
  let grassCount = 34;
  if (theme.geography === 'forest') treeCount = 26;
  if (theme.geography === 'woodland' || theme.geography === 'snowForest') treeCount = 22;
  if (theme.geography === 'mountain' || theme.geography === 'gorge' || theme.geography === 'ruins') {
    treeCount = 8; rockCount = 20; grassCount = 18;
  }
  if (theme.geography === 'cave' || theme.geography === 'iceCave' || theme.geography === 'volcano' || theme.geography === 'haunted') {
    treeCount = 0; rockCount = 22; grassCount = 0;
  }
  if (theme.geography === 'ocean' || theme.geography === 'ferry') {
    treeCount = 0; rockCount = theme.geography === 'ocean' ? 4 : 0; grassCount = 0;
  }
  if (theme.geography === 'coast' || theme.geography === 'autumnCoast') {
    treeCount = 9; rockCount = 16; grassCount = 16;
  }

  const inForegroundSightline = (px: number, pz: number) => pz > 1.4 && px > -5.8 && px < 2.2;
  const inCenterHorizonWindow = (px: number, pz: number) => pz < -6.2 && px > -3.6 && px < 5.4;

  for (let i = 0; i < treeCount; i++) {
    const a = (i / Math.max(1, treeCount)) * Math.PI * 2 + rnd(-0.12, 0.12);
    const r = rnd(9.0, 10.7);
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    if (inForegroundSightline(px, pz) || inCenterHorizonWindow(px, pz)) continue;
    trees.place(px, pz, rnd(0.92, 1.48), rnd(0, Math.PI * 2));
  }
  for (let i = 0; i < rockCount; i++) {
    const a = rnd(0, Math.PI * 2), r = rnd(7.8, 10.5);
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    if (inForegroundSightline(px, pz)) continue;
    rocks.place(px, pz, rnd(0.65, 1.25), rnd(0, Math.PI * 2));
  }
  for (let i = 0; i < grassCount; i++) {
    const a = rnd(0, Math.PI * 2), r = rnd(6.4, 10.4);
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    if (inForegroundSightline(px, pz)) continue;
    grass.place(px, pz, rnd(0.7, 1.25), rnd(0, Math.PI));
  }
  trees.finalize(); rocks.finalize(); grass.finalize();
  for (const mesh of [...trees.meshes, ...rocks.meshes, ...grass.meshes]) root.add(mesh);
}

export function buildGeographicBattleArena(root: THREE.Group, chosen?: OutdoorBattleTheme): EnvProfile {
  const theme = chosen ?? THEMES.meadow;
  if (['coast', 'autumnCoast', 'wetland', 'ocean', 'ferry'].includes(theme.geography)) {
    addAnimatedWaterSurround(root, theme);
  }

  if (theme.geography === 'ocean') {
    const courtRing = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 4.95, 64),
      pbrGlowMat(0xd8f8ff, 0.9, 0.45),
    );
    courtRing.rotation.x = -Math.PI / 2;
    courtRing.position.y = 0.02;
    root.add(courtRing);
  } else {
    const groundMat = makeOutdoorGroundPBR(theme);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(11, 64), groundMat);
    ground.rotation.x = -Math.PI / 2;
    root.add(ground);
    if (['meadow', 'woodland', 'forest', 'wetland', 'gorge', 'mountain'].includes(theme.geography) && groundMat.map) {
      // Mown short where the Pokémon stand, left to grow towards the rim
      const grow = new Float32Array(22 * 22);
      for (let i = 0; i < grow.length; i++) {
        const r = Math.hypot(i % 22 - 10.5, Math.floor(i / 22) - 10.5);
        grow[i] = r > 10.4 ? 0 : 0.42 + 0.95 * THREE.MathUtils.smoothstep(r, 4.2, 8.5);
      }
      const turf = makeTurf(groundMat.map, 22, 22, grow, undefined, { x: -11, z: -11 });
      root.add(turf.mesh);
      const focus = { x: 0, z: 3 };
      registerArenaAnimator(root, (t) => turf.update(t, focus));
    }
  }

  addTerracePerimeter(root, theme);
  addHisuiSurveyWayposts(root, theme);
  addOutdoorBackdrop3D(root, theme);
  horizon(root, theme);
  addScenery(root, theme);

  switch (theme.geography) {
    case 'meadow':
    case 'woodland':
      addMeadowAndWoodlandSetPieces(root, theme);
      break;
    case 'forest':
      addSacredForestSetPieces(root, theme);
      break;
    case 'mountain':
    case 'gorge':
      addMountainAndGorgeSetPieces(root, theme);
      break;
    case 'wetland':
      addWetlandSetPieces(root);
      break;
    case 'coast':
    case 'autumnCoast':
    case 'ocean':
      addCoastalSeaStacks(root, theme);
      break;
    case 'ferry':
      addFerryDeckArchitecture(root);
      break;
    case 'coldPlateau':
    case 'snow':
    case 'snowForest':
      addAlpineSnowSetPieces(root, theme);
      break;
    case 'volcano':
      addVolcanoSetPieces(root, theme);
      addSubterraneanSetPieces(root, theme);
      break;
    case 'cave':
    case 'iceCave':
      addSubterraneanSetPieces(root, theme);
      break;
    case 'ruins':
      addAncientRuinsSetPieces(root, theme);
      break;
    case 'haunted':
      addHauntedSanctuarySetPieces(root, theme);
      break;
  }

  return theme.environment;
}
