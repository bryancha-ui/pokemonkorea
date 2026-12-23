import Phaser from 'phaser';
import { tr, t, speakerName } from '../systems/i18n';
import { playBgm } from '../systems/Music';
import { drawNpcBody, drawTrainerBody, drawRiderBody, playerDesign, rivalDesign, rivalTrainerName, playerTrainerName } from '../data/CharacterSprite';
import { hasBike, BIKE_SPEED, isBikeRiding, setBikeRiding } from '../data/Bike';
import { markRivalPortrait, markTrainerPortrait } from '../data/BattlePortraits';
import { DialogBox } from '../ui/DialogBox';
import { findForm } from '../data/StarterData';
import { SaveManager } from '../utils/SaveManager';
import { maybeLaunchEvolution } from '../systems/EvolutionSystem';
import { mountQuestHint } from '../systems/QuestGuide';
import { performanceProfile } from '../engine3d/PerformanceProfile';

// ── Tile types ────────────────────────────────────────────────────────────────
const T = {
  GRASS:    0,
  TREE:     1,
  ROAD_H:   2,
  ROAD_V:   3,
  ROAD_X:   4,
  WATER:    5,
  BUILDING: 6,
  ROOF:     7,
  MOUNTAIN: 8,
  FLOWER:   9,
  SAND:     10,
  BRIDGE:   11,
  SIGN:     12,
  PARK:     13,
} as const;

type Tile = typeof T[keyof typeof T];

const TILE = 32;   // px per tile
const COLS = 64;
const ROWS = 64;

// ── Waterfall City tile map ───────────────────────────────────────────────────
// prettier-ignore
function buildMap(): Tile[][] {
  const G = T.GRASS, TR = T.TREE, RH = T.ROAD_H, RV = T.ROAD_V,
        RX = T.ROAD_X, W = T.WATER, B = T.BUILDING, RF = T.ROOF,
        M = T.MOUNTAIN, FL = T.FLOWER, S = T.SAND, BR = T.BRIDGE,
        PK = T.PARK;

  // Fill with grass
  const map: Tile[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(G) as Tile[]);

  // ── Mountain range (north) rows 0-8 ──────────────────────────────────────
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < COLS; c++) {
      const d = Math.abs(c - 32) / 32;
      map[r][c] = (r < 6 - Math.floor(d * 3)) ? M : TR;
    }
  }

  // ── Waterfall river: col 14-16, rows 6-28 ────────────────────────────────
  for (let r = 6; r < 28; r++) {
    map[r][14] = S; map[r][15] = W; map[r][16] = S;
    if (r > 8) { map[r][13] = S; map[r][17] = S; }
  }
  // River bends east rows 28-34
  for (let r = 28; r < 35; r++) {
    map[r][15] = W; map[r][14] = S; map[r][16] = S;
    for (let c = 16; c < 16 + (r - 28) * 2; c++) {
      map[r][c] = c % 2 === 0 ? S : W;
    }
  }
  // River continues east rows 33-50, col 28-34
  for (let r = 33; r < 50; r++) {
    for (let c = 28; c < 35; c++) {
      map[r][c] = c === 29 || c === 31 || c === 33 ? W : S;
    }
  }

  // ── Bridge over river at row 22 ───────────────────────────────────────────
  map[22][14] = BR; map[22][15] = BR; map[22][16] = BR;

  // ── Forest belt: cols 0-8, rows 8-40 ─────────────────────────────────────
  for (let r = 8; r < 40; r++) {
    for (let c = 0; c < 9; c++) {
      map[r][c] = (r + c) % 3 === 0 ? FL : TR;
    }
  }

  // ── Main road (horizontal): row 24, full width ───────────────────────────
  for (let c = 0; c < COLS; c++) map[24][c] = RH;
  // Main road (vertical): col 22
  for (let r = 0; r < ROWS; r++) map[r][22] = RV;
  // Intersection
  map[24][22] = RX;

  // ── Side streets ─────────────────────────────────────────────────────────
  for (let c = 9; c < COLS; c++) map[18][c] = RH;
  for (let c = 9; c < COLS; c++) map[30][c] = RH;
  for (let r = 9;  r < ROWS; r++) map[r][30] = RV;
  for (let r = 9;  r < ROWS; r++) map[r][38] = RV;
  for (let r = 9;  r < ROWS; r++) map[r][46] = RV;
  map[18][22] = RX; map[18][30] = RX; map[18][38] = RX; map[18][46] = RX;
  map[24][30] = RX; map[24][38] = RX; map[24][46] = RX;
  map[30][22] = RX; map[30][30] = RX; map[30][38] = RX; map[30][46] = RX;

  // ── Residential blocks: fill blocks between roads with buildings ──────────
  function fillBlock(r1: number, c1: number, r2: number, c2: number) {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (map[r][c] === G) {
          const isBuilding = (r === r1 || r === r2 || c === c1 || c === c2);
          map[r][c] = isBuilding ? B : RF;
        }
      }
    }
  }

  // Block between rows 19-23, cols 23-29
  fillBlock(19, 23, 23, 29);
  fillBlock(19, 31, 23, 37);
  fillBlock(19, 39, 23, 45);
  fillBlock(19, 47, 23, 55);
  fillBlock(25, 23, 29, 29);
  fillBlock(25, 31, 29, 37);
  fillBlock(25, 39, 29, 45);
  fillBlock(25, 47, 29, 55);
  // Upper residential (rows 9-17)
  fillBlock(9,  23, 17, 29);
  fillBlock(9,  31, 17, 37);
  fillBlock(9,  39, 17, 45);
  fillBlock(9,  47, 17, 55);

  // ── Park area: rows 31-45, cols 9-20 ──────────────────────────────────────
  for (let r = 31; r < 46; r++) {
    for (let c = 9; c < 21; c++) {
      if (map[r][c] === G) {
        map[r][c] = (r + c) % 5 === 0 ? FL : (r + c) % 7 === 0 ? TR : PK;
      }
    }
  }
  // Keep clear yards around BOTH the player's home (door 11,36) and the rival's
  // home (door 17,36) — no trees/foliage blocking the doorways or their sides.
  for (let r = 31; r <= 41; r++) for (let c = 8; c <= 21; c++) { if (map[r][c] === TR || map[r][c] === FL) map[r][c] = PK; }

  // ── Town square / plaza: rows 31-37, cols 23-29 ────────────────────────────
  for (let r = 31; r < 38; r++) {
    for (let c = 23; c < 30; c++) {
      if (map[r][c] === G) map[r][c] = PK;
    }
  }
  // Town hall building center of plaza + clear south entrance walkway
  for (let r = 32; r < 36; r++) {
    for (let c = 24; c < 29; c++) {
      map[r][c] = r === 32 || r === 35 || c === 24 || c === 28 ? B : RF;
    }
  }
  for (let c = 23; c <= 27; c++) { map[36][c] = PK; map[37][c] = PK; }

  // ── Southern grass/meadow rows 46-63 ─────────────────────────────────────
  for (let r = 50; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      map[r][c] = (r + c) % 6 === 0 ? FL : (r + c) % 9 === 0 ? TR : G;
    }
  }

  // ── Eastern mountains: cols 56-63 ────────────────────────────────────────
  for (let r = 0; r < 40; r++) {
    for (let c = 56; c < COLS; c++) {
      map[r][c] = r < 20 ? M : TR;
    }
  }

  // Stamp roads back over anything that got overwritten
  for (let c = 0; c < COLS; c++) { map[24][c] = RH; map[18][c] = RH; map[30][c] = RH; }
  for (let r = 0; r < ROWS; r++) { map[r][22] = RV; map[r][30] = RV; map[r][38] = RV; map[r][46] = RV; }
  [18, 24, 30].forEach(r => [22, 30, 38, 46].forEach(c => { map[r][c] = RX; }));
  map[22][14] = BR; map[22][15] = BR; map[22][16] = BR;

  return map;
}

