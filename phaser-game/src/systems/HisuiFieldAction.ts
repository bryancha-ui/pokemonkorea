import Phaser from 'phaser';
import { Pokemon } from '../battle/Pokemon';
import { reconcileBadgeProgress } from '../data/Badges';
import { customForm } from '../data/CustomBattle';
import { DISGUIJAR_DATA, DISGUIJAR_MOVES } from '../data/CustomPokemon';
import { enemyLearnset } from '../data/Learnsets';
import { expMultiplierFor } from '../data/NorthernRegion';
import { fetchPokemon, fetchMove } from '../data/PokeAPI';
import { dexEntry, dexKeyFor } from '../data/Pokedex';
import { genderForPokemon } from '../data/PokemonGender';
import { caughtLocationName } from '../data/PokemonOrigin';
import { ground as openWorldGround, walkable as openWorldWalkable } from '../data/TravelWorld';
import { blackoutMessage, blackoutToCenter } from './Blackout';
import { DexTracker } from './DexTracker';
import {
  HISUI_MATERIALS,
  HisuiSurveySystem,
  materialLabel,
  openHisuiCraftingModal,
  showHisuiToast,
  type HisuiMaterialKey,
} from './HisuiSurveySystem';
import { t, pokeName, pokeNameEn } from './i18n';
import { Inventory, itemDef, itemName } from './Items';
import { LeaderboardProgress } from './LeaderboardProgress';
import { PartySystem, baseStatsFromData, type PartyEntry } from './PartySystem';
import { mobileSafeInsets } from './TouchControls';
import { fontScaleForScene } from './UiScale';
import { playPokemonCry } from './PokemonCry';
import { sfxCancel, sfxConfirm, sfxMove } from './UiSfx';
import { SaveManager } from '../utils/SaveManager';

const TILE = 32;

export type HisuiThrowMode = 'catch' | 'partner';
export type WildAwareness = 'calm' | 'curious' | 'alert' | 'flee' | 'capturing';

interface BiomeWildEntry {
  id: string | number;
  isCustom: boolean;
  minLv: number;
  maxLv: number;
  catchRate: number;
  temperament: 'docile' | 'skittish' | 'aggressive';
}

const SCENE_RETURN_PREFIX: Readonly<Record<string, [string, string]>> = {
  RouteScene:           ['routeReturnX', 'routeReturnY'],
  Route2Scene:          ['r2ReturnX', 'r2ReturnY'],
  Route3Scene:          ['route3ReturnX', 'route3ReturnY'],
  Route4Scene:          ['route4ReturnX', 'route4ReturnY'],
  Route5Scene:          ['route5ReturnX', 'route5ReturnY'],
  Route6Scene:          ['route6ReturnX', 'route6ReturnY'],
  BaekduPassScene:      ['baekduPassReturnX', 'baekduPassReturnY'],
  SeoraePassScene:      ['seoraeReturnX', 'seoraeReturnY'],
  DolmoeMineScene:      ['dolmoeReturnX', 'dolmoeReturnY'],
  JejuVentScene:        ['jejuVentReturnX', 'jejuVentReturnY'],
  ScholarsRoadScene:    ['scholarsRoadReturnX', 'scholarsRoadReturnY'],
  NorthernReachesScene: ['northReachesReturnX', 'northReachesReturnY'],
  SacredPeakScene:      ['sacredPeakReturnX', 'sacredPeakReturnY'],
};

export const WILD_FIELD_ROSTERS: Readonly<Record<string, readonly BiomeWildEntry[]>> = {
  RouteScene: [
    { id: 'disguijar',  isCustom: true,  minLv: 4,  maxLv: 7,  catchRate: 204, temperament: 'docile' },
    { id: 'layone',     isCustom: true,  minLv: 3,  maxLv: 6,  catchRate: 220, temperament: 'skittish' },
    { id: 'dundunguri', isCustom: true,  minLv: 4,  maxLv: 7,  catchRate: 210, temperament: 'docile' },
    { id: 'gawlhawk',   isCustom: true,  minLv: 5,  maxLv: 8,  catchRate: 195, temperament: 'aggressive' },
    { id: 'gatnannu',   isCustom: true,  minLv: 3,  maxLv: 6,  catchRate: 235, temperament: 'skittish' },
    { id: 25,           isCustom: false, minLv: 4,  maxLv: 7,  catchRate: 190, temperament: 'skittish' },
  ],
  Route2Scene: [
    { id: 'moranlovebird', isCustom: true, minLv: 12, maxLv: 14, catchRate: 200, temperament: 'skittish' },
    { id: 'squirrel1',     isCustom: true, minLv: 12, maxLv: 14, catchRate: 220, temperament: 'skittish' },
    { id: 'mugunga',       isCustom: true, minLv: 12, maxLv: 15, catchRate: 210, temperament: 'docile' },
    { id: 'ivelon',        isCustom: true, minLv: 13, maxLv: 15, catchRate: 195, temperament: 'docile' },
    { id: 'venombee',      isCustom: true, minLv: 13, maxLv: 15, catchRate: 190, temperament: 'aggressive' },
    { id: 'kkorisagwi',    isCustom: true, minLv: 13, maxLv: 15, catchRate: 185, temperament: 'aggressive' },
  ],
  BaekduPassScene: [
    { id: 'bosongnun',       isCustom: true, minLv: 16, maxLv: 19, catchRate: 200, temperament: 'docile' },
    { id: 'onnurigrowlithe', isCustom: true, minLv: 17, maxLv: 20, catchRate: 190, temperament: 'aggressive' },
    { id: 'babymammoth',     isCustom: true, minLv: 17, maxLv: 20, catchRate: 185, temperament: 'docile' },
    { id: 'glacewing',       isCustom: true, minLv: 16, maxLv: 19, catchRate: 195, temperament: 'skittish' },
    { id: 'gawlhawk',        isCustom: true, minLv: 18, maxLv: 20, catchRate: 180, temperament: 'aggressive' },
  ],
  Route3Scene: [
    { id: 'cerrapin',    isCustom: true, minLv: 21, maxLv: 24, catchRate: 180, temperament: 'docile' },
    { id: 'ottershaman', isCustom: true, minLv: 21, maxLv: 24, catchRate: 190, temperament: 'docile' },
    { id: 'tigerbabe',   isCustom: true, minLv: 22, maxLv: 24, catchRate: 185, temperament: 'aggressive' },
    { id: 'kingfisher',  isCustom: true, minLv: 21, maxLv: 24, catchRate: 195, temperament: 'skittish' },
    { id: 'volthopper',  isCustom: true, minLv: 21, maxLv: 24, catchRate: 200, temperament: 'skittish' },
    { id: 'aroryong',    isCustom: true, minLv: 23, maxLv: 25, catchRate: 95,  temperament: 'aggressive' },
  ],
  Route4Scene: [
    { id: 'sandygastx',  isCustom: true, minLv: 25, maxLv: 28, catchRate: 185, temperament: 'docile' },
    { id: 'twinkluppy',  isCustom: true, minLv: 25, maxLv: 28, catchRate: 190, temperament: 'skittish' },
    { id: 'butlerawn',   isCustom: true, minLv: 26, maxLv: 29, catchRate: 175, temperament: 'aggressive' },
    { id: 'kelpoxin',    isCustom: true, minLv: 26, maxLv: 28, catchRate: 180, temperament: 'aggressive' },
    { id: 'sandfox',     isCustom: true, minLv: 25, maxLv: 28, catchRate: 190, temperament: 'skittish' },
  ],
  Route5Scene: [
    { id: 'ssaktrin',       isCustom: true, minLv: 29, maxLv: 33, catchRate: 180, temperament: 'docile' },
    { id: 'palmcockatoo',   isCustom: true, minLv: 30, maxLv: 33, catchRate: 170, temperament: 'aggressive' },
    { id: 'honupup',        isCustom: true, minLv: 29, maxLv: 32, catchRate: 185, temperament: 'skittish' },
    { id: 'trumpetcreeper', isCustom: true, minLv: 29, maxLv: 32, catchRate: 190, temperament: 'docile' },
    { id: 'ghograss',       isCustom: true, minLv: 30, maxLv: 33, catchRate: 180, temperament: 'docile' },
  ],
  JejuVentScene: [
    { id: 'redheadagama', isCustom: true, minLv: 34, maxLv: 38, catchRate: 170, temperament: 'aggressive' },
    { id: 'dynabeetle',   isCustom: true, minLv: 34, maxLv: 38, catchRate: 165, temperament: 'aggressive' },
    { id: 'halubang',     isCustom: true, minLv: 35, maxLv: 39, catchRate: 155, temperament: 'docile' },
    { id: 'blazekunk',    isCustom: true, minLv: 34, maxLv: 37, catchRate: 175, temperament: 'aggressive' },
  ],
  DolmoeMineScene: [
    { id: 'nosepassx',   isCustom: true, minLv: 34, maxLv: 38, catchRate: 180, temperament: 'docile' },
    { id: 'crystbeetle', isCustom: true, minLv: 35, maxLv: 38, catchRate: 175, temperament: 'docile' },
    { id: 'silicutis',   isCustom: true, minLv: 35, maxLv: 39, catchRate: 170, temperament: 'aggressive' },
    { id: 'mushvenom',   isCustom: true, minLv: 35, maxLv: 38, catchRate: 170, temperament: 'aggressive' },
    { id: 'zoltile',     isCustom: true, minLv: 36, maxLv: 39, catchRate: 140, temperament: 'aggressive' },
  ],
  SeoraePassScene: [
    { id: 'luninari',       isCustom: true, minLv: 38, maxLv: 42, catchRate: 160, temperament: 'skittish' },
    { id: 'arctorodon',     isCustom: true, minLv: 39, maxLv: 43, catchRate: 135, temperament: 'aggressive' },
    { id: 'prowlrock',      isCustom: true, minLv: 38, maxLv: 42, catchRate: 150, temperament: 'aggressive' },
    { id: 'gorcobat',       isCustom: true, minLv: 38, maxLv: 41, catchRate: 165, temperament: 'skittish' },
    { id: 'babymammoth',    isCustom: true, minLv: 37, maxLv: 41, catchRate: 175, temperament: 'docile' },
  ],
  Route6Scene: [
    { id: 'ureunggul',    isCustom: true, minLv: 41, maxLv: 45, catchRate: 165, temperament: 'docile' },
    { id: 'metdoyaroe',   isCustom: true, minLv: 42, maxLv: 46, catchRate: 145, temperament: 'aggressive' },
    { id: 'ssangdungori', isCustom: true, minLv: 41, maxLv: 44, catchRate: 175, temperament: 'docile' },
    { id: 'turtleship',   isCustom: true, minLv: 43, maxLv: 46, catchRate: 130, temperament: 'aggressive' },
    { id: 'mperodactyl',  isCustom: true, minLv: 43, maxLv: 46, catchRate: 125, temperament: 'aggressive' },
  ],
  CliffClimbScene: [
    { id: 'kidstrel',     isCustom: true, minLv: 43, maxLv: 47, catchRate: 160, temperament: 'aggressive' },
    { id: 'falcrush',     isCustom: true, minLv: 45, maxLv: 48, catchRate: 135, temperament: 'aggressive' },
    { id: 'gorcobat',     isCustom: true, minLv: 44, maxLv: 47, catchRate: 155, temperament: 'skittish' },
    { id: 'samdumae',     isCustom: true, minLv: 45, maxLv: 48, catchRate: 130, temperament: 'aggressive' },
  ],
  ScholarsRoadScene: [
    { id: 'bookmoth',     isCustom: true, minLv: 46, maxLv: 50, catchRate: 150, temperament: 'skittish' },
    { id: 'booktoise',    isCustom: true, minLv: 46, maxLv: 50, catchRate: 145, temperament: 'docile' },
    { id: 'unsilgami',    isCustom: true, minLv: 47, maxLv: 51, catchRate: 135, temperament: 'skittish' },
    { id: 'yeomtaeja',    isCustom: true, minLv: 47, maxLv: 51, catchRate: 130, temperament: 'aggressive' },
    { id: 'dracoelido',   isCustom: true, minLv: 48, maxLv: 52, catchRate: 120, temperament: 'aggressive' },
  ],
  NorthernReachesScene: [
    { id: 'maewoyong',      isCustom: true, minLv: 54, maxLv: 58, catchRate: 120, temperament: 'docile' },
    { id: 'onnuriarcanine', isCustom: true, minLv: 55, maxLv: 59, catchRate: 110, temperament: 'aggressive' },
    { id: 'prowlnox',       isCustom: true, minLv: 55, maxLv: 59, catchRate: 110, temperament: 'aggressive' },
    { id: 'pipetiger',      isCustom: true, minLv: 56, maxLv: 60, catchRate: 100, temperament: 'aggressive' },
  ],
  ChilboHighlandsScene: [
    { id: 'prowlrock',    isCustom: true, minLv: 54, maxLv: 58, catchRate: 135, temperament: 'aggressive' },
    { id: 'gorcobat',     isCustom: true, minLv: 53, maxLv: 57, catchRate: 145, temperament: 'skittish' },
    { id: 'samdumae',     isCustom: true, minLv: 55, maxLv: 58, catchRate: 125, temperament: 'aggressive' },
    { id: 'longroffe',    isCustom: true, minLv: 54, maxLv: 58, catchRate: 130, temperament: 'docile' },
  ],
  SijungCoastScene: [
    { id: 'nootillunar',  isCustom: true, minLv: 54, maxLv: 58, catchRate: 130, temperament: 'skittish' },
    { id: 'turtleship',   isCustom: true, minLv: 55, maxLv: 59, catchRate: 120, temperament: 'aggressive' },
    { id: 'dracopaia',    isCustom: true, minLv: 55, maxLv: 59, catchRate: 105, temperament: 'aggressive' },
    { id: 'palossandx',   isCustom: true, minLv: 54, maxLv: 57, catchRate: 135, temperament: 'docile' },
  ],
  WonsanBeachScene: [
    { id: 'butlerawn',    isCustom: true, minLv: 53, maxLv: 57, catchRate: 140, temperament: 'aggressive' },
    { id: 'frysm',        isCustom: true, minLv: 53, maxLv: 57, catchRate: 145, temperament: 'docile' },
    { id: 'mperodactyl',  isCustom: true, minLv: 55, maxLv: 58, catchRate: 120, temperament: 'aggressive' },
  ],
  AhobiryongPassScene: [
    { id: 'beardiedragon', isCustom: true, minLv: 55, maxLv: 59, catchRate: 115, temperament: 'aggressive' },
    { id: 'dracoelido',    isCustom: true, minLv: 55, maxLv: 59, catchRate: 115, temperament: 'aggressive' },
    { id: 'neogulgamyeon', isCustom: true, minLv: 54, maxLv: 58, catchRate: 130, temperament: 'docile' },
  ],
  RyesongValleyScene: [
    { id: 'mugungmama',   isCustom: true, minLv: 54, maxLv: 58, catchRate: 130, temperament: 'docile' },
    { id: 'secommamma',   isCustom: true, minLv: 54, maxLv: 58, catchRate: 130, temperament: 'docile' },
    { id: 'nabiguni',     isCustom: true, minLv: 54, maxLv: 57, catchRate: 140, temperament: 'skittish' },
    { id: 'doksalsa',     isCustom: true, minLv: 55, maxLv: 58, catchRate: 120, temperament: 'aggressive' },
  ],
  HamhungMineScene: [
    { id: 'oribioass',    isCustom: true, minLv: 55, maxLv: 59, catchRate: 125, temperament: 'docile' },
    { id: 'martbadger',   isCustom: true, minLv: 55, maxLv: 59, catchRate: 125, temperament: 'aggressive' },
    { id: 'komodread',    isCustom: true, minLv: 56, maxLv: 60, catchRate: 110, temperament: 'aggressive' },
  ],
  FogboundManorScene: [
    { id: 'supiryeong',   isCustom: true, minLv: 55, maxLv: 59, catchRate: 125, temperament: 'skittish' },
    { id: 'honutomb',     isCustom: true, minLv: 55, maxLv: 59, catchRate: 125, temperament: 'docile' },
    { id: 'foxgeist',     isCustom: true, minLv: 55, maxLv: 59, catchRate: 125, temperament: 'aggressive' },
    { id: 'merrloween',   isCustom: true, minLv: 54, maxLv: 58, catchRate: 130, temperament: 'skittish' },
  ],
  SinuijuIceCaveScene: [
    { id: 'snoqueen',       isCustom: true, minLv: 56, maxLv: 60, catchRate: 115, temperament: 'docile' },
    { id: 'arctorodon',     isCustom: true, minLv: 56, maxLv: 60, catchRate: 115, temperament: 'aggressive' },
    { id: 'onnuriarcanine', isCustom: true, minLv: 56, maxLv: 60, catchRate: 110, temperament: 'aggressive' },
  ],
  KaemaPlateauScene: [
    { id: 'seuphaisin',   isCustom: true, minLv: 57, maxLv: 61, catchRate: 105, temperament: 'aggressive' },
    { id: 'daejangseung', isCustom: true, minLv: 57, maxLv: 61, catchRate: 110, temperament: 'aggressive' },
  ],
  RangrimMountainScene: [
    { id: 'prowlnox',     isCustom: true, minLv: 58, maxLv: 62, catchRate: 105, temperament: 'aggressive' },
    { id: 'pipetiger',    isCustom: true, minLv: 58, maxLv: 62, catchRate: 100, temperament: 'aggressive' },
    { id: 'ampere',       isCustom: true, minLv: 57, maxLv: 61, catchRate: 115, temperament: 'aggressive' },
  ],
  OpenWorldScene: [], // Uses OpenWorldScene's own 3D wildlife + enriches them in-place!
};

