import type { Surroundings } from './ThreeStage';
import { localLight } from './LocalLight';
import { atmosphere } from './Atmosphere';
import { waterSurface } from './WaterSurface';
import { landscape, waterTiles, groundTiles } from './Landscape';
import * as THREE from 'three';
import {
  InstancedProp, WallBuilder, makeBronzeStatue, makeFlowers, makeGrandObelisk,
  makeCherryTree, makeFlowerBed, makeForestTree, makeGlowPlants, makeGrassTufts, makeIceStatue, makeMineCart, makePineTree, makePines, makePot, makeRailTrack,
  makeBollard, makeBuoy, makeCrateStack, makeDryingRack, makeFishStall, makeFishingNet,
  makePokeBallProp,
  makeStarterBenchProp,
  makeBellFrame, makeFirewoodStack, makeMeditationRock, makeSchoolBanner, makeSparringRing,
  makeStrawDummy, makeTrainingPost, makeWeaponRack,
  makeDioramaFlowerCart, makeDioramaMailbox, makeElementalShrineGate,
  makeArceusApricornTumblestone, makeArceusBaseCamp, makeArceusCelesticaRuinPillar, makeArceusFastTravelFlag, makeArceusJubilifeVillageGate, makeArceusWardensWatchtower, makeArceusWoodenPokeballShrine,
  makeRocks, makeScenicRock, makeFerry, makeFrostGym, makeGrandPalace, makeHanokPalace, makeMountainRange, makeOnnuriLeague, makeNosdanHQ, makePalmTree, makePokemonCenter, makePokeMart, makeTownHall, makeSacredPeakCloudSea, makeStall, makeStoneLantern, makeStoreFixture, makeStreetlamp, makeTrees, makeTriumphalArch, makeWaterfall, makeWoodBridge, makeBoat, toonRamp,
  type StoreFixtureKind,
} from './Props';
import { buildCityDetail, CityTileSpec } from './CityDetail3D';
import { buildAmbientCrowd, type CrowdPlot } from './AmbientCrowd';

/** An authored building footprint on the tile grid, optionally declaring its interactive doorway tile. */
export interface BuildingPlot {
  x: number;
  y: number;
  w: number;
  h: number;
  model?: string;
  doorCol?: number;
  doorRow?: number;
  doorDir?: 'south' | 'north' | 'east' | 'west';
}

export type DioramaPropKind =
  | 'mailbox'
  | 'flowercart'
  | 'shrinegate'
  | 'arceus_camp'
  | 'arceus_flag'
  | 'arceus_forage'
  | 'arceus_ballshrine'
  | 'arceus_watchtower'
  | 'arceus_ruinpillar'
  | 'arceus_villagegate';

/** A decorative procedural prop the scene pins to an exact tile. */
export interface PropPlot {
  x: number; y: number;
  kind: 'tree' | 'pine' | 'palm' | 'lantern' | 'rock' | 'flower' | 'glowplant' | 'woodbridge' | 'icestatue' | 'rail' | 'obelisk' | 'statue' | 'arch' | 'pot' | 'streetlamp' | 'minecart' | 'cherry' | 'stall' | 'waterfall' | 'boat' | 'fishstall' | 'crates' | 'dryingrack' | 'bollard' | 'buoy' | 'net'
  | 'trainingpost' | 'strawdummy' | 'weaponrack' | 'sparringring' | 'banner' | 'bellframe' | 'meditationrock' | 'firewood' | 'pokeball' | 'starterbench' | 'ferry' | 'cairn' | 'summitcairn' | 'fortgate'
  | DioramaPropKind
  | StoreFixtureKind;
  scale?: number; rot?: number;
  len?: number;   // rail span or ferry length in tiles
  w?: number; d?: number; color?: number; // fixture footprint / ferry beam / theme
  active?: boolean;
}
import { getProp, pickProp, primeProps, propById, propFailed, propLoading, propsFor } from './PropModels';
import type { EnvProfile } from './ThreeStage';
import { EARTH, EARTH_BUMP } from './NaturalGround';
import { makeTurf, type Turf } from './Turf';
import { makeCairn } from './Cairn';
import { makeCityBlock, makeFortGate } from './CityBlock';
import { GROUND_NOISE } from './Daylight';

let sharedTerrainNormalBase: THREE.Texture | null = null;
function getTerrainMicroNormal(cols: number, rows: number): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  if (!sharedTerrainNormalBase) {
    sharedTerrainNormalBase = new THREE.TextureLoader().load('assets/textures3d/terrain_micro_normal.png');
    sharedTerrainNormalBase.wrapS = sharedTerrainNormalBase.wrapT = THREE.RepeatWrapping;
    sharedTerrainNormalBase.colorSpace = THREE.NoColorSpace;
    sharedTerrainNormalBase.userData.pkSharedDetailTexture = true;
  }
  // Only one terrain ground plane is active at a time; reusing the single shared
  // texture avoids per-map texture descriptor leaks and Frame-0 null-image clones.
  sharedTerrainNormalBase.repeat.set(Math.max(4, cols * 0.65), Math.max(4, rows * 0.65));
  return sharedTerrainNormalBase;
}

/** Procedural warm-soil texture for the diorama slab sides: layered earth
 *  bands with darker strata lines and scattered pebble speckles (low-poly). */
function makeSoilTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 48;
  const ctx = c.getContext('2d')!;
  const grd = ctx.createLinearGradient(0, 0, 0, 48);
  grd.addColorStop(0, '#8a6a46');   // topsoil (just under the grass lip)
  grd.addColorStop(1, '#6e5238');   // deeper earth
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 96, 48);
  // Horizontal strata bands.
  ctx.fillStyle = 'rgba(60,42,28,0.35)';
  for (let y = 12; y < 48; y += 14) ctx.fillRect(0, y, 96, 2);
  // Pebble / grit speckles.
  let s = 0x1234abcd;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(120,92,64,0.6)' : 'rgba(52,38,26,0.5)';
    ctx.fillRect(Math.floor(rnd() * 96), Math.floor(rnd() * 48), 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Terrain builder ──────────────────────────────────────────────────────────
// The composited map painting (rasterized from the scene's own Graphics) is
// projected onto the 3D ground plane — guaranteeing the exact original layout
// in every scene — and then each 32px tile is classified by color so real 3D
// volume grows out of it: cliff/cave walls rise as blocks, dark-green cells
// become trees, saturated green becomes tall-grass tufts, blue water gets an
// animated surface, flower tones get blossoms, grey gets boulders.

export const PX = 32;            // game pixels per tile == world units per tile: 1 tile = 1 unit

export interface TerrainResult {
  group: THREE.Group;
  env: EnvProfile;
  /** playerPos is local to this terrain group (tiles, x/z). */
  update(t: number, playerPos?: { x: number; z: number } | null): void;
  /** Lays tall grass flat around a point (tiles, local); `k` is how far, 0–1. */
  press?: { x: number; z: number; k: number } | null;
  /** Tall grass growing at a point (tiles, local). */
  grassy?(x: number, z: number): boolean;
  /** world size in tiles */
  cols: number; rows: number;
  /** detected building plots (debug/inspection) */
  plots: { x: number; z: number; w: number; d: number }[];
  /** occluders the camera may need to see through (buildings/props) */
  blockers: { node: THREE.Object3D; r: number; fade: number }[];
  /** environment classifier inputs (debug) */
  envStats: { dark: number; vivid: number; light: number };
  /** walkable surface elevation (in terrain-local units) at local tile coords (x, z) */
  surfaceY?: (x: number, z: number) => number;
  /** Land and sea beyond the map edge; absent indoors and underground */
  surroundings?: Surroundings;
}

interface HSL { h: number; s: number; l: number }

function rgbToHsl(r: number, g: number, b: number): HSL {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s, l };
}

type Cell =
  | 'flat' | 'wall-high' | 'wall-low' | 'tree' | 'pine' | 'grass' | 'flower'
  | 'water' | 'rock' | 'building';

function classify(hsl: HSL, snowy: boolean, variance = 0, cavey = false, interior = false, grass3D = false): Cell {
  const { h, s, l } = hsl;
  if (l < 0.10) return 'wall-high';                                   // cave walls / voids
  // In a cave/mine the entire floor is dark brown/grey, so the dark low-sat
  // buckets below would extrude the whole walkable floor into a field of low
  // walls that swallow the player. There, only the very darkest tiles are true
  // walls (caught by wall-high above); everything mid-dark is floor.
  const caveFloor = cavey && l >= 0.18;
  // Blue-roofed buildings would read as water, so only calm (low-detail) blue
  // counts as a water surface — window grids and roof tiling are busy.
  // (l ≥ 0.32: dark navy building roofs must not read as water)
  // Indoor rooms have no ocean — a shop's blue walls/shelves must never animate
  // as water, so water is only detected outdoors.
  if (!interior && h >= 185 && h <= 255 && s > 0.28 && l >= 0.32 && l < 0.75 && variance < 420) return 'water';
  if (h >= 60 && h <= 170) {                                          // green family
    if (l < 0.30) return snowy ? 'pine' : 'tree';                     // darker greens = foliage
    // When grass3D is enabled, treat more greens as grass for 3D representation
    if (grass3D && s > 0.20 && l < 0.55) return 'grass';              // expanded grass range for 3D
    if (s > 0.34 && l < 0.50) return 'grass';                         // mid greens = tall grass (brighter lawns, l≥0.50, stay flat)
    // Snowy passes paint their tall-grass clearings a pale frosted green (low
    // saturation, light) — treat that as grass so it grows snow-dusted tufts.
    if (snowy && s > 0.12 && l >= 0.5 && l < 0.75) return 'grass';
    return 'flat';
  }
  if (h >= 20 && h <= 60 && s > 0.45 && l > 0.5 && l < 0.82) return 'flower'; // warm blossom tones (wood floors are duller)
  if (s < 0.22 && l >= 0.10 && l < 0.34) return caveFloor ? 'flat' : 'wall-low';  // dark grey rock walls
  if (s < 0.25 && l >= 0.34 && l < 0.52) return 'rock';               // mid grey — boulders
  if (h >= 15 && h <= 45 && s > 0.18 && s < 0.5 && l < 0.42) return caveFloor ? 'flat' : 'wall-low'; // brown cliffs
  return 'flat';
}

/** Target 3D height (world units) for a building on a `w`×`d`-tile plot. Bigger
 *  plots get taller buildings so a landmark GLB fills its footprint instead of
 *  sitting as a small box on a large lot (e.g. the palace / gym / dept store). */
function plotHeight(w: number, d: number): number {
  return Math.max(3.2, Math.min(13.5, 1.9 + Math.sqrt(w * d) * 0.98));
}

/** A compact hipped roof with a central ridge. Replacing the old perfectly flat
 * roof planes gives even procedural towns the friendly miniature architecture
 * and strong silhouettes of a modern handheld Pokémon overworld. */