// ── Tile colors (Pokémon Legends: Arceus Hisui Watercolor Meadow & Ochre Lane) ──
const TILE_COLOR: Record<Tile, number> = {
  [T.GRASS]:    0x6d9658,
  [T.TREE]:     0x2d5e39,
  [T.ROAD_H]:   0x9c8f7a,
  [T.ROAD_V]:   0x9c8f7a,
  [T.ROAD_X]:   0xa79983,
  [T.WATER]:    0x3b89a6,
  [T.BUILDING]: 0xd8c39e,
  [T.ROOF]:     0xb83b2b,
  [T.MOUNTAIN]: 0x86796a,
  [T.FLOWER]:   0xe2be58,
  [T.SAND]:     0xd9c69c,
  [T.BRIDGE]:   0x966c3e,
  [T.SIGN]:     0xf4ead4,
  [T.PARK]:     0x82a767,
};

const SOLID: Set<Tile> = new Set([T.TREE, T.BUILDING, T.ROOF, T.MOUNTAIN, T.WATER]);

// ── Special buildings ─────────────────────────────────────────────────────────
interface BuildingDef {
  id: string; label: string; scene: string;
  col: number; row: number; w: number; h: number;
  doorCol: number; doorRow: number;
  wallColor: number; roofColor: number; accentColor: number;
}
const BUILDINGS: BuildingDef[] = [
  { id: 'home',   label: "Your Home",        scene: 'PlayerHomeScene',
    col: 10, row: 32, w: 4, h: 4, doorCol: 11, doorRow: 36,
    wallColor: 0xf2e4c9, roofColor: 0xb83b2b, accentColor: 0xe6c17a },
  { id: 'pokecenter', label: 'Pokémon Center', scene: 'PokemonCenterScene',
    col: 23, row: 10, w: 6, h: 7, doorCol: 25, doorRow: 17,
    wallColor: 0xf4ead6, roofColor: 0xb8382a, accentColor: 0xffe29a },
  { id: 'rival',  label: "Minhyuk's House",  scene: 'RivalHomeScene',
    col: 16, row: 32, w: 4, h: 4, doorCol: 17, doorRow: 36,
    wallColor: 0xebe1cc, roofColor: 0x263c62, accentColor: 0xd8b254 },
  { id: 'lab',    label: "Prof. Song's Lab",  scene: 'PokemonLabScene',
    col: 31, row: 10, w: 6, h: 7, doorCol: 33, doorRow: 17,
    wallColor: 0xefe3cb, roofColor: 0x2c4b4e, accentColor: 0xe2b653 },
  { id: 'townhall', label: 'Town Hall',       scene: 'TownHallScene',
    col: 24, row: 32, w: 5, h: 4, doorCol: 26, doorRow: 36,
    wallColor: 0xf3ead8, roofColor: 0x2f5d50, accentColor: 0xd9ab42 },
];

interface FinalePartyActor {
  labelEn: string;
  labelKo: string;
  trainerKey?: string;
  outfit: number;
  hair: number;
  col: number;
  row: number;
}

/**
 * Every guest is a real overworld character. `trainerKey` selects the authored
 * high-quality trainer sculpt in OverworldMirror; actors without portrait art
 * still use its full volumetric procedural character model, never a flat card.
 */
const WATERFALL_FINALE_GUESTS: FinalePartyActor[] = [
  { labelEn: 'Leader Jin', labelKo: '관장 진', trainerKey: 'capitol-jin', outfit: 0x312446, hair: 0x15101d, col: 10.2, row: 10.8 },
  { labelEn: 'Leader Byeoksan', labelKo: '관장 벽산', trainerKey: 'baekdu-byeoksan', outfit: 0x704f42, hair: 0x201810, col: 12.0, row: 10.5 },
  { labelEn: 'Leader Namsun', labelKo: '관장 남순', trainerKey: 'geumgang-namsun', outfit: 0x8a3a6a, hair: 0x6a2a5a, col: 13.8, row: 10.3 },
  { labelEn: 'Leader Harang', labelKo: '관장 하랑', trainerKey: 'haean-harang', outfit: 0x174c73, hair: 0x0a2a3a, col: 15.7, row: 10.2 },
  { labelEn: 'Leader Noksaek', labelKo: '관장 녹색', trainerKey: 'forest-noksaek', outfit: 0x356b39, hair: 0x253d25, col: 17.6, row: 10.3 },
  { labelEn: 'Leader Beonge', labelKo: '관장 번개', trainerKey: 'sunrise-beonge', outfit: 0x8a6a1a, hair: 0x3a2a10, col: 19.4, row: 10.5 },
  { labelEn: 'Leader Sandol', labelKo: '관장 산돌', trainerKey: 'dolmoe-sandol', outfit: 0x66574b, hair: 0x281d17, col: 21.2, row: 10.8 },
  { labelEn: 'Leader Yeona', labelKo: '관장 연아', trainerKey: 'seorae-yeona', outfit: 0x3a6a8a, hair: 0xbfe6ff, col: 22.6, row: 11.4 },
  { labelEn: 'Elite Four Gyeoul', labelKo: '사천왕 겨울', trainerKey: 'e4-gyeoul', outfit: 0x506b84, hair: 0xd8e9f7, col: 10.8, row: 12.8 },
  { labelEn: 'Elite Four Hwageum', labelKo: '사천왕 화금', trainerKey: 'e4-hwageum', outfit: 0x9b463d, hair: 0x3a1d19, col: 12.8, row: 12.4 },
  { labelEn: 'Elite Four Baram', labelKo: '사천왕 바람', trainerKey: 'e4-baram', outfit: 0x416f77, hair: 0x172d34, col: 14.8, row: 12.2 },
  { labelEn: 'Elite Four Saleum', labelKo: '사천왕 살음', trainerKey: 'e4-saleum', outfit: 0x65497c, hair: 0x2b1938, col: 16.8, row: 12.2 },
  { labelEn: 'Champion Hwangeum', labelKo: '챔피언 황금', trainerKey: 'champion-hwangeum', outfit: 0xc08b2f, hair: 0x322416, col: 18.8, row: 12.4 },
  { labelEn: 'Chief Inspector Jinnok', labelKo: '어사대장 진옥', trainerKey: 'inspector-jinnok', outfit: 0x2f6a44, hair: 0xcfd6dc, col: 20.8, row: 12.8 },
  { labelEn: 'Mom', labelKo: '엄마', outfit: 0xb64f78, hair: 0x24131d, col: 12.5, row: 14.6 },
  { labelEn: 'Professor Song', labelKo: '송 박사', trainerKey: 'prof-song', outfit: 0xdde4ed, hair: 0x4b4e58, col: 14.6, row: 14.3 },
  { labelEn: 'Admin Chaeyeon', labelKo: '간부 채연', trainerKey: 'suri-chaeyeon-2', outfit: 0x376a78, hair: 0x202937, col: 18.7, row: 14.3 },
];