interface RoamingWildActor {
  uid: string;
  id: string | number;
  dexKey: string;
  isCustom: boolean;
  level: number;
  catchRate: number;
  isAlpha: boolean;
  isOutbreak?: boolean;
  temperament: 'docile' | 'skittish' | 'aggressive';
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  facingRad: number;
  wanderPhase: number;
  awareness: WildAwareness;
  awarenessTimer: number;
  attackCooldown: number;
  chargingUntil: number;
  chargeDirX: number;
  chargeDirY: number;
  /** Number of times this wild broke out of a direct field ball (builds wariness). */
  breakoutCount: number;
  object: Phaser.GameObjects.Image;
  badgeText: Phaser.GameObjects.Text;
  externalOpenWorldRef?: NonNullable<FieldHostScene['wildlife']>[number];
}

interface ResourceNodeActor {
  id: string;
  kind: 'apricorn' | 'tumblestone' | 'herb';
  x: number;
  y: number;
  harvested: boolean;
  respawnTimer: number;
  object: Phaser.GameObjects.Image;
}

interface CatchOddsEstimate {
  deflected: boolean;
  deflectReason: 'alert_guard' | 'level_cap' | 'none';
  finalProb: number;
  perShakeProb: number;
  tierColor: number;
  tierHex: string;
  chevrons: string;
}

type FieldHostScene = Phaser.Scene & {
  playerG?: Phaser.GameObjects.Graphics;
  px?: number;
  py?: number;
  yaw?: number;
  facing?: number;
  cutsceneActive?: boolean;
  bigMap?: boolean;
  photo?: boolean;
  leaving?: boolean;
  stepsSinceEncounter?: number;
  steps?: number;
  collides?: (x: number, y: number) => boolean;
  collidesAt?: (x: number, y: number) => boolean;
  blocked?: (x: number, y: number) => boolean;
  isSolid?: (x: number, y: number) => boolean;
  solid?: (x: number, y: number) => boolean;
  grassTileIds3D?: number[];
  map?: number[][];
  wildlife?: Array<{
    x: number;
    z: number;
    homeX: number;
    homeZ: number;
    id: string;
    level: number;
    catchRate: number;
    object: Phaser.GameObjects.Image;
  }>;
};

const BALL_CYCLE = ['pokeball', 'greatball', 'ultraball', 'masterball'] as const;

class HisuiFieldController {
  alive = true;
  private readonly isOpenWorld: boolean;
  private readonly wilds: RoamingWildActor[] = [];
  private readonly nodes: ResourceNodeActor[] = [];

  private throwMode: HisuiThrowMode = 'catch';
  private selectedBallKey = 'pokeball';
  private crouching = false;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeVecX = 0;
  private dodgeVecY = 1;
  private throwBusy = false;
  private smokeCloud?: { x: number; y: number; until: number; marker: Phaser.GameObjects.Image };

  // Trainer field health (crimson danger screen vignette)
  private trainerDamage = 0; // 0..3 (3 = blackout!)
  private damageRecoverTimer = 0;
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private moveAngleRad = Math.PI / 2;

  // UI & 3D proxy anchors
  private hudContainer!: Phaser.GameObjects.Container;
  private modePillBg!: Phaser.GameObjects.Rectangle;
  private modePillText!: Phaser.GameObjects.Text;
  private ballPillText!: Phaser.GameObjects.Text;
  private crouchPillBg!: Phaser.GameObjects.Rectangle;
  private crouchPillText!: Phaser.GameObjects.Text;
  private dodgePillText!: Phaser.GameObjects.Text;
  private smokePillText!: Phaser.GameObjects.Text;
  private craftPillText!: Phaser.GameObjects.Text;
  private reticleGfx!: Phaser.GameObjects.Graphics;
  private targetLabel!: Phaser.GameObjects.Text;
  private vignetteGfx!: Phaser.GameObjects.Graphics;
  private ballProxy3D!: Phaser.GameObjects.Image;

  // Keys
  private keyF?: Phaser.Input.Keyboard.Key;
  private keyZ?: Phaser.Input.Keyboard.Key;
  private keyX?: Phaser.Input.Keyboard.Key;
  private keyTab?: Phaser.Input.Keyboard.Key;
  private keyG?: Phaser.Input.Keyboard.Key;
  private keyQ?: Phaser.Input.Keyboard.Key;
  private keyOne?: Phaser.Input.Keyboard.Key;