function makeHipRoofGeometry(width: number, depth: number, height: number): THREE.BufferGeometry {
  const buildAlongX = (w: number, d: number) => {
    const hw = w / 2, hd = d / 2;
    const ridge = Math.max(0, (w - d * 0.55) * 0.5);
    const A = [-hw, 0, -hd] as const, B = [hw, 0, -hd] as const;
    const C = [hw, 0, hd] as const, D = [-hw, 0, hd] as const;
    const E = [-ridge, height, 0] as const, F = [ridge, height, 0] as const;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const face = (points: readonly (readonly [number, number, number])[]) => {
      const base = pos.length / 3;
      for (let i = 0; i < points.length; i++) {
        pos.push(...points[i]);
        const u = points.length === 3 ? [0, 0.5, 1][i] : [0, 0.18, 0.82, 1][i];
        uv.push(u, i === 0 || i === points.length - 1 ? 0 : 1);
      }
      if (points.length === 3) idx.push(base, base + 1, base + 2);
      else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    face([A, E, F, B]);
    face([D, C, F, E]);
    face([A, D, E]);
    face([B, F, C]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  if (width >= depth) return buildAlongX(width, depth);
  const geo = buildAlongX(depth, width);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/**
 * Build terrain from the painted world canvas.
 * `worldW/worldH` are the world's pixel dimensions (from camera bounds).
 * `interior` suppresses outdoor-only props (flowers/tall grass) on indoor floors.
 */
export function buildTerrain(
  ground: HTMLCanvasElement, worldW: number, worldH: number, interior = false,
  tileMap: number[][] | null = null,
  knownPlots: BuildingPlot[] = [],
  sceneKey = '',
  // When set, only footprints the scene explicitly named (knownPlots with a
  // `model`) are built as 3D volumes — every other detected building is left as
  // clean ground (its flat 2D art still gets erased). Declutters towns whose
  // generic residential blocks looked like stray brick boxes in 3D.
  onlyNamedBuildings = false,
  // Vehicles the scene pins to an exact tile (e.g. the express bus at its stop).
  // Only authored placements are rendered; inferred roadside vehicles could
  // overlap a walkable lane without matching the scene's collision map.
  placedVehicles: { x: number; y: number; model: string; rot?: number }[] = [],
  // Mixed scenes (an outdoor route with a cave section) that aren't dark enough
  // to auto-detect as a cave, but whose dark walkable floor must NOT extrude
  // into walls that bury the player, set this. Only the classifier's cave-floor
  // rule is affected — lighting stays daylight.
  caveFloorHint = false,
  // Suppress even scene-authored vehicles when a map needs a completely clear
  // route (kept for scene-level control).
  noVehicles = false,
  // Place free CC0 city-building GLBs (KayKit, tagged 'cityfree' in props.json)
  // on every detected building that has no named model, instead of the
  // procedural facade — for towns we haven't authored custom models for.
  freeBuildings = false,
  // Decorative procedural props (pines, stone lanterns, ice statues) the scene
  // pins to exact tiles — built from primitives, so no assets/credits needed.
  propPlots: PropPlot[] = [],
  // Some puzzle rooms need their authored tile colours/collision but cannot
  // tolerate any automatically raised wall/rock/foliage volumes in the camera
  // lane. Keep the painted ground and authored objects, but leave auto terrain
  // completely flat so gameplay markers and the player stay visible.
  clearSight3D = false,
  // Enable 3D grass tufts in grass areas (set by scenes that want more detailed foliage)
  grass3D = false,
  // Some maps publish the exact tile ids that represent tall grass.  Those ids
  // take priority over colour sampling, which can otherwise mistake the dark
  // painted blades for trees.
  grassTileIds3D: number[] = [],
  // Average number of crossed-plane tufts placed in each grass tile.  The
  // legacy behaviour was one tuft plus a 45% chance of a second.
  grassDensity3D = 1.45,
  grassTone3D = 0x49b23a,
  // Tile ids that must stay flush with the ground even if their painted colour
  // resembles rock or a low wall (e.g. wooden pond bridges and forest paths).
  flatTileIds3D: number[] = [],
  // Fully flat: skip EVERY raised wall/rock volume and all foliage so a cramped
  // dark cave / puzzle room never buries the player behind extruded tiles. This
  // is stronger than clearSight3D (which Task-17 turned into low 3D mountains)
  // and interiorTerrain3D (which still raises height-capped walls).
  flatTerrain3D = false,
  // Tile ids the scene paints as trees — forced to grow real 3D trees (see above).
  treeTileIds3D: number[] = [],
  // Tile ids the scene paints as 2D mountains — auto-covered by 3D mountain-range
  // models (their painted art is erased), instead of flat blocky wall extrusions.
  mountainTileIds3D: number[] = [],
  // Street-detail spec: when a city scene declares which tile ids are road and
  // pavement, the entire street layer is rebuilt in 3D — asphalt with lane
  // markings and crossings, kerbed sidewalks, lamps, signals, benches, signage.
  cityTiles3D: CityTileSpec | null = null,
  // Dense city artwork can share the same rough grey palette as natural stone.
  // Disable only automatically inferred boulders while retaining buildings,
  // authored props and collision.
  noRocks3D = false,
  // Sacred Peak's building-free summit uses animated cloud banks around the
  // non-walkable outer ridge while the shared stage supplies its sky dome.
  sacredPeakNature3D = false,
  // Preserve authored ground decals even when their detailed pixels resemble
  // a building footprint to the heuristic detector.
  preservePaintedGround3D = false,
  // Decorative townspeople (merchants, strollers). Visual only — they are not
  // Phaser objects and never affect collision, events or save state.
  crowdPlots: CrowdPlot[] = [],
  // 'alpine' swaps flat blue water for a layered glacial lake (deep base,
  // shallow shore ring, drifting sun glitter).
  waterStyle3D: 'default' | 'alpine' = 'default',
  tileNames?: Readonly<Record<string,number>>,
): TerrainResult {
  const group = new THREE.Group();
  const cols = Math.max(1, Math.round(worldW / PX));
  const rows = Math.max(1, Math.round(worldH / PX));

  const kinds: string[] = [];
  if (tileNames && tileMap) {
    const names = new Map(Object.entries(tileNames).map(([name,id]) => [id,name]));
    for (let z=0; z<rows; z++) for(let x=0; x<cols; x++) kinds.push(names.get(tileMap[z]?.[x]) ?? '');
  }
  // ── Ground plane with the painted map ──
  const tex = new THREE.CanvasTexture(ground);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  // PBR micro-normal terrain surface catches grazing sunlight and soft cast
  // shadows while preserving every map's authored palette via gentle emissive.
  const microNormal = interior ? null : getTerrainMicroNormal(cols, rows);
  const arceusCloudTime = { value: 0 };
  const arceusCloudStrength = { value: 0 };
  const arceusMapSpan = { value: new THREE.Vector2(cols, rows) };
  const groundMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
    normalMap: microNormal,
    normalScale: new THREE.Vector2(0.16, 0.16),
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex,
    emissiveIntensity: interior ? 0.13 : 0.056,
    envMapIntensity: 0.28,
  });
  // Streets keep their ruled edges; everything grown or trodden loses them
  const wander = !cityTiles3D && !flatTerrain3D && kinds.length > 0;
  if (!interior) {
    groundMat.onBeforeCompile = (shader) => {
      shader.uniforms.uArceusCloudTime = arceusCloudTime;
      shader.uniforms.uArceusCloudStrength = arceusCloudStrength;
      shader.uniforms.uArceusMapSpan = arceusMapSpan;
      shader.uniforms.uWander = { value: wander ? 1 : 0 };
      shader.fragmentShader =
        'uniform float uArceusCloudTime;\nuniform float uArceusCloudStrength;\nuniform float uWander;\nuniform vec2 uArceusMapSpan;\nfloat pkRelief=0.;\n' + EARTH + '\n' +
        shader.fragmentShader
          .replace('#include <map_fragment>', `
            vec2 g = vec2( vMapUv.x, 1.0 - vMapUv.y ) * uArceusMapSpan;
            vec2 stray = pkWander( g ) * uWander / uArceusMapSpan;
            // Only what grows or is trodden may stray; laid stone keeps its drawing
            vec3 laid = texture2D( map, vMapUv ).rgb;
            float loose = step( 1.10, max( laid.g, laid.r ) / max( laid.b, 0.004 ) );
            vec3 painted = mix( laid, texture2D( map, vMapUv + vec2( stray.x, -stray.y ) ).rgb, loose );
            float earthRough;
            #ifdef PK_SNOW
              diffuseColor.rgb *= painted;
            #else
              diffuseColor.rgb *= pkEarth( g, painted, length( vViewPosition ), pkRelief, earthRough );
            #endif`)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + EARTH_BUMP)
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;')
          .replace('#include <opaque_fragment>', `
            #ifdef PK_SNOW
              // Wind ripples, blue hollows and ice crystals that catch the eye as the camera moves
              float ripple = sin( g.x * 3.1 + g.y * 5.2 + pkNoise( g * 0.9 ) * 6.0 ) * 0.5 + 0.5;
              float snowy = smoothstep( 0.55, 0.75, dot( diffuseColor.rgb, vec3( 0.333 ) ) );
              outgoingLight *= mix( vec3( 1.0 ), mix( vec3( 0.90, 0.95, 1.03 ), vec3( 1.03 ), ripple ), snowy * 0.8 );
              vec2 cellId = floor( g * 38.0 );
              float facet = pkHash( cellId + floor( normalize( vViewPosition ).xy * 24.0 ) );
              outgoingLight += snowy * step( 0.9965, facet ) * 0.55 * dot( outgoingLight, vec3( 0.333 ) );
              outgoingLight *= mix( vec3( 0.84, 0.89, 0.90 ), vec3( 1.10, 1.06, 0.96 ), smoothstep( 0.22, 0.78, pkNoise( g * 0.17 ) * 0.6 + pkNoise( g * 0.45 + 5.0 ) * 0.4 ) );
            #endif
            if ( uArceusCloudStrength > 0.001 ) {
              // Slow cloud shadows crossing the land
              float cover = pkNoise( g * 0.055 + uArceusCloudTime * vec2( 0.012, 0.007 ) ) * 0.65 + pkNoise( g * 0.13 + uArceusCloudTime * vec2( 0.02, 0.011 ) ) * 0.35;
              outgoingLight *= mix( vec3( 1.0 ), mix( vec3( 0.60, 0.68, 0.82 ), vec3( 1.05, 1.03, 0.98 ), smoothstep( 0.36, 0.60, cover ) ), min( 1.0, uArceusCloudStrength * 2.4 ) );
            }
            #include <opaque_fragment>`);
    };
    groundMat.customProgramCacheKey = () => 'pk-natural-ground-v1';
  }
  const segX = !interior && !flatTerrain3D ? Math.min(64, Math.max(8, cols * 2)) : 1;
  const segZ = !interior && !flatTerrain3D ? Math.min(64, Math.max(8, rows * 2)) : 1;
  const groundGeo = new THREE.PlaneGeometry(cols, rows, segX, segZ);
  const hasMeadowSwell = !interior && !flatTerrain3D && !cityTiles3D && segX > 1 && segZ > 1;
  if (hasMeadowSwell) {
    // Organic Hisui meadow micro-relief: subtle undulating earth normals that catch
    // golden-hour grazing light while staying flush at map edges and building plots.
    const posAttr = groundGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let vi = 0; vi < posAttr.count; vi++) {
      const lx = posAttr.getX(vi) + cols * 0.5;
      const lz = rows * 0.5 - posAttr.getY(vi);
      const edgeFade = Math.min(1, lx * 0.5, (cols - lx) * 0.5, lz * 0.5, (rows - lz) * 0.5);
      const swell = (Math.sin(lx * 0.62 + lz * 0.41) * 0.55 + Math.cos(lx * 1.15 - lz * 0.88) * 0.45) * 0.024 * Math.max(0, edgeFade);
      posAttr.setZ(vi, swell);
    }
    groundGeo.computeVertexNormals();
  }
  const plane = new THREE.Mesh(groundGeo, groundMat);
  plane.name = 'generated-terrain-ground';
  plane.userData.noShadow = true;
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(cols / 2, 0, rows / 2);
  group.add(plane);

  // Skirt below the map edge so the world reads like a floating diorama slab.
  // A procedural soil texture (warm dirt + strata bands + speckles) gives the
  // slab sides the crisp low-poly earth look instead of a flat brown box.
  const skirtTex = makeSoilTexture();
  skirtTex.wrapS = skirtTex.wrapT = THREE.RepeatWrapping;
  skirtTex.repeat.set(Math.max(1, cols / 5), 1);
  const skirtMat = new THREE.MeshToonMaterial({ map: skirtTex, gradientMap: toonRamp() });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(cols, 0.46, rows), skirtMat);
  skirt.name = 'generated-terrain-skirt';
  skirt.userData.noShadow = true;
  // Clear of the ±0.024 meadow relief: any higher and bare earth pokes through every dip.
  skirt.position.set(cols / 2, -0.28, rows / 2);
  group.add(skirt);

  // ── Sample average color per tile ──
  const sx = ground.width / cols, sy = ground.height / rows;
  // Classification only needs a handful of samples per tile. Keep the full
  // resolution texture on the 3D ground, but read a small sampling canvas back.
  const samples = document.createElement('canvas');
  samples.width = Math.min(ground.width, cols * 4);
  samples.height = Math.min(ground.height, rows * 4);
  const sctx = samples.getContext('2d', { willReadFrequently: true })!;
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(ground, 0, 0, samples.width, samples.height);
  let img: Uint8ClampedArray;
  try { img = sctx.getImageData(0, 0, samples.width, samples.height).data; }
  catch { img = new Uint8ClampedArray(4); }
  const gw = samples.width;
  const sampleX = gw / cols, sampleY = samples.height / rows;

  const avg = (c: number, r: number): [number, number, number, number] => {
    let rr = 0, gg = 0, bb = 0, n = 0;
    let sr = 0, sg = 0, sb = 0;
    const x0 = Math.floor(c * sampleX), y0 = Math.floor(r * sampleY);
    const x1 = Math.min(gw, Math.floor((c + 1) * sampleX)), y1 = Math.min(samples.height, Math.floor((r + 1) * sampleY));
    const step = 1;
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) {
        const i = (y * gw + x) * 4;
        if (img[i + 3] < 10) continue;
        rr += img[i]; gg += img[i + 1]; bb += img[i + 2]; n++;
        sr += img[i] * img[i]; sg += img[i + 1] * img[i + 1]; sb += img[i + 2] * img[i + 2];
      }
    }
    if (!n) return [0, 0, 0, 0];
    const mr = rr / n, mg = gg / n, mb = bb / n;
    const variance = (sr / n - mr * mr + sg / n - mg * mg + sb / n - mb * mb) / 3;
    return [mr, mg, mb, variance];
  };

  // Snow detection: overall very light, low-sat map → use pines + snow env.
  let lightCells = 0, darkCells = 0, vividCells = 0, total = 0;
  const cellColors: [number, number, number][] = new Array(cols * rows);
  const cellVar = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [mr, mg, mb, variance] = avg(c, r);
      cellColors[r * cols + c] = [mr, mg, mb];
      cellVar[r * cols + c] = variance;
      const hsl = rgbToHsl(mr, mg, mb);
      total++;
      if (hsl.l > 0.78 && hsl.s < 0.3) lightCells++;
      if (hsl.l < 0.16) darkCells++;
      if (hsl.s > 0.35 && hsl.l > 0.25) vividCells++;
    }
  }
  const snowy = lightCells / total > 0.4 || (kinds.length>0 && /Seorae|Baekdu|Snowfield|IceCave|Samjiyon|NorthernReaches/.test(sceneKey));
  if (snowy && !interior) groundMat.defines = { ...groundMat.defines, PK_SNOW: '' };
  const caveNamed = /cave|mine|vent|cavern|tunnel|grotto|hideout|ruins/i.test(sceneKey);
  const cavey = caveNamed
    ? darkCells / total > 0.3
    : darkCells / total > 0.45 && vividCells / total < 0.02;   // dark-toned outdoor towns (basalt Jeju: vivid≈5%) stay daylight; true caves have almost no vivid color
  const env: EnvProfile = (cavey || /^(DolmoeMine|HamhungMine|RangrimCavern|JejuVent)Scene$/.test(sceneKey)) ? 'cave' : snowy ? 'snow' : 'day';
  arceusCloudStrength.value = !interior && env !== 'cave' ? (env === 'snow' ? 0.12 : 0.18) : 0;
  // The cave-floor rule (don't extrude dark walkable floor) applies to real dark
  // caves AND to mixed scenes that ask for it via caveFloorHint — without
  // turning the whole scene's lighting to cave mode.
  const classifyCavey = cavey || caveFloorHint;

  // ── Classify + spawn ──
  const authoredWaterIds = new Set<number>(cityTiles3D?.water ?? []);
  const cells: Cell[] = new Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (!interior && tileMap && authoredWaterIds.has(tileMap[r]?.[c] ?? -1)) {
        cells[i] = 'water';
        continue;
      }
      const [rr, gg, bb] = cellColors[i];
      cells[i] = classify(rgbToHsl(rr, gg, bb), snowy, cellVar[i], classifyCavey, interior, grass3D);
    }
  }

  // Tile maps are authoritative for encounter grass.  Colour sampling is only
  // a fallback for baked image maps: on authored tile maps it made ordinary
  // lawns, green paths and decorative ground sprout misleading 3D grass even
  // though wild encounters could never happen there.
  if (tileMap) {
    const grassIds = new Set(grassTileIds3D);
    const treeIds = new Set(treeTileIds3D);
    const flatIds = new Set(flatTileIds3D);
    // City streets must be flattened before WallBuilder consumes the classified
    // cells. The street-detail pass also flattens them later, but that was too
    // late: a misclassified dark road pixel had already become merged wall geometry.
    const streetIds = new Set([
      ...(cityTiles3D?.road ?? []),
      ...(cityTiles3D?.sidewalk ?? []),
      ...(cityTiles3D?.bridge ?? []),
    ]);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const tileId = tileMap[r]?.[c];
        // Scenes can publish their painted tree tiles so they grow real 3D trees
        // instead of being flattened to painted ground by the grass suppression below.
        if (tileId !== undefined && streetIds.has(tileId)) cells[i] = 'flat';
        else if (tileId !== undefined && flatIds.has(tileId)) cells[i] = 'flat';
        else if (tileId !== undefined && treeIds.has(tileId)) cells[i] = snowy ? 'pine' : 'tree';
        else if (tileId !== undefined && grassIds.has(tileId)) cells[i] = 'grass';
        else if (cells[i] === 'grass') cells[i] = 'flat';
      }
    }
  }

  // Respect each area's own tile vocabulary. Blue roofs and slide puzzles
  // must stay dry, even when their artwork happens to be ocean blue.
  const mine = /MineScene|SinuijuIceCaveScene/.test(sceneKey);
  for (let i=0; i<kinds.length; i++) {
    const k = kinds[i];
    if (waterTiles.has(k)) cells[i]='water';
    else if (sceneKey==='BeachPavilionScene'|| k==='BENCH'|| (sceneKey.startsWith('SunriseCliff') && (k==='CLIFF'||k==='ROCK')) || mine || sceneKey==='FerryScene'||k==='BOULDER'||k==='CAVE'||(k==='ROCK' && /Rangrim|JejuVent/.test(sceneKey))|| groundTiles.has(k) || k==='CAVE_WALL' || cells[i] === 'water') {
      if (cells[i] !== 'grass') cells[i]='flat';
    }
  }

  // ── Building detection (exterior scenes) ──
  // Painted building footprints are busy (window grids, roof tiling) — high
  // per-cell color variance — while roads/grass/water paint flat. Contiguous
  // high-variance regions of walkable-classified cells become extruded
  // buildings: facade walls + the original painted footprint as the roof.
  const buildings: {
    x: number; z: number; w: number; d: number; tint: number;
    model?: string; authored?: boolean;
    doorCol?: number; doorRow?: number; doorDir?: 'south' | 'north' | 'east' | 'west';
    holder?: THREE.Object3D;
  }[] = [];

  // Authoritative plots first: scenes that know their building rectangles
  // (e.g. a LOCATIONS table) publish them via `scene.buildingPlots`, so
  // landmark buildings like gyms never depend on color heuristics.
  if (knownPlots.length) {
    for (const p of knownPlots) {
      if (p.w < 1 || p.h < 1 || p.x < 0 || p.y < 0 || p.x + p.w > cols || p.y + p.h > rows) continue;
      let mr = 0, mg = 0, mb = 0, n = 0;
      for (let zz = Math.floor(p.y); zz < p.y + p.h; zz++) {
        for (let xx = Math.floor(p.x); xx < p.x + p.w; xx++) {
          const cc = cellColors[zz * cols + xx];
          mr += cc[0]; mg += cc[1]; mb += cc[2]; n++;
          if (!interior) cells[zz * cols + xx] = 'building';
        }
      }
      const tint = new THREE.Color(mr / n / 255, mg / n / 255, mb / n / 255)
        .lerp(new THREE.Color(0xffffff), 0.45).getHex();
      buildings.push({
        x: p.x, z: p.y, w: p.w, d: p.h, tint, model: p.model, authored: true,
        doorCol: p.doorCol, doorRow: p.doorRow, doorDir: p.doorDir,
      });
    }
  }

  // Auto-cover painted 2D mountain tiles with 3D mountain-range models. Greedily
  // decompose the mountain mass into maximal rectangles; each becomes a
  // 'mountainrange' plot (its flat art is erased, no blocky wall extrusion).
  // Cells whose painted rock icon is replaced by one guaranteed 3D boulder.
  const forcedRock = new Uint8Array(cols * rows);
  if (!interior && mountainTileIds3D.length && tileMap) {
    const mtn = new Set(mountainTileIds3D);
    const taken = new Uint8Array(cols * rows);
    // A lone rock tile (or a pair) is a boulder, not a mountain range: covering
    // it with a 1×1 range model looked like a toy peak, and leaving it to the
    // colour classifier kept its flat painted triangle on the ground. Give each
    // small outcrop a real boulder and reserve range models for true masses.
    {
      const seen = new Uint8Array(cols * rows);
      const inMass = (x: number, z: number) =>
        x >= 0 && z >= 0 && x < cols && z < rows &&
        cells[z * cols + x] !== 'building' && mtn.has(tileMap[z]?.[x] ?? -1);
      for (let z = 0; z < rows; z++) {
        for (let x = 0; x < cols; x++) {
          if (seen[z * cols + x] || !inMass(x, z)) continue;
          const comp: number[] = [];
          const stack = [z * cols + x];
          seen[z * cols + x] = 1;
          while (stack.length) {
            const i = stack.pop()!;
            comp.push(i);
            const cx = i % cols, cz = (i / cols) | 0;
            for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]] as [number, number][]) {
              if (!inMass(nx, nz) || seen[nz * cols + nx]) continue;
              seen[nz * cols + nx] = 1;
              stack.push(nz * cols + nx);
            }
          }
          if (comp.length > 3) continue;
          for (const i of comp) { taken[i] = 1; forcedRock[i] = 1; cells[i] = 'rock'; }
        }
      }
    }
    const isMtn = (x: number, z: number) =>
      x >= 0 && z >= 0 && x < cols && z < rows && !taken[z * cols + x] &&
      cells[z * cols + x] !== 'building' && mtn.has(tileMap[z]?.[x] ?? -1);
    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < cols; x++) {
        if (!isMtn(x, z)) continue;
        let w = 1;
        while (isMtn(x + w, z)) w++;
        let d = 1;
        outer: while (z + d < rows) {
          for (let xx = x; xx < x + w; xx++) if (!isMtn(xx, z + d)) break outer;
          d++;
        }
        for (let zz = z; zz < z + d; zz++)
          for (let xx = x; xx < x + w; xx++) { taken[zz * cols + xx] = 1; cells[zz * cols + xx] = 'building'; }
        buildings.push({ x, z, w, d, tint: 0x8a7a6a, model: 'mountainrange' });
      }
    }
  }

  // Preferred path: the scene's own tile grid. Buildings are rectangular blocks
  // of a dedicated tile id, so components of the discrete grid identify plots
  // exactly — far more reliable than reading the painted pixels.
  const usedTileMap = !interior && !!tileMap && tileMap.length === rows && (tileMap[0]?.length ?? 0) === cols;
  if (usedTileMap && tileMap) {
    // Never mistake an explicitly classified walkable/terrain tile id (sand,
    // path, stone, grass, bridge, road, sidewalk, tree, mountain) for a 3D
    // building footprint, even when a patch of sand or plaza forms a rectangle.
    const nonBuildingTileIds = new Set<number>([
      ...flatTileIds3D,
      ...grassTileIds3D,
      ...treeTileIds3D,
      ...mountainTileIds3D,
      ...(cityTiles3D?.road ?? []),
      ...(cityTiles3D?.sidewalk ?? []),
      ...(cityTiles3D?.bridge ?? []),
    ]);
    const freq = new Map<number, number>();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const t = tileMap[r][c];
      freq.set(t, (freq.get(t) ?? 0) + 1);
    }
    const seen = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (seen[idx]) continue;
        if (cells[idx] === 'building') { seen[idx] = 1; continue; }   // claimed by a known plot
        const id = tileMap[r][c];
        if (nonBuildingTileIds.has(id)) { seen[idx] = 1; continue; }
        // Skip terrain classes we already render (ground, water, foliage) and
        // any tile that unambiguously blankets the map (roads, grass, pavement).
        const cell = cells[idx];
        if (cell === 'water' || cell === 'tree' || cell === 'pine' || cell === 'grass' || cell === 'flower') continue;
        // Only skip tiles that cover a huge share of the map outright — several
        // buildings sharing one tile id (a dense town) can legitimately total
        // ~15-20% of tiles, so the real road/plaza vs building distinction is
        // made per-connected-component below (a road is one sprawling blob; a
        // building is a compact rectangle), not by this coarse total.
        if ((freq.get(id) ?? 0) > cols * rows * 0.34) continue;
        const queue = [idx];
        const comp: number[] = [];
        seen[idx] = 1;
        while (queue.length) {
          const i2 = queue.pop()!;
          comp.push(i2);
          const cx = i2 % cols, cz = (i2 / cols) | 0;
          for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]] as const) {
            if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
            const ni = nz * cols + nx;
            if (!seen[ni] && tileMap[nz][nx] === id && cells[ni] !== 'building') { seen[ni] = 1; queue.push(ni); }
          }
        }
        if (comp.length < 6) continue;
        // A single connected blob covering a big slice of the map is ground
        // (a plaza, a road network, a courtyard) — not a building footprint.
        if (comp.length > cols * rows * 0.10) continue;
        let x0 = cols, z0 = rows, x1 = -1, z1 = -1;
        for (const i2 of comp) {
          const cx = i2 % cols, cz = (i2 / cols) | 0;
          if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
          if (cz < z0) z0 = cz; if (cz > z1) z1 = cz;
        }
        const bw = x1 - x0 + 1, bd = z1 - z0 + 1;
        if (bw < 2 || bd < 2 || bw > 26 || bd > 26) continue;
        if (comp.length / (bw * bd) < 0.75) continue;          // must be a solid block
        // Rock outcrops and cliff blocks on wild routes form solid tile
        // rectangles too — but they paint in wall/rock tones. That's terrain,
        // not architecture: leave them to the cliff extruder.
        let wallish = 0;
        for (const i2 of comp) {
          const cl = cells[i2];
          if (cl === 'wall-low' || cl === 'wall-high' || cl === 'rock') wallish++;
        }
        if (wallish / comp.length >= 0.78) continue;   // grey-roofed houses stay; pure rock goes
        let mr = 0, mg = 0, mb = 0;
        for (const i2 of comp) { const cc = cellColors[i2]; mr += cc[0]; mg += cc[1]; mb += cc[2]; }
        const n = comp.length;
        // Tiny 3×2 patches (flowerbeds, planters) aren't buildings — real
        // structures in this game are at least 3×3.
        if (comp.length < 9 || bw < 3 || bd < 3) continue;
        const tint = new THREE.Color(mr / n / 255, mg / n / 255, mb / n / 255)
          .lerp(new THREE.Color(0xffffff), 0.45).getHex();
        for (let zz = z0; zz <= z1; zz++) {
          for (let xx = x0; xx <= x1; xx++) cells[zz * cols + xx] = 'building';
        }
        buildings.push({ x: x0, z: z0, w: bw, d: bd, tint });
      }
    }
  }

  // Second pass: buildings painted as scene overlays never reach the tile grid,
  // so also scan the artwork for busy blocks that aren't already plots.
  // OPT-IN: only where there is evidence of a town (authoritative plots or
  // tile-grid buildings) — wild routes' busy mountain/cave shading otherwise
  // sprouts phantom buildings all over the field.
  const urbanEvidence = knownPlots.length > 0 || buildings.length >= 2;
  if (!interior && !cavey && !onlyNamedBuildings && urbanEvidence) {
    // Seeds: busy cells (window grids, roof tiling, signage) sitting on
    // otherwise walkable ground.
    const cand = new Uint8Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      const cell = cells[i];
      if ((cell === 'flat' || cell === 'rock') && cellVar[i] > 620) cand[i] = 1;
    }
    const seen = new Uint8Array(cols * rows);
    const colorDist = (a: [number, number, number], b: [number, number, number]) =>
      Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (!cand[idx] || seen[idx]) continue;
        // BFS over seed cells first…
        const queue = [idx];
        const comp: number[] = [];
        seen[idx] = 1;
        while (queue.length) {
          const i2 = queue.pop()!;
          comp.push(i2);
          const cx = i2 % cols, cz = (i2 / cols) | 0;
          for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]] as const) {
            if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
            const ni = nz * cols + nx;
            if (cand[ni] && !seen[ni]) { seen[ni] = 1; queue.push(ni); }
          }
        }

        // …then grow into the building's uniform wall interior: neighbouring
        // cells whose colour matches the component's average. Without this a
        // facade is detected only where its windows are, splitting one
        // building into thin strips.
        let ar = 0, ag = 0, ab = 0;
        for (const i2 of comp) { const cc = cellColors[i2]; ar += cc[0]; ag += cc[1]; ab += cc[2]; }
        const mean: [number, number, number] = [ar / comp.length, ag / comp.length, ab / comp.length];
        const grow = [...comp];
        let guard = 0;
        while (grow.length && guard++ < 4000) {
          const i2 = grow.pop()!;
          const cx = i2 % cols, cz = (i2 / cols) | 0;
          for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]] as const) {
            if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
            const ni = nz * cols + nx;
            if (seen[ni]) continue;
            const cell = cells[ni];
            if (cell !== 'flat' && cell !== 'rock') continue;
            if (colorDist(cellColors[ni], mean) > 70) continue;
            seen[ni] = 1;
            comp.push(ni);
            grow.push(ni);
          }
        }
        // bbox + fill gate
        let x0 = cols, z0 = rows, x1 = -1, z1 = -1;
        for (const i2 of comp) {
          const cx = i2 % cols, cz = (i2 / cols) | 0;
          if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
          if (cz < z0) z0 = cz; if (cz > z1) z1 = cz;
        }
        const bw = x1 - x0 + 1, bd = z1 - z0 + 1;
        if (bw >= 3 && bd >= 3 && bw <= 24 && bd <= 24 && comp.length / (bw * bd) >= 0.5) {
          let mr = 0, mg = 0, mb = 0;
          for (const i2 of comp) { const cc = cellColors[i2]; mr += cc[0]; mg += cc[1]; mb += cc[2]; }
          const n = comp.length;
          const tint = new THREE.Color(mr / n / 255, mg / n / 255, mb / n / 255)
            .lerp(new THREE.Color(0xffffff), 0.45).getHex();
          for (let zz = z0; zz <= z1; zz++) {
            for (let xx = x0; xx <= x1; xx++) cells[zz * cols + xx] = 'building';
          }
          buildings.push({ x: x0, z: z0, w: bw, d: bd, tint });
        }
      }
    }
  }

  // ── Erase the flat 2D building art under every plot ──
  // The painted map bakes buildings (walls, roofs, windows) into the ground.
  // Once a plot becomes a real 3D volume, that flat artwork would still show
  // around/through it, so we repaint each footprint with the ground tone
  // sampled just outside it (pavement/plaza), padded upward to also wipe the
  // roof art that overhangs the footprint in the 2D projection.
  if (!interior && buildings.length && !preservePaintedGround3D) {
    const gctx = ground.getContext('2d');
    if (gctx) {
      const sampleGround = (b: { x: number; z: number; w: number; d: number }): string => {
        const cands: [number, number][] = [];
        for (let k = 1; k <= 3; k++) {
          cands.push([b.x - k, b.z + b.d + k], [b.x + b.w + k, b.z + b.d + k],
                     [b.x + (b.w >> 1), b.z + b.d + k], [b.x - k, b.z + (b.d >> 1)]);
        }
        for (const [x, z] of cands) {
          const cx = Math.floor(x), cz = Math.floor(z);
          if (cx < 0 || cz < 0 || cx >= cols || cz >= rows) continue;
          if (cells[cz * cols + cx] === 'building') continue;
          const [r0, g0, b0] = cellColors[cz * cols + cx];
          return `rgb(${Math.round(r0)},${Math.round(g0)},${Math.round(b0)})`;
        }
        return '#9a9484';
      };
      for (const b of buildings) {
        // Mountain footprints sit inside a sea of other mountain tiles, so sampling a
        // neighbour would just repaint mountain (leaving the 2D mountain visible). Wipe
        // them to a neutral earthy ground so only the 3D range shows.
        // Prefer the open ground actually bordering the range (snow, sand, moss)
        // so its footprint blends into the map; the neutral tone is the fallback.
        const rangeGround = (): string => {
          let sr = 0, sg = 0, sb = 0, n = 0;
          for (let zz = b.z - 1; zz <= b.z + b.d; zz++) {
            for (let xx = b.x - 1; xx <= b.x + b.w; xx++) {
              const inside = xx >= b.x && xx < b.x + b.w && zz >= b.z && zz < b.z + b.d;
              if (inside || xx < 0 || zz < 0 || xx >= cols || zz >= rows) continue;
              const cell = cells[zz * cols + xx];
              if (cell !== 'flat' && cell !== 'grass') continue;
              const cc = cellColors[zz * cols + xx];
              sr += cc[0]; sg += cc[1]; sb += cc[2]; n++;
            }
          }
          if (n < 2) return snowy ? '#dfe7ec' : '#6f7a5c';
          return `rgb(${Math.round(sr / n)},${Math.round(sg / n)},${Math.round(sb / n)})`;
        };
        const fillStyle = b.model === 'mountainrange' ? (snowy ? '#c7dae9' : rangeGround()) : sampleGround(b);
        // 2D roofs overhang upward; the painted DOOR / steps / red-cross sign sits
        // at the bottom edge and often spills a tile below and to the sides. Pad the
        // wipe in every direction so no "ghost entrance" of the old flat art peeks
        // out around the 3D building (Pokémon Centers were showing a second doorway).
        // Mountain tiles paint their rock art inside the tile, so their wipe is
        // tile-exact: the building-sized padding repainted the walkable path
        // and grass beside every range with the mountain's fill colour.
        const tight = b.model === 'dolmen' || b.model === 'mountainrange';
        const padTop = tight ? 0.18 : 2.2;
        const padBottom = tight ? 0.18 : 1.2;
        const padSide = tight ? 0.18 : 0.7;
        const cMin = Math.max(0, Math.floor(b.x - padSide));
        const cMax = Math.min(cols - 1, Math.ceil(b.x + b.w + padSide) - 1);
        const rMin = Math.max(0, Math.floor(b.z - padTop));
        const rMax = Math.min(rows - 1, Math.ceil(b.z + b.d + padBottom) - 1);
        gctx.fillStyle = fillStyle;
        for (let rr = rMin; rr <= rMax; rr++) {
          for (let cc = cMin; cc <= cMax; cc++) {
            // Never paint building concrete/sidewalk wipe over river/pond water tiles!
            if (cells[rr * cols + cc] === 'water') continue;
            gctx.fillRect(cc * sx, rr * sy, sx + 1, sy + 1);
          }
        }
      }
      tex.needsUpdate = true;
    }
  }

  // ── Erase the flat 2D tree art under opted-in tree tiles ──
  // treeTileIds3D grows real 3D trees, but (unlike mountains) the scene's painted
  // pine/tree sprites stay baked into the ground and peek out from under the 3D
  // canopy. Wipe each such cell to the surrounding ground tone: street trees on
  // pavement sample the road; a dense forest whose neighbours are all trees falls
  // back to a forest-floor tone (snow on frosted passes).
  //
  // This used to run only for scenes that published treeTileIds3D, so on every
  // other map the colour classifier grew a 3D tree directly on top of its own
  // flat painted tree, and scene-pinned props (palms, pines, rocks) stood on
  // their 2D icon. Every cell that receives a 3D tree, a forced boulder or a
  // pinned nature prop is wiped now, declared or not.
  if (!interior && !flatTerrain3D && !preservePaintedGround3D) {
    const gctx = ground.getContext('2d');
    if (gctx) {
      const treeIds = new Set(tileMap ? treeTileIds3D : []);
      const propCell = new Uint8Array(cols * rows);
      for (const p of propPlots) {
        if (p.kind !== 'tree' && p.kind !== 'pine' && p.kind !== 'palm' && p.kind !== 'cherry' && p.kind !== 'rock') continue;
        const pc = Math.floor(p.x), pr = Math.floor(p.y);
        if (pc >= 0 && pr >= 0 && pc < cols && pr < rows) propCell[pr * cols + pc] = 1;
      }
      const wiped = (cc: number, rr: number) => {
        const i = rr * cols + cc;
        return treeIds.has(tileMap?.[rr]?.[cc] as number)
          || cells[i] === 'tree' || cells[i] === 'pine' || forcedRock[i] === 1 || propCell[i] === 1;
      };
      const isTreeCell = (cc: number, rr: number) =>
        cc >= 0 && rr >= 0 && cc < cols && rr < rows && wiped(cc, rr);
      const floorFallback = snowy ? '#dfe7ec' : '#40632f';
      const sampleFloor = (c: number, r: number): string => {
        for (let k = 1; k <= 4; k++) {
          for (const [cc, rr] of [[c - k, r], [c + k, r], [c, r + k], [c, r - k], [c + k, r + k], [c - k, r + k]] as [number, number][]) {
            if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
            const cell = cells[rr * cols + cc];
            // Only open ground is a valid repaint tone: a neighbouring wall,
            // pond or boulder would stamp its own colour under the tree.
            if (isTreeCell(cc, rr) || cell === 'building' || cell === 'water'
                || cell === 'wall-low' || cell === 'wall-high' || cell === 'rock') continue;
            const [r0, g0, b0] = cellColors[rr * cols + cc];
            return `rgb(${Math.round(r0)},${Math.round(g0)},${Math.round(b0)})`;
          }
        }
        // No open ground nearby (a sea rock, a tree on an islet): take whatever
        // un-wiped surface surrounds it rather than stamping a green square
        // into the middle of the water.
        for (const [cc, rr] of [[c - 1, r], [c + 1, r], [c, r + 1], [c, r - 1]] as [number, number][]) {
          if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
          const cell = cells[rr * cols + cc];
          if (isTreeCell(cc, rr) || cell === 'building' || cell === 'wall-low' || cell === 'wall-high') continue;
          const [r0, g0, b0] = cellColors[rr * cols + cc];
          return `rgb(${Math.round(r0)},${Math.round(g0)},${Math.round(b0)})`;
        }
        return floorFallback;
      };
      // Pad the wipe slightly upward: painted pines are drawn taller than their
      // tile, so their crown overhangs the cell above along a forest edge.
      const padTop = 0.55;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!wiped(c, r)) continue;
          gctx.fillStyle = sampleFloor(c, r);
          gctx.fillRect(c * sx, Math.max(0, (r - padTop) * sy), sx + 1, (1 + padTop) * sy + 1);
        }
      }
      tex.needsUpdate = true;
    }
  }

  // Suppress overlapping plots — known plots come first, so heuristic
  // re-detections of the same building (or fragments inside it) are dropped.
  {
    const kept: typeof buildings = [];
    for (const b of buildings) {
      let overlapped = false;
      for (const k of kept) {
        const ix = Math.max(0, Math.min(b.x + b.w, k.x + k.w) - Math.max(b.x, k.x));
        const iz = Math.max(0, Math.min(b.z + b.d, k.z + k.d) - Math.max(b.z, k.z));
        if ((ix * iz) / (b.w * b.d) > 0.35) { overlapped = true; break; }
      }
      if (!overlapped) kept.push(b);
    }
    buildings.length = 0;
    buildings.push(...kept);
  }

  let nTree = 0, nGrass = 0, nFlower = 0, nRock = 0;
  for (let i = 0; i < cols * rows; i++) {
    const cell = cells[i];
    if (cell === 'tree' || cell === 'pine') nTree++;
    else if (cell === 'grass') nGrass++;
    else if (cell === 'flower') nFlower++;
    else if (cell === 'rock') nRock++;
  }

  const canopy = /Chilbo/.test(sceneKey) ? 0xd35c36 : /Geumgang|HanRiver/.test(sceneKey) ? 0xf798b3 :
    /Forest|Route5/.test(sceneKey) ? 0x46915c : 0x57a453;
  const trees: InstancedProp = snowy ? makePines(nTree + 8) : makeTrees(nTree + 8,canopy);
  const safeGrassDensity = Math.max(0, Math.min(6, grassDensity3D));
  const grassCapacity = Math.ceil(nGrass * safeGrassDensity) + 8;
  const grass = snowy
    ? makeGrassTufts(grassCapacity, 0x5f8769, true)
    : makeGrassTufts(grassCapacity, grassTone3D);
  const flowers = makeFlowers(nFlower * 2 + 8);
  const rocks = makeRocks(nRock + 8);
  const walls = new WallBuilder();


  primeProps();
  const rnd = mulberry(12345);

  // Merge horizontal runs of wall cells into single blocks; place props per cell.
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const cell = cells[r * cols + c];
      if (cell === 'wall-high' || cell === 'wall-low') {
        let run = c;
        const kind = cell;
        while (run < cols && cells[r * cols + run] === kind) run++;
        const [rr, gg, bb] = cellColors[r * cols + ((c + run - 1) >> 1)];
        const color = (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb);
        const isEdge = r === 0 || r === rows - 1 || c === 0 || run === cols;
        let h = kind === 'wall-high' ? (isEdge ? 2.6 : 2.0) : 1.25;
        // Inside rooms and caves a static, angled camera can't see over tall
        // walls, so the player vanishes behind them. Keep interior/cave walls
        // low (a diorama look) so the character is always visible.
        if (interior || classifyCavey) h = Math.min(h, isEdge ? 1.0 : 0.7);
        // clearSight3D outdoor scenes now raise hills/mountains in 3D too (user opted into
        // "trees + mountains everywhere"); cap the height a little so the character stays
        // visible against the static camera even where the painted terrain is a tall ridge.
        else if (clearSight3D) h = Math.min(h, isEdge ? 2.2 : 1.5);
        // flatTerrain3D scenes (cramped dark caves) raise NOTHING — the painted 2D
        // tile stays on the ground so no black wall ever hides the player.
        if (!flatTerrain3D) walls.add(c, r, run, r + 1, h, color === 0 ? 0x1c1a24 : color);
        c = run;
        continue;
      }
      if (cell === 'water') { c++; continue; }
      const cx = c + 0.5, cz = r + 0.5;
      if (flatTerrain3D) { c++; continue; }   // cramped caves stay flat: no props/foliage either
      // Formerly clearSight3D scenes skipped ALL foliage, leaving flat painted trees on the
      // 3D ground. They now grow real 3D trees/grass/flowers/rocks like every other scene
      // (user opted into "trees everywhere"), trading a little sight-line for a fuller world.
      switch (cell) {
        case 'tree': case 'pine':
          if (interior) break;
          {
            const x = cx + (rnd() - 0.5) * 0.3;
            const z = cz + (rnd() - 0.5) * 0.3;
            const rot = rnd() * Math.PI * 2;
            {
              if (kinds[r*cols+c]==='PALM') {
                const palm=makePalmTree(r*cols+c);
                palm.position.set(x,0,z);
                palm.scale.setScalar(.8);
                group.add(palm);
              } else trees.place(x, z, .89 + rnd() * .39, rot);
            }
          }
          break;
        case 'grass':
          if (interior) break;
          {
            const whole = Math.floor(safeGrassDensity);
            const count = whole + (rnd() < safeGrassDensity - whole ? 1 : 0);
            for (let i = 0; i < count; i++) {
              grass.place(cx + (rnd() - 0.5) * 0.72, cz + (rnd() - 0.5) * 0.72, 0.72 + rnd() * 0.45, rnd() * Math.PI);
            }
          }
          break;
        case 'flower':
          if (interior) break;
          flowers.place(cx + (rnd() - 0.5) * 0.5, cz + (rnd() - 0.5) * 0.5, 0.8 + rnd() * 0.5, rnd() * Math.PI);
          break;
        case 'rock': {
          // Boulders only in real rocky AREAS — thin grey strips (curbs, road
          // edges) share the color but have few same-class neighbors. Wide grey
          // roads DO have many neighbors, so also require the cell to carry
          // genuine surface texture: painted asphalt is a flat single colour
          // (near-zero variance) while real rock artwork is speckled/rough.
          // This keeps gravel off city roads (e.g. 소올/Capitol) everywhere.
          let rockNeighbors = 0;
          for (let dz = -1; dz <= 1; dz++) {
            for (let dxx = -1; dxx <= 1; dxx++) {
              if (!dxx && !dz) continue;
              const nx = c + dxx, nz = r + dz;
              if (nx >= 0 && nz >= 0 && nx < cols && nz < rows && cells[nz * cols + nx] === 'rock') rockNeighbors++;
            }
          }
          const rough = cellVar[r * cols + c] > 300;
          if (forcedRock[r * cols + c] && !interior) {
            // A scene-declared solid rock tile: always one boulder, centred, so
            // the 3D obstacle matches the tile the player actually collides with.
            rocks.place(cx, cz, 1.25 + rnd() * 0.35, rnd() * Math.PI * 2);
          } else if (!noRocks3D && !interior && rough && rockNeighbors >= 4 && rnd() > 0.72) {
            const x = cx + (rnd() - 0.5) * 0.4;
            const z = cz + (rnd() - 0.5) * 0.4;
            const rot = rnd() * Math.PI * 2;
            rocks.place(x, z, 0.7 + rnd() * 0.6, rot);
          }
          break;
        }
        default: break;
      }
      c++;
    }
  }

  trees.finalize(); grass.finalize(); flowers.finalize(); rocks.finalize();
  for (const m of [...grass.meshes, ...flowers.meshes]) m.userData.noShadow = true;
  for (const p of [...trees.meshes, ...grass.meshes, ...flowers.meshes, ...rocks.meshes]) group.add(p);
  const grassMotion = grass.placements.map((_, i) => ({
    phase: i * 1.618,
    age: 99,
    near: false,
    dirX: 0,
    dirZ: 1,
    pitch: 0,
    roll: 0,
  }));
  // Grass interaction is local to the player, so index clumps in coarse cells
  // instead of running trigonometry across every tuft on a large route each
  // frame. Recently kicked clumps remain active until they settle naturally.
  const grassBucketSize = 3;
  const grassBuckets = new Map<string, number[]>();
  const grassBucketKey = (x: number, z: number) => `${Math.floor(x / grassBucketSize)}:${Math.floor(z / grassBucketSize)}`;
  grass.placements.forEach((p, i) => {
    const key = grassBucketKey(p.x, p.z);
    const bucket = grassBuckets.get(key);
    if (bucket) bucket.push(i);
    else grassBuckets.set(key, [i]);
  });
  const activeGrass = new Set<number>();
  let lastGrassPlayer: { x: number; z: number } | null = null;
  const wallMesh = walls.build();
  if (wallMesh) group.add(wallMesh);

  // ── Buildings ──
  // If generated building models are available they're placed on the detected
  // plots (deterministically chosen, fitted to the footprint); otherwise the
  // engine extrudes facade+roof volumes from the original painted art.
  const blockers: { node: THREE.Object3D; r: number; fade: number }[] = [];
  const pendingProps: { group: THREE.Group; fallback: THREE.Group; def: import('./PropModels').PropDef; b: typeof buildings[number]; h: number; rot: number }[] = [];

  /** An ordinary town building for a plot that names no model of its own. */
  const extrudeBuilding = (b: typeof buildings[number], into: THREE.Object3D) => {
    const block = makeCityBlock(b.w, b.d, plotHeight(b.w, b.d), b.x * 31 + b.z * 17 + b.w * 7 + b.d * 13, snowy, /Pyeongyang|Kaesong|Sinuiju|Hamhung|Northern|Nosdan/i.test(sceneKey));
    into.add(block);
  };

  /** A recognisable three-stone dolmen while its authored Draco GLB decodes.
   *  Using the normal building extrusion here produced a concrete house for a
   *  few seconds (or permanently when the decoder was missing). */
  const makeDolmenFallback = (w: number, d: number): THREE.Group => {
    const root = new THREE.Group();
    const stone = new THREE.MeshToonMaterial({ color: 0x736d64, gradientMap: toonRamp() });
    const legW = Math.max(0.18, w * 0.2);
    const legH = Math.max(0.48, Math.min(w, d) * 0.62);
    const legD = Math.max(0.28, d * 0.52);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(legW, legH, legD), stone);
      leg.position.set(side * w * 0.27, legH / 2, 0);
      leg.rotation.z = side * 0.045;
      root.add(leg);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, Math.max(0.2, legH * 0.3), d * 0.78), stone);
    cap.position.y = legH + Math.max(0.1, legH * 0.15);
    cap.rotation.set(-0.035, 0.06, 0.025);
    root.add(cap);
    return root;
  };

  const gymModelIds = new Set([
    'gym', 'dojo', 'dolmoe-pokemon-gym', 'lanterngym', 'tidalgym',
    'templegym', 'sunrisegym',
  ]);

  /** Recognisable, colourful gym exterior used only while the authored model is
   *  decoding or when WebGL cannot load it. It must never resemble the old
   *  neutral concrete box that made every city's gym look identical. */
  const makeGymFallback = (w: number, d: number, model: string): THREE.Group => {
    const root = new THREE.Group();
    const palette: Record<string, [number, number, number]> = {
      gym: [0x6c4f86, 0x432f57, 0xf2c94c],
      dojo: [0x9b5b36, 0x4a2d24, 0xffc66d],
      'dolmoe-pokemon-gym': [0x8a7658, 0x4b4035, 0xe0c58e],
      lanterngym: [0xa83f78, 0x512044, 0xffd166],
      tidalgym: [0x2c88a8, 0x17475d, 0x8ce7ff],
      templegym: [0x4f8553, 0x264a32, 0xf0b85a],
      sunrisegym: [0x3566a8, 0x26375d, 0xffe05a],
    };
    const [wallColor, roofColor, accentColor] = palette[model] ?? palette.gym;
    const wall = new THREE.MeshToonMaterial({ color: wallColor, gradientMap: toonRamp() });
    const dark = new THREE.MeshToonMaterial({ color: roofColor, gradientMap: toonRamp() });
    const accent = new THREE.MeshToonMaterial({ color: accentColor, gradientMap: toonRamp() });
    const bodyH = Math.max(2.6, Math.min(4.2, Math.min(w, d) * 0.68));
    const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, bodyH, d * 0.84), wall);
    body.position.y = bodyH / 2;
    root.add(body);
    const roof = new THREE.Mesh(makeHipRoofGeometry(w * 1.04, d * 0.96, Math.max(0.85, bodyH * 0.38)), dark);
    roof.position.y = bodyH;
    root.add(roof);
    const portico = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, bodyH * 0.62, 0.34), dark);
    portico.position.set(0, bodyH * 0.31, d * 0.46);
    root.add(portico);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, bodyH * 0.7, 10), accent);
      pillar.position.set(side * w * 0.31, bodyH * 0.35, d * 0.43);
      root.add(pillar);
    }
    const sign = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.14, Math.min(w, d) * 0.14, 0.09, 32), accent);
    sign.rotation.x = Math.PI / 2;
    sign.position.set(0, bodyH * 0.72, d * 0.445);
    root.add(sign);
    const signBand = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, d) * 0.27, 0.055, 0.11), dark);
    signBand.position.set(0, bodyH * 0.72, d * 0.49);
    root.add(signBand);
    return root;
  };

  /** Traditional shrine silhouette that survives asset/network/GPU failures.
   *  It is deliberately timber-and-tile, never the neutral concrete extrusion. */
  const makeShrineFallback = (w: number, d: number): THREE.Group => {
    const root = new THREE.Group();
    const timber = new THREE.MeshToonMaterial({ color: 0x8e3f2f, gradientMap: toonRamp() });
    const plaster = new THREE.MeshToonMaterial({ color: 0xe7d6aa, gradientMap: toonRamp() });
    const roofMat = new THREE.MeshToonMaterial({ color: 0x24483a, gradientMap: toonRamp() });
    const stone = new THREE.MeshToonMaterial({ color: 0x817a6d, gradientMap: toonRamp() });
    const baseH = Math.max(0.18, Math.min(w, d) * 0.07);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, baseH, d * 0.82), stone);
    base.position.y = baseH / 2;
    root.add(base);
    const hallH = Math.max(2.1, Math.min(3.2, Math.min(w, d) * 0.58));
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, hallH, d * 0.66), plaster);
    hall.position.y = baseH + hallH / 2;
    root.add(hall);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, hallH * 1.04, 8), timber);
      pillar.position.set(side * w * 0.31, baseH + hallH * 0.52, d * 0.34);
      root.add(pillar);
    }
    const roof = new THREE.Mesh(makeHipRoofGeometry(w, d * 0.86, Math.max(0.45, hallH * 0.44)), roofMat);
    roof.position.y = baseH + hallH;
    root.add(roof);
    const gateTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.13, 0.16), roofMat);
    gateTop.position.set(0, baseH + hallH * 0.72, d * 0.45);
    root.add(gateTop);
    return root;
  };

  /** Colour-coded volumetric placeholder for a named authored building. The
   *  authored GLB replaces it atomically once validated; until then the player
   *  still sees a readable home/shop/landmark instead of a concrete cuboid. */
  const makeThemedBuildingFallback = (w: number, d: number, def: import('./PropModels').PropDef, doorOffsetX = 0): THREE.Group => {
    if (def.id === 'pokecenter') return makePokemonCenter(w, d, doorOffsetX);
    if (def.id === 'mart') return makePokeMart(w, d, doorOffsetX);
    if (def.id === 'dolmen') return makeDolmenFallback(w, d);
    if (gymModelIds.has(def.id)) return makeGymFallback(w, d, def.id);
    if (def.tags?.includes('shrine')) return makeShrineFallback(w, d);
    if (def.tags?.includes('traditional') || def.id === 'hanok' || def.id === 'pinehouse') {
      return makeHanokPalace(w, d);
    }

    const root = new THREE.Group();
    const isShop = def.tags?.some(tag => ['shop', 'market', 'bath'].includes(tag)) ?? false;
    const isLandmark = def.tags?.some(tag => ['landmark', 'hall', 'pavilion', 'station', 'lab', 'village'].includes(tag)) ?? false;
    let hash = 0;
    for (const ch of def.id) hash = ((hash * 31) + ch.charCodeAt(0)) >>> 0;
    const palettes = isShop
      ? [[0xd76a42, 0x60382d, 0xffd76a], [0x3d82a8, 0x24465d, 0x8ee9ff], [0x6e9c55, 0x345336, 0xffd57a]]
      : isLandmark
        ? [[0xb99a69, 0x394e62, 0xf2d18a], [0x8a6aa6, 0x3d3154, 0xf4c8ff], [0x5a8c78, 0x29493f, 0xe9c46a]]
        : [[0xc99668, 0x6a4935, 0xf2d59b], [0x9d7660, 0x4f3c35, 0xe8be78], [0x6f91a8, 0x344c5d, 0xe5d19a]];
    const [wallColor, roofColor, accentColor] = palettes[hash % palettes.length]!;
    const wall = new THREE.MeshToonMaterial({ color: wallColor, gradientMap: toonRamp() });
    const roofMat = new THREE.MeshToonMaterial({ color: roofColor, gradientMap: toonRamp() });
    const accent = new THREE.MeshToonMaterial({ color: accentColor, gradientMap: toonRamp() });
    const h = Math.max(2.5, Math.min(isLandmark ? 4.8 : 3.45, plotHeight(w, d)));
    const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h, d * 0.84), wall);
    body.position.y = h / 2;
    root.add(body);
    const roof = new THREE.Mesh(makeHipRoofGeometry(w * 1.04, d * 0.96, Math.max(0.76, Math.min(w, d) * 0.28)), roofMat);
    roof.position.y = h;
    root.add(roof);
    const doorH = Math.max(1.52, Math.min(2.05, h * 0.52));
    const door = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.56, w * 0.2), doorH, 0.12), roofMat);
    door.position.set(0, doorH / 2, d * 0.43);
    root.add(door);
    for (const side of [-1, 1]) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.3, w * 0.15), h * 0.22, 0.08), accent);
      window.position.set(side * w * 0.28, h * 0.58, d * 0.425);
      root.add(window);
    }
    return root;
  };

  // Generic building GLBs (house/hanok/…) were being stamped onto EVERY detected
  // footprint, so the same one or two models blanketed every town — hanok and
  // plain houses everywhere. Until per-city, purpose-built models exist (and a
  // way to match them to the right footprint, e.g. a red-roofed Pokémon Center),
  // the default is the procedural facade+roof extruded straight from each
  // scene's own painted art, which keeps every city looking like itself. Flip
  // USE_GENERIC_BUILDING_GLBS back on once tagged per-building models land.
  // Generic building GLBs (house/hanok/…) were being stamped onto EVERY detected
  // footprint, so the same one or two models blanketed every town. So a footprint
  // only gets a GLB when the SCENE names a specific model for it (b.model — e.g.
  // Waterfall City's home / rival / lab / Pokémon Center published via
  // scene.buildingPlots). Every other footprint falls back to the procedural
  // facade+roof extruded straight from that scene's own painted art, so each
  // city keeps looking like itself.
  // Regional pool of generic Higgsfield buildings for model-less footprints,
  // replacing the old facade-texture box extrusion. Picked deterministically per
  // footprint so each city stays stable between loads.
  const genericRegion = env === 'snow' ? 'gen-snow'
    : /Pyeongyang|Kaesong|Sinuiju|Hamhung|Northern|Nosdan/i.test(sceneKey) ? 'gen-north'
    : /Jeju|Sunrise|Haean|Wonsan|Coast|Beach|Harbor|Ferry|Port|Island/i.test(sceneKey) ? 'gen-coast'
    : /Capitol|Sudo|Seoul|Metro|DeptStore/i.test(sceneKey) ? 'gen-city'
    : 'gen-town';
  const genericDefs = propsFor('building').filter(d => d.tags?.includes(genericRegion));
  const placeGenericBuilding = (b: typeof buildings[number]): boolean => {
    // Capital streets are mid-rise: one cottage stretched over a city plot reads as a toy
    if (genericRegion === 'gen-city' || (genericRegion === 'gen-north' && b.w * b.d >= 20)) return false;
    const gdef = pickProp(genericDefs, b.x * 31 + b.z * 17 + Math.round(b.w * 7 + b.d * 13));
    if (!gdef) return false;
    const holder = new THREE.Group();
    holder.name = `building:${gdef.id}`;
    holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
    group.add(holder);
    const fallback = new THREE.Group();
    extrudeBuilding(b, fallback);
    holder.add(fallback);
    pendingProps.push({ group: holder, fallback, def: gdef, b, h: plotHeight(b.w, b.d), rot: 0 });
    blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
    return true;
  };
  for (const b of buildings) {
    // The 노스단 approach names its original painted four-storey facade. Build
    // that exact single structure procedurally instead of composing several
    // unrelated generic landmark GLBs.
    if (b.model === 'nosdan-hq' && !propById('nosdan-hq')) {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      holder.add(makeNosdanHQ(b.w, b.d));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    // The southern Onnuri League hall is reproduced from its painted 2D palace
    // (LeaguePlazaScene.drawPalace) rather than a generic landmark GLB.
    // The Onnuri League hall — a bespoke reconstruction of the courtyard's own 2D
    // palace art, built symmetrically about its centre so the facade stays one
    // flat mass with no end standing proud of the wall.
    if (b.model === 'onnuri-league' && !propById('onnuri-league')) {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      holder.add(makeOnnuriLeague(b.w, b.d));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    if (b.model === 'hanok-palace') {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      holder.add(makeHanokPalace(b.w, b.d));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    // The northern capital's grand granite palace (Gwanmunseong) — a bespoke
    // procedural landmark so it renders as a majestic hall on every device,
    // never the flat grey box a disabled 'palace' GLB would fall back to.
    if (b.model === 'grand-palace' && !propById('grand-palace')) {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      holder.add(makeGrandPalace(b.w, b.d));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    // The Seorae ice gym (서리종 체육관) — a bespoke glacier-blue hall with a
    // crystal spire and golden frost-bell, guaranteed on every device instead of
    // the old shrine GLB fallback.
    if (b.model === 'frostgym') {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      const procedural = makeFrostGym(b.w, b.d);
      holder.add(procedural);
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      // Higgsfield Frostbell Gym GLB (door centred on +z) replaces the
      // procedural hall once loaded; the hall stays as the offline fallback.
      const hq = propById('frostgym');
      if (hq) {
        holder.name = `building:${hq.id}`;
        b.holder = holder;
        pendingProps.push({ group: holder, fallback: procedural, def: hq, b, h: plotHeight(b.w, b.d), rot: 0 });
      }
      continue;
    }
    // A scenic 3D mountain range backdrop in place of flat painted 2D mountains.
    // No fade-blocker: it sits at the map edge, behind all gameplay.
    if (b.model === 'mountainrange') {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      const mtnRange = makeMountainRange(b.w, b.d, snowy, b.z * cols + b.x);
      mtnRange.traverse(n => { n.userData.noShadow = true; });
      holder.add(mtnRange);
      group.add(holder);
      continue;
    }
    // Use clean procedural exteriors for all Pokémon Centers and Poké Marts:
    // the legacy generated pokecenter.glb / mart.glb assets contain stray white
    // and dark exterior mesh fragments that spill outside the building plot.
    if (b.model === 'townhall' && !propById('townhall')) {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      const safeW = Math.max(1, b.w - 0.55);
      const safeD = Math.max(1, b.d - 0.55);
      const doorOffsetX = b.doorCol !== undefined ? (b.doorCol + 0.5) - (b.x + b.w / 2) : 0;
      holder.add(makeTownHall(safeW, safeD, doorOffsetX));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    if (
      b.model === 'pokecenter' || b.model === 'pokecenter-procedural' ||
      b.model === 'mart' || b.model === 'mart-procedural'
    ) {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      // Both procedural roofs have a 0.7-unit overhang. Inset the body by the
      // same amount so even the eaves remain inside the road-cleared plot.
      const safeW = Math.max(1, b.w - 0.7);
      const safeD = Math.max(1, b.d - 0.7);
      const doorOffsetX = b.doorCol !== undefined ? (b.doorCol + 0.5) - (b.x + b.w / 2) : 0;
      const isCenter = b.model.startsWith('pokecenter');
      const procedural = isCenter
        ? makePokemonCenter(safeW, safeD, doorOffsetX)
        : makePokeMart(safeW, safeD, doorOffsetX);
      holder.add(procedural);
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      // Higgsfield Center / Mart GLBs (door centred on the +z facade) replace the
      // procedural shell once loaded; the shell stays as the loading/offline fallback.
      const hq = propById(isCenter ? 'pokecenter' : 'mart');
      if (hq) {
        holder.name = `building:${hq.id}`;
        b.holder = holder;
        pendingProps.push({ group: holder, fallback: procedural, def: hq, b, h: plotHeight(b.w, b.d), rot: 0 });
      }
      continue;
    }
    const def = b.model ? propById(b.model) : null;
    if (def) {
      const holder = new THREE.Group();
      holder.name = `building:${def.id}`;
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      b.holder = holder;
      const h = plotHeight(b.w, b.d);
      const cachedModel = getProp(def);
      if (cachedModel) {
        const box = new THREE.Box3().setFromObject(cachedModel);
        const size = new THREE.Vector3();
        box.getSize(size);
        const fitXZ = Math.min(
          (b.w + 0.55) / Math.max(0.001, size.x),
          (b.d + 0.42) / Math.max(0.001, size.z),
          h,
        );
        const fitY = Math.min(h * 1.15, fitXZ * 1.12);
        cachedModel.scale.multiply(new THREE.Vector3(fitXZ, fitY, fitXZ));
        holder.add(cachedModel);
        group.add(holder);
        blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
        continue;
      }
      // Never expose an empty plot while a large GLB streams in. A category-
      // specific 3D building remains visible if decoding fails; no named model
      // is ever represented by the old neutral concrete extrusion.
      const fallback = makeThemedBuildingFallback(b.w, b.d, def);
      holder.add(fallback);
      group.add(holder);
      // Named landmark buildings face the street (door side toward +z / camera)
      // rather than a random hash rotation.
      pendingProps.push({ group: holder, fallback, def, b, h, rot: 0 });
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    // A named remote GLB may be intentionally disabled on a memory-constrained
    // device (mobile) or absent from the registry. Pokémon Centers and Marts get a
    // purpose-built procedural exterior so they stay recognizable (red-cross / blue
    // sign) instead of collapsing to a generic grey box.
    if (b.model === 'pokecenter' || b.model === 'mart') {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      const doorOffsetX = b.doorCol !== undefined ? (b.doorCol + 0.5) - (b.x + b.w / 2) : 0;
      holder.add(b.model === 'pokecenter' ? makePokemonCenter(b.w, b.d, doorOffsetX) : makePokeMart(b.w, b.d, doorOffsetX));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    if (b.model && gymModelIds.has(b.model)) {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      holder.add(makeGymFallback(b.w, b.d, b.model));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    // Any truly unknown future model still gets a colourful authored-looking
    // 3D volume rather than the former grey concrete shell.
    if (b.model) {
      const holder = new THREE.Group();
      holder.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      holder.add(makeThemedBuildingFallback(b.w, b.d, { id: b.model, role: 'building' }));
      group.add(holder);
      blockers.push({ node: holder, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    // Explicit model-less plots are still real buildings. Named-only cities use
    // these for procedural apartments/civic blocks; previously their painted
    // footprint was erased and then skipped, leaving a permanent skyline hole.
    if (b.authored) {
      if (placeGenericBuilding(b)) continue;
      const bg = new THREE.Group();
      bg.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      group.add(bg);
      extrudeBuilding(b, bg);
      blockers.push({ node: bg, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
      continue;
    }
    // Scene wants only its named landmarks in 3D — heuristic footprints are
    // skipped, while authored plots above remain visible.
    if (onlyNamedBuildings) continue;
    if (placeGenericBuilding(b)) continue;
    const bg = new THREE.Group();
    bg.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
    group.add(bg);
    extrudeBuilding(b, bg);
    blockers.push({ node: bg, r: Math.max(b.w, b.d) / 2 + 0.6, fade: 0 });
  }

  // All 3D building models render their own native architecture without separate attached 3D door boxes.

  // ── Cozy Pokémon-town Blender diorama props (mailboxes, flower carts & shrine gates) ──
  const pendingDioramaGlbs: {
    holder: THREE.Group;
    fallback: THREE.Object3D;
    def: import('./PropModels').PropDef;
    scale: number;
    wait: number;
  }[] = [];
  const shrineAuras: THREE.Object3D[] = [];
  const isDioramaKind = (k: string): k is DioramaPropKind =>
    k === 'mailbox' || k === 'flowercart' || k === 'shrinegate' ||
    k === 'arceus_camp' || k === 'arceus_flag' || k === 'arceus_forage' ||
    k === 'arceus_ballshrine' || k === 'arceus_watchtower';

  const spawnDioramaProp = (
    kind: DioramaPropKind,
    wx: number,
    wz: number,
    scale = 1,
    rot = 0,
    color?: number,
    active = true,
  ): THREE.Group => {
    const holder = new THREE.Group();
    const fallback = kind === 'mailbox'
      ? makeDioramaMailbox()
      : kind === 'flowercart'
        ? makeDioramaFlowerCart()
        : kind === 'shrinegate'
          ? makeElementalShrineGate(color ?? 0x8fd8ff, active)
          : kind === 'arceus_camp'
            ? makeArceusBaseCamp()
            : kind === 'arceus_flag'
              ? makeArceusFastTravelFlag()
              : kind === 'arceus_forage'
                ? makeArceusApricornTumblestone()
                : kind === 'arceus_ballshrine'
                  ? makeArceusWoodenPokeballShrine()
                  : kind === 'arceus_ruinpillar'
                    ? makeArceusCelesticaRuinPillar()
                    : kind === 'arceus_villagegate'
                      ? makeArceusJubilifeVillageGate()
                      : makeArceusWardensWatchtower();
    holder.add(fallback);
    holder.position.set(wx, 0, wz);
    if (scale !== 1) holder.scale.setScalar(scale);
    if (rot) holder.rotation.y = rot;
    group.add(holder);
    const aura = fallback.getObjectByName('shrine-spirit-aura');
    if (aura) {
      holder.add(aura);
      shrineAuras.push(aura);
    }
    const glbId = kind === 'mailbox'
      ? 'poke_mailbox'
      : kind === 'flowercart'
        ? 'poke_flower_cart'
        : kind === 'shrinegate'
          ? 'sacred_shrine_gate'
          : kind === 'arceus_camp'
            ? 'arceus_base_camp'
            : kind === 'arceus_flag'
              ? 'arceus_fast_travel_flag'
              : kind === 'arceus_forage'
                ? 'arceus_apricorn_tumblestone'
                : kind === 'arceus_ballshrine'
                  ? 'arceus_wooden_pokeball_shrine'
                  : kind === 'arceus_ruinpillar'
                    ? 'arceus_celestica_ruin_pillar'
                    : kind === 'arceus_villagegate'
                      ? 'arceus_jubilife_village_gate'
                      : 'arceus_wardens_watchtower';
    const glbScale = kind === 'mailbox'
      ? 0.92
      : kind === 'flowercart'
        ? 1.18
        : kind === 'shrinegate'
          ? 2.15
          : kind === 'arceus_camp'
            ? 1.48
            : kind === 'arceus_flag'
              ? 2.15
              : kind === 'arceus_forage'
                ? 0.95
                : kind === 'arceus_ballshrine'
                  ? 1.28
                  : kind === 'arceus_ruinpillar'
                    ? 2.55
                    : kind === 'arceus_villagegate'
                      ? 2.85
                      : 3.45;
    const def = propById(glbId);
    if (def) {
      const swapTarget = fallback.getObjectByName('shrine-fallback-body') ?? fallback;
      pendingDioramaGlbs.push({ holder, fallback: swapTarget, def, scale: glbScale, wait: 0 });
    }
    return holder;
  };

  // Sacred Peak (신성봉 — Spear Pillar / Temple of Sinnoh homage): line the outer cloud-sea flanks with Blender Celestica Ruin Pillars
  if (sacredPeakNature3D && cols >= 12 && rows >= 24) {
    for (const rz of [5.5, 13.5, 22.5, 31.5]) {
      if (rz < rows - 3) {
        spawnDioramaProp('arceus_ruinpillar', 3.4, rz, 0.98, Math.PI * 0.5);
        spawnDioramaProp('arceus_ruinpillar', cols - 3.4, rz, 0.98, -Math.PI * 0.5);
      }
    }
  }

  if (!interior && !flatTerrain3D) {
    const mailboxModels = new Set(['home', 'rival', 'pinehouse', 'alpinelodge', 'hanok', 'lab', 'townhall']);
    const cartModels = new Set(['mart', 'mart-procedural', 'pokecenter', 'pokecenter-procedural', 'deptstore', 'jejumarket']);
    for (const b of buildings) {
      if (!b.model || b.w < 4 || b.d < 3) continue;
      const doorX = b.doorCol !== undefined ? b.doorCol + 0.5 : b.x + b.w * 0.5;
      const leftCornerX = b.x + 0.38;
      const rightCornerX = b.x + b.w - 0.38;
      const frontZ = b.z + b.d - 0.14;
      if (mailboxModels.has(b.model)) {
        const pickX = Math.abs(leftCornerX - doorX) >= Math.abs(rightCornerX - doorX) ? leftCornerX : rightCornerX;
        if (Math.abs(pickX - doorX) >= 1.02) {
          spawnDioramaProp('mailbox', pickX, frontZ, 0.94, pickX < doorX ? 0.14 : -0.14);
        }
      } else if (cartModels.has(b.model) && b.w >= 6) {
        const pickX = Math.abs(rightCornerX - doorX) >= Math.abs(leftCornerX - doorX) ? rightCornerX : leftCornerX;
        if (Math.abs(pickX - doorX) >= 1.35) {
          spawnDioramaProp('flowercart', pickX, frontZ, 0.92, pickX < doorX ? 0.18 : -0.18);
        }
      }
    }

    // ── Pokémon Legends: Arceus non-blocking wilderness trail-margin dressing ──
    // Placed ONLY on already-solid obstacle margin cells (tree/pine/rock) directly
    // bordering an open trail (`flat`) away from map entry/exit borders, so walkable
    // paths, tall grass, doorways and collision remain 100% untouched.
    if (!urbanEvidence && env !== 'cave' && !/OceanScene|FerryScene|SacredPeakScene/i.test(sceneKey) && cols >= 14 && rows >= 14) {
      const occupiedProps = new Set<string>(
        propPlots.map((p) => `${Math.floor(p.x)}:${Math.floor(p.y)}`),
      );
      const candidates: Array<{ c: number; r: number; yaw: number; score: number }> = [];
      let seedH = 2166136261 >>> 0;
      for (let i = 0; i < sceneKey.length; i++) {
        seedH = Math.imul(seedH ^ sceneKey.charCodeAt(i), 16777619) >>> 0;
      }
      for (let r = 3; r <= rows - 4; r++) {
        for (let c = 3; c <= cols - 4; c++) {
          const cell = cells[r * cols + c];
          if (cell !== 'tree' && cell !== 'pine' && cell !== 'rock') continue;
          if (occupiedProps.has(`${c}:${r}`)) continue;
          let trailDx = 0, trailDz = 0, hasOpenNeighbor = false;
          for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
            if (cells[(r + dz) * cols + (c + dx)] === 'flat') {
              trailDx = dx; trailDz = dz; hasOpenNeighbor = true;
              break;
            }
          }
          if (!hasOpenNeighbor) continue;
          const hash = (Math.imul(c * 73856093 ^ r * 19349663, 2654435761) ^ seedH) >>> 0;
          candidates.push({
            c,
            r,
            yaw: Math.atan2(trailDx, trailDz),
            score: hash,
          });
        }
      }
      candidates.sort((a, b) => a.score - b.score);
      const isRuinOrAltar = /Ruins|Altar|Shrine|Peak|Summit/i.test(sceneKey);
      const isVillageTown = /Town|Village/i.test(sceneKey);
      const isExpeditionPass = /Pass|Highlands|Plateau|Valley|Foothills|Reaches/i.test(sceneKey);
      const arceusLoadout: DioramaPropKind[] = isRuinOrAltar
        ? ['arceus_ruinpillar', 'arceus_ballshrine', 'arceus_ruinpillar', 'arceus_flag']
        : isVillageTown
          ? ['arceus_flag', 'arceus_villagegate', 'arceus_ballshrine', 'arceus_forage']
          : isExpeditionPass
            ? ['arceus_flag', 'arceus_camp', 'arceus_forage', 'arceus_ballshrine']
            : ['arceus_flag', 'arceus_forage', 'arceus_ballshrine', 'arceus_forage'];
      const chosenSpots: Array<{ c: number; r: number }> = [];
      for (const cand of candidates) {
        if (chosenSpots.length >= arceusLoadout.length) break;
        if (chosenSpots.some((s) => Math.hypot(s.c - cand.c, s.r - cand.r) < 7.5)) continue;
        const kind = arceusLoadout[chosenSpots.length]!;
        const propScale =
          kind === 'arceus_camp'
            ? 0.82
            : kind === 'arceus_villagegate'
              ? 0.72
              : kind === 'arceus_ruinpillar'
                ? 0.88
                : kind === 'arceus_flag'
                  ? 0.92
                  : 0.95;
        spawnDioramaProp(kind, cand.c + 0.5, cand.r + 0.5, propScale, cand.yaw);
        chosenSpots.push({ c: cand.c, r: cand.r });
      }
    }
  }

  // ── Vehicles parked along the roads (generated models only) ────────────────
  let lastT = -1;                       // for real-time deltas in update()
  const sacredPeakNature = sacredPeakNature3D ? makeSacredPeakCloudSea(cols, rows) : null;
  if (sacredPeakNature) group.add(sacredPeakNature.group);
  const pendingVehicles: { group: THREE.Group; def: import('./PropModels').PropDef; scale: number; rot: number }[] = [];
  if (!interior && !noVehicles && placedVehicles.length) {
    // The scene pins its vehicles (e.g. the Songhyeon express bus at its stop) —
    // place those exact models at their collision-aware authored locations.
    for (const v of placedVehicles) {
      const def = propById(v.model);
      if (!def) continue;
      const holder = new THREE.Group();
      holder.position.set(v.x + 0.5, 0, v.y + 0.5);
      group.add(holder);
      pendingVehicles.push({ group: holder, def, scale: 1.3, rot: v.rot ?? 0 });
      blockers.push({ node: holder, r: 1.35, fade: 0 });
    }
  }

  const water = waterSurface(cols, rows, cells, kinds, waterStyle3D === 'alpine', sceneKey === 'OceanScene');
  if (water) group.add(water.mesh);

  // Scene-pinned decorative props (pines, stone lanterns, ice statues), placed
  // at the centre of their tile.
  const woodBridges: { x: number; z: number; hw: number; hd: number; scale: number; cos: number; sin: number }[] = [];
  for (const p of propPlots) {
    if (isDioramaKind(p.kind)) {
      const obj = spawnDioramaProp(
        p.kind,
        p.x + 0.5,
        p.y + 0.5,
        p.scale ?? 1,
        p.rot ?? 0,
        p.color,
        p.active ?? true,
      );
      blockers.push({ node: obj, r: Math.max(0.7, p.kind === 'shrinegate' || p.kind === 'arceus_watchtower' ? 1.25 : (p.scale ?? 1)), fade: 0 });
      continue;
    }
    const storeFixture = p.kind.startsWith('store-');
    const obj = storeFixture ? makeStoreFixture(p.kind as StoreFixtureKind, p.w ?? 1, p.d ?? 1, p.color)
      : p.kind === 'tree' ? makeForestTree()
      : p.kind === 'pine' ? makePineTree()
      : p.kind === 'palm' ? makePalmTree(p.x * 7 + p.y * 13)
      : p.kind === 'lantern' ? makeStoneLantern()
        : p.kind === 'rock' ? makeScenicRock()
          : p.kind === 'flower' ? makeFlowerBed()
            : p.kind === 'glowplant' ? makeGlowPlants()
              : p.kind === 'woodbridge' ? makeWoodBridge(p.w ?? 2, p.d ?? 3)
        : p.kind === 'rail' ? makeRailTrack(p.len ?? 4)
          : p.kind === 'obelisk' ? makeGrandObelisk()
            : p.kind === 'statue' ? makeBronzeStatue()
              : p.kind === 'arch' ? makeTriumphalArch()
                : p.kind === 'pot' ? makePot()
                  : p.kind === 'streetlamp' ? makeStreetlamp()
                    : p.kind === 'minecart' ? makeMineCart()
                      : p.kind === 'cherry' ? makeCherryTree()
                        : p.kind === 'stall' ? makeStall()
                          : p.kind === 'waterfall' ? makeWaterfall(p.len ?? 3)
                            : p.kind === 'boat' ? makeBoat()
                              : p.kind === 'ferry' ? makeFerry(p.len ?? 6.5, p.w ?? 2.4)
                              : p.kind === 'fishstall' ? makeFishStall()
                                : p.kind === 'crates' ? makeCrateStack()
                                  : p.kind === 'dryingrack' ? makeDryingRack()
                                    : p.kind === 'bollard' ? makeBollard()
                                      : p.kind === 'buoy' ? makeBuoy()
                                        : p.kind === 'net' ? makeFishingNet()
                                          : p.kind === 'trainingpost' ? makeTrainingPost()
                                            : p.kind === 'strawdummy' ? makeStrawDummy()
                                              : p.kind === 'weaponrack' ? makeWeaponRack()
                                                : p.kind === 'sparringring' ? makeSparringRing(p.len ?? 3)
                                                  : p.kind === 'banner' ? makeSchoolBanner(p.color)
                                                    : p.kind === 'bellframe' ? makeBellFrame()
                                                      : p.kind === 'meditationrock' ? makeMeditationRock()
                                                        : p.kind === 'firewood' ? makeFirewoodStack()
                                                          : p.kind === 'pokeball' ? makePokeBallProp()
                                                          : p.kind === 'starterbench' ? makeStarterBenchProp()
                                                          : p.kind === 'cairn' || p.kind === 'summitcairn' ? makeCairn(snowy, p.kind === 'summitcairn')
                                                          : p.kind === 'fortgate' ? makeFortGate(p.w ?? 12, p.d ?? 3, p.len ?? 4, !p.active, snowy)
                                                          : makeIceStatue();
    obj.position.set(p.x + (storeFixture ? (p.w ?? 1) / 2 : 0.5), 0, p.y + (storeFixture ? (p.d ?? 1) / 2 : 0.5));
    if (p.scale) obj.scale.setScalar(p.scale);
    if (p.rot) obj.rotation.y = p.rot;
    if (p.kind === 'woodbridge') {
      const rot = p.rot ?? 0;
      woodBridges.push({
        x: p.x + 0.5,
        z: p.y + 0.5,
        hw: (p.w ?? 2) * 0.5,
        hd: (p.d ?? 3) * 0.5,
        scale: p.scale ?? 1,
        cos: Math.cos(rot),
        sin: Math.sin(rot),
      });
    }
    group.add(obj);
    const propRadius = p.kind === 'ferry'
      ? Math.max(p.len ?? 6.5, p.w ?? 2.4) / 2
      : storeFixture ? Math.max(p.w ?? 1, p.d ?? 1) / 2 : (p.scale ?? 1);
    blockers.push({ node: obj, r: Math.max(0.7, propRadius), fade: 0 });
  }

  // ── AAA street layer ──
  // Rebuild roads and pavements as real 3D surfaces. The painted versions are
  // wiped from the ground decal first so nothing shows through the new meshes.
  let cityDetail: { group: THREE.Group; update(t: number): void; surfaceY(x: number, z: number): number } | null = null;
  if (!interior && cityTiles3D && tileMap && tileMap.length === rows && (tileMap[0]?.length ?? 0) === cols) {
    const gctx = ground.getContext('2d');
    if (gctx) {
      const streetIds = new Set<number>([
        ...cityTiles3D.road, ...cityTiles3D.sidewalk, ...(cityTiles3D.bridge ?? []),
      ]);
      gctx.fillStyle = '#9c8f7a';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!streetIds.has(tileMap[r][c])) continue;
          gctx.fillRect(c * sx, r * sy, sx + 1, sy + 1);
          cells[r * cols + c] = 'flat';        // never sprout foliage on a street
        }
      }
      tex.needsUpdate = true;
    }
    cityDetail = buildCityDetail(tileMap, cityTiles3D, {
      seed: sceneKey.length * 7919,
      buildingPlots: knownPlots,
    });
    group.add(cityDetail.group);
  }

  const drift = kinds.length && (snowy||mine||/Forest|Hallasan|JejuVent|Geumgang|HanRiver|Route5/.test(sceneKey))
    ? atmosphere(group,snowy?0xffffff:mine?0x97f0ff:/JejuVent/.test(sceneKey)?0xff9758:0xffed98,snowy,false):null;
  const garden = kinds.length ? landscape({
    ground, cols, rows, cells, kinds, snowy, sceneKey, propPlots, knownPlots, cityTiles3D,
  }) : null;
  if (garden) {
    group.add(garden);
    tex.needsUpdate = true;
  }
  let turf: Turf | null = null;
  if (!interior && !snowy && env === 'day' && !/MineScene|Cavern|IceCave|Ocean|Ferry/.test(sceneKey)) {
    const allow = new Uint8Array(cols * rows).fill(1), lift = new Float32Array(cols * rows);
    for (let i = 0; i < allow.length; i++) {
      const cell = cells[i];
      if (cell === 'water' || cell === 'wall-high' || cell === 'wall-low') allow[i] = 0;
      if (cityDetail) lift[i] = cityDetail.surfaceY(i % cols + .5, Math.floor(i / cols) + .5);
    }
    for (const b of [...knownPlots, ...buildings.map((b) => ({ x: b.x, y: b.z, w: b.w, h: b.d }))])
      for (let z = Math.max(0, Math.floor(b.y)); z < Math.min(rows, b.y + b.h); z++)
        for (let x = Math.max(0, Math.floor(b.x)); x < Math.min(cols, b.x + b.w); x++) allow[z * cols + x] = 0;
    turf = makeTurf(tex, cols, rows, allow, lift, undefined, wander);
    group.add(turf.mesh);
  }
  if (!interior) {
    const minerals: THREE.Vector3[] = [];
    kinds.forEach((kind,i) => {
      if (kind === 'ORE' || (mine && kind === 'BOULDER'))
        minerals.push(new THREE.Vector3(i % cols + .5,kind === 'ORE' ? .74 : .56,Math.floor(i/cols)+.5));
    });
    localLight(group, minerals);
  }
  // ── Ambient townsfolk ──
  const crowd = (!interior && crowdPlots.length) ? buildAmbientCrowd(crowdPlots) : null;
  if (crowd) group.add(crowd.group);

  const surfaceY = (x: number, z: number): number => {
    let h = 0;
    if (cityDetail) {
      h = cityDetail.surfaceY(x, z);
    } else if (hasMeadowSwell) {
      const edgeFade = Math.min(1, x * 0.5, (cols - x) * 0.5, z * 0.5, (rows - z) * 0.5);
      h = (Math.sin(x * 0.62 + z * 0.41) * 0.55 + Math.cos(x * 1.15 - z * 0.88) * 0.45) * 0.024 * Math.max(0, edgeFade);
    }
    for (const b of woodBridges) {
      const dx = x - b.x, dz = z - b.z;
      const lx = (dx * b.cos - dz * b.sin) / b.scale;
      const lz = (dx * b.sin + dz * b.cos) / b.scale;
      if (Math.abs(lx) <= b.hw && Math.abs(lz) <= b.hd) {
        const u = Math.max(0, Math.min(1, (lz + b.hd) / (b.hd * 2)));
        const bridgeY = b.scale * (0.14 + 0.055 + Math.sin(u * Math.PI) * 0.08);
        if (bridgeY > h) h = bridgeY;
      }
    }
    return h;
  };

  let surroundings: Surroundings | undefined;
  if (!interior && (env === 'day' || env === 'snow') && sceneKey !== 'SacredPeakScene') {
    const wet = (n: number, at: (i: number) => number) => {
      if (/OceanScene|FerryScene/.test(sceneKey)) return 1;
      let hits = 0;
      for (let i = 0; i < n; i++) if (cells[at(i)] === 'water') hits++;
      return hits / n > 0.5 ? 1 : 0;
    };
    surroundings = {
      x: cols / 2, z: rows / 2, w: cols / 2, d: rows / 2,
      ground: snowy ? 0xd3e2ee : /Forest|Route5/.test(sceneKey) ? 0x3f7a4c : /Vent/.test(sceneKey) ? 0x6a6058 : 0x5c9148,
      sea: 0x2f9dc0,
      water: [
        wet(cols, (i) => i), wet(rows, (i) => i * cols + cols - 1),
        wet(cols, (i) => (rows - 1) * cols + i), wet(rows, (i) => i * cols),
      ],
    };
  }

  const result: TerrainResult = {
    press: null,
    grassy: (x, z) => (grassBuckets.get(`${Math.floor(x / grassBucketSize)}:${Math.floor(z / grassBucketSize)}`) ?? []).some(i => Math.hypot(grass.placements[i].x - x, grass.placements[i].z - z) < 0.8),
    group, env, cols, rows, surroundings,
    plots: buildings.map(b => ({ x: b.x, z: b.z, w: b.w, d: b.d })),
    blockers,
    envStats: { dark: darkCells / total, vivid: vividCells / total, light: lightCells / total },
    surfaceY,
    update(t: number, playerPos?: { x: number; z: number } | null) {
      const dt = lastT < 0 ? 0 : Math.max(0, Math.min(0.5, t - lastT));
      lastT = t;
      arceusCloudTime.value = t;
      if (playerPos) turf?.update(t, playerPos, playerPos);
      cityDetail?.update(t);
      crowd?.update(dt);
      sacredPeakNature?.update(t);
      water?.update(t,playerPos);
      drift?.(t,playerPos);

      // Rustle only the tufts around a moving player. Each contact produces a
      // quick oscillation that bends with travel direction and eases back to
      // rest; a faint local breeze keeps the patch from looking mechanical.
      const dx = playerPos && lastGrassPlayer ? playerPos.x - lastGrassPlayer.x : 0;
      const dz = playerPos && lastGrassPlayer ? playerPos.z - lastGrassPlayer.z : 0;
      const moved = Math.hypot(dx, dz);
      const moving = moved > 0.002;
      const invMove = moving ? 1 / moved : 0;
      if (playerPos) {
        const bx = Math.floor(playerPos.x / grassBucketSize);
        const bz = Math.floor(playerPos.z / grassBucketSize);
        for (let oz = -3; oz <= 3; oz++) {
          for (let ox = -3; ox <= 3; ox++) {
            const bucket = grassBuckets.get(`${bx + ox}:${bz + oz}`);
            if (bucket) for (const index of bucket) activeGrass.add(index);
          }
        }
      }

      const press = result.press;
      if (press) {
        const bx = Math.floor(press.x / grassBucketSize), bz = Math.floor(press.z / grassBucketSize);
        for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) for (const index of grassBuckets.get(`${bx + ox}:${bz + oz}`) ?? []) activeGrass.add(index);
      }
      let grassDirty = false;
      for (const i of activeGrass) {
        const motion = grassMotion[i];
        const p = grass.placements[i];
        const pdx = playerPos ? playerPos.x - p.x : 99;
        const pdz = playerPos ? playerPos.z - p.z : 99;
        const distSq = pdx * pdx + pdz * pdz;
        const near = distSq < 0.86 * 0.86;
        const inWindField = distSq < 9.5 * 9.5;
        motion.age += dt;
        if (near && moving && (!motion.near || motion.age > 0.2)) {
          motion.age = 0;
          motion.dirX = dx * invMove;
          motion.dirZ = dz * invMove;
        }
        motion.near = near;

        const energy = Math.exp(-motion.age * 3.8);
        if (!near && !inWindField && energy < 0.0008 && Math.abs(motion.pitch) < 0.001 && Math.abs(motion.roll) < 0.001) {
          activeGrass.delete(i);
          continue;
        }
        const kick = Math.sin(motion.age * 19) * 0.36 * energy;
        const gustWave = inWindField
          ? (Math.sin(t * 2.35 - p.x * 0.52 - p.z * 0.36 + motion.phase * 0.18) * 0.085
            + Math.cos(t * 3.8 - p.x * 0.85 + motion.phase * 0.35) * 0.032)
          : 0;
        let pitch = -motion.dirZ * kick + gustWave;
        let roll = motion.dirX * kick + gustWave * 0.68;
        if (press) {
          // Open further toward the camera, so what lies there can be seen
          const ax = p.x - press.x, az = p.z - press.z, d = Math.hypot(ax, az / (az > 0 ? 1.7 : 1)) || 0.01, w = press.k * THREE.MathUtils.smoothstep(1.45 - d, 0, 0.7);
          if (w > 0) { const len = Math.hypot(ax, az) || 1; pitch += (az / len || 0.4) * 1.32 * w; roll -= (ax / len || 0.4) * 1.32 * w; }
        }
        if (Math.abs(pitch - motion.pitch) > 0.0015 || Math.abs(roll - motion.roll) > 0.0015) {
          motion.pitch = pitch;
          motion.roll = roll;
          grass.setSway(i, pitch, roll);
          grassDirty = true;
        }
      }
      if (grassDirty) grass.commit();
      if (playerPos) {
        if (lastGrassPlayer) { lastGrassPlayer.x = playerPos.x; lastGrassPlayer.z = playerPos.z; }
        else lastGrassPlayer = { x: playerPos.x, z: playerPos.z };
      } else {
        lastGrassPlayer = null;
      }

      // Generated building/vehicle models stream in asynchronously — attach and
      // fit each one to its plot as soon as its GLB finishes loading.
      for (let i = pendingProps.length - 1; i >= 0; i--) {
        const p = pendingProps[i];
        const model = getProp(p.def);
        // Keep the themed shell visible while the shared loader retries.
        if (!model) continue;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        // Model is 1 unit tall; scale so its footprint fills the plot without
        // overflowing, then let height follow (capped to the plot-derived h).
        const fitXZ = Math.min(
          (p.b.w + 0.55) / Math.max(0.001, size.x),
          (p.b.d + 0.42) / Math.max(0.001, size.z),
          p.h,
        );
        const fitY = Math.min(p.h * 1.15, fitXZ * 1.12);
        model.scale.multiply(new THREE.Vector3(fitXZ, fitY, fitXZ));
        model.rotation.y = p.rot;
        p.fallback.visible = false;
        p.group.add(model);
        pendingProps.splice(i, 1);
      }
      for (const aura of shrineAuras) {
        aura.position.y = 0.96 + Math.sin(t * 2.4) * 0.08;
        aura.rotation.y = t * 1.3;
      }
      for (let i = pendingDioramaGlbs.length - 1; i >= 0; i--) {
        const p = pendingDioramaGlbs[i];
        const model = getProp(p.def);
        if (!model) {
          p.wait += dt;
          if (propFailed(p.def) || (!propLoading(p.def) && p.wait > 4.0)) pendingDioramaGlbs.splice(i, 1);
          continue;
        }
        model.scale.multiplyScalar(p.scale);
        p.fallback.visible = false;
        p.holder.add(model);
        pendingDioramaGlbs.splice(i, 1);
      }
      for (let i = pendingVehicles.length - 1; i >= 0; i--) {
        const v = pendingVehicles[i];
        const model = getProp(v.def);
        if (!model) continue;
        model.scale.multiplyScalar(v.scale);
        model.rotation.y = v.rot;
        v.group.add(model);
        pendingVehicles.splice(i, 1);
      }
    },
  };
  return result;
}

/** Small deterministic PRNG so prop placement is stable between rebuilds. */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