export class WorldMapScene extends Phaser.Scene {
  readonly terrainTiles3D = T;
  private playerSprite!: Phaser.GameObjects.Graphics;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: { up: Phaser.Input.Keyboard.Key; down: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key };
  private interactKey!: Phaser.Input.Keyboard.Key;
  private map!: Tile[][];
  /** Authoritative building footprints (+ their 3D model id) for the 3D engine:
   *  the overworld mirror places the named GLB on each exact plot. */
  buildingPlots!: import('../engine3d/TerrainBuilder').BuildingPlot[];
  /** Only the named landmark buildings rise in 3D (no generic filler boxes). */
  onlyNamedBuildings = true;
  /** The painted forest/boundary trees grow as real 3D trees, not flat ground art. */
  treeTileIds3D = [T.TREE];
  mountainTileIds3D = [T.MOUNTAIN];
  /** Waterfall City's streets get the same 3D treatment as the capital: paved
   *  carriageways with centre lines and crossings at every painted intersection.
   *  Its lanes are a single tile wide with authored ROAD_X junction tiles, and
   *  it has no pavement tile — so grass/sand/park beside a road becomes a verge
   *  that carries lamps, benches and shop signs without a raised kerb. */
  cityTiles3D = {
    road: [T.ROAD_H, T.ROAD_V, T.ROAD_X] as number[],
    sidewalk: [] as number[],
    bridge: [T.BRIDGE] as number[],
    junction: [T.ROAD_X] as number[],
    verge: [T.GRASS, T.SAND, T.PARK, T.FLOWER] as number[],
    water: [T.WATER] as number[],
    // A waterfall resort, not a metropolis: cobbled lanes with no traffic paint,
    // wooden lanterns, flower beds and planted riverbanks.
    style: 'scenic' as const,
  };
  /** The city's namesake waterfall at the head of the river (col 15) as a 3D
   *  cascading water curtain, plus a cozy flower & berry cart on the plaza apron. */
  propPlots: import('../engine3d/TerrainBuilder').PropPlot[] = [
    { x: 15, y: 6, kind: 'waterfall', len: 3 },
    { x: 24.15, y: 35.15, kind: 'flowercart', scale: 0.92, rot: 0.22 },
    { x: 22.0, y: 45.2, kind: 'arceus_villagegate', scale: 1.04, rot: 0 },
    { x: 20.6, y: 17.2, kind: 'arceus_flag', scale: 0.96, rot: 0.18 },
    { x: 28.6, y: 35.2, kind: 'arceus_ballshrine', scale: 0.94, rot: -0.22 },
    { x: 19.2, y: 42.6, kind: 'arceus_camp', scale: 0.88, rot: 0.32 },
  ];
  /** Vehicles pinned to an exact tile for the 3D engine (the Songhyeon bus). */
  vehiclePlots!: { x: number; y: number; model: string; rot?: number }[];
  private mapGraphics!: Phaser.GameObjects.Graphics;
  private enterPrompt!: Phaser.GameObjects.Text;
  private shoesText!: Phaser.GameObjects.Text;
  private cutsceneDialog!: DialogBox;
  private shiftKey!: Phaser.Input.Keyboard.Key;
  private enterKey!: Phaser.Input.Keyboard.Key;

  private readonly BASE_SPEED = 120;
  private readonly RUN_SPEED  = 260;
  private get cycling(): boolean { return isBikeRiding(this.registry); }
  private set cycling(value: boolean) { setBikeRiding(this.registry, value); }
  private readonly PW = 14;
  private readonly PH = 18;

  private px = 22 * TILE + TILE / 2;
  private py = 24 * TILE + TILE / 2;
  private facing = 0;
  private walkFrame = 0;
  private walkTimer = 0;
  private isMoving = false;
  private cutsceneActive = false;
  private finalePartyActive = false;
  private spawnGuard = false;
  private saveToast!: Phaser.GameObjects.Text;

  constructor() { super('WorldMapScene'); }