  constructor(private readonly scene: FieldHostScene) {
    this.isOpenWorld = scene.scene.key === 'OpenWorldScene';
    Inventory.ensureInit(scene.registry);
    this.pickAvailableBall();

    const p = this.playerPos();
    this.lastPlayerX = p.x;
    this.lastPlayerY = p.y;

    this.ballProxy3D = scene.add.image(-9999, -9999, '__WHITE')
      .setVisible(false)
      .setAlpha(0.04)
      .setDepth(25)
      .setData('hisuiBallProxy3D', true);

    this.reticleGfx = scene.add.graphics()
      .setDepth(240)
      .setData('no3d', true);
    this.targetLabel = scene.add.text(0, 0, '', {
      fontSize: '11px',
      color: '#fff6d8',
      backgroundColor: '#0e182be0',
      padding: { x: 7, y: 3 },
      fontStyle: 'bold',
      stroke: '#050a14',
      strokeThickness: 2,
    }).setOrigin(0.5, 1).setDepth(241).setVisible(false).setData('no3d', true);

    this.vignetteGfx = scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(480)
      .setData('no3d', true);

    this.buildHud();
    this.setupInputs();
    this.spawnFieldPopulation();

    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private playerObj(): Phaser.GameObjects.Graphics | undefined {
    const direct = this.scene.playerG;
    if (direct && direct.active) return direct;
    const follow = (this.scene.cameras?.main as (Phaser.Cameras.Scene2D.Camera & { _follow?: unknown }) | undefined)?._follow;
    return follow as Phaser.GameObjects.Graphics | undefined;
  }

  private playerPos(): { x: number; y: number } {
    const pg = this.playerObj();
    const x = typeof this.scene.px === 'number' ? this.scene.px : (pg?.x ?? 0);
    const y = typeof this.scene.py === 'number' ? this.scene.py : (pg?.y ?? 0);
    return { x, y };
  }

  private setPlayerPos(x: number, y: number): void {
    if (typeof this.scene.px === 'number') this.scene.px = x;
    if (typeof this.scene.py === 'number') this.scene.py = y;
    const pg = this.playerObj();
    if (pg) {
      pg.setPosition(x, y);
      if (this.isOpenWorld) {
        pg.setData('characterElevation3D', openWorldGround(x / TILE, y / TILE) + 0.008);
      }
    }
  }

  private isSceneBusy(): boolean {
    if (!this.alive || !this.scene.scene.isActive()) return true;
    if (this.scene.cutsceneActive || this.scene.bigMap || this.scene.photo || this.scene.leaving) return true;
    if ((this.scene as unknown as { __pkDialogOpen?: boolean }).__pkDialogOpen) return true;
    if ((this.scene as unknown as { __hisuiCraftModal?: Phaser.GameObjects.Container }).__hisuiCraftModal?.active) return true;
    if ((this.scene as unknown as { __onnuriChronicleOpen?: boolean }).__onnuriChronicleOpen) return true;
    if (this.scene.scene.isActive('MenuScene') || this.scene.scene.isActive('PokedexScene') || this.scene.scene.isActive('EvolutionScene')) {
      return true;
    }
    return false;
  }

  private isPointBlocked(x: number, y: number): boolean {
    if (this.isOpenWorld) {
      return !openWorldWalkable(x / TILE, y / TILE);
    }
    try {
      if (this.scene.collides) return !!this.scene.collides(x, y);
      if (this.scene.collidesAt) return !!this.scene.collidesAt(x, y);
      if (this.scene.blocked) return !!this.scene.blocked(x, y);
      if (this.scene.isSolid) return !!this.scene.isSolid(x, y);
      if (this.scene.solid) return !!this.scene.solid(x, y);
      return false;
    } catch {
      return false;
    }
  }

  private isClearGround(x: number, y: number, pad = 9): boolean {
    const b = this.scene.cameras.main.getBounds();
    if (b.width > 64 && (x < b.left + TILE * 1.5 || x > b.right - TILE * 1.5 || y < b.top + TILE * 2 || y > b.bottom - TILE * 2)) {
      return false;
    }
    return !this.isPointBlocked(x, y)
      && !this.isPointBlocked(x - pad, y)
      && !this.isPointBlocked(x + pad, y)
      && !this.isPointBlocked(x, y - pad)
      && !this.isPointBlocked(x, y + pad);
  }

  private isPlayerInTallGrass(x: number, y: number): boolean {
    const map = this.scene.map;
    const grassIds = this.scene.grassTileIds3D;
    if (Array.isArray(map) && Array.isArray(grassIds) && grassIds.length > 0) {
      const col = Math.floor(x / TILE);
      const row = Math.floor(y / TILE);
      const tile = map[row]?.[col];
      if (typeof tile === 'number' && grassIds.includes(tile)) return true;
    }
    return false;
  }

  private isPlayerConcealed(x: number, y: number): boolean {
    const now = this.scene.time.now;
    if (this.smokeCloud && now < this.smokeCloud.until && Math.hypot(x - this.smokeCloud.x, y - this.smokeCloud.y) < TILE * 2.8) {
      return true;
    }
    return this.crouching && this.isPlayerInTallGrass(x, y);
  }

  /**
   * Field direct-catch authority level cap based on earned Gym Badges, Pokédex
   * Research Rank, and Hall of Fame status. Attempting to catch over-leveled or
   * aggressive wilds without stealth/battle requires real tactical setup!
   */
  private trainerAuthorityCap(): number {
    const reg = this.scene.registry;
    if (reg.get('hallOfFame') || reg.get('championDefeated')) return 80;
    const badges = reconcileBadgeProgress(reg);
    const rank = HisuiSurveySystem.surveyRank(reg).rank;
    return 14 + badges * 7 + rank * 2;
  }

  /**
   * Evaluate direct overworld Poké Ball catch difficulty & deflection rules:
   *  - Alert Alpha Pokémon or alert aggressive wilds deflect frontal direct balls!
   *  - Wilds far above the trainer's badge/research authority cap (`>= cap + 6`)
   *    deflect direct un-battled throws unless caught off-guard via Back Strike & Stealth!
   *  - Full-HP field catches use a genuinely challenging base factor (`0.26`),
   *    level-gap scaling, and 3 independent shake checks (`p_shake = p^(1/3)`),
   *    rewarding Smoke Bombs, tall-grass stealth, Back Strikes, Ultra Balls, or
   *    weakening them first via `[Tab]` Partner Battle.
   */
  private evaluateFieldCatchOdds(
    wild: RoamingWildActor,
    ballKey: string,
    isBackStrike: boolean,
  ): CatchOddsEstimate {
    const p = this.playerPos();
    const concealed = this.isPlayerConcealed(p.x, p.y);
    const ballRate = itemDef(ballKey)?.ballRate ?? 1;
    const cap = this.trainerAuthorityCap();

    if (ballRate >= 255) {
      return {
        deflected: false,
        deflectReason: 'none',
        finalProb: 1,
        perShakeProb: 1,
        tierColor: 0x52e096,
        tierHex: '#86ffbe',
        chevrons: '★★★',
      };
    }

    // 1. Alert guard deflection: enraged Alphas & alert aggressive wilds bat away frontal throws!
    if ((wild.isAlpha || wild.temperament === 'aggressive')
      && wild.awareness === 'alert'
      && !isBackStrike
      && !concealed) {
      return {
        deflected: true,
        deflectReason: 'alert_guard',
        finalProb: 0,
        perShakeProb: 0,
        tierColor: 0xe64538,
        tierHex: '#ff8a80',
        chevrons: '✖',
      };
    }

    // 2. Over-level authority deflection: high-level wilds shrug off casual field throws
    //    unless ambushed with BOTH concealment & Back Strike (or fought in Partner Battle).
    const overCap = wild.level - cap;
    if (overCap >= 6 && !(isBackStrike && (concealed || this.crouching))) {
      return {
        deflected: true,
        deflectReason: 'level_cap',
        finalProb: 0,
        perShakeProb: 0,
        tierColor: 0xe64538,
        tierHex: '#ff8a80',
        chevrons: '✖',
      };
    }

    // 3. Tactical direct-catch probability
    const researchBonus = HisuiSurveySystem.researchCatchBonus(this.scene.registry, wild.dexKey);
    const backMult = isBackStrike ? 1.78 : 1.0;
    const stealthMult = concealed ? 1.42 : this.crouching ? 1.18 : 0.86;
    const awarenessMult = wild.awareness === 'alert'
      ? 0.48
      : wild.awareness === 'flee'
        ? 0.65
        : wild.awareness === 'curious'
          ? 0.84
          : 1.0;
    const alphaMult = wild.isAlpha ? 0.36 : 1.0;
    const levelPenalty = overCap > -4
      ? Math.max(0.22, 1 - Math.max(0, overCap + 4) * 0.085)
      : Math.min(1.18, 1 + Math.min(10, -4 - overCap) * 0.018);
    const highLevelDrag = Math.max(0.46, 1.08 - wild.level * 0.0095);
    const breakoutWaryMult = Math.pow(0.74, Math.min(3, wild.breakoutCount));

    // Base full-HP field catch factor is 0.26 (vs 1.0+ weakened in battle), making
    // un-stealthed frontal Poke Ball throws low-odds (~10–24%) while rewarding setup!
    const rawProb = (wild.catchRate / 255)
      * 0.26
      * Math.pow(ballRate, 1.12)
      * backMult
      * stealthMult
      * awarenessMult
      * alphaMult
      * levelPenalty
      * highLevelDrag
      * breakoutWaryMult
      * researchBonus;

    const finalProb = Phaser.Math.Clamp(rawProb, 0.03, 0.92);
    const perShakeProb = Math.pow(finalProb, 1 / 3);

    if (finalProb >= 0.58) {
      return {
        deflected: false,
        deflectReason: 'none',
        finalProb,
        perShakeProb,
        tierColor: 0x4ee094,
        tierHex: '#92ffc4',
        chevrons: '▲▲▲',
      };
    }
    if (finalProb >= 0.30) {
      return {
        deflected: false,
        deflectReason: 'none',
        finalProb,
        perShakeProb,
        tierColor: 0xf4c84b,
        tierHex: '#ffe588',
        chevrons: '▲▲',
      };
    }
    return {
      deflected: false,
      deflectReason: 'none',
      finalProb,
      perShakeProb,
      tierColor: 0xf0783c,
      tierHex: '#ffb385',
      chevrons: '▲',
    };
  }

  // ── HUD Construction (Top-Left Quick Satchel & Action Deck) ────────────────

  private buildHud(): void {
    this.hudContainer = this.scene.add.container(0, 0)
      .setScrollFactor(0)
      .setDepth(490)
      .setData('no3d', true);

    const mkPill = (
      w: number,
      h: number,
      fill: number,
      stroke: number,
      text: string,
      onClick: () => void,
    ): { bg: Phaser.GameObjects.Rectangle; txt: Phaser.GameObjects.Text } => {
      const bg = this.scene.add.rectangle(0, 0, w, h, fill, 0.90)
        .setScrollFactor(0)
        .setStrokeStyle(1.5, stroke, 0.92)
        .setData('no3d', true)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (
          _p: Phaser.Input.Pointer,
          _lx: number,
          _ly: number,
          ev: Phaser.Types.Input.EventData,
        ) => {
          ev.stopPropagation();
          if (!this.isSceneBusy()) onClick();
        });
      const txt = this.scene.add.text(0, 0, text, {
        fontSize: '11px',
        color: '#fbf5e6',
        fontStyle: 'bold',
        stroke: '#060c17',
        strokeThickness: 2,
      }).setOrigin(0.5).setScrollFactor(0).setData('no3d', true);
      this.hudContainer.add([bg, txt]);
      return { bg, txt };
    };

    const mode = mkPill(134, 28, 0x162742, 0xe6bc56, '', () => this.toggleThrowMode());
    this.modePillBg = mode.bg;
    this.modePillText = mode.txt;

    const ball = mkPill(118, 28, 0x1a2d4c, 0xd8a84c, '', () => this.cycleBallOrThrow());
    this.ballPillText = ball.txt;
    this.hudContainer.list[this.hudContainer.list.length - 2] = ball.bg;

    const throwBtn = mkPill(94, 28, 0x7c2820, 0xf2c25e, '', () => this.triggerThrowAction());
    throwBtn.txt.setText(t('🎯 Throw [F]', '🎯 던지기 [F]', '🎯 投げる [F]'));

    const crouch = mkPill(88, 28, 0x18342e, 0x62c2b2, '', () => this.toggleCrouch());
    this.crouchPillBg = crouch.bg;
    this.crouchPillText = crouch.txt;

    const dodge = mkPill(88, 28, 0x26324a, 0x9ec5ff, '', () => this.triggerDodgeRoll());
    this.dodgePillText = dodge.txt;

    const smoke = mkPill(92, 28, 0x2d2442, 0xb89ef0, '', () => this.deploySmokeBomb());
    this.smokePillText = smoke.txt;

    const craft = mkPill(86, 28, 0x3b2c1a, 0xe2b653, '', () => this.openCrafting());
    this.craftPillText = craft.txt;

    this.layoutHud();
    this.refreshHudLabels();
  }