  create() {

    playBgm(this, 'waterfall');
    // Reset all per-session state
    this.cutsceneActive = false;
    this.finalePartyActive = !!this.registry.get('waterfallFinalePartyPending');
    this.isMoving       = false;
    this.walkFrame      = 0;
    this.walkTimer      = 0;

    // Grace period: ignore exit triggers for a moment after spawning so we never
    // bounce straight back through a doorway/route boundary we just entered from.
    this.spawnGuard = true;
    this.time.delayedCall(600, () => { this.spawnGuard = false; });

    // Clear any key states left over from previous scenes (e.g. StarterSelectScene)
    this.input.keyboard?.resetKeys();

    // Restore spawn position
    const rx = this.registry.get('returnX') as number | undefined;
    const ry = this.registry.get('returnY') as number | undefined;
    if (rx !== undefined) { this.px = rx; this.py = ry as number; }
    this.registry.remove('returnX'); this.registry.remove('returnY');

    // The finale returns to the real Waterfall City map. Centre the player on
    // the river promenade so the 3D follow camera frames the waterfall and the
    // complete celebration cast ahead of them.
    if (this.finalePartyActive) {
      this.px = 16.5 * TILE;
      this.py = 16.4 * TILE;
      this.facing = 1;
      this.cycling = false;
    }

    this.map = buildMap();

    // Publish the four landmark buildings (home / rival / lab / Pokémon Center)
    // to the 3D engine so each gets its own distinct GLB on its exact footprint,
    // instead of blurring together as generic extruded boxes.
    this.buildingPlots = BUILDINGS.map(b => ({ x: b.col, y: b.row, w: b.w, h: b.h, model: b.id, doorCol: b.doorCol, doorRow: b.doorRow }));
    // Replace the flat painted 2D mountain ranges with real 3D mountain backdrops.
    // Each plot footprint erases the painted mountain art and stops it extruding as
    // blocky walls, while nestling the scenic mountain-foothill village diorama at Mt. Bukhan.
    //  - foothill vista (rows 5-7, cols 40-53 — solid border tiles)
    //  - north edge     (rows 0-4, cols 2-55)
    //  - east edge      (rows 0-19, cols 56-63)
    this.buildingPlots.push({ x: 40, y: 5, w: 14, h: 3,  model: 'pokemonvillage' });
    this.buildingPlots.push({ x: 2,  y: 0, w: 54, h: 5,  model: 'mountainrange' });
    this.buildingPlots.push({ x: 56, y: 0, w: 8,  h: 20, model: 'mountainrange' });
    // The filler residential blocks are solid on the tile grid (BUILDING/ROOF),
    // but with only the named landmarks rising in 3D they read as empty grey lots
    // the player inexplicably can't walk onto. Give every block real houses and
    // shops from the regional generic pool (model-less authored plots).
    // One building per block keeps the triangle budget sane (each generic GLB is
    // ~27k tris); the 9-row upper blocks get two, stacked north/south.
    for (const y of [19, 25]) {
      for (const [x, w] of [[23, 7], [31, 7], [39, 7], [47, 9]] as const) {
        this.buildingPlots.push({ x, y, w, h: 5 });
      }
    }
    for (const [x, w] of [[39, 7], [47, 9]] as const) {
      this.buildingPlots.push({ x, y: 9, w, h: 4 });
      this.buildingPlots.push({ x, y: 13, w, h: 5 });
    }
    // Only those named landmarks should rise in 3D — the filler residential
    // blocks looked like stray red-brick boxes, so drop them from the 3D view.
    this.onlyNamedBuildings = true;
    // Pin the express bus GLB to its stop (the coach that heads to Songhyeon),
    // once it's unlocked, instead of scattering buses on random roads.
    this.vehiclePlots = this.busUnlocked()
      ? [{ x: this.BUS_COL, y: this.BUS_ROW, model: 'bus', rot: Math.PI / 2 }]
      : [];

    // Safety: never strand the player (e.g. a Fly landing boxed in by the trees
    // on the west side). Find the nearest OPEN tile that also has a walkable exit,
    // not just a solid check — a walkable pocket ringed by trees is still a trap.
    const spawnRow = Math.floor(this.py / TILE);
    const spawnCol = Math.floor(this.px / TILE);
    const isOpen = (r: number, c: number) => r >= 0 && r < ROWS && c >= 0 && c < COLS && !SOLID.has(this.map[r][c]);
    const hasExit = (r: number, c: number) => isOpen(r + 1, c) || isOpen(r - 1, c) || isOpen(r, c + 1) || isOpen(r, c - 1);
    if (!isOpen(spawnRow, spawnCol) || !hasExit(spawnRow, spawnCol)) {
      outer:
      for (let rad = 1; rad < 14; rad++) {
        for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
          const r = spawnRow + dr, c = spawnCol + dc;
          if (isOpen(r, c) && hasExit(r, c)) { this.px = c * TILE + TILE / 2; this.py = r * TILE + TILE / 2; break outer; }
        }
      }
    }

    this.drawMap();
    this.drawBuildings();
    this.drawBus();
    this.createPlayer();
    this.setupCamera();
    this.setupInput();
    this.createUI();
    this.addLabels();

    if (this.finalePartyActive) this.startWaterfallFinaleParty();