  private layoutHud(): void {
    const camera = this.scene.cameras?.main;
    if (!camera || !this.hudContainer?.active) return;
    const zoom = Math.max(0.01, camera.zoom || 1);
    const designW = this.scene.scale.width;
    const designH = this.scene.scale.height;
    const safe = mobileSafeInsets(designW, designH);
    const uiScale = Math.min(1.12, Math.max(0.88, fontScaleForScene(this.scene) * 0.92));

    const camCx = camera.x + camera.width / 2;
    const camCy = camera.y + camera.height / 2;
    const toCamX = (sx: number) => camCx + (sx - camCx) / zoom;
    const toCamY = (sy: number) => camCy + (sy - camCy) / zoom;

    this.hudContainer.setScale(uiScale / zoom);

    const baseScreenX = safe.left + 12;
    const baseScreenY = this.isOpenWorld ? safe.top + 104 : safe.top + 56;
    this.hudContainer.setPosition(toCamX(baseScreenX), toCamY(baseScreenY));

    const items = this.hudContainer.list;
    const layoutSpecs: Array<[number, number]> = [
      [67, 14],   // 0: mode (w=134)
      [199, 14],  // 1: ball cycle (w=118)
      [311, 14],  // 2: throw [F] (w=94)
      [44, 46],   // 3: crouch [Z] (w=88)
      [138, 46],  // 4: dodge [X] (w=88)
      [234, 46],  // 5: smoke [Q] (w=92)
      [329, 46],  // 6: craft [G] (w=86)
    ];
    for (let i = 0; i < layoutSpecs.length; i++) {
      const bg = items[i * 2] as Phaser.GameObjects.Rectangle | undefined;
      const txt = items[i * 2 + 1] as Phaser.GameObjects.Text | undefined;
      if (!bg || !txt) continue;
      bg.setPosition(layoutSpecs[i][0], layoutSpecs[i][1]);
      txt.setPosition(layoutSpecs[i][0], layoutSpecs[i][1]);
    }
  }

  private pickAvailableBall(): void {
    if (Inventory.count(this.scene.registry, this.selectedBallKey) > 0) return;
    for (const k of BALL_CYCLE) {
      if (Inventory.count(this.scene.registry, k) > 0) {
        this.selectedBallKey = k;
        return;
      }
    }
    this.selectedBallKey = 'pokeball';
  }

  private cycleBallOrThrow(): void {
    if (this.throwMode === 'partner') {
      this.toggleThrowMode();
      return;
    }
    const owned = BALL_CYCLE.filter(k => Inventory.count(this.scene.registry, k) > 0);
    if (owned.length <= 1) {
      sfxMove(this.scene);
      this.refreshHudLabels();
      return;
    }
    const idx = owned.indexOf(this.selectedBallKey as typeof BALL_CYCLE[number]);
    this.selectedBallKey = owned[(idx + 1) % owned.length];
    sfxMove(this.scene);
    this.refreshHudLabels();
  }

  private refreshHudLabels(): void {
    this.pickAvailableBall();
    const isCatch = this.throwMode === 'catch';
    this.modePillBg.setFillStyle(isCatch ? 0x182b49 : 0x4a221c, 0.92);
    this.modePillText.setText(
      isCatch
        ? t('🔴 Catch Mode [Tab]', '🔴 포획 모드 [Tab]', '🔴 捕獲モード [Tab]')
        : t('⚔ Partner Battle [Tab]', '⚔ 파트너 배틀 [Tab]', '⚔ 相棒バトル [Tab]'),
    );

    if (isCatch) {
      const def = itemDef(this.selectedBallKey);
      const cnt = Inventory.count(this.scene.registry, this.selectedBallKey);
      this.ballPillText.setText(`${def?.icon ?? '🔴'} ${def ? itemName(def) : 'Ball'} ×${cnt}`);
    } else {
      const lead = PartySystem.get(this.scene.registry).find(p => p && p.hp > 0);
      const lName = lead ? pokeNameEn(lead.name) : t('Partner', '파트너', '相棒');
      this.ballPillText.setText(`⚡ ${lName}`);
    }

    this.crouchPillBg.setFillStyle(this.crouching ? 0x1f5c4a : 0x162b26, 0.92);
    this.crouchPillText.setText(
      this.crouching
        ? t('🌿 Sneaking [Z]', '🌿 은신 중 [Z]', '🌿 隠密中 [Z]')
        : t('🌿 Crouch [Z]', '🌿 웅크리기 [Z]', '🌿 しゃがむ [Z]'),
    );

    this.dodgePillText.setText(t('💨 Roll [X]', '💨 구르기 [X]', '💨 回避 [X]'));
    const smokeCnt = HisuiSurveySystem.materialCount(this.scene.registry, 'smoke_bomb');
    this.smokePillText.setText(t(`💨 Smoke ×${smokeCnt}`, `💨 연막 ×${smokeCnt}`, `💨 煙幕 ×${smokeCnt}`));
    this.craftPillText.setText(t('⚒ Craft [G]', '⚒ 공작 [G]', '⚒ クラフト [G]'));
  }

  private setupInputs(): void {
    const kb = this.scene.input.keyboard;
    if (!kb) return;
    this.keyF = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this.keyZ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.keyX = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.keyTab = kb.addKey(Phaser.Input.Keyboard.KeyCodes.TAB);
    this.keyG = kb.addKey(Phaser.Input.Keyboard.KeyCodes.G);
    this.keyQ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.keyOne = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);

    const onF = () => { if (!this.isSceneBusy()) this.triggerThrowAction(); };
    const onZ = () => { if (!this.isSceneBusy()) this.toggleCrouch(); };
    const onX = () => { if (!this.isSceneBusy()) this.triggerDodgeRoll(); };
    const onTab = (ev: KeyboardEvent) => {
      if (this.isSceneBusy()) return;
      ev.preventDefault?.();
      this.toggleThrowMode();
    };
    const onG = () => {
      if (this.scene.cutsceneActive || this.scene.leaving) return;
      this.openCrafting();
    };
    const onOne = () => { if (!this.isSceneBusy()) this.cycleBallOrThrow(); };
    const onQ = () => {
      if (!this.isOpenWorld && !this.isSceneBusy()) this.deploySmokeBomb();
    };

    this.keyF.on('down', onF);
    this.keyZ.on('down', onZ);
    this.keyX.on('down', onX);
    this.keyTab.on('down', onTab);
    this.keyG.on('down', onG);
    this.keyOne.on('down', onOne);
    this.keyQ.on('down', onQ);

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.keyF?.off('down', onF);
      this.keyZ?.off('down', onZ);
      this.keyX?.off('down', onX);
      this.keyTab?.off('down', onTab);
      this.keyG?.off('down', onG);
      this.keyOne?.off('down', onOne);
      this.keyQ?.off('down', onQ);
    });
  }

  private toggleThrowMode(): void {
    this.throwMode = this.throwMode === 'catch' ? 'partner' : 'catch';
    sfxMove(this.scene);
    this.refreshHudLabels();
  }

  private toggleCrouch(): void {
    this.crouching = !this.crouching;
    const pg = this.playerObj();
    pg?.setData('characterCrouch3D', this.crouching);
    sfxMove(this.scene);
    this.refreshHudLabels();
  }

  private openCrafting(): void {
    sfxConfirm(this.scene);
    openHisuiCraftingModal(this.scene, {
      allowCampRest: true,
      onClose: () => this.refreshHudLabels(),
    });
  }

  private deploySmokeBomb(): void {
    if (!HisuiSurveySystem.consumeMaterial(this.scene.registry, 'smoke_bomb', 1)) {
      sfxCancel(this.scene);
      showHisuiToast(this.scene, {
        badge: '💨',
        title: t('No Smoke Bombs left!', '연막탄이 없습니다!', '煙幕弾がありません！'),
        subtitle: t('Press [G] to craft Smoke Bombs from Caster Fern + Tumblestone.', '[G] 공작 키트에서 연막초+옥돌로 제작할 수 있습니다.', '[G] クラフトで煙草＋玉石から作成できます。'),
        accent: 0xb89ef0,
      });
      return;
    }
    const p = this.playerPos();
    this.smokeCloud?.marker.destroy();
    const marker = this.scene.add.image(p.x, p.y, '__WHITE')
      .setAlpha(0.04)
      .setDepth(18)
      .setData('hisuiSmokeCloud3D', { radius: 2.8, created: this.scene.time.now });
    if (this.isOpenWorld) {
      marker.setData('characterElevation3D', openWorldGround(p.x / TILE, p.y / TILE));
    }
    this.smokeCloud = { x: p.x, y: p.y, until: this.scene.time.now + 9500, marker };
    if (!this.crouching) {
      this.crouching = true;
      this.playerObj()?.setData('characterCrouch3D', true);
    }
    sfxConfirm(this.scene);
    this.refreshHudLabels();
    showHisuiToast(this.scene, {
      badge: t('STEALTH', '연막은신', '煙幕隠密'),
      title: t('Smoke Bomb deployed!', '연막탄 전개! 야생 포켓몬의 경계가 차단됩니다.', '煙幕を展開！野生ポケモンの視界を遮った。'),
      accent: 0xa799d6,
      holdMs: 1650,
    });
  }

  private triggerDodgeRoll(): void {
    if (this.dodgeTimer > 0 || this.dodgeCooldown > 0 || this.throwBusy) return;
    if (this.crouching) {
      this.crouching = false;
      this.playerObj()?.setData('characterCrouch3D', false);
    }
    const dir = this.aimDirection();
    this.dodgeVecX = dir.x;
    this.dodgeVecY = dir.y;
    this.dodgeTimer = 0.38;
    this.dodgeCooldown = 0.54;
    sfxMove(this.scene);
    this.refreshHudLabels();
  }

  private aimDirection(): { x: number; y: number } {
    if (this.isOpenWorld && typeof this.scene.yaw === 'number') {
      return { x: Math.sin(this.scene.yaw), y: -Math.cos(this.scene.yaw) };
    }
    if (Math.hypot(this.dodgeVecX, this.dodgeVecY) > 0.01 || Number.isFinite(this.moveAngleRad)) {
      const f = this.scene.facing;
      if (typeof f === 'number') {
        const fx = f === 2 ? -1 : f === 3 ? 1 : 0;
        const fy = f === 1 ? -1 : f === 0 ? 1 : 0;
        if (fx !== 0 || fy !== 0) {
          return { x: fx, y: fy };
        }
      }
      return { x: Math.cos(this.moveAngleRad), y: Math.sin(this.moveAngleRad) };
    }
    return { x: 0, y: 1 };
  }

  // ── Spawn Overworld Roaming Wild Pokémon, Alpha Pokémon & Forage Nodes ──────

  private spawnFieldPopulation(): void {
    if (this.scene.registry.get('previewTour') || this.scene.registry.get('sceneFlowTest')) return;

    if (this.isOpenWorld && Array.isArray(this.scene.wildlife)) {
      this.scene.wildlife.forEach((w, idx) => {
        const isAlpha = idx % 5 === 3;
        const level = isAlpha ? w.level + 8 : w.level;
        if (isAlpha) {
          w.object.setData('creatureAlpha3D', true);
          w.object.setData('creatureHeight3D', ((w.object.getData('creatureHeight3D') as number) || 0.72) * 1.45);
        }
        const badgeText = this.scene.add.text(w.x * TILE, w.z * TILE - 22, '', {
          fontSize: '11px',
          color: '#fff5d6',
          backgroundColor: '#121c30cc',
          padding: { x: 5, y: 2 },
          fontStyle: 'bold',
        }).setOrigin(0.5, 1).setDepth(35).setData('no3d', true).setVisible(false);

        this.wilds.push({
          uid: `ow-${idx}`,
          id: w.id,
          dexKey: dexKeyFor(w.id),
          isCustom: true,
          level,
          catchRate: isAlpha ? Math.max(35, Math.round(w.catchRate * 0.55)) : w.catchRate,
          isAlpha,
          temperament: isAlpha ? 'aggressive' : (idx % 3 === 0 ? 'skittish' : 'docile'),
          x: w.x * TILE,
          y: w.z * TILE,
          homeX: w.homeX * TILE,
          homeY: w.homeZ * TILE,
          facingRad: (idx * 1.7) % (Math.PI * 2),
          wanderPhase: idx * 1.37,
          awareness: 'calm',
          awarenessTimer: 0,
          attackCooldown: 2.2,
          chargingUntil: 0,
          chargeDirX: 0,
          chargeDirY: 0,
          breakoutCount: 0,
          object: w.object,
          badgeText,
          externalOpenWorldRef: w,
        });
      });
      return;
    }

    const roster = WILD_FIELD_ROSTERS[this.scene.scene.key];
    if (!roster || roster.length === 0) return;

    const bounds = this.scene.cameras.main.getBounds();
    if (bounds.width < TILE * 8 || bounds.height < TILE * 8) return;

    const p = this.playerPos();
    const spots: Array<{ x: number; y: number; inGrass: boolean }> = [];
    const ratios: Array<[number, number]> = [
      [0.32, 0.16], [0.68, 0.22], [0.46, 0.31], [0.30, 0.44],
      [0.70, 0.52], [0.48, 0.64], [0.34, 0.76], [0.66, 0.84],
    ];
    for (const [rx, ry] of ratios) {
      const targetX = bounds.left + bounds.width * rx;
      const targetY = bounds.top + bounds.height * ry;
      const found = this.findNearestWalkableSpot(targetX, targetY, p.x, p.y, spots);
      if (found) spots.push(found);
    }

    // Check if an active Onnuri Mass Outbreak (`대량발생`) is occurring on this map!
    const outbreak = this.scene.registry.get('onnuriActiveOutbreak') as {
      sceneKey?: string;
      speciesId?: string | number;
      isCustom?: boolean;
      catchRate?: number;
    } | undefined;
    const hasOutbreakHere = !!(outbreak && outbreak.sceneKey === this.scene.scene.key && outbreak.speciesId);

    const wildSpots = spots.slice(0, hasOutbreakHere ? 7 : 6);
    wildSpots.forEach((spot, idx) => {
      const useOutbreak = hasOutbreakHere && (idx === 1 || idx === 4 || idx === 6);
      const spec: BiomeWildEntry = useOutbreak
        ? {
            id: outbreak!.speciesId!,
            isCustom: outbreak!.isCustom ?? true,
            minLv: roster[0].minLv,
            maxLv: roster[0].maxLv + 2,
            catchRate: outbreak!.catchRate ?? 175,
            temperament: 'skittish',
          }
        : roster[idx % roster.length];
      const isAlpha = !useOutbreak && idx === Math.min(3, wildSpots.length - 1);
      const baseLv = spec.minLv + ((idx * 3) % Math.max(1, spec.maxLv - spec.minLv + 1));
      const level = isAlpha ? baseLv + 6 : baseLv;
      const dk = dexKeyFor(spec.id);
      const baseHeight = isAlpha ? 1.12 : 0.72;

      const obj = this.scene.add.image(spot.x, spot.y, '__WHITE')
        .setOrigin(0.5, 0.5)
        .setDisplaySize(24, 24)
        .setAlpha(0.04)
        .setDepth(14)
        .setData('creatureModel3DKey', typeof spec.id === 'number' ? String(spec.id) : spec.id)
        .setData('creatureHeight3D', baseHeight)
        .setData('creatureAlpha3D', isAlpha);

      const badgeText = this.scene.add.text(spot.x, spot.y - 26, '', {
        fontSize: '10px',
        color: '#fff6db',
        backgroundColor: isAlpha ? '#4a1118dd' : useOutbreak ? '#1a3846dd' : '#101b30cc',
        padding: { x: 5, y: 2 },
        fontStyle: 'bold',
      }).setOrigin(0.5, 1).setDepth(36).setData('no3d', true);

      this.wilds.push({
        uid: `${this.scene.scene.key}-w-${idx}`,
        id: spec.id,
        dexKey: dk,
        isCustom: spec.isCustom,
        level,
        catchRate: isAlpha ? Math.max(35, Math.round(spec.catchRate * 0.52)) : spec.catchRate,
        isAlpha,
        isOutbreak: useOutbreak,
        temperament: isAlpha ? 'aggressive' : spec.temperament,
        x: spot.x,
        y: spot.y,
        homeX: spot.x,
        homeY: spot.y,
        facingRad: ((idx * 2.1) % (Math.PI * 2)),
        wanderPhase: idx * 1.61,
        awareness: 'calm',
        awarenessTimer: 0,
        attackCooldown: 2.0,
        chargingUntil: 0,
        chargeDirX: 0,
        chargeDirY: 0,
        breakoutCount: 0,
        object: obj,
        badgeText,
      });
    });

    const nodeRatios: Array<[number, number, ResourceNodeActor['kind']]> = [
      [0.58, 0.19, 'apricorn'],
      [0.40, 0.49, 'tumblestone'],
      [0.60, 0.73, 'herb'],
    ];
    nodeRatios.forEach(([rx, ry, kind], idx) => {
      const found = this.findNearestWalkableSpot(
        bounds.left + bounds.width * rx,
        bounds.top + bounds.height * ry,
        p.x,
        p.y,
        [...spots, ...this.nodes],
        TILE * 1.5,
      );
      if (!found) return;
      const obj = this.scene.add.image(found.x, found.y, '__WHITE')
        .setOrigin(0.5, 0.5)
        .setDisplaySize(22, 22)
        .setAlpha(0.04)
        .setDepth(13)
        .setData('hisuiResourceNode3D', { kind, active: true });
      this.nodes.push({
        id: `${this.scene.scene.key}-res-${idx}`,
        kind,
        x: found.x,
        y: found.y,
        harvested: false,
        respawnTimer: 0,
        object: obj,
      });
    });
  }

  private findNearestWalkableSpot(
    tx: number,
    ty: number,
    px: number,
    py: number,
    existing: ReadonlyArray<{ x: number; y: number }>,
    minPlayerDist = TILE * 3.5,
  ): { x: number; y: number; inGrass: boolean } | null {
    let bestGrass: { x: number; y: number; inGrass: boolean } | null = null;
    let bestAny: { x: number; y: number; inGrass: boolean } | null = null;
    const snapX = Math.floor(tx / TILE) * TILE + 16;
    const snapY = Math.floor(ty / TILE) * TILE + 16;

    for (let rad = 0; rad <= 10; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (rad > 0 && Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const cx = snapX + dc * TILE;
          const cy = snapY + dr * TILE;
          if (Math.hypot(cx - px, cy - py) < minPlayerDist) continue;
          if (existing.some(e => Math.hypot(e.x - cx, e.y - cy) < TILE * 3.2)) continue;
          if (!this.isClearGround(cx, cy, 8)) continue;
          const inGrass = this.isPlayerInTallGrass(cx, cy);
          if (inGrass && !bestGrass) bestGrass = { x: cx, y: cy, inGrass: true };
          if (!bestAny) bestAny = { x: cx, y: cy, inGrass };
          if (bestGrass) return bestGrass;
        }
      }
    }
    return bestGrass ?? bestAny;
  }

  // ── Target Lock, Back Strike Evaluation & Real-Time Ball / Partner Throw ────

  private findBestTarget(): {
    wild?: RoamingWildActor;
    node?: ResourceNodeActor;
    isBackStrike: boolean;
  } {
    const p = this.playerPos();
    const dir = this.aimDirection();
    const maxRange = TILE * 6.8;

    let bestWild: RoamingWildActor | undefined;
    let bestScore = Infinity;

    for (const w of this.wilds) {
      if (!w.object.active || !w.object.visible || w.awareness === 'capturing') continue;
      const dx = w.x - p.x;
      const dy = w.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRange || dist < 4) continue;
      const dot = (dx / dist) * dir.x + (dy / dist) * dir.y;
      if (dot < -0.15 && dist > TILE * 2.1) continue;
      const anglePenalty = (1 - dot) * TILE * 3.1;
      const score = dist + anglePenalty;
      if (score < bestScore) {
        bestScore = score;
        bestWild = w;
      }
    }

    if (bestWild) {
      const toWildX = bestWild.x - p.x;
      const toWildY = bestWild.y - p.y;
      const len = Math.max(1, Math.hypot(toWildX, toWildY));
      const wildLookX = Math.cos(bestWild.facingRad);
      const wildLookY = Math.sin(bestWild.facingRad);
      const align = (toWildX / len) * wildLookX + (toWildY / len) * wildLookY;
      const isBackStrike = align > 0.22 && bestWild.awareness !== 'alert';
      return { wild: bestWild, isBackStrike };
    }

    let bestNode: ResourceNodeActor | undefined;
    let bestNodeDist = TILE * 4.5;
    for (const node of this.nodes) {
      if (node.harvested || !node.object.active) continue;
      const dist = Math.hypot(node.x - p.x, node.y - p.y);
      if (dist < bestNodeDist) {
        bestNodeDist = dist;
        bestNode = node;
      }
    }
    return { node: bestNode, isBackStrike: false };
  }

  private triggerThrowAction(): void {
    if (this.throwBusy || this.dodgeTimer > 0) return;
    const { wild, node, isBackStrike } = this.findBestTarget();

    if (!wild && node) {
      this.harvestResourceNode(node);
      return;
    }

    const p = this.playerPos();
    const dir = this.aimDirection();
    const endX = wild ? wild.x : p.x + dir.x * TILE * 4.2;
    const endY = wild ? wild.y : p.y + dir.y * TILE * 4.2;

    if (this.throwMode === 'partner') {
      if (!wild) {
        sfxCancel(this.scene);
        showHisuiToast(this.scene, {
          badge: '⚔',
          title: t('Aim near a wild Pokémon to send out your partner!', '야생 포켓몬을 향해 파트너 볼을 던지세요!', '野生ポケモンに向けて相棒ボールを投げよう！'),
          accent: 0xe6bc56,
          holdMs: 1400,
        });
        return;
      }
      this.throwPartnerBallAtWild(wild, isBackStrike);
      return;
    }

    this.pickAvailableBall();
    if (Inventory.count(this.scene.registry, this.selectedBallKey) <= 0) {
      sfxCancel(this.scene);
      showHisuiToast(this.scene, {
        badge: '🔴',
        title: t('Out of Poké Balls!', '보유한 몬스터볼이 없습니다!', 'モンスターボールがありません！'),
        subtitle: t('Press [G] to craft handcrafted Poké Balls from Apricorn + Tumblestone!', '[G] 휴대 공작 키트에서 규토리+옥돌로 즉시 제작하세요!', '[G] クラフトでぼんぐり＋玉石から作れます！'),
        accent: 0xc83e2e,
      });
      return;
    }

    if (!Inventory.remove(this.scene.registry, this.selectedBallKey, 1)) return;
    this.refreshHudLabels();
    this.launch3DBallThrow(p.x, p.y, endX, endY, this.selectedBallKey, () => {
      if (!wild || !wild.object.active) {
        this.clear3DBall();
        this.throwBusy = false;
        return;
      }
      this.resolveFieldBallHit(wild, this.selectedBallKey, isBackStrike);
    });
  }

  private harvestResourceNode(node: ResourceNodeActor): void {
    this.throwBusy = true;
    const p = this.playerPos();
    const pg = this.playerObj();
    pg?.setData('characterLookAt3D', { x: node.x, y: node.y });
    pg?.setData('characterThrow3D', this.scene.time.now);

    this.launch3DBallThrow(p.x, p.y, node.x, node.y, 'pokeball', () => {
      this.clear3DBall();
      this.throwBusy = false;
      node.harvested = true;
      node.respawnTimer = 28;
      node.object.setData('hisuiResourceNode3D', { kind: node.kind, active: false });

      const drops: Array<[HisuiMaterialKey, number]> =
        node.kind === 'apricorn'
          ? [['apricorn', 3], ['medicinal_leek', 1]]
          : node.kind === 'tumblestone'
            ? [['tumblestone', 3], ['iron_chunk', 1]]
            : [['smoke_herb', 2], ['medicinal_leek', 2]];

      const summary = drops.map(([k, q]) => {
        HisuiSurveySystem.addMaterial(this.scene.registry, k, q);
        const def = HISUI_MATERIALS.find(m => m.key === k)!;
        return `${def.icon} ${materialLabel(def)} +${q}`;
      }).join('  ·  ');

      this.refreshHudLabels();
      showHisuiToast(this.scene, {
        badge: t('FORAGE', '채집완료', '採集完了'),
        title: summary,
        subtitle: t('Press [G] anytime to craft Onnuri Poké Balls & Smoke Bombs.', '[G] 키로 언제든 온누리 수제 몬스터볼·상처약·연막탄을 공작할 수 있습니다.', '[G] キーでいつでもボールや煙幕弾をクラフト可能！'),
        accent: 0x62c2b2,
        holdMs: 1900,
      });
    });
  }

  private launch3DBallThrow(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    ballKey: string,
    onImpact: () => void,
  ): void {
    this.throwBusy = true;
    const pg = this.playerObj();
    pg?.setData('characterLookAt3D', { x: endX, y: endY });
    pg?.setData('characterThrow3D', this.scene.time.now);
    sfxMove(this.scene);

    this.ballProxy3D.setVisible(true).setPosition(startX, startY);
    this.scene.tweens.add({
      targets: { t: 0 },
      t: 1,
      duration: 360,
      ease: 'Quad.Out',
      onUpdate: (_tw, obj: { t: number }) => {
        if (!this.alive) return;
        const u = obj.t;
        const bx = startX + (endX - startX) * u;
        const by = startY + (endY - startY) * u;
        const arcH = Math.sin(u * Math.PI) * 1.15 + (1 - u) * 0.58;
        this.ballProxy3D.setPosition(bx, by);
        if (this.isOpenWorld) {
          this.ballProxy3D.setData('characterElevation3D', openWorldGround(bx / TILE, by / TILE));
        }
        this.ballProxy3D.setData('hisuiThrownBall3D', {
          stage: 'flight',
          ballKey,
          arcY: arcH,
          spin: u * Math.PI * 5,
          shake: 0,
        });
      },
      onComplete: () => {
        if (!this.alive) return;
        onImpact();
      },
    });
  }

  private clear3DBall(): void {
    this.ballProxy3D.setVisible(false).setData('hisuiThrownBall3D', null);
  }

  private resolveFieldBallHit(wild: RoamingWildActor, ballKey: string, isBackStrike: boolean): void {
    const odds = this.evaluateFieldCatchOdds(wild, ballKey, isBackStrike);

    if (odds.deflected) {
      sfxCancel(this.scene);
      this.clear3DBall();
      this.throwBusy = false;
      wild.awareness = 'alert';
      wild.awarenessTimer = 6.5;
      playPokemonCry(this.scene, wild.dexKey, 'field_alert', { isAlpha: wild.isAlpha });
      if (odds.deflectReason === 'level_cap') {
        showHisuiToast(this.scene, {
          badge: t('TOO STRONG!', '위압감으로 튕겨냄!', '弾かれた！'),
          title: t(
            `Lv.${wild.level} ${pokeName(wild.dexKey)} deflected the direct throw!`,
            `Lv.${wild.level} ${pokeName(wild.dexKey)}의 기세가 강해 무배틀 포획 볼을 튕겨냈다!`,
            `Lv.${wild.level} ${pokeName(wild.dexKey)}の気迫にボールを弾かれた！`,
          ),
          subtitle: t(
            'Ambush from behind in stealth [Z]/[Q], earn more Gym Badges, or weaken in [Tab] Partner Battle!',
            '수풀·연막 은신 후 배후를 노리거나, 배지를 모으거나 [Tab] 파트너 배틀로 체력을 깎아 포획하세요!',
            '隠密から背後を狙うか、[Tab] 相棒バトルで弱らせて捕まえよう！',
          ),
          accent: 0xc83e2e,
          holdMs: 2400,
        });
      } else {
        showHisuiToast(this.scene, {
          badge: t('DEFLECTED!', '경계 튕겨냄!', '弾かれた！'),
          title: wild.isAlpha
            ? t('The enraged Alpha deflected your Poké Ball!', '격분한 우두머리 포켓몬이 정면 볼을 튕겨냈다!', '怒り狂うオヤブンにボールを弾かれた！')
            : t(`${pokeName(wild.dexKey)} is on guard and deflected the ball!`, `경계 중인 ${pokeName(wild.dexKey)}(이)가 정면 몬스터볼을 쳐냈다!`, `警戒中の${pokeName(wild.dexKey)}にボールを弾かれた！`),
          subtitle: t(
            'Deploy a Smoke Bomb [Q], sneak in grass [Z] for a Back Strike, or switch [Tab] to Partner Battle!',
            '연막탄[Q]·수풀 은신[Z]으로 배후를 노리거나 [Tab] 파트너 배틀로 맞서세요!',
            '煙幕・草むらで背後を狙うか、[Tab] 相棒バトルで挑もう！',
          ),
          accent: 0xc83e2e,
          holdMs: 2300,
        });
      }
      return;
    }

    wild.awareness = 'capturing';
    wild.object.setVisible(false);
    wild.badgeText.setVisible(false);

    if (isBackStrike) {
      sfxConfirm(this.scene);
      this.spawnBackStrikeImpactBurst(wild.x, wild.y);
    }

    // 3 independent shake checks (authentic 1-shake, 2-shake, or dramatic 3rd-shake breakout!)
    let shakesPassed = 0;
    for (let s = 0; s < 3; s++) {
      if (Math.random() < odds.perShakeProb) shakesPassed++;
      else break;
    }
    const caught = shakesPassed >= 3;
    const shakesToAnimate = caught ? 3 : Math.max(1, shakesPassed + 1);

    let step = 0;
    const runShake = () => {
      if (!this.alive) return;
      if (step >= shakesToAnimate) {
        if (caught) {
          this.ballProxy3D.setData('hisuiThrownBall3D', {
            stage: 'caught',
            ballKey,
            arcY: 0.28,
            spin: 0,
            shake: 0,
          });
          this.scene.time.delayedCall(460, () => {
            if (!this.alive) return;
            this.clear3DBall();
            this.throwBusy = false;
            void this.finalizeOverworldCatch(wild, isBackStrike);
          });
        } else {
          sfxCancel(this.scene);
          this.clear3DBall();
          this.throwBusy = false;
          wild.breakoutCount++;
          wild.object.setVisible(true);
          wild.awareness = wild.temperament === 'skittish' ? 'flee' : 'alert';
          wild.awarenessTimer = 6.5;
          playPokemonCry(this.scene, wild.dexKey, 'field_alert', {
            isAlpha: wild.isAlpha,
            isFleeing: wild.awareness === 'flee',
          });
          const closeCall = shakesPassed === 2;
          showHisuiToast(this.scene, {
            badge: closeCall ? '!!' : '!',
            title: closeCall
              ? t(
                  `So close! ${pokeName(wild.dexKey)} broke free on the final shake!`,
                  `아깝다! ${pokeName(wild.dexKey)}(이)가 마지막 흔들림에서 볼을 박차고 나왔다!`,
                  `惜しい！ ${pokeName(wild.dexKey)}が あと一歩で ボールから飛び出した！`,
                )
              : t(
                  `${pokeName(wild.dexKey)} broke free!`,
                  `앗! ${pokeName(wild.dexKey)}(이)가 볼에서 튀어나와 경계하기 시작했다!`,
                  `しまった！ ${pokeName(wild.dexKey)}が ボールから出て警戒している！`,
                ),
            subtitle: t(
              'Tip: Sneak behind with [Z]/[Q], use a stronger Ball [1], or weaken in [Tab] Partner Battle.',
              '팁: [Z]은신·[Q]연막 배후 명중, 상위 볼[1], 또는 [Tab] 파트너 배틀로 체력을 낮추면 포획률이 크게 오릅니다.',
              'ヒント: 隠密背面ヒット・上位ボール・相棒バトルで捕獲率アップ！',
            ),
            accent: 0xe08b3e,
            holdMs: 1850,
          });
        }
        return;
      }

      this.scene.tweens.add({
        targets: { t: 0 },
        t: 1,
        duration: 330,
        onUpdate: (_tw, o: { t: number }) => {
          if (!this.alive) return;
          this.ballProxy3D.setPosition(wild.x, wild.y);
          this.ballProxy3D.setData('hisuiThrownBall3D', {
            stage: 'shake',
            ballKey,
            arcY: 0,
            spin: 0,
            shake: Math.sin(o.t * Math.PI * 2) * 0.42,
            steam: o.t < 0.45 ? 1 : 0,
          });
        },
        onComplete: () => {
          step++;
          this.scene.time.delayedCall(170, runShake);
        },
      });
    };

    runShake();
  }

  private spawnBackStrikeImpactBurst(wx: number, wy: number): void {
    const burst = this.scene.add.text(
      wx,
      wy - 32,
      t('🎯 BACK STRIKE!', '🎯 배후 명중!', '🎯 背面ヒット！'),
      {
        fontSize: '14px',
        color: '#ffe98a',
        backgroundColor: '#8c2218ee',
        padding: { x: 8, y: 3 },
        fontStyle: 'bold',
        stroke: '#060a12',
        strokeThickness: 3,
      },
    ).setOrigin(0.5).setDepth(320).setData('no3d', true);
    this.scene.tweens.add({
      targets: burst,
      y: wy - 62,
      alpha: 0,
      duration: 920,
      ease: 'Cubic.Out',
      onComplete: () => burst.destroy(),
    });
  }

  private async finalizeOverworldCatch(wild: RoamingWildActor, isBackStrike: boolean): Promise<void> {
    let mon: Pokemon;
    let sprKey: string;
    let isCust = wild.isCustom;

    if (isCust && wild.id === 'disguijar') {
      sprKey = 'disguijar';
      mon = new Pokemon(DISGUIJAR_DATA, wild.level,
        enemyLearnset(DISGUIJAR_MOVES, 'disguijar', DISGUIJAR_DATA.type1, DISGUIJAR_DATA.type2, wild.level));
    } else if (isCust && customForm(String(wild.id))) {
      const cf = customForm(String(wild.id))!;
      sprKey = String(wild.id);
      mon = new Pokemon(cf.data, wild.level,
        enemyLearnset(cf.moves, sprKey, cf.data.type1, cf.data.type2, wild.level));
    } else {
      isCust = false;
      const numId = typeof wild.id === 'number' ? wild.id : (Number(String(wild.id).replace(/^api-/, '')) || 25);
      sprKey = `wild-${numId}`;
      const [data, tackle, growl] = await Promise.all([
        fetchPokemon(numId),
        fetchMove('tackle'),
        fetchMove('growl'),
      ]);
      mon = new Pokemon(data, wild.level,
        enemyLearnset([tackle, growl], sprKey, data.type1, data.type2, wild.level));
    }

    const seed = `onnuri-field-${wild.uid}-${Date.now()}`;
    const entry: PartyEntry = {
      name: mon.name,
      level: mon.level,
      hp: mon.maxHp,
      maxHp: mon.maxHp,
      type1: mon.data.type1,
      type2: mon.data.type2,
      spriteKey: sprKey,
      spriteUrl: mon.data.spriteUrl,
      isCustom: isCust,
      moves: mon.moves.map(m => m.data.name),
      ability: mon.data.ability,
      caughtAt: caughtLocationName(this.scene.scene.key),
      baseStats: baseStatsFromData(mon.data),
      gender: genderForPokemon({ name: mon.name, key: sprKey, id: mon.data.id }, seed),
      exp: 0,
    };

    const toParty = !PartySystem.isFull(this.scene.registry);
    if (toParty) PartySystem.add(this.scene.registry, entry);
    else PartySystem.boxAdd(this.scene.registry, entry);

    DexTracker.markCaught(this.scene.registry, wild.id);
    LeaderboardProgress.recordWildCatch(this.scene.registry);

    const expGain = Math.round(wild.level * (wild.isAlpha ? 20 : 12) * expMultiplierFor(this.scene.registry));
    const party = PartySystem.get(this.scene.registry);
    let partyChanged = false;
    for (let i = 0; i < party.length; i++) {
      if (toParty && i === party.length - 1) continue;
      const pEntry = party[i];
      if (!pEntry || pEntry.hp <= 0) continue;
      pEntry.exp = (pEntry.exp ?? 0) + expGain;
      const threshold = pEntry.level * pEntry.level * 3;
      if (pEntry.exp >= threshold && pEntry.level < 100) {
        pEntry.exp -= threshold;
        pEntry.level++;
      }
      partyChanged = true;
    }
    if (partyChanged) PartySystem.set(this.scene.registry, party);

    if (wild.isAlpha) {
      HisuiSurveySystem.addMaterial(this.scene.registry, 'tumblestone', 3);
      HisuiSurveySystem.addMaterial(this.scene.registry, 'iron_chunk', 2);
    } else {
      HisuiSurveySystem.addMaterial(this.scene.registry, 'apricorn', 1);
    }

    // Advance Onnuri Pokédex Research Tasks & notify Eosa Field Directives!
    HisuiSurveySystem.recordTask(this.scene.registry, wild.dexKey, 'caught', 1, this.scene);
    if (isBackStrike || this.crouching) {
      HisuiSurveySystem.recordTask(this.scene.registry, wild.dexKey, 'backOrStealth', 1);
    }
    if (wild.isAlpha) {
      HisuiSurveySystem.recordTask(this.scene.registry, wild.dexKey, 'evolvedOrAlpha', 1);
    }
    playPokemonCry(this.scene, wild.dexKey, 'sendout', { isAlpha: wild.isAlpha, volume: 0.72 });
    this.scene.game.events.emit('onnuri:field-catch', {
      sceneKey: this.scene.scene.key,
      dexKey: wild.dexKey,
      isAlpha: wild.isAlpha,
      isBackStrike,
      isOutbreak: !!wild.isOutbreak,
    });

    this.removeWildActor(wild);

    const pos = this.playerPos();
    SaveManager.autoSave(this.scene.registry, pos.x, pos.y, this.scene.scene.key);
    this.refreshHudLabels();

    const pDisplay = pokeName(wild.dexKey, dexEntry(wild.dexKey)?.name ?? mon.name);
    showHisuiToast(this.scene, {
      badge: wild.isAlpha ? t('ALPHA CAUGHT', '우두머리 포획', 'オヤブン捕獲') : t('CAUGHT!', '필드 포획!', '捕獲成功！'),
      title: `${pDisplay} (Lv.${wild.level}) ${isBackStrike ? t('· Back Strike!', '· 배후 포획!', '· 背面捕獲！') : ''}`,
      subtitle: toParty
        ? t(`Joined your Party! (+${expGain} EXP)`, `파티 합류! (파티 경험치 +${expGain})`, `手持ちに加わった！ (+${expGain} EXP)`)
        : t(`Sent to PC Box! (+${expGain} EXP)`, `PC 박스로 전송! (경험치 +${expGain})`, `ボックスへ送られた！ (+${expGain} EXP)`),
      accent: wild.isAlpha ? 0xc83e2e : 0xe6bc56,
      holdMs: 2600,
    });
  }

  private throwPartnerBallAtWild(wild: RoamingWildActor, isBackStrike: boolean): void {
    const party = PartySystem.get(this.scene.registry);
    if (!party.some(p => p && p.hp > 0)) {
      sfxCancel(this.scene);
      return;
    }
    const p = this.playerPos();
    this.launch3DBallThrow(p.x, p.y, wild.x, wild.y, 'pokeball', () => {
      this.clear3DBall();
      this.throwBusy = false;
      if (!this.alive) return;

      if (isBackStrike) this.spawnBackStrikeImpactBurst(wild.x, wild.y);

      this.saveSceneReturnPosition(p.x, p.y);
      this.scene.registry.set('wildId', wild.id);
      this.scene.registry.set('wildLevel', wild.level);
      this.scene.registry.set('wildCustom', wild.isCustom);
      this.scene.registry.set('wildCatchRate', wild.catchRate);
      this.scene.registry.set('wildReturnScene', this.scene.scene.key);
      this.scene.registry.set('wildIsAlpha', wild.isAlpha);
      this.scene.registry.set('hisuiBackStrikeAdvantage', isBackStrike);

      this.scene.cutsceneActive = true;
      if (this.isOpenWorld) this.scene.leaving = true;
      this.scene.cameras.main.fadeOut(280, 255, 250, 238, () => {
        this.scene.scene.start('WildBattleScene');
      });
    });
  }

  private saveSceneReturnPosition(px: number, py: number): void {
    const key = this.scene.scene.key;
    this.scene.registry.set('lastScene', key);
    this.scene.registry.set('lastX', px);
    this.scene.registry.set('lastY', py);
    this.scene.registry.set('routeReturnX', px);
    this.scene.registry.set('routeReturnY', py);
    this.scene.registry.set(`${key}ReturnX`, px);
    this.scene.registry.set(`${key}ReturnY`, py);
    const pair = SCENE_RETURN_PREFIX[key];
    if (pair) {
      this.scene.registry.set(pair[0], px);
      this.scene.registry.set(pair[1], py);
    }
    if (this.isOpenWorld) {
      const old = (this.scene.registry.get('openTrip') as Record<string, unknown> | undefined) ?? {};
      this.scene.registry.set('openTrip', {
        ...old,
        x: px / TILE,
        z: py / TILE,
        yaw: this.scene.yaw ?? 0,
      });
    }
  }

  private removeWildActor(wild: RoamingWildActor): void {
    if (wild.externalOpenWorldRef && Array.isArray(this.scene.wildlife)) {
      const idx = this.scene.wildlife.indexOf(wild.externalOpenWorldRef);
      if (idx >= 0) this.scene.wildlife.splice(idx, 1);
    }
    wild.object.destroy();
    wild.badgeText.destroy();
    const wIdx = this.wilds.indexOf(wild);
    if (wIdx >= 0) this.wilds.splice(wIdx, 1);
  }

  // ── Per-Frame Update: Stealth, Dodge Roll, Wild AI, Alpha Charges & Reticle ──

  private onPostUpdate(_time: number, deltaMs: number): void {
    if (!this.alive) return;
    const dt = Math.min(0.08, Math.max(0.001, deltaMs / 1000));
    this.layoutHud();

    const busy = this.isSceneBusy();
    this.hudContainer.setVisible(!busy && !this.scene.photo && !this.scene.bigMap);
    if (busy) {
      this.reticleGfx.clear();
      this.targetLabel.setVisible(false);
      return;
    }

    const p = this.playerPos();
    const movedDx = p.x - this.lastPlayerX;
    const movedDy = p.y - this.lastPlayerY;
    if (Math.hypot(movedDx, movedDy) > 0.6) {
      this.moveAngleRad = Math.atan2(movedDy, movedDx);
    }

    if (this.crouching || this.wilds.length > 0) {
      if (typeof this.scene.stepsSinceEncounter === 'number') this.scene.stepsSinceEncounter = 0;
      if (typeof this.scene.steps === 'number') this.scene.steps = 0;
    }

    if (this.smokeCloud && this.scene.time.now >= this.smokeCloud.until) {
      this.smokeCloud.marker.destroy();
      this.smokeCloud = undefined;
    }

    const pg = this.playerObj();
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const progress = 1 - this.dodgeTimer / 0.38;
      const rollSpeed = 275;
      const stepX = this.dodgeVecX * rollSpeed * dt;
      const stepY = this.dodgeVecY * rollSpeed * dt;
      let nx = p.x;
      let ny = p.y;
      if (this.isClearGround(nx + stepX, ny, 6)) nx += stepX;
      if (this.isClearGround(nx, ny + stepY, 6)) ny += stepY;
      this.setPlayerPos(nx, ny);
      pg?.setData('characterDodgeRoll3D', this.dodgeTimer > 0 ? progress : 0);
    } else if (pg?.getData('characterDodgeRoll3D')) {
      pg.setData('characterDodgeRoll3D', 0);
    }

    if (this.trainerDamage > 0) {
      this.damageRecoverTimer += dt;
      if (this.damageRecoverTimer > 6.0) {
        this.trainerDamage = Math.max(0, this.trainerDamage - 1);
        this.damageRecoverTimer = 0;
      }
    }

    const curPos = this.playerPos();
    this.lastPlayerX = curPos.x;
    this.lastPlayerY = curPos.y;

    this.updateResourceNodes(dt);
    this.updateRoamingWilds(dt, curPos.x, curPos.y);
    this.renderAimReticle();
    this.renderFieldVignette(curPos.x, curPos.y);
  }

  private updateResourceNodes(dt: number): void {
    for (const node of this.nodes) {
      if (!node.harvested) continue;
      node.respawnTimer -= dt;
      if (node.respawnTimer <= 0) {
        node.harvested = false;
        node.object.setData('hisuiResourceNode3D', { kind: node.kind, active: true });
      }
    }
  }

  private updateRoamingWilds(dt: number, px: number, py: number): void {
    const concealed = this.isPlayerConcealed(px, py);
    const detectBase = concealed ? TILE * 1.45 : this.crouching ? TILE * 2.5 : TILE * 4.8;
    const now = this.scene.time.now;

    for (let i = this.wilds.length - 1; i >= 0; i--) {
      const w = this.wilds[i];
      if (!w.object.active || w.awareness === 'capturing') continue;

      if (w.externalOpenWorldRef) {
        w.x = w.externalOpenWorldRef.x * TILE;
        w.y = w.externalOpenWorldRef.z * TILE;
      }

      const dx = px - w.x;
      const dy = py - w.y;
      const dist = Math.hypot(dx, dy);

      if (dist > TILE * 12) {
        w.badgeText.setVisible(false);
        continue;
      }

      const toPlayerAngle = Math.atan2(dy, dx);
      const angleDiff = Math.abs(Phaser.Math.Angle.Wrap(toPlayerAngle - w.facingRad));
      const inFrontCone = angleDiff < 1.38 || dist < (this.crouching ? TILE * 0.9 : TILE * 2.0);

      if (dist < detectBase && inFrontCone && !concealed) {
        if (w.awareness === 'calm') {
          w.awareness = 'curious';
          w.awarenessTimer = 0.95;
        } else if (w.awareness === 'curious') {
          w.awarenessTimer -= dt;
          w.facingRad = Phaser.Math.Angle.RotateTo(w.facingRad, toPlayerAngle, dt * 3.4);
          if (w.awarenessTimer <= 0 || dist < detectBase * 0.68) {
            w.awareness = w.temperament === 'skittish' ? 'flee' : 'alert';
            w.awarenessTimer = 5.8;
            if (dist < TILE * 6.2) {
              playPokemonCry(this.scene, w.dexKey, 'field_alert', {
                isAlpha: w.isAlpha,
                isFleeing: w.awareness === 'flee',
              });
            }
          }
        } else {
          w.awarenessTimer = 5.2;
        }
      } else if (w.awareness !== 'calm') {
        w.awarenessTimer -= dt;
        if (w.awarenessTimer <= 0) {
          w.awareness = 'calm';
        }
      }

      if (!w.externalOpenWorldRef) {
        if (w.awareness === 'calm') {
          w.wanderPhase += dt * 0.85;
          const tx = w.homeX + Math.cos(w.wanderPhase) * TILE * 1.15;
          const ty = w.homeY + Math.sin(w.wanderPhase * 0.78) * TILE * 0.95;
          const vx = tx - w.x;
          const vy = ty - w.y;
          if (Math.hypot(vx, vy) > 2) {
            w.facingRad = Phaser.Math.Angle.RotateTo(w.facingRad, Math.atan2(vy, vx), dt * 2.2);
            const nx = w.x + Math.cos(w.facingRad) * 24 * dt;
            const ny = w.y + Math.sin(w.facingRad) * 24 * dt;
            if (this.isClearGround(nx, ny, 7)) { w.x = nx; w.y = ny; }
          }
        } else if (w.awareness === 'flee') {
          const awayAngle = Math.atan2(-dy, -dx);
          w.facingRad = awayAngle;
          const nx = w.x + Math.cos(awayAngle) * 82 * dt;
          const ny = w.y + Math.sin(awayAngle) * 82 * dt;
          if (this.isClearGround(nx, ny, 7)) { w.x = nx; w.y = ny; }
        } else if (w.awareness === 'alert') {
          if (now < w.chargingUntil) {
            const nx = w.x + w.chargeDirX * (w.isAlpha ? 188 : 148) * dt;
            const ny = w.y + w.chargeDirY * (w.isAlpha ? 188 : 148) * dt;
            if (this.isClearGround(nx, ny, 7)) { w.x = nx; w.y = ny; }
            if (Math.hypot(px - w.x, py - w.y) < 22) {
              w.chargingUntil = 0;
              this.onTrainerHitByWild(w);
            }
          } else {
            w.facingRad = Phaser.Math.Angle.RotateTo(w.facingRad, toPlayerAngle, dt * 4.6);
            w.attackCooldown -= dt;
            if (w.attackCooldown <= 0 && dist < TILE * 4.8) {
              const len = Math.max(1, dist);
              w.chargeDirX = dx / len;
              w.chargeDirY = dy / len;
              w.chargingUntil = now + 480;
              w.attackCooldown = w.isAlpha ? 2.3 : 3.1;
            }
          }
        }
        w.object.setPosition(w.x, w.y);
      }

      w.object.setData('characterLookAt3D', {
        x: w.x + Math.cos(w.facingRad) * TILE,
        y: w.y + Math.sin(w.facingRad) * TILE,
      });
      w.object.setData('creatureAlert3D', w.awareness === 'alert' ? 1 : 0);

      const pName = pokeName(w.dexKey);
      const stateIcon = w.awareness === 'alert' ? '❗ '
        : w.awareness === 'curious' ? '❓ '
          : w.awareness === 'flee' ? '💨 ' : '';
      const alphaPrefix = w.isAlpha
        ? t('🔥ALPHA ', '🔥우두머리 ', '🔥オヤブン ')
        : w.isOutbreak
          ? t('✨OUTBREAK ', '✨대량발생 ', '✨大量発生 ')
          : '';
      w.badgeText
        .setPosition(w.x, w.y - (w.isAlpha ? 36 : 24))
        .setText(`${stateIcon}${alphaPrefix}${pName} Lv.${w.level}`)
        .setColor(w.isAlpha ? '#ffb8b0' : w.isOutbreak ? '#9bf0ff' : w.awareness === 'alert' ? '#ffd080' : '#f7efd8')
        .setVisible(dist < TILE * 7.5);
    }
  }

  private onTrainerHitByWild(wild: RoamingWildActor): void {
    if (this.dodgeTimer > 0) {
      sfxConfirm(this.scene);
      const evadeTxt = this.scene.add.text(
        this.playerPos().x,
        this.playerPos().y - 28,
        t('✨ DODGED!', '✨ 회피 성공!', '✨ 回避成功！'),
        { fontSize: '12px', color: '#9ef8e2', backgroundColor: '#0f2838dd', padding: { x: 6, y: 2 }, fontStyle: 'bold' },
      ).setOrigin(0.5).setDepth(320).setData('no3d', true);
      this.scene.tweens.add({
        targets: evadeTxt,
        y: evadeTxt.y - 24,
        alpha: 0,
        duration: 650,
        onComplete: () => evadeTxt.destroy(),
      });
      return;
    }

    this.trainerDamage++;
    this.damageRecoverTimer = 0;
    this.scene.cameras.main.shake(180, 0.008);
    sfxCancel(this.scene);

    if (this.trainerDamage >= 3) {
      this.trainerDamage = 0;
      this.scene.cutsceneActive = true;
      showHisuiToast(this.scene, {
        badge: '⚠',
        title: blackoutMessage(this.scene.registry),
        accent: 0xc83e2e,
      });
      this.scene.time.delayedCall(900, () => blackoutToCenter(this.scene));
    } else {
      showHisuiToast(this.scene, {
        badge: `⚠ ${this.trainerDamage}/3`,
        title: t(
          `Struck by ${pokeName(wild.dexKey)}! Roll [X] to evade!`,
          `${pokeName(wild.dexKey)}의 돌진 피격! [X] 구르기로 회피하세요!`,
          `${pokeName(wild.dexKey)}の突進を受けた！ [X] 回避でかわそう！`,
        ),
        accent: 0xc83e2e,
        holdMs: 1600,
      });
    }
  }

  private renderAimReticle(): void {
    this.reticleGfx.clear();
    const { wild, node, isBackStrike } = this.findBestTarget();

    if (!wild && !node) {
      this.targetLabel.setVisible(false);
      return;
    }

    const tx = wild ? wild.x : node!.x;
    const ty = wild ? wild.y : node!.y;
    const pulse = 1 + Math.sin(this.scene.time.now * 0.008) * 0.1;

    const odds = wild && this.throwMode === 'catch'
      ? this.evaluateFieldCatchOdds(wild, this.selectedBallKey, isBackStrike)
      : undefined;

    const color = wild
      ? (this.throwMode === 'partner'
        ? (isBackStrike ? 0xffd24c : 0x67d8ff)
        : (odds?.tierColor ?? 0xf06b4e))
      : 0x6ee6b8;
    const r = (wild?.isAlpha ? 22 : 16) * pulse;

    this.reticleGfx.lineStyle(2.4, color, 0.94);
    this.reticleGfx.strokeCircle(tx, ty - 8, r);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      this.reticleGfx.lineBetween(tx + sx * (r + 4), ty - 8 + sy * 3, tx + sx * (r - 2), ty - 8 + sy * 3);
    }

    if (wild) {
      let hint: string;
      let labelColor = '#fbf5e6';
      if (this.throwMode === 'partner') {
        hint = isBackStrike
          ? t('🎯 [F] Back Strike Battle (Surprise Turn!)', '🎯 [F] 배후 기습 배틀 (선제 행동!)', '🎯 [F] 背面奇襲バトル（先制行動！）')
          : t('⚔ [F] Throw Partner to Battle', '⚔ [F] 파트너 볼 던져 배틀 시작', '⚔ [F] 相棒を投げてバトル');
        labelColor = isBackStrike ? '#ffe885' : '#b8efff';
      } else if (odds?.deflected) {
        hint = odds.deflectReason === 'level_cap'
          ? t('✖ [F] Deflected (High Lv · Stealth Back Strike or [Tab] Battle)', '✖ 정면 포획 불가 (고레벨 · 은신 배후 또는 [Tab] 배틀 권장)', '✖ 正面捕獲不可（隠密背面または[Tab]バトル）')
          : t('✖ [F] Guarded! Use Smoke [Q] / Back Strike / [Tab] Battle', '✖ 경계 중! 연막[Q]·배후 기습 또는 [Tab] 파트너 배틀', '✖ 警戒中！煙幕・背面または[Tab]バトル');
        labelColor = '#ff948a';
      } else {
        const pct = Math.round((odds?.finalProb ?? 0.25) * 100);
        const chev = odds?.chevrons ?? '▲';
        hint = isBackStrike
          ? t(`🎯 [F] Back Strike Catch ${chev} (${pct}%)`, `🎯 [F] 배후 포획 ${chev} (성공률 ${pct}%)`, `🎯 [F] 背面捕獲 ${chev} (${pct}%)`)
          : t(`🔴 [F] Direct Catch ${chev} (${pct}%)`, `🔴 [F] 무배틀 포획 ${chev} (성공률 ${pct}%)`, `🔴 [F] 直接捕獲 ${chev} (${pct}%)`);
        labelColor = odds?.tierHex ?? '#fbf5e6';
      }
      this.targetLabel
        .setPosition(tx, ty - (wild.isAlpha ? 56 : 44))
        .setText(hint)
        .setColor(labelColor)
        .setVisible(true);
    } else if (node) {
      const label = node.kind === 'apricorn'
        ? t('🌰 [F] Harvest Apricorn Tree', '🌰 [F] 규토리 나무 채집', '🌰 [F] ぼんぐりの木を採集')
        : node.kind === 'tumblestone'
          ? t('🔶 [F] Mine Tumblestone Ore', '🔶 [F] 옥돌 광맥 채굴', '🔶 [F] 玉石鉱脈を採掘')
          : t('🌿 [F] Gather Medicinal Herbs', '🌿 [F] 약초·연막초 채집', '🌿 [F] 薬草・煙草を採集');
      this.targetLabel
        .setPosition(tx, ty - 30)
        .setText(label)
        .setColor('#b6ffe0')
        .setVisible(true);
    }
  }

  private renderFieldVignette(px: number, py: number): void {
    this.vignetteGfx.clear();
    const camera = this.scene.cameras?.main;
    if (!camera) return;
    const zoom = Math.max(0.01, camera.zoom || 1);
    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    const camCx = camera.x + camera.width / 2;
    const camCy = camera.y + camera.height / 2;
    this.vignetteGfx.setScale(1 / zoom);
    this.vignetteGfx.setPosition(camCx - (W / 2) / zoom, camCy - (H / 2) / zoom);

    if (this.crouching) {
      const concealed = this.isPlayerConcealed(px, py);
      const col = concealed ? 0x183c34 : 0x101c2e;
      const alpha = concealed ? 0.28 : 0.16;
      this.vignetteGfx.fillStyle(col, alpha);
      this.vignetteGfx.fillRect(0, 0, W, 24);
      this.vignetteGfx.fillRect(0, H - 24, W, 24);
      this.vignetteGfx.fillRect(0, 24, 22, H - 48);
      this.vignetteGfx.fillRect(W - 22, 24, 22, H - 48);
    }

    if (this.trainerDamage > 0) {
      const pulse = 0.78 + 0.22 * Math.sin(this.scene.time.now * 0.01);
      const a = (this.trainerDamage === 1 ? 0.20 : 0.38) * pulse;
      const band = this.trainerDamage === 1 ? 30 : 48;
      this.vignetteGfx.fillStyle(0x8c1616, a);
      this.vignetteGfx.fillRect(0, 0, W, band);
      this.vignetteGfx.fillRect(0, H - band, W, band);
      this.vignetteGfx.fillRect(0, band, band, H - band * 2);
      this.vignetteGfx.fillRect(W - band, band, band, H - band * 2);
    }
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    const pg = this.playerObj();
    if (pg && pg.active) {
      pg.setData('characterCrouch3D', false);
      pg.setData('characterDodgeRoll3D', 0);
    }
    this.smokeCloud?.marker.destroy();
    this.ballProxy3D?.destroy();
    this.reticleGfx?.destroy();
    this.targetLabel?.destroy();
    this.vignetteGfx?.destroy();
    this.hudContainer?.destroy(true);
    for (const w of this.wilds) {
      if (!w.externalOpenWorldRef && w.object.active) w.object.destroy();
      if (w.badgeText.active) w.badgeText.destroy();
    }
    for (const n of this.nodes) {
      if (n.object.active) n.object.destroy();
    }
    this.wilds.length = 0;
    this.nodes.length = 0;
  }
}

export function installHisuiFieldAction(game: Phaser.Game): void {
  const controllers = new WeakMap<Phaser.Scene, HisuiFieldController>();
  const attach = () => {
    for (const rawScene of game.scene.getScenes(true)) {
      const key = rawScene.scene.key;
      if (!(key in WILD_FIELD_ROSTERS)) continue;
      const current = controllers.get(rawScene);
      if (current?.alive) continue;
      const host = rawScene as FieldHostScene;
      const camera = host.cameras?.main;
      const follow = (camera as (Phaser.Cameras.Scene2D.Camera & { _follow?: unknown }) | undefined)?._follow;
      const player = host.playerG ?? follow;
      if (!camera || !player) continue;
      controllers.set(rawScene, new HisuiFieldController(host));
    }
  };
  game.events.on(Phaser.Core.Events.POST_STEP, attach);
}