    // Trigger any pending evolutions on return from battle
    if (!this.finalePartyActive) this.time.delayedCall(300, () => maybeLaunchEvolution(this));
  }

  // ── Map rendering ─────────────────────────────────────────────────────────
  private drawMap() {
    // Bake to a static texture (one draw call/frame instead of thousands)
    const g = this.make.graphics({ x: 0, y: 0 });
    this.mapGraphics = g as unknown as Phaser.GameObjects.Graphics; // keep ref for helper methods

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const tile = this.map[r][c];
        g.fillStyle(TILE_COLOR[tile], 1);
        g.fillRect(c * TILE, r * TILE, TILE, TILE);
        if (tile === T.TREE)    this.drawTree(c * TILE + TILE / 2, r * TILE + TILE / 2);
        if (tile === T.MOUNTAIN) this.drawMountain(c * TILE, r * TILE);
        if (tile === T.ROAD_H || tile === T.ROAD_V) this.drawRoadLine(c * TILE, r * TILE, tile);
        if (tile === T.WATER)   this.drawWaterShimmer(c * TILE, r * TILE, c, r);
      }
    }

    const texKey = '__worldMapBaked__';
    if (this.textures.exists(texKey)) this.textures.remove(texKey);
    g.generateTexture(texKey, COLS * TILE, ROWS * TILE);
    g.destroy();
    this.add.image(0, 0, texKey).setOrigin(0, 0).setDepth(0);
  }

  private drawTree(x: number, y: number) {
    this.mapGraphics.fillStyle(0x1a5c1a, 1);
    this.mapGraphics.fillTriangle(x, y - 12, x - 9, y + 6, x + 9, y + 6);
    this.mapGraphics.fillStyle(0x4a3020, 1);
    this.mapGraphics.fillRect(x - 3, y + 6, 6, 6);
  }

  private drawMountain(x: number, y: number) {
    this.mapGraphics.fillStyle(0x6a6060, 1);
    this.mapGraphics.fillTriangle(x + TILE / 2, y + 2, x + 2, y + TILE - 2, x + TILE - 2, y + TILE - 2);
    this.mapGraphics.fillStyle(0xffffff, 0.7);
    this.mapGraphics.fillTriangle(x + TILE / 2, y + 2, x + TILE / 2 - 5, y + 10, x + TILE / 2 + 5, y + 10);
  }

  private drawRoadLine(x: number, y: number, tile: Tile) {
    this.mapGraphics.fillStyle(0xb6a892, 0.55);
    if (tile === T.ROAD_H) this.mapGraphics.fillRect(x, y + TILE / 2 - 1, TILE, 2);
    else this.mapGraphics.fillRect(x + TILE / 2 - 1, y, 2, TILE);
  }

  private drawWaterShimmer(x: number, y: number, c: number, r: number) {
    this.mapGraphics.fillStyle(0x66bbff, 0.5);
    const offset = (c + r) % 3;
    this.mapGraphics.fillRect(x + offset * 6, y + 4, 10, 3);
    this.mapGraphics.fillRect(x + offset * 4 + 4, y + 14, 8, 3);
    this.mapGraphics.fillRect(x + offset * 5 + 2, y + 22, 12, 3);
  }

  // ── Player ────────────────────────────────────────────────────────────────
  private createPlayer() {
    this.playerSprite = this.add.graphics();
    this.playerSprite.setDepth(20);
    this.drawCharacter();
  }

  private drawCharacter() {
    (this.cycling ? drawRiderBody : drawTrainerBody)(this.playerSprite, this.facing, this.walkFrame, playerDesign(this.registry));
    this.playerSprite.setPosition(this.px, this.py);
  }

  // ── Camera ────────────────────────────────────────────────────────────────
  private setupCamera() {
    const worldW = COLS * TILE;
    const worldH = ROWS * TILE;

    // Main world camera: follows player, zoomed in
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setZoom(1.5);
    this.cameras.main.startFollow(this.playerSprite, true, 0.08, 0.08);

  }

  // ── Special buildings ─────────────────────────────────────────────────────
  private drawBuildings() {
    const g = this.add.graphics().setDepth(3);

    for (const b of BUILDINGS) {
      const x = b.col * TILE, y = b.row * TILE;
      const w = b.w * TILE,   h = b.h * TILE;

      // Wall
      g.fillStyle(b.wallColor, 1); g.fillRect(x, y, w, h);
      g.lineStyle(2, 0x333333, 1); g.strokeRect(x, y, w, h);

      // Roof (triangle)
      g.fillStyle(b.roofColor, 1);
      g.fillTriangle(x - 4, y, x + w / 2, y - TILE * 1.5, x + w + 4, y);

      // Windows
      g.fillStyle(b.accentColor, 1);
      g.fillRect(x + 4, y + 6, 18, 14);
      g.fillRect(x + w - 22, y + 6, 18, 14);
      g.lineStyle(1, 0xffffff, 0.8);
      g.strokeRect(x + 4, y + 6, 18, 14);
      g.strokeRect(x + w - 22, y + 6, 18, 14);
      // Window cross
      g.lineBetween(x + 13, y + 6, x + 13, y + 20);
      g.lineBetween(x + 4, y + 13, x + 22, y + 13);
      g.lineBetween(x + w - 13, y + 6, x + w - 13, y + 20);
      g.lineBetween(x + w - 22, y + 13, x + w - 4, y + 13);

      // Door
      const dx = b.doorCol * TILE, dy = (b.row + b.h - 1) * TILE;
      g.fillStyle(0x8b4513, 1); g.fillRect(dx + 4, dy, TILE - 8, TILE);
      g.fillStyle(0xddaa44, 1); g.fillCircle(dx + TILE - 10, dy + TILE / 2, 3);

      // Door step
      g.fillStyle(0xaaaaaa, 1); g.fillRect(dx, dy + TILE - 4, TILE, 8);
    }

    // Labels
    for (const b of BUILDINGS) {
      this.add.text(
        (b.col + b.w / 2) * TILE,
        (b.row - 2) * TILE,
        this.buildingLabel(b),
        { fontSize: '9px', color: '#ffffff', backgroundColor: '#00000099', padding: { x: 4, y: 2 } }
      ).setOrigin(0.5, 1).setDepth(4);
    }

    // Enter prompt (fixed to camera)
    this.enterPrompt = this.add.text(400, 460, '', {
      fontSize: '14px', color: '#ffe44e', backgroundColor: '#00000099',
      padding: { x: 10, y: 5 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(100).setVisible(false);
  }

  // ── Input ─────────────────────────────────────────────────────────────────
  private setupInput() {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.interactKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.enterKey    = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.shiftKey    = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    // C hops on/off the bike (once obtained) — same control as the routes/cities.
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.C).on('down', () => {
      if (!this.cutsceneActive && hasBike(this.registry)) { this.cycling = !this.cycling; this.drawCharacter(); }
    });
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.M).on('down', () => {
      if (!this.cutsceneActive) this.scene.launch('MenuScene');
    });
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.B).on('down', () => {
      if (!this.cutsceneActive) this.scene.launch('MenuScene');
    });
    this.input.keyboard!.on('keydown-F5', (e: KeyboardEvent) => {
      e.preventDefault();
      this.saveGame();
    });
  }

  // ── UI ────────────────────────────────────────────────────────────────────
  private createUI() {
    // Top-left objective guide for the opening tutorial (self-hides once a starter
    // is chosen, so it never shows during the post-game finale).
    mountQuestHint(this);

    // Controls hint
    const controlsHint = this.add.text(0, 0, tr('WASD/Arrows  |  SPACE: enter  |  SHIFT: run  |  M: menu'), {
      fontSize: '11px', color: '#cccccc', backgroundColor: '#00000099', padding: { x: 6, y: 3 },
    }).setScrollFactor(0).setDepth(100);
    // Keyboard hints mean nothing on a touch screen, where the joystick also
    // sits in that corner.
    const touchUi = performanceProfile().mobile;
    controlsHint.setVisible(!touchUi);

    // Running shoes indicator
    this.shoesText = this.add.text(0, 0, tr('👟 RUNNING'), {
      fontSize: '12px', color: '#ffe44e', backgroundColor: '#00000099', padding: { x: 6, y: 3 },
    }).setScrollFactor(0).setDepth(100).setVisible(false);
    // The world camera is zoomed (1.5x) about the screen centre, which pushed
    // these scrollFactor(0) labels — authored for an unzoomed 800x600 layout —
    // off the left edge ("…달리기 | M: 메뉴"). Pin them in real screen space.
    const pinHud = () => {
      const W = this.scale.width, H = this.scale.height;
      const zs = 1 / (this.cameras.main?.zoom || 1);
      const at = (o: Phaser.GameObjects.Text, sx: number, sy: number) => {
        o.setPosition(W * 0.5 * (1 - zs) + sx * zs, H * 0.5 * (1 - zs) + sy * zs);
      };
      // Positions are screen pixels; the labels keep the camera's magnification.
      at(controlsHint, 12, H - 12 - controlsHint.height * (this.cameras.main?.zoom || 1));
      at(this.shoesText, 14, touchUi ? 64 : H - 20 - (controlsHint.height + this.shoesText.height) * (this.cameras.main?.zoom || 1));
    };
    pinHud();
    this.scale.on('resize', pinHud);
    this.events.once('shutdown', () => this.scale.off('resize', pinHud));

    // Cutscene dialog (same DialogBox, lives on overworld)
    this.cutsceneDialog = new DialogBox(this, 1280, 720);

    // Save toast notification
    this.saveToast = this.add.text(400, 440, tr('💾  Game Saved'), {
      fontSize: '13px', color: '#ffe44e', backgroundColor: '#00000099',
      padding: { x: 10, y: 5 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200).setAlpha(0);

    // Auto-save every 60 seconds
    this.time.addEvent({
      delay: 60_000,
      loop: true,
      callback: () => {
        if (SaveManager.autoSave(this.registry, this.px, this.py)) this.showSaveToast();
      },
    });
  }

  private addLabels() {
    const label = (text: string, col: number, row: number) =>
      this.add.text(col * TILE + TILE / 2, row * TILE + TILE / 2, tr(text), {
        fontSize: '8px', color: '#000', backgroundColor: '#ffffffaa',
        padding: { x: 2, y: 1 },
      }).setOrigin(0.5).setDepth(5);

    label('폭포시티\nWaterfall City', 36, 20);
    label('Town Hall', 26, 33);
    label('Central Park', 15, 38);
    label('Waterfall', 15, 10);
    label('Mt. Bukhan\n북한산', 45, 3);
    label('Forest Path', 4, 25);
  }

  // ── True-ending celebration in the real 3D Waterfall City ──────────────

  private startWaterfallFinaleParty() {
    this.cutsceneActive = true;
    this.playerSprite.setData('characterLookAt3D', { x: 16.5 * TILE, y: 13.2 * TILE });

    const lookAt = { x: this.px, y: this.py };
    for (const guest of WATERFALL_FINALE_GUESTS) {
      this.addFinalePartyGuest(guest, lookAt);
    }

    // The rival uses the opposite-gender authored trainer model selected at
    // the beginning of the game, and remains a full 3D character in the crowd.
    const rival = this.add.graphics()
      .setPosition(16.7 * TILE, 15.05 * TILE)
      .setDepth(45);
    drawTrainerBody(rival, 0, 0, rivalDesign(this.registry));
    markRivalPortrait(rival, this.registry);
    rival.setData('characterLookAt3D', lookAt);
    this.addFinalePartyLabel(rival, rivalTrainerName(this.registry), '#a9dcff');

    this.add.text(this.scale.width / 2, 32, t(
      'WATERFALL CITY · UNIFIED CHAMPION CELEBRATION',
      '폭포시티 · 온누리 통합 챔피언 축하 파티',
    ), {
      fontSize: '23px', color: '#fff0a8', fontStyle: 'bold',
      stroke: '#2b1308', strokeThickness: 6,
      backgroundColor: '#071027b8', padding: { x: 12, y: 6 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(240);

    // Fixed-screen lantern glow and petals provide the party layer while the
    // world, waterfall and every guest continue to render in true 3D.
    for (let i = 0; i < 16; i++) {
      const x = 28 + (i * (this.scale.width - 56)) / 15;
      const lantern = this.add.circle(x, 78 + (i % 2) * 17, 8, i % 3 ? 0xffb84d : 0xff625f, 0.9)
        .setScrollFactor(0).setDepth(230).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: lantern, alpha: { from: 0.42, to: 1 }, scale: { from: 0.86, to: 1.18 },
        duration: 820 + i * 30, yoyo: true, repeat: -1, ease: 'Sine.inOut',
      });
    }

    this.registry.set('finaleResumePhase', 'party');
    SaveManager.save(this.registry, this.px, this.py, 'WorldMapScene');
    this.cameras.main.fadeIn(900);
    this.time.delayedCall(900, () => {
      this.cutsceneDialog.show([
        t(
          'When the ending credits finish, you return to Waterfall City. Every lantern in your hometown is already alight.',
          '엔딩 크레딧이 끝나고 폭포시티로 돌아오자, 고향의 모든 등불이 이미 환하게 밝혀져 있다.',
        ),
        t(
          'Professor Song, all eight southern Gym Leaders, the Elite Four, Champion Hwangeum, your family and every friend from the journey have gathered as 3D figures beside the waterfall.',
          '송 박사와 남쪽의 여덟 체육관 관장, 사천왕, 챔피언 황금, 가족과 여행에서 만난 주요 인물들이 모두 폭포 앞에 모여 있다.',
        ),
        t(
          'Professor Song: Two Leagues and one reunited Onnuri. No trainer in our history has ever walked as far as you did. Welcome home, Champion.',
          '송 박사: 두 개의 리그, 그리고 다시 하나가 된 온누리. 온누리 역사상 이토록 멀리까지 나아간 트레이너는 없었단다. 돌아온 걸 환영한다, 챔피언.',
        ),
        t(
          'Leader Byeoksan: Every Gym in the south closed its doors tonight. This night belongs to the Champion of Champions!',
          '관장 벽산: 오늘 밤 남쪽의 모든 체육관이 문을 닫았어. 이 밤은 챔피언 중의 챔피언을 위한 밤이다!',
        ),
        t(
          'Champion Hwangeum: No titles, no battles. Eat, laugh and remember everyone who carried you this far. You earned this.',
          '챔피언 황금: 오늘은 직함도, 배틀도 없어. 마음껏 먹고 웃으면서 여기까지 함께 걸어온 모두를 기억해. 충분한 자격이 있으니까.',
        ),
        t(
          'Music, lanterns, fireworks and falling petals fill Waterfall City until the last guests finally begin to leave.',
          '음악과 등불, 불꽃놀이, 흩날리는 꽃잎이 폭포시티를 가득 채우고, 마침내 마지막 손님들까지 하나둘 돌아가기 시작한다.',
        ),
        t(
          'Much later, your Rival quietly asks you to follow them to the waterfall where the journey first began.',
          '한참 뒤, 라이벌은 여행이 처음 시작된 폭포 앞으로 조용히 따라오라고 손짓한다.',
        ),
      ], () => this.finishWaterfallFinaleParty());
    });
  }

  private addFinalePartyGuest(
    guest: FinalePartyActor,
    lookAt: { x: number; y: number },
  ): Phaser.GameObjects.Graphics {
    const actor = this.add.graphics()
      // Pull the crowd into the elevated camera's shared safe frame so no Gym
      // Leader is clipped along the top edge of desktop or mobile layouts.
      .setPosition(guest.col * TILE, (guest.row + 0.8) * TILE)
      .setDepth(40 + Math.round(guest.row));
    drawNpcBody(actor, guest.outfit, { hair: guest.hair });
    if (guest.trainerKey) markTrainerPortrait(actor, guest.trainerKey);
    actor.setData('characterLookAt3D', lookAt);
    this.addFinalePartyLabel(actor, speakerName(guest.labelEn));
    return actor;
  }

  private addFinalePartyLabel(
    actor: Phaser.GameObjects.Graphics,
    label: string,
    color = '#ffffff',
  ) {
    this.add.text(actor.x, actor.y - 30, label, {
      fontSize: '8px', color, fontStyle: 'bold',
      backgroundColor: '#071027c9', padding: { x: 3, y: 2 },
    }).setOrigin(0.5).setDepth(actor.depth + 1)
      .setData('characterLabel3D', true)
      .setData('characterLabelTarget3D', actor);
  }

  private finishWaterfallFinaleParty() {
    if (!this.finalePartyActive) return;
    this.finalePartyActive = false;
    this.registry.remove('waterfallFinalePartyPending');
    this.registry.set('finaleResumePhase', 'night');
    SaveManager.save(this.registry, 15 * TILE + TILE / 2, 8 * TILE + TILE / 2, 'WaterfallFinaleScene');
    this.cameras.main.fadeOut(1100, 0, 0, 0, () => {
      this.scene.start('WaterfallFinaleScene', { phase: 'night' });
    });
  }

  // ── Update ────────────────────────────────────────────────────────────────
  update(_: number, delta: number) {
    // During cutscene handle only dialog input
    if (this.cutsceneActive) {
      if (this.cutsceneDialog.isInChoice()) {
        // Navigate choices with the D-pad (up/down); confirm with A — never the B button.
        if (Phaser.Input.Keyboard.JustDown(this.cursors.up)   || Phaser.Input.Keyboard.JustDown(this.wasd.up))   this.cutsceneDialog.navigateChoice(-1);
        if (Phaser.Input.Keyboard.JustDown(this.cursors.down) || Phaser.Input.Keyboard.JustDown(this.wasd.down)) this.cutsceneDialog.navigateChoice(1);
        if (Phaser.Input.Keyboard.JustDown(this.interactKey) || Phaser.Input.Keyboard.JustDown(this.enterKey)) this.cutsceneDialog.confirmChoice();
      } else if (Phaser.Input.Keyboard.JustDown(this.interactKey) || Phaser.Input.Keyboard.JustDown(this.enterKey)) {
        this.cutsceneDialog.advance();
      }
      return;
    }

    const dt = delta / 1000;
    let dx = 0, dy = 0;

    if (this.cursors.left.isDown  || this.wasd.left.isDown)  { dx = -1; this.facing = 2; }
    if (this.cursors.right.isDown || this.wasd.right.isDown) { dx =  1; this.facing = 3; }
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    { dy = -1; this.facing = 1; }
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  { dy =  1; this.facing = 0; }

    this.isMoving = dx !== 0 || dy !== 0;

    const hasShoes = !!this.registry.get('hasRunningShoes');
    const running  = hasShoes && this.shiftKey.isDown && this.isMoving;
    const speed    = this.cycling ? BIKE_SPEED : (running ? this.RUN_SPEED : this.BASE_SPEED);
    this.shoesText.setVisible(running);

    if (this.isMoving) {
      const len = Math.sqrt(dx * dx + dy * dy);
      dx /= len; dy /= len;

      const nx = this.px + dx * speed * dt;
      const ny = this.py + dy * speed * dt;
      if (!this.collidesAt(nx, this.py)) this.px = nx;
      if (!this.collidesAt(this.px, ny)) this.py = ny;

      this.walkTimer += delta;
      if (this.walkTimer > (running ? 100 : 180)) {
        this.walkFrame = this.walkFrame === 0 ? 1 : 0;
        this.walkTimer = 0;
      }
    } else {
      this.walkFrame = 0;
      this.walkTimer = 0;
    }

    this.drawCharacter();
    this.checkBuildingDoors();
    this.checkBus();
    this.checkTownExit();
  }

  // ── Northern express bus → Songhyeon (송현) ──────────────────────────────────
  // Once Phase 1 is done and the North has opened up (the envoy's invitation, or the
  // Onnuri Champion beaten), an inter-regional coach runs from Waterfall City
  // straight to Songhyeon, the first of the eight 어사대 provinces — so the player can
  // return to the northern circuit from the home hub without retracing the whole way.
  private busUnlocked() {
    return !!(this.registry.get('northInviteSeen') || this.registry.get('championDefeated') || this.registry.get('northLeagueDone'));
  }
  private readonly BUS_COL = 26;   // on the main east–west road
  private readonly BUS_ROW = 24;

  private drawBus() {
    if (!this.busUnlocked()) return;
    const x = this.BUS_COL * 32, y = this.BUS_ROW * 32;
    const g = this.add.graphics().setDepth(6);
    g.fillStyle(0x000000, 0.2); g.fillEllipse(x + 30, y + 26, 60, 12);
    g.fillStyle(0xf2c14e); g.fillRoundedRect(x, y - 4, 60, 26, 5);
    g.fillStyle(0xcc3322); g.fillRect(x, y - 4, 60, 5);
    g.fillStyle(0x99e0ff); for (let i = 0; i < 4; i++) g.fillRect(x + 6 + i * 13, y + 3, 9, 8);
    g.fillStyle(0x222222); g.fillCircle(x + 14, y + 24, 5); g.fillCircle(x + 46, y + 24, 5);
    // Bus-stop sign
    g.fillStyle(0x3a3f52); g.fillRect(x - 16, y - 2, 3, 26);
    g.fillStyle(0x2a6ab0); g.fillRoundedRect(x - 26, y - 8, 22, 12, 2);
    this.add.text(x - 15, y - 2, '🚏', { fontSize: '11px' }).setOrigin(0.5);
    this.add.text(x + 30, y - 14, tr('🚌 Bus → Songhyeon 송현'), {
      fontSize: '9px', color: '#fff', backgroundColor: '#00000099', padding: { x: 3, y: 1 },
    }).setOrigin(0.5).setDepth(7);
  }

  private checkBus() {
    if (!this.busUnlocked()) return;
    const bx = this.BUS_COL * 32 + 30, by = this.BUS_ROW * 32 + 12;
    if (Math.hypot(this.px - bx, this.py - by) > 32 * 1.8) return;
    this.enterPrompt.setText(tr('SPACE — 🚌 Express Bus to Songhyeon (송현)')).setVisible(true);
    if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
      this.enterPrompt.setVisible(false);
      this.cutsceneActive = true;
      this.cutsceneDialog.show([
        '🚌 The northern express coach idles at the stop, engine rumbling.',
        'Driver: Non-stop to Songhyeon — first of the eight 어사대 provinces, up across the old border. Riding with me?',
      ], () => {
        this.cutsceneDialog.showChoice(
          () => this.rideBusToKaesong(),
          () => { this.cutsceneActive = false; },
        );
      });
    }
  }

  private rideBusToKaesong() {
    const W = this.scale.width, H = this.scale.height;
    const g = this.add.graphics();
    g.fillStyle(0x0b1020, 1); g.fillRect(0, 0, W, H);
    g.fillStyle(0x141b30, 1); g.fillRect(0, H * 0.6, W, H * 0.4);
    g.fillStyle(0x1c2036, 1);
    g.fillTriangle(W * 0.10, H * 0.74, W * 0.30, H * 0.34, W * 0.52, H * 0.74);
    g.fillTriangle(W * 0.45, H * 0.74, W * 0.70, H * 0.28, W * 0.94, H * 0.74);
    g.fillStyle(0x3a3f52, 1); g.fillRect(0, H * 0.8, W, 6);   // highway
    const bus = this.add.graphics();
    bus.fillStyle(0xf2c14e); bus.fillRoundedRect(0, -20, 160, 38, 7);
    bus.fillStyle(0xcc3322); bus.fillRect(0, -20, 160, 6);
    bus.fillStyle(0x99e0ff); for (let i = 0; i < 6; i++) bus.fillRect(10 + i * 24, -10, 16, 13);
    bus.fillStyle(0x222222); bus.fillCircle(34, 18, 8); bus.fillCircle(126, 18, 8);
    bus.setPosition(-200, H * 0.8 - 6);
    this.tweens.add({ targets: bus, x: W + 240, duration: 3000, ease: 'Sine.easeIn' });
    const cap = this.add.text(W / 2, H * 0.14, tr('🚌  The express coach rolls north across the old border to Songhyeon…'), {
      fontSize: '15px', color: '#fff', fontStyle: 'bold', stroke: '#000', strokeThickness: 5, align: 'center', wordWrap: { width: W * 0.8 },
    }).setOrigin(0.5);
    const root = this.add.container(0, 0, [g, bus, cap]).setScrollFactor(0).setDepth(200);
    const zoom = this.cameras.main?.zoom ?? 1, s = 1 / zoom;
    root.setScale(s); root.setPosition((W / 2) * (1 - s), (H / 2) * (1 - s));
    this.time.delayedCall(3200, () => {
      this.cameras.main.fadeOut(700, 0, 0, 0, () => {
        this.registry.set('kaesongReturnX', 17 * 32 + 16);
        this.registry.set('kaesongReturnY', 21 * 32 + 16);
        this.scene.start('KaesongCityScene');
      });
    });
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  saveGame() {
    if (SaveManager.save(this.registry, this.px, this.py, 'WorldMapScene', 'manual')) this.showSaveToast();
  }

  private showSaveToast() {
    this.tweens.add({
      targets: this.saveToast,
      alpha: { from: 0, to: 1 },
      duration: 300, yoyo: true, hold: 1200,
      onComplete: () => this.saveToast.setAlpha(0),
    });
  }

  private checkBuildingDoors() {
    let near: BuildingDef | null = null;
    for (const b of BUILDINGS) {
      const doorX = b.doorCol * TILE + TILE / 2;
      const doorY = b.doorRow * TILE + TILE / 2;
      if (Math.hypot(this.px - doorX, this.py - doorY) < TILE * 1.4) {
        near = b; break;
      }
    }

    if (near) {
      const lbl = this.buildingLabel(near);
      this.enterPrompt.setText(t(`SPACE — Enter ${lbl}`, `SPACE — ${lbl} 입장`)).setVisible(true);
      if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.registry.set('returnX', near.doorCol * TILE + TILE / 2);
        this.registry.set('returnY', (near.doorRow + 1) * TILE + TILE / 2);
        if (near.scene === 'PokemonCenterScene') this.registry.set('pcReturnScene', 'WorldMapScene');
        SaveManager.save(this.registry, this.px, this.py);
        this.cameras.main.fadeOut(400, 0, 0, 0, () => {
          this.scene.start(near!.scene);
        });
      }
    } else {
      this.enterPrompt.setVisible(false);
    }
  }

  private collidesAt(x: number, y: number): boolean {
    const half = this.PW / 2 - 2;
    const corners = [
      [x - half, y - 4], [x + half, y - 4],
      [x - half, y + 8], [x + half, y + 8],
    ];
    return corners.some(([cx, cy]) => {
      const col = Math.floor(cx / TILE);
      const row = Math.floor(cy / TILE);
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return true;
      return SOLID.has(this.map[row][col]);
    });
  }

  // ── Town exit / rival cutscene ────────────────────────────────────────────
  private checkTownExit() {
    if (this.spawnGuard || this.cutsceneActive) return;   // don't trigger on spawn / during a cutscene
    const row = Math.floor(this.py / TILE);
    const rivalDone     = !!this.registry.get('rivalBattleDone');
    const starterChosen = !!this.registry.get('starterChosen');

    // Got the starter but haven't stopped home for the Running Shoes yet — the
    // protagonist realises they forgot something and turns back before leaving.
    if (starterChosen && !rivalDone && !this.registry.get('hasRunningShoes') && row >= 46) {
      this.cutsceneActive = true;
      this.py = 45 * TILE + 16;   // stop just short of the town edge
      this.drawCharacter();
      this.cutsceneDialog.show(
        [t('...Wait — I feel like I left something back home!', '집에 뭘 두고 온 것 같다!')],
        () => { this.cutsceneActive = false; },
      );
      return;
    }

    // First exit attempt → rival battle
    if (!rivalDone && starterChosen && row >= 46) {
      this.triggerRivalCutscene();
      return;
    }

    // After rival battle → enter Route 1 at its north end (clear of the north edge,
    // so we don't immediately bounce back to Waterfall City).
    if (rivalDone && row >= 56 && !this.cutsceneActive) {
      this.cutsceneActive = true;  // prevent multi-frame retrigger
      this.cameras.main.fadeOut(400, 0, 0, 0, () => {
        this.registry.set('routeReturnX', 13 * 32 + 16);
        this.registry.set('routeReturnY', 4 * 32 + 16);
        this.scene.start('RouteScene');
      });
    }
  }

  private triggerRivalCutscene() {
    this.cutsceneActive = true;

    // The rival runs in from the right. The whole challenge — dialogue and all — now plays
    // out HERE in the overworld; only when it ends do we cut to the battle window.
    const rival = this.add.graphics().setDepth(25);
    rival.setPosition(this.px + 320, this.py);
    this.drawMinhyukSprite(rival);
    markRivalPortrait(rival, this.registry);
    const nameTag = this.add.text(this.px + 320, this.py - 30, rivalTrainerName(this.registry), {
      fontSize: '10px', color: '#ffe44e', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(26);

    this.tweens.add({
      targets: [rival, nameTag],
      x: this.px + 64,
      duration: 600,
      ease: 'Power2',
      onComplete: () => {
        const rivalName  = rivalTrainerName(this.registry);
        const pName      = playerTrainerName(this.registry);
        const starterKey = (this.registry.get('starterKey') as string) ?? 'vipour';
        const rivalKey   = (this.registry.get('rivalKey')   as string) ?? 'onnurian';
        const sName = findForm(starterKey)?.data.name ?? 'that Pokémon';
        const rName = findForm(rivalKey)?.data.name ?? 'my partner';
        this.cutsceneDialog.show([
          `${rivalName}: Hey, ${pName}! Stop right there.`,
          `${rivalName}: You think you can just leave town with ${sName}?`,
          `${rivalName}: I chose ${rName}.\nWe have both been waiting for this.`,
          `${rivalName}: We battle. Right here, right now!`,
        ], () => {
          // Dialogue over → switch to the battle window (RivalBattleScene skips its own intro).
          this.registry.set('rivalIntroSeen', true);
          this.cameras.main.fadeOut(400, 0, 0, 0, () => this.scene.start('RivalBattleScene'));
        });
      },
    });
  }

  private drawMinhyukSprite(g: Phaser.GameObjects.Graphics) {
    // The rival — opposite gender to the player — runs in facing left.
    drawTrainerBody(g, 2, 0, rivalDesign(this.registry));
    // Name-tag backdrop (the label text is added + tweened by the caller so it follows).
    g.fillStyle(0x000000, 0.7); g.fillRoundedRect(-20, -36, 40, 12, 3);
  }

  /** A building's display label — the rival's house is named after the (gender-based) rival. */
  private buildingLabel(b: BuildingDef): string {
    return b.id === 'rival' ? `${rivalTrainerName(this.registry)}${t("'s House", '네 집')}` : tr(b.label);
  }
}
