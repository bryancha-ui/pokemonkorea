import { BattleParticles, Sprite } from './BattleParticles';
import { RUN_CONTACT, strideRate } from './RunGait';
import { ground } from '../data/TravelWorld';
import type { OpenWorldScene } from '../scenes/OpenWorldScene';
import { buildTravelTerrain } from './TravelTerrain';
import Phaser from 'phaser';
import * as THREE from 'three';
import { buildInteriorRoom } from './InteriorRooms';
import { CameraRig } from './CameraRig';
import { buildBadgeScanner3D, type BadgeScannerModel3D } from './BadgeScanner3D';
import { buildGymCounterweight3D, type GymCounterweightModel3D } from './GymCounterweight3D';
import {
  buildLanternStageProp3D,
  type LanternStagePropKind,
  type LanternStagePropModel3D,
} from './LanternStage3D';
import {
  buildWaveGymProp3D,
  type WaveGymPropKind,
  type WaveGymPropModel3D,
} from './WavePoolGym3D';
import {
  buildWorldTreeGymProp3D,
  type WorldTreeGymModel3D,
  type WorldTreePropKind,
} from './WorldTreeGym3D';
import {
  buildStrengthQuarryProp3D,
  type StrengthQuarryModel3D,
  type StrengthQuarryPropKind,
} from './StrengthQuarry3D';
import type { StrengthRune } from '../systems/StrengthQuarryPuzzle';
import {
  buildIceArenaProp3D,
  type IceArenaModel3D,
  type IceArenaPropKind,
} from './IceArenaGym3D';
import {
  buildStormCliffProp3D,
  type StormCliffModel3D,
  type StormCliffPropKind,
} from './StormCliffGym3D';
import { buildFieldItem3D, buildForageNode, type FieldItemModel3D, type ForageNode3D } from './FieldItem3D';
import {
  buildMineCartProp3D,
  type MineCartPropKind,
  type MineCartPropModel3D,
} from './MineCartRide3D';
import { portraitFor } from '../data/BattlePortraits';
import { classifyTrainerClass } from '../data/TrainerClassPortrait';
import { spokenLine } from '../systems/DialogueEmotion';
import { buildCharacterModel, buildPlayerModel, CharacterProfile, PlayerModel } from './CharacterModel';
import { buildSurfMountModel, type SurfMountModel } from './SurfMountModel';
import { buildFlatCard, buildRelief, reliefMaterials } from './Extruder';
import { drawCommands, hashCommands, measureCommands, rasterizeGraphics } from './GraphicsRaster';
import { CreatureJointRig } from './CreatureJointRig';
import { generateNabihalmangAppearance, type GeneratedCreatureAnimation } from './GeneratedCreatureAnimation';
import { getModel, hasModel, isCompanionOnlyModel, manifestReady, modelBaseYawRad, pinModel, preloadModel, primeManifest, unpinModel } from './GlbModels';
import { HatchEffect3D, type HatchEffectProfile3D } from './HatchEffect3D';
import { makeArceusApricornTumblestone, makeBlobShadow } from './Props';
import { drawSign, type SignKind } from './SignText';
import { CaptureFx, LightForm, type CaptureState } from './CaptureBall';
import { OverworldCompanion } from './OverworldCompanion';
import { getProp, preloadProps, propFailed, type PropDef } from './PropModels';
import { buildTerrain, PX, TerrainResult } from './TerrainBuilder';
import { disposeDeep, ThreeStage, type EnvProfile } from './ThreeStage';

// ── Overworld mirror ─────────────────────────────────────────────────────────
// Watches a running Phaser scene (which keeps 100% of the game logic) and
// maintains a 3D twin of it: the big map Graphics become the painted terrain,
// every human NPC across all routes, cities, gyms, ferries, and interiors
// becomes a 2D-illustration-faithful multi-joint rigged 3D character, while
// tagged creatures with an approved local GLB stay exclusively 3D.

type GO = Phaser.GameObjects.GameObject & {
  x?: number; y?: number; alpha?: number; visible?: boolean;
  scaleX?: number; scaleY?: number; angle?: number; depth?: number;
  scrollFactorX?: number; scrollFactorY?: number;
  width?: number; height?: number; displayWidth?: number; displayHeight?: number;
  flipX?: boolean; tintTopLeft?: number; tintFill?: boolean; isTinted?: boolean;
};

interface Tracked {
  obj: GO;
  mesh: THREE.Object3D;
  /** Raster relief used only for non-creature authored props/Graphics. */
  relief?: THREE.Mesh;
  mats: THREE.MeshBasicMaterial[] | null;
  shadow: THREE.Mesh | null;
  kind: 'graphics' | 'character' | 'image' | 'text' | 'rect' | 'badge-scanner' | 'gym-counterweight' | 'lantern-stage-prop' | 'wave-gym-prop' | 'world-tree-prop' | 'strength-quarry-prop' | 'ice-arena-prop' | 'storm-cliff-prop' | 'field-item' | 'mine-cart-prop';
  hash: number;
  offsetX?: number;
  footY: number;
  halfW: number;
  baseColor: THREE.Color;
  phase: number;
  aspect: number;
  texSig?: string;
  /** True 18-joint rigged 3D character model matched to 2D illustration. */
  character?: PlayerModel;
  characterLast?: { x: number; z: number };
  characterSpeed?: number;
  characterPhase?: number;
  characterModelKey?: string;
  characterGlb?: THREE.Group;
  pinnedCharacterKey?: string;
  characterRig?: {
    legL?: THREE.Object3D;
    legR?: THREE.Object3D;
    armL?: THREE.Object3D;
    armR?: THREE.Object3D;
    spine?: THREE.Object3D;
  };
  creatureKey?: string;
  creature?: THREE.Group;
  pinnedCreatureKey?: string;
  creatureBaseScale?: number;
  creatureAnimation?: GeneratedCreatureAnimation;
  creatureRig?: CreatureJointRig | null;
  creatureLastPos?: { x: number; z: number };
  creatureGait?: number;
  creatureWalkPhase?: number;
  badgeScanner?: BadgeScannerModel3D;
  gymCounterweight?: GymCounterweightModel3D;
  lanternStageProp?: LanternStagePropModel3D;
  waveGymProp?: WaveGymPropModel3D;
  worldTreeProp?: WorldTreeGymModel3D;
  strengthQuarryProp?: StrengthQuarryModel3D;
  iceArenaProp?: IceArenaModel3D;
  stormCliffProp?: StormCliffModel3D;
  fieldItem?: FieldItemModel3D;
  mineCartProp?: MineCartPropModel3D;
  hisuiForage?: ForageNode3D;
  hisuiSmoke?: THREE.Group;
  hisuiBall?: THREE.Group;
  sign?: SignKind;
  homed?: boolean;
  creatureAlphaAura?: THREE.Group;
  fixedWorld?: { x: number; z: number };
}

interface InteriorModel3D {
  id: string;
  url: string;
  actorScale?: number;
  x: number;
  z: number;
  width: number;
  maxDepth?: number;
  rotation?: number;
  entranceZ?: number;
  replaceLegacyTerrain?: boolean;
  replacementGroundColor?: number;
  floorY?: number;
}

const WORLD_COVER = 0.42;
const EXTERIOR_ACTOR_SCALE = 0.88;

function isWildFieldScene(sceneKey: string): boolean {
  return /(?:Route\d*|Road|Pass|Beach|Coast|Valley|Plateau|Highlands|Foothills|Cavern|Cave|Snowfield|Summit|Cliff|Reaches|Ocean|Mine|Gardens|Waterfall)Scene$/.test(sceneKey);
}

function isUrbanMapScene(sceneKey: string): boolean {
  return sceneKey === 'SeoulScene' || /(?:City|Town|Plaza|Park)Scene$/.test(sceneKey);
}

/** Map a free-text NPC/trainer label or dialogue speaker to a 2D-matched 3D profile key. */
function resolveNpcProfileKeyFromText(rawText: string): string | null {
  const s = rawText.trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (low.includes('💻') || low === 'pc') return null;

  // Named Gym Leaders, Elite Four, Champion, Professor & Story Characters
  if (/leader jin|관장 진|\bjin\b/i.test(s) && !/jinho|jinnok/i.test(low)) return 'npc_jin';
  if (/byeoksan|벽산/i.test(s)) return 'npc_byeoksan';
  if (/namsun|남순/i.test(s)) return 'npc_namsun';
  if (/harang|하랑/i.test(s)) return 'npc_harang';
  if (/noksaek|녹색/i.test(s)) return 'npc_noksaek';
  if (/beonge|번개/i.test(s)) return 'npc_beonge';
  if (/sandol|산돌/i.test(s)) return 'npc_sandol';
  if (/yeona|연아/i.test(s)) return 'npc_yeona';
  if (/gyeoul|겨울/i.test(s)) return 'npc_gyeoul';
  if (/hwageum|화금/i.test(s)) return 'npc_hwageum';
  if (/hwangeum|황금/i.test(s)) return 'npc_hwangeum';
  if (/saleum|살음/i.test(s)) return 'npc_saleum';
  if (/(?:elite|사천왕).*baram|바람/i.test(s) && !/fisher|attendant/i.test(low)) return 'npc_baram';
  if (/prof\.?\s*song|professor song|송\s*박사/i.test(s)) return 'npc_song';
  if (/chaeyeon|채연/i.test(s)) return 'npc_chaeyeon';
  if (/mubaek|무백/i.test(s)) return 'npc_mubaek';
  if (/seollan|설란/i.test(s)) return 'npc_seollan';
  if (/ryeo|려/i.test(s) && /commander|단장|간부/i.test(s)) return 'npc_ryeo';
  if (/director suri|수리/i.test(s)) return 'npc_suri';
  if (/sovereign|총통|교주/i.test(s)) return 'npc_sovereign';
  if (/taewang|태왕/i.test(s)) return 'npc_taewang';
  if (/jinnok|진옥/i.test(s)) return 'npc_jinnok';
  if (/gapcheol|갑철/i.test(s)) return 'npc_gapcheol';
  if (/haegang|해강/i.test(s)) return 'npc_haegang';
  if (/mukyeong|무경/i.test(s)) return 'npc_mukyeong';
  if (/amrok|암록/i.test(s)) return 'npc_amrok';
  if (/seolwon|설원/i.test(s)) return 'npc_seolwon';
  if (/jeongan|정안/i.test(s)) return 'npc_jeongan';
  if (/salmu|살무/i.test(s)) return 'npc_salmu';
  if (/jito|지토/i.test(s)) return 'npc_jito';
  if (/dosadae|도사대/i.test(s)) return 'npc_dosadae';
  if (/seorak|설악/i.test(s)) return 'npc_seorak';
  if (/hanseol|한설/i.test(s)) return 'npc_hanseol';
  if (/cheolgang|철강/i.test(s)) return 'npc_cheolgang';

  // Indoor & Town Roles
  if (/nurse|간호순|간호사/i.test(s)) return 'center_nurse';
  if (/mart|clerk|shop|vendor|merchant|점원|상인/i.test(s)) return 'center_clerk';
  if (/\bmom\b|mother|엄마|어머니/i.test(s)) return 'player_mom';
  if (/kisun|기선|captain|선장/i.test(s)) return 'npc_kisun';
  if (/harabeoji|할아버지|elder|노인|촌장/i.test(s)) return 'harabeoji';
  if (/reception|안내원|접수원/i.test(s)) return 'receptionist';
  if (/reporter|기자/i.test(s)) return 'reporter';
  if (/gym guide|어드바이저|가이드/i.test(s)) return 'gym_guide';
  if (/inspector|검사관|warden|judge|심판/i.test(s)) return 'trncls-veteran';
  if (/노스단|nosdan/i.test(s)) return '노스단 Grunt';
  if (/team suri|수리단/i.test(s)) return 'team suri grunt';
  if (/black belt|태권|무도가|격투가/i.test(s)) return 'Black belt mujin';
  if (/skier|skater|스키어|스케이터/i.test(s)) return 'skier yuna';
  if (/farmer|농부/i.test(s)) return 'paddy farmer deok';

  // Match against the 14 canonical trainer classes
  const cls = classifyTrainerClass(s);
  if (cls !== 'youngster' || /youngster|반바지|아이|소년|child|youth|kid/i.test(s)) {
    return `trncls-${cls}`;
  }
  return null;
}

export class OverworldMirror {
  readonly scene: Phaser.Scene;
  private stage: ThreeStage;
  private rig: CameraRig;
  private root: THREE.Group;
  private terrain: TerrainResult | null = null;
  private tracked = new Map<GO, Tracked>();
  private speaker: Tracked | null = null;
  private groundCanvas: HTMLCanvasElement | null = null;
  private groundTex: THREE.CanvasTexture | null = null;
  private mapGraphics = new Set<GO>();
  private mapImages = new Set<GO>();
  private hiddenFrom2D = new Set<GO>();
  private mapHashes = new Map<GO, number>();
  private mapImgSigs = new Map<GO, number>();
  private static sigCanvas: HTMLCanvasElement | null = null;
  private playerObj: GO | null = null;
  private worldX = 0; private worldY = 0;
  private worldW = 0; private worldH = 0;
  private built = false;
  private time = 0;
  private mapRedrawCooldown = 0;
  private isInterior = false;
  private actorScale = EXTERIOR_ACTOR_SCALE;
  private roomPlan = false;
  private needsTerrainRebuild = false;
  private pendingObjects = new Set<GO>();
  private onAdded: (obj: Phaser.GameObjects.GameObject) => void;
  private hero: PlayerModel | null = null;
  private surfMount: SurfMountModel | null = null;
  private stepDust: BattleParticles | null = null;
  private heroStep = 0;
  private readonly dustAt = new THREE.Vector3();
  private readonly dustVel = new THREE.Vector3();
  private companion: OverworldCompanion | null = null;
  private heroWalkPhase = 0;
  private heroSpeed = 0;
  private heroLast: { x: number; z: number } | null = null;
  private hatchEffect: HatchEffect3D | null = null;
  private hatchModelKey = '';
  private pendingInteriorModel: {
    holder: THREE.Group;
    def: PropDef;
    spec: InteriorModel3D;
    wait: number;
  } | null = null;
  private readonly playerPosition = new THREE.Vector3();
  private readonly localPlayerPosition = new THREE.Vector3();

  constructor(scene: Phaser.Scene, stage: ThreeStage, rig: CameraRig) {
    this.scene = scene;
    this.stage = stage;
    this.rig = rig;
    this.root = stage.resetWorld();
    primeManifest();
    this.onAdded = (obj) => { if (this.built) this.pendingObjects.add(obj as GO); };
    scene.events.on('addedtoscene', this.onAdded);
  }

  private get travel() {
    return this.scene.scene.key === 'OpenWorldScene' ? this.scene as OpenWorldScene : undefined;
  }
  private originalTime?: ReturnType<ThreeStage['getTimeOfDayState']>;

  destroy(): void {
    if (this.originalTime) {
      this.stage.travelSky = false;
      this.stage.setTimeOfDayHour(this.originalTime.hour);
      this.stage.setTimeMode(this.originalTime.mode);
    }
    this.scene.events.off('addedtoscene', this.onAdded);
    this.stopHatchEffect();
    this.companion?.destroy();
    this.companion = null;
    for (const t of this.tracked.values()) this.releaseTrackedCreature(t);
    this.tracked.clear();
    this.mapGraphics.clear();
    this.mapImages.clear();
    this.hiddenFrom2D.clear();
    this.pendingObjects.clear();
    this.pendingInteriorModel = null;
    if (this.surfMount) {
      this.surfMount.group.removeFromParent();
      disposeDeep(this.surfMount.group);
      this.surfMount = null;
    }
  }

  static findPlayer(scene: Phaser.Scene): GO | null {
    const cam = scene.cameras?.main as (Phaser.Cameras.Scene2D.Camera & { _follow?: GO }) | undefined;
    if (cam?._follow) return cam._follow;
    const pg = (scene as unknown as { playerG?: unknown }).playerG;
    if (pg && pg instanceof Phaser.GameObjects.Graphics) return pg as unknown as GO;
    return null;
  }

  tryBuild(): boolean {
    if (this.built) return true;
    const cam = this.scene.cameras?.main as Phaser.Cameras.Scene2D.Camera & { _follow?: GO };
    if (!cam) return false;
    this.playerObj = OverworldMirror.findPlayer(this.scene);
    if (!this.playerObj) return false;

    const b = cam.getBounds();
    let hadBounds = false;
    if (b.width > 0 && b.height > 0) {
      hadBounds = true;
      this.worldX = b.x; this.worldY = b.y;
      this.worldW = b.width; this.worldH = b.height;
    } else {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const obj of this.scene.children.list) {
        const o = obj as GO;
        if (o.scrollFactorX === 0 && o.scrollFactorY === 0) continue;
        let bx0: number | null = null, by0 = 0, bx1 = 0, by1 = 0;
        if (o instanceof Phaser.GameObjects.Graphics) {
          const buf = (o as unknown as { commandBuffer: unknown[] }).commandBuffer;
          const m = buf?.length ? measureCommands(buf) : null;
          if (m && (m.maxX - m.minX) * (m.maxY - m.minY) >= 40000) {
            bx0 = (o.x ?? 0) + m.minX; by0 = (o.y ?? 0) + m.minY;
            bx1 = (o.x ?? 0) + m.maxX; by1 = (o.y ?? 0) + m.maxY;
          }
        } else if (o instanceof Phaser.GameObjects.Image || o instanceof Phaser.GameObjects.Sprite) {
          const dw = o.displayWidth ?? 0, dh = o.displayHeight ?? 0;
          if (dw * dh >= 40000) {
            bx0 = (o.x ?? 0) - o.displayOriginX * (o.scaleX ?? 1);
            by0 = (o.y ?? 0) - o.displayOriginY * (o.scaleY ?? 1);
            bx1 = bx0 + dw; by1 = by0 + dh;
          }
        }
        if (bx0 !== null) {
          if (bx0 < minX) minX = bx0; if (by0 < minY) minY = by0;
          if (bx1 > maxX) maxX = bx1; if (by1 > maxY) maxY = by1;
        }
      }
      if (!isFinite(minX)) { minX = 0; minY = 0; maxX = this.scene.scale.width; maxY = this.scene.scale.height; }
      const pad = 32;
      this.worldX = minX - pad; this.worldY = minY - pad;
      this.worldW = (maxX - minX) + pad * 2; this.worldH = (maxY - minY) + pad * 2;
    }

    const travel = this.travel;
    if (!travel) {
      this.groundCanvas = document.createElement('canvas');
      this.groundCanvas.width = Math.min(4096, this.worldW);
      this.groundCanvas.height = Math.min(4096, this.worldH);
      this.redrawGround();
    }

    const forceInterior = !!(this.scene as unknown as { interior3D?: boolean }).interior3D;
    this.isInterior = forceInterior || (!hadBounds && (this.worldW <= 1500 && this.worldH <= 1000));
    const t = travel ? buildTravelTerrain(this.stage) : this.buildTerrainPass();
    if (travel) {
      this.terrain = t;
      this.root.add(t.group);
      this.originalTime = this.stage.getTimeOfDayState();
      this.stage.travelSky = true;
      this.stage.setTimeOfDayHour(travel.hour);
    }
    const isInterior = this.isInterior;
    const envOverride = (this.scene as unknown as { environmentProfile3D?: EnvProfile }).environmentProfile3D;
    this.stage.setEnvironment(envOverride ?? (isInterior && t.env !== 'cave' ? 'interior' : t.env));
    this.stage.setSurroundings(this.isInterior ? null : t.surroundings ?? null);
    const backgroundColor3D = (this.scene as unknown as { backgroundColor3D?: unknown }).backgroundColor3D;
    if (typeof backgroundColor3D === 'number') this.stage.setBackgroundColor(backgroundColor3D);
    const framing = this.actorScale / EXTERIOR_ACTOR_SCALE;
    this.rig.setMode(isInterior ? 'interior' : 'overworld', framing);
    this.rig.setWorldBounds(
      this.worldX / PX, this.worldY / PX,
      this.worldX / PX + t.cols, this.worldY / PX + t.rows,
    );

    for (const obj of this.scene.children.list) this.adopt(obj as GO);
    this.companion = new OverworldCompanion(
      this.scene, this.root, () => this.stage.requestMeshPreparation(), this.isInterior, this.actorScale,
      this.sampleSurfaceY,
    );
    this.built = true;
    return true;
  }

  private readonly sampleSurfaceY = (wx: number, wz: number): number => {
    const t = this.terrain;
    if (!t?.surfaceY) return 0;
    const unit = t.group.scale.x || 1;
    const lx = (wx - t.group.position.x) / unit;
    const lz = (wz - t.group.position.z) / unit;
    return t.surfaceY(lx, lz) * (t.group.scale.y || 1);
  };

  private readTileMap(): number[][] | null {
    const m = (this.scene as unknown as { map?: unknown }).map;
    if (!Array.isArray(m) || m.length === 0) return null;
    const rows = m.length;
    const first = m[0];
    if (!Array.isArray(first) || first.length === 0) return null;
    if (typeof first[0] !== 'number') return null;
    const cols = first.length;
    const tileSize=(this.scene as unknown as {terrainTileSize3D?:number}).terrainTileSize3D ?? PX;
    const expectRows = Math.round(this.worldH / tileSize), expectCols = Math.round(this.worldW / tileSize);
    if (Math.abs(rows - expectRows) > 1 || Math.abs(cols - expectCols) > 1) return null;
    return m as number[][];
  }

  private buildTerrainPass(): TerrainResult {
    const sc = this.scene as unknown as {
      roomPlan3D?: Parameters<typeof buildInteriorRoom>[2];
      interiorModel3D?: InteriorModel3D;
      floor?: number;
      buildingPlots?: import('./TerrainBuilder').BuildingPlot[];
      onlyNamedBuildings?: boolean;
      vehiclePlots?: { x: number; y: number; model: string; rot?: number }[];
      caveFloorHint?: boolean;
      noVehicles?: boolean;
      freeBuildings?: boolean;
      propPlots?: import('./TerrainBuilder').PropPlot[];
      clearSight3D?: boolean;
      grass3D?: boolean;
      grassTileIds3D?: number[];
      grassDensity3D?: number;
      grassTone3D?: number;
      flatTileIds3D?: number[];
      interiorTerrain3D?: boolean;
      flatTerrain3D?: boolean;
      treeTileIds3D?: number[];
      mountainTileIds3D?: number[];
      cityTiles3D?: import('./CityDetail3D').CityTileSpec;
      noRocks3D?: boolean;
      sacredPeakNature3D?: boolean;
      preservePaintedGround3D?: boolean;
      crowdPlots?: import('./AmbientCrowd').CrowdPlot[];
      terrainTileSize3D?: number;
      terrainTiles3D?: Readonly<Record<string, number>>;
      waterStyle3D?: 'default' | 'alpine';
    };
    const known = sc.buildingPlots ?? [];
    if (known.length) {
      preloadProps(known.map(p => p.model).filter((m): m is string => typeof m === 'string' && m.length > 0));
    }
    for (const child of this.scene.children.list) {
      const ck = (child as GO).getData?.('creatureModel3DKey');
      if (typeof ck === 'string' && ck) preloadModel(ck);
    }
    const useFreeCityBuildings = sc.freeBuildings ?? (
      !this.isInterior && !sc.onlyNamedBuildings && isUrbanMapScene(this.scene.scene.key)
    );
    const interiorTerrain = this.isInterior || (sc.interiorTerrain3D ?? false);
    const map = this.readTileMap();
    const plan = sc.interiorModel3D ? undefined : sc.roomPlan3D;
    const room = this.isInterior && !sc.interiorModel3D
      ? buildInteriorRoom(this.scene.scene.key, map, plan, sc.floor, {width: this.worldW / PX, height: this.worldH / PX}) : null;
    this.roomPlan = !!room && !!plan;
    this.actorScale = this.isInterior
      ? (sc.interiorModel3D?.actorScale ?? (sc.interiorModel3D ? 1.28 : (room && !room.overlay ? 1.28 : EXTERIOR_ACTOR_SCALE)))
      : EXTERIOR_ACTOR_SCALE;
    const unit=(sc.terrainTileSize3D??PX)/PX;
    const t = buildTerrain(
      this.groundCanvas!, this.worldW/unit, this.worldH/unit, interiorTerrain,
      map, known, this.scene.scene.key,
      sc.onlyNamedBuildings ?? isWildFieldScene(this.scene.scene.key), sc.vehiclePlots ?? [],
      sc.caveFloorHint ?? false, sc.noVehicles ?? false, useFreeCityBuildings,
      sc.propPlots ?? [], sc.clearSight3D ?? false, sc.grass3D ?? false,
      sc.grassTileIds3D ?? [], sc.grassDensity3D ?? 1.45, sc.grassTone3D ?? 0x49b23a,
      sc.flatTileIds3D ?? [],
      !!room || !!sc.flatTerrain3D,
      sc.treeTileIds3D ?? [],
      sc.mountainTileIds3D ?? [],
      sc.cityTiles3D ?? null,
      sc.noRocks3D ?? false,
      sc.sacredPeakNature3D ?? false,
      sc.preservePaintedGround3D ?? false,
      sc.crowdPlots ?? [],
      sc.waterStyle3D ?? 'default', sc.terrainTiles3D,
    );
    if (unit!==1) {
      t.group.scale.setScalar(unit);
      t.cols*=unit; t.rows*=unit;
      for (const b of t.blockers) b.r*=unit;
      for (const p of t.plots) { p.x*=unit;p.z*=unit;p.w*=unit;p.d*=unit; }
    }
    this.terrain = t;
    this.groundTex = ((t.group.children[0] as THREE.Mesh).material as THREE.MeshToonMaterial).map as THREE.CanvasTexture;
    t.group.position.set(this.worldX / PX, 0, this.worldY / PX);
    if (room) {
      if (!room.overlay) {
        for (const child of t.group.children) {
          if (child.name === 'generated-terrain-ground' || child.name === 'generated-terrain-skirt') child.visible = false;
        }
      }
      room.group.position.set((plan?.x ?? 0) - this.worldX / PX, 0, (plan?.z ?? 0) - this.worldY / PX);
      t.group.add(room.group);
    }
    this.root.add(t.group);
    this.queueInteriorModel(t);
    return t;
  }

  private queueInteriorModel(terrain: TerrainResult): void {
    this.pendingInteriorModel = null;
    const spec = (this.scene as unknown as { interiorModel3D?: InteriorModel3D }).interiorModel3D;
    if (!spec) return;
    const holder = new THREE.Group();
    const plan = (this.scene as unknown as { roomPlan3D?: Parameters<typeof buildInteriorRoom>[2] }).roomPlan3D;
    if (plan) holder.position.set(plan.x - this.worldX / PX - 1, 0, plan.z - this.worldY / PX - 1);
    holder.name = `interior:${spec.id}`;
    terrain.group.add(holder);
    this.pendingInteriorModel = {
      holder,
      spec,
      def: { id: spec.id, role: 'scenery', url: spec.url },
      wait: 0,
    };
  }

  private updateInteriorModel(dt: number): void {
    const pending = this.pendingInteriorModel;
    if (!pending) return;
    const model = getProp(pending.def);
    if (!model) {
      pending.wait += dt;
      if (propFailed(pending.def) || pending.wait > 8) {
        pending.holder.removeFromParent();
        this.pendingInteriorModel = null;
      }
      return;
    }

    model.rotation.y = pending.spec.rotation ?? 0;
    model.updateMatrixWorld(true);
    const initial = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    initial.getSize(size);
    const fitWidth = pending.spec.width / Math.max(0.001, size.x);
    const fitDepth = pending.spec.maxDepth === undefined
      ? Infinity
      : pending.spec.maxDepth / Math.max(0.001, size.z);
    model.scale.multiplyScalar(Math.min(fitWidth, fitDepth));
    model.updateMatrixWorld(true);

    const fitted = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    fitted.getCenter(center);
    model.position.x += pending.spec.x + pending.spec.width / 2 - center.x;
    model.position.z += pending.spec.entranceZ === undefined
      ? pending.spec.z - fitted.min.z
      : pending.spec.entranceZ - fitted.max.z;
    model.position.y += 0.035 - fitted.min.y - (pending.spec.floorY ?? 0);
    pending.holder.add(model);
    this.stage.requestMeshPreparation();

    if (pending.spec.replaceLegacyTerrain) {
      const terrainGroup = pending.holder.parent;
      terrainGroup?.children.forEach(child => {
        if (child === pending.holder) return;
        const keepSolidBase = pending.spec.replacementGroundColor !== undefined
          && (child.name === 'generated-terrain-ground' || child.name === 'generated-terrain-skirt');
        child.visible = keepSolidBase;
        if (!keepSolidBase) return;

        child.position.y -= .16;
        child.traverse(obj => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.material) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const material of mats) {
            const mat = material as THREE.MeshLambertMaterial;
            if (!mat.color) continue;
            mat.map = null;
            if ('emissiveMap' in mat) mat.emissiveMap = null;
            mat.color.set(pending.spec.replacementGroundColor!);
            if (mat.emissive) {
              mat.emissive.set(pending.spec.replacementGroundColor!).multiplyScalar(0.12);
              mat.emissiveIntensity = 0.2;
            }
            mat.needsUpdate = true;
          }
        });
      });
    }
    this.pendingInteriorModel = null;
  }

  private rebuildTerrain(): void {
    if (!this.groundCanvas || !this.terrain) return;
    this.root.remove(this.terrain.group);
    disposeDeep(this.terrain.group);
    const t = this.buildTerrainPass();
    this.rig.setMode(this.isInterior ? 'interior' : 'overworld', this.actorScale / EXTERIOR_ACTOR_SCALE);
    this.stage.setEnvironment(this.isInterior && t.env !== 'cave' ? 'interior' : t.env);
    this.stage.setSurroundings(this.isInterior ? null : t.surroundings ?? null);
    const backgroundColor3D = (this.scene as unknown as { backgroundColor3D?: unknown }).backgroundColor3D;
    if (typeof backgroundColor3D === 'number') this.stage.setBackgroundColor(backgroundColor3D);
  }

  private imageSig(im: Phaser.GameObjects.Image): number {
    try {
      if (!OverworldMirror.sigCanvas) {
        OverworldMirror.sigCanvas = document.createElement('canvas');
        OverworldMirror.sigCanvas.width = OverworldMirror.sigCanvas.height = 8;
      }
      const c = OverworldMirror.sigCanvas;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 8, 8);
      ctx.drawImage(im.texture.getSourceImage() as CanvasImageSource, 0, 0, 8, 8);
      const d = ctx.getImageData(0, 0, 8, 8).data;
      let h = 0;
      for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] + d[i + 2]) | 0;
      return h;
    } catch { return 0; }
  }

  private isMapPainting(obj: GO): boolean {
    if (!(obj instanceof Phaser.GameObjects.Graphics)) return false;
    const buf = (obj as unknown as { commandBuffer: unknown[] }).commandBuffer;
    if (!buf || !buf.length) return false;
    const m = measureCommands(buf);
    if (!m) return false;
    const w = m.maxX - m.minX, h = m.maxY - m.minY;
    return (w * h) >= (this.worldW * this.worldH * WORLD_COVER);
  }

  private isMapImage(obj: GO): boolean {
    if (!(obj instanceof Phaser.GameObjects.Image) && !(obj instanceof Phaser.GameObjects.Sprite)) return false;
    if ((obj as unknown as { getData?: (key: string) => unknown }).getData?.('terrainDecal3D') === true) {
      return true;
    }
    const dw = obj.displayWidth ?? 0, dh = obj.displayHeight ?? 0;
    return (dw * dh) >= (this.worldW * this.worldH * WORLD_COVER);
  }

  private redrawGround(): void {
    if (!this.groundCanvas) return;
    const ctx = this.groundCanvas.getContext('2d')!;
    const sx = this.groundCanvas.width / this.worldW, sy = this.groundCanvas.height / this.worldH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.groundCanvas.width, this.groundCanvas.height);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(0, 0, this.groundCanvas.width, this.groundCanvas.height);

    const layers: { obj: GO; depth: number; kind: 'g' | 'i' }[] = [];
    for (const obj of this.scene.children.list) {
      const g = obj as GO;
      if (this.mapGraphics.has(g) || this.isMapPainting(g)) {
        this.mapGraphics.add(g);
        layers.push({ obj: g, depth: g.depth ?? 0, kind: 'g' });
      } else if (this.mapImages.has(g) || this.isMapImage(g)) {
        this.mapImages.add(g);
        layers.push({ obj: g, depth: g.depth ?? 0, kind: 'i' });
      }
    }
    layers.sort((a, b) => a.depth - b.depth);
    for (const { obj, kind } of layers) {
      if (obj.visible === false) continue;
      ctx.globalAlpha = obj.alpha ?? 1;
      if (kind === 'g') {
        const g = obj as unknown as Phaser.GameObjects.Graphics & { commandBuffer: unknown[] };
        ctx.setTransform(sx, 0, 0, sy, ((g.x ?? 0) - this.worldX) * sx, ((g.y ?? 0) - this.worldY) * sy);
        drawCommands(ctx, g.commandBuffer);
        this.mapHashes.set(obj, hashCommands(g.commandBuffer));
      } else {
        const im = obj as unknown as Phaser.GameObjects.Image;
        try {
          const src = im.texture.getSourceImage() as CanvasImageSource;
          const x0 = (im.x ?? 0) - im.displayOriginX * (im.scaleX ?? 1) - this.worldX;
          const y0 = (im.y ?? 0) - im.displayOriginY * (im.scaleY ?? 1) - this.worldY;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(src, x0 * sx, y0 * sy, im.displayWidth * sx, im.displayHeight * sy);
        } catch { /* unreadable source — skip */ }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (this.groundTex) this.groundTex.needsUpdate = true;
  }

  private classifyNon3DObject(obj: GO): 'ui' | 'no3d' | null {
    if ((obj.scrollFactorX === 0 && obj.scrollFactorY === 0)) return 'ui';
    const parent = (obj as unknown as { parentContainer?: GO & { parentContainer?: unknown } }).parentContainer;
    if (parent) {
      let cur: (GO & { parentContainer?: unknown; getData?: (k: string) => unknown }) | undefined = parent;
      let rootContainer = parent;
      while (cur) {
        rootContainer = cur;
        if ((cur.scrollFactorX === 0 && cur.scrollFactorY === 0) || (cur.depth ?? 0) >= 50) return 'ui';
        cur = cur.parentContainer as typeof cur;
      }
      this.hideFrom2D(rootContainer);
      return 'no3d';
    }
    if (obj instanceof Phaser.GameObjects.Container) {
      if ((obj.depth ?? 0) >= 50) return 'ui';
      if ((obj as unknown as { getData?: (k: string) => unknown }).getData?.('no3d')) return 'no3d';
      return null;
    }
    if ((obj as unknown as { getData?: (k: string) => unknown }).getData?.('no3d')) {
      return (obj.depth ?? 0) >= 50 ? 'ui' : 'no3d';
    }
    return null;
  }

  private adopt(obj: GO): void {
    if (this.tracked.has(obj)) return;
    const skipKind = this.classifyNon3DObject(obj);
    if (skipKind === 'ui') return;
    if (skipKind === 'no3d') { this.hideFrom2D(obj); return; }
    if (!('x' in obj) || obj.x === undefined) return;

    if (obj instanceof Phaser.GameObjects.Graphics) {
      const mineCartProp = obj.getData?.('mineCartProp3D') as { kind?: MineCartPropKind; tiles?: number } | undefined;
      if (mineCartProp?.kind) {
        this.adoptMineCartProp(
          obj as GO & Phaser.GameObjects.Graphics,
          mineCartProp.kind,
          Number(mineCartProp.tiles) || 11,
        );
        return;
      }
      const fieldItem = obj.getData?.('fieldItem3D') as { color?: number; rare?: number } | undefined;
      if (fieldItem) {
        this.adoptFieldItem(
          obj as GO & Phaser.GameObjects.Graphics,
          Number(fieldItem.color) || 0xff6f6f,
          Number(fieldItem.rare) > 0,
        );
        return;
      }
      const stormCliffProp = obj.getData?.('stormCliffProp3D') as {
        kind?: StormCliffPropKind; width?: number; depth?: number; accent?: number;
      } | undefined;
      if (stormCliffProp?.kind) {
        this.adoptStormCliffProp(
          obj as GO & Phaser.GameObjects.Graphics,
          stormCliffProp.kind,
          Number(stormCliffProp.width) || 1.2,
          Number(stormCliffProp.depth) || 1.2,
          Number(stormCliffProp.accent) || 0xffdd55,
        );
        return;
      }
      const iceSportProp = obj.getData?.('iceSportProp3D') as {
        kind?: IceArenaPropKind; width?: number; depth?: number; accent?: number;
      } | undefined;
      if (iceSportProp?.kind) {
        this.adoptIceArenaProp(
          obj as GO & Phaser.GameObjects.Graphics,
          iceSportProp.kind,
          Number(iceSportProp.width) || 1.2,
          Number(iceSportProp.depth) || 1.2,
          Number(iceSportProp.accent) || 0x8cecff,
        );
        return;
      }
      const strengthQuarryProp = obj.getData?.('strengthQuarryProp3D') as {
        kind?: StrengthQuarryPropKind; width?: number; depth?: number; rune?: StrengthRune; accent?: number;
      } | undefined;
      if (strengthQuarryProp?.kind) {
        this.adoptStrengthQuarryProp(
          obj as GO & Phaser.GameObjects.Graphics,
          strengthQuarryProp.kind,
          Number(strengthQuarryProp.width) || 1.2,
          Number(strengthQuarryProp.depth) || 1.2,
          strengthQuarryProp.rune ?? 'circle',
          Number(strengthQuarryProp.accent) || 0xffc96a,
        );
        return;
      }
      const worldTreeProp = obj.getData?.('worldTreeProp3D') as {
        kind?: WorldTreePropKind; length?: number; width?: number; yaw?: number; accent?: number;
      } | undefined;
      if (worldTreeProp?.kind) {
        this.adoptWorldTreeProp(
          obj as GO & Phaser.GameObjects.Graphics,
          worldTreeProp.kind,
          Number(worldTreeProp.length) || 2.6,
          Number(worldTreeProp.width) || 1.2,
          Number(worldTreeProp.yaw) || 0,
          Number(worldTreeProp.accent) || 0x78f28b,
        );
        return;
      }
      const waveGymProp = obj.getData?.('waveGymProp3D') as {
        kind?: WaveGymPropKind; width?: number; depth?: number; accent?: number;
      } | undefined;
      if (waveGymProp?.kind) {
        this.adoptWaveGymProp(
          obj as GO & Phaser.GameObjects.Graphics,
          waveGymProp.kind,
          Number(waveGymProp.width) || 8,
          Number(waveGymProp.depth) || 3,
          Number(waveGymProp.accent) || 0x38d5ff,
        );
        return;
      }
      const lanternStageProp = obj.getData?.('lanternStageProp3D') as { kind?: LanternStagePropKind; color?: number; beamLength?: number } | undefined;
      if (lanternStageProp?.kind) {
        this.adoptLanternStageProp(
          obj as GO & Phaser.GameObjects.Graphics,
          lanternStageProp.kind,
          Number(lanternStageProp.color) || 0xff8fd7,
          Number(lanternStageProp.beamLength) || 5.4,
        );
        return;
      }
      const counterweight = obj.getData?.('gymCounterweight3D') as { id?: string } | undefined;
      if (counterweight?.id) {
        this.adoptGymCounterweight(obj as GO & Phaser.GameObjects.Graphics);
        return;
      }
      const scanner = obj.getData?.('badgeScanner3D') as { x?: number; y?: number } | undefined;
      if (typeof scanner?.x === 'number' && typeof scanner.y === 'number') {
        this.adoptBadgeScanner(obj as GO & Phaser.GameObjects.Graphics, scanner.x, scanner.y);
        return;
      }
      if (this.mapGraphics.has(obj) || this.isMapPainting(obj)) {
        if (!this.mapGraphics.has(obj)) {
          this.mapGraphics.add(obj);
          this.needsTerrainRebuild = true;
        }
        this.hideFrom2D(obj);
        return;
      }
      if (this.hasBuildingPlots() && ((obj.depth ?? 0) <= 3)) { this.hideFrom2D(obj); return; }
      this.adoptGraphics(obj as GO & Phaser.GameObjects.Graphics);
      return;
    }
    if (obj instanceof Phaser.GameObjects.Image || obj instanceof Phaser.GameObjects.Sprite) {
      if (this.mapImages.has(obj) || this.isMapImage(obj)) {
        if (!this.mapImages.has(obj)) {
          this.mapImages.add(obj);
          this.needsTerrainRebuild = true;
        }
        this.hideFrom2D(obj);
        return;
      }
      this.adoptImage(obj as GO & Phaser.GameObjects.Image);
      return;
    }
    if (obj instanceof Phaser.GameObjects.Text) {
      if ((this.hasInteriorModel3D() || this.roomPlan) && (obj.depth ?? 0) <= 10) {
        this.hideFrom2D(obj);
        return;
      }
      this.adoptText(obj as GO & Phaser.GameObjects.Text);
      return;
    }
    if (obj instanceof Phaser.GameObjects.Rectangle) {
      this.adoptRect(obj as GO & Phaser.GameObjects.Rectangle);
      return;
    }
  }

  private hasBuildingPlots(): boolean {
    const sc = this.scene as unknown as {
      buildingPlots?: unknown[];
      onlyNamedBuildings?: boolean;
      freeBuildings?: boolean;
    };
    const useFreeCityBuildings = sc.freeBuildings ?? (
      !this.isInterior && !sc.onlyNamedBuildings && isUrbanMapScene(this.scene.scene.key)
    );
    return (Array.isArray(sc.buildingPlots) && sc.buildingPlots.length > 0) || useFreeCityBuildings;
  }

  private hasInteriorModel3D(): boolean {
    return !!(this.scene as unknown as { interiorModel3D?: InteriorModel3D }).interiorModel3D;
  }

  private hideFrom2D(obj: GO): void {
    this.hiddenFrom2D.add(obj);
    const cam = this.scene.cameras?.main;
    if (!cam) return;
    cam.ignore(obj as Phaser.GameObjects.GameObject);
  }

  private show2D(obj: GO): void {
    const cam = this.scene.cameras?.main as (Phaser.Cameras.Scene2D.Camera & { id: number }) | undefined;
    const o = obj as unknown as { cameraFilter?: number };
    if (!cam || typeof o.cameraFilter !== 'number') return;
    o.cameraFilter &= ~cam.id;
  }

  /**
   * Universal 2D-Illustration NPC Resolver:
   * Automatically resolves untagged NPC & trainer `Graphics` across all 31+
   * routes, gyms, cities, ferries, and interior scenes to their exact authored
   * 2D portrait key (`PORTRAITS`) or trainer class/role 3D rig!
   */
  private resolveSceneNpcIdentity(
    g: GO & Phaser.GameObjects.Graphics,
    measured: { minX: number; maxX: number; minY: number; maxY: number } | null,
  ): { key: string; gender?: 'boy' | 'girl' } | null {
    if (!measured) return null;
    const w = measured.maxX - measured.minX;
    const h = measured.maxY - measured.minY;
    // Reject non-human props/banners/furniture outside human sprite bounds
    if (w < 10 || w > 56 || h < 18 || h > 72) return null;

    const gx = g.x ?? 0;
    const gy = g.y ?? 0;
    const sc = this.scene as unknown as Record<string, unknown>;
    const cfg = (sc.cfg ?? sc.c) as Record<string, unknown> | undefined;

    type RawNpcRec = {
      graphic?: unknown;
      key?: string;
      trainerKey?: string;
      portraitKey?: string;
      name?: string;
      label?: string;
      role?: string;
      line?: string;
      lines?: string[];
      isFemale?: boolean;
      col?: number;
      row?: number;
      x?: number;
      y?: number;
    };

    const lists: unknown[] = [
      sc.TRAINERS,
      sc.trainers,
      cfg?.trainers,
      sc.npcs,
      cfg?.npcs,
      sc.TOWNS,
      sc.TOWNSFOLK,
      sc.TALKERS,
    ];

    for (const rawList of lists) {
      if (!Array.isArray(rawList)) continue;
      for (const item of rawList as RawNpcRec[]) {
        if (!item || typeof item !== 'object') continue;
        if (item.role === 'pc') return null;
        let matched = item.graphic === g;
        if (!matched) {
          const ix = typeof item.x === 'number' ? item.x : (typeof item.col === 'number' ? item.col * PX + 16 : NaN);
          const iy = typeof item.y === 'number' ? item.y : (typeof item.row === 'number' ? item.row * PX + 16 : NaN);
          if (Number.isFinite(ix) && Number.isFinite(iy) && Math.hypot(gx - ix, gy - iy) <= 22) {
            matched = true;
          }
        }
        if (!matched) continue;

        const explicitKey = item.portraitKey ?? item.trainerKey ?? item.key;
        if (explicitKey) {
          const port = portraitFor(explicitKey);
          if (port) return { key: port.key };
        }
        if (item.role === 'nurse') return { key: 'center_nurse', gender: 'girl' };
        if (item.role === 'clerk') return { key: 'center_clerk' };

        const hintText = [
          item.name,
          item.label,
          item.role,
          item.line,
          Array.isArray(item.lines) ? item.lines[0] : '',
          explicitKey,
        ].filter(Boolean).join(' ');
        const resolved = resolveNpcProfileKeyFromText(hintText);
        if (resolved) {
          return { key: resolved, gender: item.isFemale ? 'girl' : undefined };
        }
        if (item.isFemale !== undefined) {
          return { key: item.isFemale ? 'villager_b' : 'villager_a', gender: item.isFemale ? 'girl' : 'boy' };
        }
      }
    }

    // Check nearby world-space Text nameplate labels hovering right above or below the NPC!
    let bestLabel: string | null = null;
    let bestDist = 48;
    for (const child of this.scene.children.list) {
      if (!(child instanceof Phaser.GameObjects.Text)) continue;
      if (child.scrollFactorX === 0 && child.scrollFactorY === 0) continue;
      const target = child.getData?.('characterLabelTarget3D');
      if (target && target !== g) continue;
      const dx = (child.x ?? 0) - gx;
      const dy = (child.y ?? 0) - gy;
      if (target === g || (Math.abs(dx) <= 26 && dy >= -48 && dy <= 28)) {
        const d = Math.hypot(dx, dy);
        if (target === g || d < bestDist) {
          const candidate = resolveNpcProfileKeyFromText(child.text ?? '');
          if (candidate) {
            bestLabel = candidate;
            bestDist = d;
            if (target === g) break;
          }
        }
      }
    }
    if (bestLabel) return { key: bestLabel };

    return null;
  }

  private adoptGraphics(g: GO & Phaser.GameObjects.Graphics): void {
    const buf = (g as unknown as { commandBuffer: unknown[] }).commandBuffer;
    if (!buf || buf.length === 0) return;
    const hash = hashCommands(buf);
    const measured = measureCommands(buf);

    // Resolve untagged overworld/interior/gym NPCs directly to their 2D-matched 3D rig!
    let taggedModelKey = g.getData?.('characterModel3DKey') as string | undefined;
    if (!taggedModelKey && g !== this.playerObj) {
      const resolved = this.resolveSceneNpcIdentity(g, measured);
      if (resolved) {
        taggedModelKey = resolved.key;
        g.setData('characterModel3DKey', resolved.key);
        if (resolved.gender && !g.getData?.('characterGender3D')) {
          g.setData('characterGender3D', resolved.gender);
        }
      }
    }

    if (g === this.playerObj || taggedModelKey) {
      const foot = Number(g.getData?.('characterFootY3D'));
      const footY = Number.isFinite(foot) ? foot : (measured ? measured.maxY : 14);
      const halfW = measured ? Math.max(0.2, ((measured.maxX - measured.minX) / 2) / PX) : 0.28;
      const holder = new THREE.Group();
      const shadow = makeBlobShadow(Math.min(0.65, halfW * 0.9));
      holder.add(shadow);
      this.root.add(holder);
      const tracked: Tracked = {
        obj: g, mesh: holder, mats: [], shadow, kind: g === this.playerObj ? 'graphics' : 'character', hash,
        footY, halfW, baseColor: new THREE.Color(0xffffff), phase: Math.random() * Math.PI * 2,
        aspect: 0.6,
      };
      if (taggedModelKey && g !== this.playerObj) {
        const useProtagonistRig = taggedModelKey === 'champion-hwangeum' || taggedModelKey === 'npc_hwangeum';
        if (!useProtagonistRig) {
          const glbCharKey = taggedModelKey;
          tracked.characterModelKey = glbCharKey;
          if (hasModel(glbCharKey) && !isCompanionOnlyModel(glbCharKey)) preloadModel(glbCharKey);
        }
        const profile = taggedModelKey.startsWith('generated_')
          ? g.getData?.('characterProfile3D') as Partial<CharacterProfile> | undefined
          : undefined;
        const taggedGender = g.getData?.('characterGender3D') as ('boy' | 'girl' | undefined);
        const fallback = taggedGender ?? (taggedModelKey.includes('girl') ? 'girl' : 'boy');
        tracked.character = buildCharacterModel(taggedModelKey, fallback, profile);
        tracked.characterPhase = Math.random() * Math.PI * 2;
        holder.add(tracked.character.group);
      }
      this.tracked.set(g, tracked);
      this.hideFrom2D(g);
      return;
    }

    const ras = rasterizeGraphics(g, 3);
    if (!ras) return;
    const relief = buildRelief(`gfx:${this.scene.scene.key}:${hash}`, ras.canvas, Math.max(4, ras.width * 0.14) * ras.scale);
    if (!relief) return;

    const mats = reliefMaterials(relief.texture);
    const mesh = new THREE.Mesh(relief.geometry, mats);
    mesh.userData.sharedGeo = true;
    const s = 1 / (PX * ras.scale);
    mesh.scale.setScalar(s);
    const holder = new THREE.Group();
    holder.add(mesh);
    const footY = ras.minY + ras.height;
    const offsetX = ras.minX + ras.width / 2;
    const halfW = (ras.width / 2) / PX;
    const shadow = makeBlobShadow(Math.min(0.65, halfW * 0.9));
    holder.add(shadow);
    this.root.add(holder);
    const tracked: Tracked = {
      obj: g, mesh: holder, mats, shadow, kind: 'graphics', hash,
      relief: mesh,
      offsetX, footY, halfW, baseColor: new THREE.Color(0xffffff), phase: Math.random() * Math.PI * 2,
      aspect: ras.width / Math.max(1, ras.height),
    };
    this.tracked.set(g, tracked);
    this.hideFrom2D(g);

    const profile = this.inferCharacterProfile(ras.canvas, ras.width, ras.height);
    if (profile) {
      tracked.character = buildCharacterModel('generated_boy', 'boy', profile);
      tracked.characterPhase = Math.random() * Math.PI * 2;
      tracked.kind = 'character';
      tracked.offsetX = 0;
      const foot = Number(g.getData?.('characterFootY3D'));
      if (Number.isFinite(foot)) tracked.footY = foot;
      mesh.visible = false;
      holder.add(tracked.character.group);
    }
  }

  private adoptBadgeScanner(g: GO & Phaser.GameObjects.Graphics, px: number, py: number): void {
    const badgeScanner = buildBadgeScanner3D();
    this.root.add(badgeScanner.group);
    this.tracked.set(g, {
      obj: g,
      mesh: badgeScanner.group,
      mats: null,
      shadow: null,
      kind: 'badge-scanner',
      hash: 0,
      footY: 0,
      halfW: 2.3,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      badgeScanner,
      fixedWorld: { x: px / PX, z: py / PX },
    });
    this.hideFrom2D(g);
  }

  private adoptGymCounterweight(g: GO & Phaser.GameObjects.Graphics): void {
    const gymCounterweight = buildGymCounterweight3D();
    this.root.add(gymCounterweight.group);
    this.tracked.set(g, {
      obj: g,
      mesh: gymCounterweight.group,
      mats: null,
      shadow: null,
      kind: 'gym-counterweight',
      hash: 0,
      footY: 0,
      halfW: 0.72,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      gymCounterweight,
    });
    this.hideFrom2D(g);
  }

  private adoptLanternStageProp(
    g: GO & Phaser.GameObjects.Graphics,
    kind: LanternStagePropKind,
    color: number,
    beamLength: number,
  ): void {
    const lanternStageProp = buildLanternStageProp3D(kind, color, beamLength);
    this.root.add(lanternStageProp.group);
    this.tracked.set(g, {
      obj: g,
      mesh: lanternStageProp.group,
      mats: null,
      shadow: null,
      kind: 'lantern-stage-prop',
      hash: 0,
      footY: 0,
      halfW: kind === 'gate' ? 1.9 : 0.8,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      lanternStageProp,
    });
    this.hideFrom2D(g);
  }

  private adoptWaveGymProp(
    g: GO & Phaser.GameObjects.Graphics,
    kind: WaveGymPropKind,
    width: number,
    depth: number,
    accent: number,
  ): void {
    const waveGymProp = buildWaveGymProp3D(kind, width, depth, accent);
    this.root.add(waveGymProp.group);
    this.tracked.set(g, {
      obj: g,
      mesh: waveGymProp.group,
      mats: null,
      shadow: null,
      kind: 'wave-gym-prop',
      hash: 0,
      footY: 0,
      halfW: kind === 'pool' ? width / 2 : 0.55,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      waveGymProp,
    });
    this.hideFrom2D(g);
  }

  private adoptWorldTreeProp(
    g: GO & Phaser.GameObjects.Graphics,
    kind: WorldTreePropKind,
    length: number,
    width: number,
    yaw: number,
    accent: number,
  ): void {
    const worldTreeProp = buildWorldTreeGymProp3D(kind, length, width, yaw, accent);
    this.root.add(worldTreeProp.group);
    this.tracked.set(g, {
      obj: g,
      mesh: worldTreeProp.group,
      mats: null,
      shadow: null,
      kind: 'world-tree-prop',
      hash: 0,
      footY: 0,
      halfW: kind === 'trunk' ? 1.2 : Math.max(0.7, width),
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      worldTreeProp,
    });
    this.hideFrom2D(g);
  }

  private adoptStrengthQuarryProp(
    g: GO & Phaser.GameObjects.Graphics,
    kind: StrengthQuarryPropKind,
    width: number,
    depth: number,
    rune: StrengthRune,
    accent: number,
  ): void {
    const strengthQuarryProp = buildStrengthQuarryProp3D(kind, width, depth, rune, accent);
    this.root.add(strengthQuarryProp.group);
    this.tracked.set(g, {
      obj: g,
      mesh: strengthQuarryProp.group,
      mats: null,
      shadow: null,
      kind: 'strength-quarry-prop',
      hash: 0,
      footY: 0,
      halfW: kind === 'chasm' ? width / 2 : 0.65,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      strengthQuarryProp,
    });
    this.hideFrom2D(g);
  }

  private adoptIceArenaProp(
    g: GO & Phaser.GameObjects.Graphics,
    kind: IceArenaPropKind,
    width: number,
    depth: number,
    accent: number,
  ): void {
    const iceArenaProp = buildIceArenaProp3D(kind, width, depth, accent);
    this.root.add(iceArenaProp.group);
    this.tracked.set(g, {
      obj: g,
      mesh: iceArenaProp.group,
      mats: null,
      shadow: null,
      kind: 'ice-arena-prop',
      hash: 0,
      footY: 0,
      halfW: kind === 'short-track' || kind === 'figure-rink' || kind === 'speed-lane' ? width / 2 : 0.75,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      iceArenaProp,
    });
    this.hideFrom2D(g);
  }

  private adoptStormCliffProp(
    g: GO & Phaser.GameObjects.Graphics,
    kind: StormCliffPropKind,
    width: number,
    depth: number,
    accent: number,
  ): void {
    const stormCliffProp = buildStormCliffProp3D(kind, width, depth, accent);
    this.root.add(stormCliffProp.group);
    this.tracked.set(g, {
      obj: g,
      mesh: stormCliffProp.group,
      mats: null,
      shadow: null,
      kind: 'storm-cliff-prop',
      hash: 0,
      footY: 0,
      halfW: kind === 'platform' ? width / 2 : 0.85,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      stormCliffProp,
    });
    this.hideFrom2D(g);
  }

  private adoptFieldItem(
    g: GO & Phaser.GameObjects.Graphics,
    color: number,
    rare: boolean,
  ): void {
    const fieldItem = buildFieldItem3D(color, rare);
    this.root.add(fieldItem.group);
    this.tracked.set(g, {
      obj: g,
      mesh: fieldItem.group,
      mats: null,
      shadow: null,
      kind: 'field-item',
      hash: 0,
      footY: 0,
      halfW: rare ? .45 : .35,
      baseColor: new THREE.Color(color),
      phase: 0,
      aspect: 1,
      fieldItem,
    });
    this.hideFrom2D(g);
  }

  private adoptMineCartProp(
    g: GO & Phaser.GameObjects.Graphics,
    kind: MineCartPropKind,
    tiles: number,
  ): void {
    const mineCartProp = buildMineCartProp3D(kind, tiles);
    this.root.add(mineCartProp.group);
    this.tracked.set(g, {
      obj: g,
      mesh: mineCartProp.group,
      mats: null,
      shadow: null,
      kind: 'mine-cart-prop',
      hash: 0,
      footY: 0,
      halfW: kind === 'track' ? 0.85 : 0.62,
      baseColor: new THREE.Color(0xffffff),
      phase: 0,
      aspect: 1,
      mineCartProp,
    });
    this.hideFrom2D(g);
  }

  private inferCharacterProfile(
    canvas: HTMLCanvasElement,
    localW: number,
    localH: number,
  ): Partial<CharacterProfile> | undefined {
    const aspect = localW / Math.max(1, localH);
    if (localW < 12 || localW > 54 || localH < 24 || localH > 72 || aspect < 0.25 || aspect > 1.25) return;
    let pixels: Uint8ClampedArray;
    try { pixels = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data; }
    catch { return; }

    const quantized = new Map<number, number>();
    let opaque = 0, skin = 0;
    const y0 = Math.floor(canvas.height * 0.34);
    const y1 = Math.floor(canvas.height * 0.78);
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        const i = (y * canvas.width + x) * 4;
        if (pixels[i + 3] < 80) continue;
        opaque++;
        const r = pixels[i], gg = pixels[i + 1], b = pixels[i + 2];
        const skinLike = r >= 178 && gg >= 105 && gg <= 225 && b >= 65 && b <= 205 && r >= gg && gg >= b * 0.82;
        if (skinLike) skin++;
        if (y >= y0 && y <= y1 && !skinLike && r + gg + b > 85 && r + gg + b < 690) {
          const q = ((r >> 4) << 16) | ((gg >> 4) << 8) | (b >> 4);
          quantized.set(q, (quantized.get(q) ?? 0) + 1);
        }
      }
    }
    if (opaque < 30 || skin / opaque < 0.045) return;

    let best = 0x343741, bestCount = -1;
    for (const [q, count] of quantized) {
      if (count > bestCount) {
        bestCount = count;
        best = ((((q >> 16) & 0xf) * 17) << 16) | ((((q >> 8) & 0xf) * 17) << 8) | ((q & 0xf) * 17);
      }
    }
    const shift = (color: number, amount: number) => {
      const c = (bits: number) => Phaser.Math.Clamp(((color >> bits) & 0xff) + amount, 0, 255);
      return (c(16) << 16) | (c(8) << 8) | c(0);
    };
    return {
      hair: 0x251c18,
      outfit: best,
      secondary: shift(best, 45),
      accent: shift(best, 82),
      trousers: shift(best, -38),
      shoes: 0x191a1e,
      outfitStyle: localH > 48 ? 'coat' : 'trainer',
      hairStyle: 'short',
    };
  }

  private refreshGraphics(t: Tracked): void {
    if (!t.relief || t.obj === this.playerObj) return;
    const g = t.obj as GO & Phaser.GameObjects.Graphics;
    const buf = (g as unknown as { commandBuffer: unknown[] }).commandBuffer;
    const hash = hashCommands(buf);
    if (hash === t.hash) return;
    t.hash = hash;
    const ras = rasterizeGraphics(g, 3);
    if (!ras) return;
    const relief = buildRelief(`gfx:${this.scene.scene.key}:${hash}`, ras.canvas, Math.max(4, ras.width * 0.14) * ras.scale);
    if (!relief) return;
    const inner = t.relief;
    if (!inner) return;
    inner.geometry = relief.geometry;
    if (t.mats) { t.mats[0].map = relief.texture; t.mats[0].needsUpdate = true; }
    if (t.kind === 'graphics') t.offsetX = ras.minX + ras.width / 2;
    t.footY = ras.minY + ras.height;
    t.aspect = ras.width / Math.max(1, ras.height);
  }

  private adoptImage(im: GO & Phaser.GameObjects.Image): void {
    const creatureKey = im.getData?.('creatureModel3DKey') as string | undefined;
    if (creatureKey) {
      const holder = new THREE.Group();
      const halfW = Math.max(0.18, (im.displayWidth ?? im.width ?? 32) / (PX * 2));
      const shadow = makeBlobShadow(Math.min(1.2, halfW * 0.85));
      shadow.visible = false;
      holder.add(shadow);
      holder.visible = false;
      this.root.add(holder);
      this.tracked.set(im, {
        obj: im, mesh: holder, mats: null, shadow, kind: 'image', hash: 0,
        footY: (im.displayOriginY ?? (im.height ?? 0) / 2),
        halfW, baseColor: new THREE.Color(0xffffff), phase: Math.random() * Math.PI * 2,
        aspect: (im.displayWidth ?? im.width ?? 1) / Math.max(1, im.displayHeight ?? im.height ?? 1),
        texSig: `${im.texture.key}:${im.frame?.name ?? 0}`,
        creatureKey,
        creatureBaseScale: Math.max(0.0001, Math.abs(im.scaleX ?? 1)),
      });
      if (manifestReady() && !hasModel(creatureKey)) this.show2D(im);
      else this.hideFrom2D(im);
      return;
    }

    const resNode = im.getData?.('hisuiResourceNode3D') as { kind?: string; active?: boolean } | undefined;
    if (resNode) {
      const holder = new THREE.Group();
      const forage = buildForageNode(resNode.kind ?? 'apricorn');
      const shadow = makeBlobShadow(0.55);
      holder.add(shadow, forage.group);
      this.root.add(holder);
      this.tracked.set(im, {
        obj: im, mesh: holder, mats: null, shadow, kind: 'image', hash: 0,
        footY: 0, halfW: 0.5, baseColor: new THREE.Color(0xffffff), phase: Math.random() * Math.PI * 2,
        aspect: 1, texSig: 'hisui-forage', hisuiForage: forage,
      });
      this.hideFrom2D(im);
      this.stage.requestMeshPreparation();
      return;
    }

    if (im.getData?.('hisuiSmokeCloud3D')) {
      const holder = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.56 + (i % 3) * 0.16, 12, 10),
          new THREE.MeshLambertMaterial({
            color: i % 2 === 0 ? 0xd2dcd8 : 0x9b92b8,
            transparent: true,
            opacity: 0.38,
            depthWrite: false,
          }),
        );
        const ang = (i / 8) * Math.PI * 2;
        const rad = i === 0 ? 0 : 0.78 + (i % 2) * 0.45;
        puff.position.set(Math.cos(ang) * rad, 0.46 + (i % 3) * 0.18, Math.sin(ang) * rad);
        puff.userData.baseAngle = ang;
        puff.userData.baseRadius = rad;
        holder.add(puff);
      }
      this.root.add(holder);
      this.tracked.set(im, {
        obj: im, mesh: holder, mats: null, shadow: null, kind: 'image', hash: 0,
        footY: 0, halfW: 2.2, baseColor: new THREE.Color(0xffffff), phase: Math.random() * Math.PI * 2,
        aspect: 1, texSig: 'hisui-smoke', hisuiSmoke: holder,
      });
      this.hideFrom2D(im);
      return;
    }

    if (im.getData?.('hisuiBallProxy3D') || im.getData?.('hisuiThrownBall3D')) {
      const holder = new THREE.Group();
      this.capture = { fx: new CaptureFx(0.145), form: new LightForm(), target: null, tall: 0, scale: new THREE.Vector3(1, 1, 1), from: new THREE.Vector3(), feet: new THREE.Vector3(), proxy: im, pressed: 0 };
      this.root.add(holder, this.capture.fx.root);
      this.tracked.set(im, {
        obj: im, mesh: holder, mats: null, shadow: null, kind: 'image', hash: 0,
        footY: 0, halfW: 0.25, baseColor: new THREE.Color(0xffffff), phase: 0,
        aspect: 1, texSig: 'hisui-ball', hisuiBall: holder,
      });
      this.hideFrom2D(im);
      this.stage.requestMeshPreparation();
      return;
    }

    const src = this.frameCanvas(im);
    const key = `img:${im.texture.key}:${im.frame?.name ?? 0}`;
    const relief = (src && buildRelief(key, src)) ?? buildFlatCard(
      `flat:${key}`,
      im.texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement,
    );
    if (!relief) return;
    const mats = reliefMaterials(relief.texture);
    const mesh = new THREE.Mesh(relief.geometry, mats);
    mesh.userData.sharedGeo = true;
    const s = 1 / PX;
    mesh.scale.setScalar(s);
    const holder = new THREE.Group();
    holder.add(mesh);
    const halfW = (relief.pxWidth / 2) / PX;
    const shadow = makeBlobShadow(Math.min(1.2, halfW * 0.85));
    holder.add(shadow);
    this.root.add(holder);
    const footY = (im.displayOriginY ?? (im.height ?? 0) / 2);
    this.tracked.set(im, {
      obj: im, mesh: holder, mats, shadow, kind: 'image', hash: 0,
      relief: mesh,
      footY, halfW, baseColor: new THREE.Color(0xffffff), phase: Math.random() * Math.PI * 2,
      aspect: relief.pxWidth / Math.max(1, relief.pxHeight),
      texSig: `${im.texture.key}:${im.frame?.name ?? 0}`,
    });
    this.hideFrom2D(im);
  }

  private refreshImage(t: Tracked, im: GO & Phaser.GameObjects.Image): void {
    if (t.hisuiForage || t.hisuiSmoke || t.hisuiBall) return;
    if (t.creatureKey) {
      t.footY = (im.displayOriginY ?? (im.height ?? 0) / 2);
      t.halfW = Math.max(0.18, (im.displayWidth ?? im.width ?? 32) / (PX * 2));
      t.aspect = (im.displayWidth ?? im.width ?? 1) / Math.max(1, im.displayHeight ?? im.height ?? 1);
      return;
    }
    const src = this.frameCanvas(im);
    const key = `img:${im.texture.key}:${im.frame?.name ?? 0}`;
    const relief = (src && buildRelief(key, src)) ?? buildFlatCard(
      `flat:${key}`,
      im.texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement,
    );
    if (!relief) return;
    const inner = t.relief;
    if (!inner) return;
    inner.geometry = relief.geometry;
    if (t.mats) { t.mats[0].map = relief.texture; t.mats[0].needsUpdate = true; }
    t.footY = (im.displayOriginY ?? (im.height ?? 0) / 2);
    t.halfW = (relief.pxWidth / 2) / PX;
    t.aspect = relief.pxWidth / Math.max(1, relief.pxHeight);
  }

  private frameCanvas(im: Phaser.GameObjects.Image): HTMLCanvasElement | null {
    try {
      const frame = im.frame;
      const srcImg = im.texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
      if (!srcImg || !frame) return null;
      const c = document.createElement('canvas');
      c.width = frame.cutWidth || srcImg.width;
      c.height = frame.cutHeight || srcImg.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(srcImg as CanvasImageSource, frame.cutX, frame.cutY, c.width, c.height, 0, 0, c.width, c.height);
      return c;
    } catch { return null; }
  }

  private capture: {
    fx: CaptureFx; form: LightForm; target: Tracked | null; tall: number; scale: THREE.Vector3;
    from: THREE.Vector3; feet: THREE.Vector3; proxy: GO; pressed: number;
  } | null = null;
  private grassPress = 0;

  /** Show a thrown Ball, and what it does to the creature it reaches. */
  private updateCapture(): void {
    const c = this.capture;
    if (!c) return;
    const st = c.proxy.scene ? c.proxy.getData?.('hisuiThrownBall3D') as (CaptureState & { target?: GO | null }) | null | undefined : null;
    const release = () => {
      if (!c.target) return;
      c.form.set(c.target.mesh, false);
      c.target.mesh.scale.copy(c.scale);
      c.target = null;
    };
    if (!st) { release(); c.fx.hide(); return; }
    const t = st.target?.scene ? this.tracked.get(st.target) ?? null : null;
    if (t !== c.target) {
      release();
      c.target = t; c.tall = 0;
      if (t) c.scale.copy(t.mesh.scale);
    }
    const ground = this.playerObj ? this.tracked.get(this.playerObj)?.mesh.position.y ?? 0 : 0;
    if (t) {
      if (!c.tall) { const box = new THREE.Box3().setFromObject(t.mesh); c.tall = THREE.MathUtils.clamp(box.max.y - t.mesh.position.y, 0.35, 3.2) || 0.8; }
      c.feet.copy(t.mesh.position);
    } else {
      const y = Number(c.proxy.getData?.('characterElevation3D'));
      c.tall = 0.2;
      c.feet.set((c.proxy.x ?? 0) / PX, Number.isFinite(y) ? y : ground, (c.proxy.y ?? 0) / PX);
    }
    const start = c.proxy.getData?.('hisuiBallFrom') as { x: number; y: number } | undefined;
    if (start) c.from.set(start.x / PX, ground + 0.95, start.y / PX);
    c.pressed = st.stage === 'flight' || st.stage === 'bounce' ? 0 : 1;
    c.fx.update(st, { from: c.from, feet: c.feet, tall: c.tall, lift: this.terrain?.grassy?.((c.feet.x - this.terrain.group.position.x) / this.terrain.group.scale.x, (c.feet.z - this.terrain.group.position.z) / this.terrain.group.scale.z) ? 0.3 : 0 }, this.stage.camera, this.time);
    if (!t) return;
    const left = CaptureFx.remains(st);
    c.form.set(t.mesh, LightForm.during(st), CaptureFx.light(st.ballKey));
    t.mesh.scale.copy(c.scale).multiplyScalar(Math.max(0.02, left));
    t.mesh.position.lerp(c.fx.mouth, (1 - left) ** 1.6);
    if (left < 0.03) t.mesh.visible = false;
  }

  private adoptText(txt: GO & Phaser.GameObjects.Text): void {
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    plane.renderOrder = 5;
    plane.userData.noShadow = true;
    const holder = new THREE.Group();
    holder.add(plane);
    this.root.add(holder);
    const t: Tracked = {
      obj: txt, mesh: holder, mats: null, shadow: null, kind: 'text', hash: 0,
      footY: 0, halfW: 0, baseColor: new THREE.Color(0xffffff), phase: 0, aspect: 1,
    };
    this.tracked.set(txt, t);
    this.letterSign(t, txt);
    this.hideFrom2D(txt);
  }

  /** A short label floating just over somebody is that person's name. */
  private homeLabel(t: Tracked): void {
    t.homed = true;
    const o = t.obj as GO & Phaser.GameObjects.Text;
    if (o.text.length > 24 || Number.isFinite(Number(o.getData?.('textElevation3D') ?? NaN))) return;
    let best: GO | null = null, near = 0.8;
    for (const [actor, a] of this.tracked) {
      if (!a.character || actor === this.playerObj) continue;
      const dx = Math.abs((actor.x ?? 0) - (o.x ?? 0)) / PX, dy = ((actor.y ?? 0) - (o.y ?? 0)) / PX;
      if (dy < -0.4 || dy > 1.8 || dx >= near) continue;
      near = dx; best = actor;
    }
    if (best) o.setData('characterLabelTarget3D', best);
  }

  /** Write a label's words onto its board, again only when they change. */
  private letterSign(t: Tracked, txt: Phaser.GameObjects.Text): void {
    const person = !!(txt.getData?.('characterLabelTarget3D') || txt.getData?.('characterLabel3D'));
    const sig = `${person}:${txt.text}`;
    if (sig === t.texSig) return;
    t.texSig = sig;
    const plane = t.mesh.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    const art = drawSign(txt.text, person);
    plane.material.map?.dispose();
    plane.visible = !!art;
    t.sign = art?.kind;
    if (!art) return;
    const tex = new THREE.CanvasTexture(art.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    plane.material.map = tex;
    plane.material.needsUpdate = true;
    plane.scale.set(art.width, art.height, 1);
  }

  private adoptRect(rc: GO & Phaser.GameObjects.Rectangle): void {
    const w = (rc.width ?? 32) * (rc.scaleX ?? 1), h = (rc.height ?? 32) * (rc.scaleY ?? 1);
    if (w >= this.worldW * 0.9 || h >= this.worldH * 0.9) return;
    const fillAlpha = rc.isFilled === false ? 0 : (rc.fillAlpha ?? 1) * (rc.alpha ?? 1);
    if (fillAlpha <= 0.05 || (rc.depth ?? 0) >= 50) return;
    const color = (rc.fillColor ?? 0x888888);
    const mat = new THREE.MeshBasicMaterial({ color });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w / PX, Math.min(w, h) / PX * 0.5, h / PX / 2), mat);
    const holder = new THREE.Group();
    holder.add(box);
    box.position.y = Math.min(w, h) / PX * 0.25;
    this.root.add(holder);
    this.tracked.set(rc, {
      obj: rc, mesh: holder, mats: [mat], shadow: null, kind: 'rect', hash: 0,
      footY: (rc.height ?? 0) / 2, halfW: w / PX / 2, baseColor: new THREE.Color(color), phase: 0, aspect: 1,
    });
    this.hideFrom2D(rc);
  }

  update(dt: number): void {
    if (this.scene.registry.get('pk3dArrival') === this.scene.scene.key) {
      this.scene.registry.remove('pk3dArrival');
      if (!this.isInterior) this.rig.arrive();
    }
    if (!this.built) { this.tryBuild(); return; }
    const livePlayer = OverworldMirror.findPlayer(this.scene);
    if (livePlayer && livePlayer !== this.playerObj) {
      if (this.hero) {
        this.hero.group.removeFromParent();
        disposeDeep(this.hero.group);
      }
      if (this.surfMount) {
        this.surfMount.group.removeFromParent();
        disposeDeep(this.surfMount.group);
      }
      this.hero = null;
      this.surfMount = null;
      this.heroLast = null;
      this.heroSpeed = 0;
      this.heroWalkPhase = 0;
      this.playerObj = livePlayer;
      if (!this.tracked.has(livePlayer)) this.adopt(livePlayer);
      this.companion?.resetAt(new THREE.Vector3((livePlayer.x ?? 0) / PX, 0, (livePlayer.y ?? 0) / PX));
    }
    if (this.pendingObjects.size) {
      const ready = [...this.pendingObjects];
      this.pendingObjects.clear();
      for (const obj of ready) {
        if (obj.scene) this.adopt(obj);
      }
    }
    this.time += dt;
    this.speaker = this.findSpeaker();
    const travel = this.travel;
    if (travel && Math.abs(this.stage.getTimeOfDayState().hour - travel.hour) > .001) {
      this.stage.setTimeOfDayHour(travel.hour);
    }
    if (!this.isInterior) this.stage.updateTimeOfDay(dt);
    if (this.needsTerrainRebuild) {
      this.needsTerrainRebuild = false;
      this.redrawGround();
      this.rebuildTerrain();
    }
    this.updateInteriorModel(dt);
    this.mapRedrawCooldown -= dt;
    if (this.mapRedrawCooldown <= 0) {
      this.mapRedrawCooldown = 0.5;
      let dirty = false;
      for (const g of this.mapGraphics) {
        const buf = (g as unknown as { commandBuffer?: unknown[] }).commandBuffer;
        if (!buf) continue;
        const h = hashCommands(buf);
        if (this.mapHashes.get(g) !== h) { dirty = true; break; }
      }
      if (!dirty) {
        for (const gi of this.mapImages) {
          const im = gi as unknown as Phaser.GameObjects.Image;
          const texSrc = im.texture?.getSourceImage?.() as { width?: number; height?: number } | undefined;
          const sig = ((im.texture?.key ?? '').length * 31 + (texSrc?.width ?? 0) * 17 + (texSrc?.height ?? 0)) | 0;
          const prev = this.mapImgSigs.get(gi);
          if (prev === undefined) {
            this.mapImgSigs.set(gi, sig);
          } else if (prev !== sig) {
            this.mapImgSigs.set(gi, sig);
            dirty = true;
            break;
          }
        }
      }
      if (dirty) {
        this.needsTerrainRebuild = true;
      }
    }

    const cam = this.scene.cameras.main as Phaser.Cameras.Scene2D.Camera & { _follow?: GO };
    const followT = cam._follow ?? this.playerObj;
    const hasInteriorModel = this.hasInteriorModel3D();
    const refPlayerX = followT?.x !== undefined ? followT.x / PX : null;
    const refPlayerZ = followT?.y !== undefined ? followT.y / PX : null;
    let playerPos: THREE.Vector3 | null = null;

    const dead: GO[] = [];
    for (const t of this.tracked.values()) {
      const o = t.obj;
      if (!o.scene) { dead.push(o); continue; }
      if (t.badgeScanner && t.fixedWorld) {
        t.mesh.position.set(t.fixedWorld.x, 0, t.fixedWorld.z);
        t.mesh.visible = (o.visible !== false) && ((o.alpha ?? 1) > 0.02);
        t.badgeScanner.setClosed(Number(o.getData?.('badgeScannerClosed3D') ?? 1));
        t.badgeScanner.setBadgeCount(Number(o.getData?.('badgeScannerBadges3D') ?? 0), Number(o.getData?.('badgeScannerTotal3D') ?? 8));
        if (t.mesh.visible) t.badgeScanner.update(this.time);
        continue;
      }
      const x = ((o.x ?? 0) + (t.offsetX ?? 0) * (o.scaleX ?? 1)) / PX;
      const isHumanActor = o === followT || t.kind === 'character';
      const roomActor = this.isInterior && Math.abs(this.actorScale - EXTERIOR_ACTOR_SCALE) > 1e-3 && isHumanActor;
      const z = roomActor ? (o.y ?? 0) / PX + Number(o.getData?.('roomOffsetZ3D') ?? 0)
        : ((o.y ?? 0) + t.footY * ((o.scaleY ?? 1))) / PX;
      if (isHumanActor) t.mesh.scale.setScalar(this.actorScale);
      const authoredElevation = Number(o.getData?.('characterElevation3D') ?? 0);
      const surfaceY = (!travel && !(roomActor && hasInteriorModel) && !t.hisuiSmoke)
        ? this.sampleSurfaceY(x, z)
        : 0;
      const baseY = roomActor && hasInteriorModel ? .06 : surfaceY;
      t.mesh.position.set(x, baseY + (Number.isFinite(authoredElevation) ? authoredElevation : 0), z);
      if (travel && (o === followT || t.kind === 'character')) {
        const slopeX = (ground(x + .36, z) - ground(x - .36, z)) / .72;
        const slopeZ = (ground(x, z + .36) - ground(x, z - .36)) / .72;
        const bike = o.getData?.('characterVehicle3D') === 'bike';
        if (bike) t.mesh.quaternion.setFromUnitVectors(this.tmpA.set(0, 1, 0), this.roadNormal.set(-slopeX, 1, -slopeZ).normalize());
        else t.mesh.quaternion.identity();
        if (t.shadow) {
          t.shadow.scale.setScalar(bike ? .56 : .38);
          t.shadow.rotation.set(-Math.PI/2 - (bike ? 0 : Math.atan(slopeZ)), bike ? 0 : Math.atan(slopeX), 0);
        }
      }
      t.mesh.visible = (o.visible !== false) && ((o.alpha ?? 1) > 0.02);

      if (t.gymCounterweight) {
        const progress = Number(o.getData?.('gymCounterweightAligned3D') ?? 0);
        t.gymCounterweight.setAligned(Number.isFinite(progress) ? progress : 0);
        if (t.mesh.visible) t.gymCounterweight.update(this.time);
        continue;
      }
      if (t.lanternStageProp) {
        const active = Number(o.getData?.('lanternStageActive3D') ?? 0);
        const rotation = Number(o.getData?.('lanternStageRotation3D') ?? 0);
        const aligned = Number(o.getData?.('lanternStageAligned3D') ?? 0);
        const cue = Number(o.getData?.('lanternStageCue3D') ?? 0);
        t.lanternStageProp.setState(active, rotation, aligned, cue);
        if (t.mesh.visible) t.lanternStageProp.update(this.time);
        continue;
      }
      if (t.waveGymProp) {
        const active = Number(o.getData?.('waveGymActive3D') ?? 0);
        const cleared = Number(o.getData?.('waveGymCleared3D') ?? 0);
        const intensity = Number(o.getData?.('waveGymIntensity3D') ?? 1);
        const lean = Number(o.getData?.('waveGymLean3D') ?? 0);
        const cue = Number(o.getData?.('waveGymCue3D') ?? 0);
        t.waveGymProp.setState(active, cleared, intensity, lean, cue);
        if (t.mesh.visible) t.waveGymProp.update(this.time);
        continue;
      }
      if (t.worldTreeProp) {
        const visited = Number(o.getData?.('worldTreeVisited3D') ?? 0);
        const selected = Number(o.getData?.('worldTreeSelected3D') ?? 0);
        const elevation = Number(o.getData?.('worldTreeElevation3D') ?? 0);
        const trainerActive = Number(o.getData?.('worldTreeTrainer3D') ?? 0);
        const cue = Number(o.getData?.('worldTreeCue3D') ?? 0);
        t.worldTreeProp.setState(visited, selected, elevation, trainerActive, cue);
        if (t.mesh.visible) t.worldTreeProp.update(this.time);
        continue;
      }
      if (t.strengthQuarryProp) {
        const moving = Number(o.getData?.('strengthMoving3D') ?? 0);
        const filled = Number(o.getData?.('strengthFilled3D') ?? 0);
        const solved = Number(o.getData?.('strengthSolved3D') ?? 0);
        const cue = Number(o.getData?.('strengthCue3D') ?? 0);
        t.strengthQuarryProp.setState(moving, filled, solved, cue);
        if (t.mesh.visible) t.strengthQuarryProp.update(this.time);
        continue;
      }
      if (t.iceArenaProp) {
        const active = Number(o.getData?.('iceSportActive3D') ?? 0);
        const cleared = Number(o.getData?.('iceSportCleared3D') ?? 0);
        const cue = Number(o.getData?.('iceSportCue3D') ?? 0);
        t.iceArenaProp.setState(active, cleared, cue);
        if (t.mesh.visible) t.iceArenaProp.update(this.time);
        continue;
      }
      if (t.stormCliffProp) {
        const direction = Number(o.getData?.('stormDirection3D') ?? 0);
        const height = Number(o.getData?.('stormHeight3D') ?? 0);
        const charged = Number(o.getData?.('stormCharged3D') ?? 0);
        const active = Number(o.getData?.('stormActive3D') ?? 0);
        const cue = Number(o.getData?.('stormCue3D') ?? 0);
        t.stormCliffProp.setState(direction, height, charged, active, cue);
        const baseElevation = Number(o.getData?.('stormBaseElevation3D') ?? 0);
        if (Number.isFinite(baseElevation)) t.mesh.position.y += baseElevation;
        if (t.mesh.visible) t.stormCliffProp.update(this.time);
        continue;
      }
      if (t.mineCartProp) {
        const speed = Number(o.getData?.('mineCartSpeed3D') ?? 0);
        const wheelPhase = Number(o.getData?.('mineCartWheelPhase3D') ?? 0);
        const braking = Number(o.getData?.('mineCartBraking3D') ?? 0);
        const sparks = Number(o.getData?.('mineCartSparks3D') ?? 0);
        const dir = Number(o.getData?.('mineCartDir3D') ?? -1);
        const occupied = Number(o.getData?.('mineCartOccupied3D') ?? 0);
        t.mineCartProp.setState(speed, wheelPhase, braking, sparks, dir, occupied);
        if (t.mesh.visible) t.mineCartProp.update(this.time);
        continue;
      }
      if (t.fieldItem) {
        const state = o.getData?.('fieldItem3D') as { rare?: number; takenAt?: number } | undefined, hero = this.playerObj;
        const near = hero ? THREE.MathUtils.clamp(1.7 - Math.hypot((hero.x ?? 0) - (o as unknown as { x: number }).x, (hero.y ?? 0) - (o as unknown as { y: number }).y) / PX / 1.6, 0, 1) : 0;
        if (t.mesh.visible) t.fieldItem.update(this.time, near, state?.takenAt === undefined ? -1 : (this.scene.time.now - state.takenAt) / 1000);
        continue;
      }
      if (t.hisuiForage) {
        const state = o.getData?.('hisuiResourceNode3D') as { active?: boolean } | undefined;
        const active = state?.active !== false;
        t.mesh.visible = o.visible !== false;
        if (t.mesh.visible) t.hisuiForage.update(this.time, active);
        continue;
      }
      if (t.hisuiSmoke) {
        t.mesh.visible = o.visible !== false;
        t.hisuiSmoke.rotation.y = this.time * 0.45;
        for (let i = 0; i < t.hisuiSmoke.children.length; i++) {
          const puff = t.hisuiSmoke.children[i] as THREE.Mesh;
          const s = 0.92 + 0.16 * Math.sin(this.time * 2.2 + i * 0.9);
          puff.scale.setScalar(s);
        }
        continue;
      }
      if (t.hisuiBall) {
        continue;
      }

      const facePlayer = (o as unknown as { getData?: (key: string) => unknown }).getData?.('facePlayer3D');
      if (facePlayer && this.playerObj) {
        const targetX = (this.playerObj.x ?? 0) / PX;
        const targetZ = (this.playerObj.y ?? 0) / PX;
        const dx = targetX - x, dz = targetZ - z;
        const yawOffset = t.creature ? modelBaseYawRad(t.creatureKey ?? '') : 0;
        if (Math.hypot(dx, dz) > 0.05) t.mesh.rotation.y = Math.atan2(dx, dz) - yawOffset;
      }

      const inner = t.relief;

      if (travel && t.creatureKey && !t.mesh.visible) {
        if (t.creature) this.releaseTrackedCreature(t);
        continue;
      }
      if (t.kind === 'image' && t.creatureKey && !t.creature && hasModel(t.creatureKey)) {
        const loaded = getModel(t.creatureKey);
        if (loaded) {
          t.creature = loaded.group;
          t.mesh.add(t.creature);
          pinModel(t.creatureKey);
          t.pinnedCreatureKey = t.creatureKey;
          this.stage.requestMeshPreparation();
          if (o.getData?.('creatureAnimation3D') === 'nabihalmang-appearance') {
            t.creatureAnimation = generateNabihalmangAppearance(t.creature);
          } else {
            try {
              t.creatureRig = CreatureJointRig.attach(t.creature);
            } catch {
              t.creatureRig = null;
            }
          }
          this.hideFrom2D(o);
        }
      }
      if (t.creature) {
        t.mesh.visible = (o.visible !== false) && ((o.alpha ?? 1) > 0.02);
        if (t.shadow) t.shadow.visible = t.mesh.visible;
        const lookAt = o.getData?.('characterLookAt3D') as { x?: number; y?: number } | undefined;
        if (!facePlayer && typeof lookAt?.x === 'number' && typeof lookAt.y === 'number'
          && Number.isFinite(lookAt.x) && Number.isFinite(lookAt.y)) {
          const ldx = (lookAt.x / PX) - x, ldz = (lookAt.y / PX) - z;
          if (Math.hypot(ldx, ldz) > 0.03) {
            const targetYaw = Math.atan2(ldx, ldz) - modelBaseYawRad(t.creatureKey ?? '');
            const arc = targetYaw - t.mesh.rotation.y;
            t.mesh.rotation.y += Math.atan2(Math.sin(arc), Math.cos(arc)) * (1 - Math.exp(-10 * dt));
          }
        }
        const cLast = t.creatureLastPos;
        const cdx = cLast ? x - cLast.x : 0;
        const cdz = cLast ? z - cLast.z : 0;
        if (cLast) { cLast.x = x; cLast.z = z; }
        else t.creatureLastPos = { x, z };
        const rawCreatureSpeed = Math.min(12, Math.hypot(cdx, cdz) / Math.max(dt, 0.001));
        const targetGait = rawCreatureSpeed > 0.14 ? Math.min(1, rawCreatureSpeed / 2.2) : 0;
        const gait = THREE.MathUtils.damp(t.creatureGait ?? 0, targetGait, 9, dt);
        t.creatureGait = gait;
        const alert01 = Number(o.getData?.('creatureAlert3D') ?? 0) > 0 ? 1 : 0;
        const walkPhase = (t.creatureWalkPhase ?? t.phase) + dt * (2.2 + 6.5 * gait + alert01 * 1.4);
        t.creatureWalkPhase = walkPhase;

        const authoredHeight = Number(o.getData?.('creatureHeight3D'));
        const height = Number.isFinite(authoredHeight) && authoredHeight > 0 ? authoredHeight : 1.8;
        const scaleRatio = Math.abs(o.scaleX ?? 1) / Math.max(0.0001, t.creatureBaseScale ?? 1);
        const breathe = 1 + Math.sin(this.time * 2.1 + t.phase) * 0.014;
        t.creature.scale.setScalar(height * scaleRatio * breathe);
        t.creature.position.y = gait * Math.abs(Math.sin(walkPhase)) * Math.min(0.045, 0.03 * height);
        if (o.getData?.('creatureAlpha3D') === true) {
          if (!t.creatureAlphaAura) {
            const aura = new THREE.Group();
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(0.42, 0.76, 28),
              new THREE.MeshBasicMaterial({ color: 0xe82e1e, transparent: true, opacity: 0.42, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.035;
            ring.name = 'ow-alpha-ring';
            aura.add(ring);
            for (const ex of [-0.11, 0.11]) {
              const eye = new THREE.Mesh(
                new THREE.SphereGeometry(0.042, 8, 6),
                new THREE.MeshBasicMaterial({ color: 0xff2818, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }),
              );
              eye.position.set(ex, height * 0.68, 0.28);
              aura.add(eye);
            }
            t.mesh.add(aura);
            t.creatureAlphaAura = aura;
          }
          const alertBoost = alert01 > 0 ? 1.45 : 1.0;
          t.creatureAlphaAura.visible = t.mesh.visible;
          const ring = t.creatureAlphaAura.getObjectByName('ow-alpha-ring') as THREE.Mesh | undefined;
          if (ring) {
            const pulse = 0.94 + 0.12 * Math.sin(this.time * 4.8 * alertBoost);
            ring.scale.setScalar(pulse);
            (ring.material as THREE.MeshBasicMaterial).opacity = Math.min(0.68, 0.34 * alertBoost + 0.12 * Math.sin(this.time * 5.2));
          }
        }
        if (t.mesh.visible) {
          if (t.creatureAnimation) {
            t.creatureAnimation.update(dt);
          } else if (t.creatureRig) {
            const refX = followT?.x !== undefined ? (followT.x / PX) : x;
            const refZ = followT?.y !== undefined ? (followT.y / PX) : z;
            if (Math.hypot(x - refX, z - refZ) < 18) {
              t.creatureRig.applyLocomotion(this.time, walkPhase, gait, alert01, false);
              t.creatureRig.settle(dt);
            }
          }
        }
      } else if (t.creatureKey) {
        t.mesh.visible = false;
        if (t.shadow) t.shadow.visible = false;
        if (manifestReady() && !hasModel(t.creatureKey)) this.show2D(o);
        else this.hideFrom2D(o);
      }
      if (inner) {
        const sx = Math.abs(o.scaleX ?? 1), sy = Math.abs(o.scaleY ?? 1);
        if (t.kind === 'image') inner.scale.set(sx / PX, sy / PX, ((sx + sy) / 2) / PX);
        if (t.kind === 'graphics') { const s = 1 / (PX * 3); inner.scale.set(sx * s, sy * s, s); }
        if (o.flipX) inner.scale.x = -Math.abs(inner.scale.x);
        if (t.kind === 'graphics' || t.kind === 'image') {
          const breathe = 1 + Math.sin(this.time * 2.2 + t.phase) * 0.012;
          inner.scale.y *= breathe;
        }
        inner.rotation.z = -((o.angle ?? 0) * Math.PI / 180);
      }
      if (t.mats) {
        const tint = (o as { tintTopLeft?: number; isTinted?: boolean });
        for (const m of t.mats) {
          m.opacity = o.alpha ?? 1;
          m.transparent = true;
          if (tint.isTinted && tint.tintTopLeft !== undefined) m.color.set(tint.tintTopLeft);
          else m.color.set(t.kind === 'rect' ? t.baseColor.getHex() : 0xffffff);
        }
      }
      if (t.kind === 'character' && t.character) {
        const last = t.characterLast;
        const dx = last ? x - last.x : 0, dz = last ? z - last.z : 0;
        if (last) { last.x = x; last.z = z; }
        else t.characterLast = { x, z };
        const rawSpeed = Math.min(18, Math.hypot(dx, dz) / Math.max(dt, 0.001));
        const speed = THREE.MathUtils.damp(t.characterSpeed ?? 0, rawSpeed, 14, dt);
        t.characterSpeed = speed;
        const moving = speed > 0.28;
        const speaking = t === this.speaker;
        const nearPlayer = refPlayerX === null || refPlayerZ === null || Math.hypot(x - refPlayerX, z - refPlayerZ) <= 16;
        if (moving || speaking || nearPlayer) {
          t.characterPhase = (t.characterPhase ?? 0) + (moving ? strideRate(speed) : 1.9) * dt;
          t.character.setRiding?.(o.getData?.('characterVehicle3D') === 'bike');
          t.character.face3D?.perform(speaking ? spokenLine.mood : 'neutral', speaking && spokenLine.typing);
          t.character.setWalk(t.characterPhase, moving, dt, speed);
          const lookAt = o.getData?.('characterLookAt3D') as { x?: number; y?: number } | undefined;
          if (!moving && typeof lookAt?.x === 'number' && typeof lookAt.y === 'number'
            && Number.isFinite(lookAt.x) && Number.isFinite(lookAt.y)) {
            t.character.face((lookAt.x / PX) - x, (lookAt.y / PX) - z, dt);
          } else if (speaking && !moving && this.playerObj) {
            t.character.face((this.playerObj.x ?? 0) / PX - x, (this.playerObj.y ?? 0) / PX - z, dt);
          } else {
            t.character.face(dx, dz, dt);
          }
          t.character.group.scale.x = Math.abs(t.character.group.scale.x) * (o.flipX ? -1 : 1);
        }
        if (t.characterModelKey && !t.characterGlb && hasModel(t.characterModelKey) && !isCompanionOnlyModel(t.characterModelKey)) {
          const loaded = getModel(t.characterModelKey);
          if (loaded) {
            t.characterGlb = loaded.group;
            t.characterGlb.scale.setScalar(1.12);
            t.mesh.add(t.characterGlb);
            t.character.group.visible = false;
            pinModel(t.characterModelKey);
            t.pinnedCharacterKey = t.characterModelKey;
            const rig: NonNullable<Tracked['characterRig']> = {};
            t.characterGlb.traverse(node => {
              if (!(node as THREE.Bone).isBone) return;
              if (/LeftUpLeg/i.test(node.name)) rig.legL = node;
              else if (/RightUpLeg/i.test(node.name)) rig.legR = node;
              else if (/LeftArm$/i.test(node.name)) rig.armL = node;
              else if (/RightArm$/i.test(node.name)) rig.armR = node;
              else if (/Spine0?1?$/i.test(node.name) && !rig.spine) rig.spine = node;
            });
            t.characterRig = rig;
            this.stage.requestMeshPreparation();
          }
        }
        if (t.characterGlb && t.characterModelKey && (moving || nearPlayer)) {
          const ph = t.characterPhase ?? 0;
          const swing = moving ? Math.sin(ph) * 0.42 : 0;
          t.characterGlb.rotation.y = t.character.group.rotation.y + modelBaseYawRad(t.characterModelKey);
          t.characterGlb.position.y = moving ? Math.abs(Math.sin(ph)) * 0.036 : Math.sin(ph) * 0.01;
          if (t.characterRig?.legL) t.characterRig.legL.rotation.x = swing;
          if (t.characterRig?.legR) t.characterRig.legR.rotation.x = -swing;
          if (t.characterRig?.armL) t.characterRig.armL.rotation.x = -swing * 0.65;
          if (t.characterRig?.armR) t.characterRig.armR.rotation.x = swing * 0.65;
          if (t.characterRig?.spine) t.characterRig.spine.rotation.z = moving ? Math.sin(ph) * 0.04 : Math.sin(ph * 0.7) * 0.018;
        }
      }
      if (t.kind === 'graphics' && t.relief && o !== this.playerObj) this.refreshGraphics(t);
      if (t.kind === 'image') {
        const im = o as GO & Phaser.GameObjects.Image;
        const sig = `${im.texture.key}:${im.frame?.name ?? 0}`;
        if (sig !== t.texSig) { t.texSig = sig; this.refreshImage(t, im); }
      }
      if (t.kind === 'text') {
        this.letterSign(t, o as GO & Phaser.GameObjects.Text);
        if (t.sign === 'place' && !t.homed && this.time > 0.6) this.homeLabel(t);
        const labelTarget = o.getData?.('characterLabelTarget3D') as GO | undefined;
        if (labelTarget?.scene) {
          const actor = this.tracked.get(labelTarget);
          const elevation = Number(labelTarget.getData?.('characterElevation3D') ?? 0);
          const actorY = actor ? actor.mesh.position.y : (Number.isFinite(elevation) ? elevation : 0);
          t.mesh.position.set(
            (labelTarget.x ?? 0) / PX,
            2.25 * (this.actorScale / EXTERIOR_ACTOR_SCALE) + actorY,
            actor?.mesh.position.z ?? (labelTarget.y ?? 0) / PX,
          );
        } else {
          const customY = Number(o.getData?.('textElevation3D'));
          const exitSign = !this.isInterior && t.sign === 'way';
          t.mesh.position.set((o.x ?? 0) / PX, Number.isFinite(customY) ? customY : exitSign ? 2.8 : 1.6, (o.y ?? 0) / PX);
        }
        t.mesh.quaternion.copy(this.stage.camera.quaternion);
        // Boards far down the road stay readable, near ones keep out of the way,
        // and nothing hangs between the camera and the player
        const eye = this.stage.camera.position, far = t.mesh.position.distanceTo(eye), room = this.isInterior ? 0.8 : 1;
        const me = this.playerObj ? this.tracked.get(this.playerObj)?.mesh.position : undefined;
        t.mesh.scale.setScalar(room * (t.sign === 'person' ? THREE.MathUtils.clamp(far / 8, 0.85, 1.5) : THREE.MathUtils.clamp(far / 9, 0.45, 2)));
        const clear = !me || t.sign === 'person' ? 1 : THREE.MathUtils.smoothstep(far / Math.max(1, me.distanceTo(eye)), 0.72, 0.98);
        const board = t.mesh.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
        board.material.opacity = clear * ((o as { alpha?: number }).alpha ?? 1);
        board.visible = !!board.material.map && board.material.opacity > 0.01;
      }
      if (o === followT) {
        playerPos = this.playerPosition.copy(t.mesh.position);
        this.updateHero(t, dt);
      }
    }
    this.updateCapture();
    for (const d of dead) {
      const t = this.tracked.get(d);
      if (t) {
        this.releaseTrackedCreature(t);
        this.root.remove(t.mesh);
        this.tracked.delete(d);
      }
    }

    if (!playerPos && followT && followT.x !== undefined) {
      playerPos = this.playerPosition.set((followT.x ?? 0) / PX, 0, ((followT.y ?? 0) + 14) / PX);
    }

    if (playerPos && this.companion) {
      const playerVisible = followT?.visible !== false && (followT?.alpha ?? 1) > 0.02
        && !(this.scene as unknown as { hideLeadCompanion3D?: boolean }).hideLeadCompanion3D;
      const surfing = followT?.getData?.('characterSurfing3D') === true
        || followT?.getData?.('characterSurfboard3D') === true;
      this.companion.update(dt, playerPos, playerVisible, surfing);
    }

    if (this.terrain) {
      const localPlayer = playerPos ? this.localPlayerPosition.copy(playerPos).sub(this.terrain.group.position) : null;
      if(localPlayer && this.terrain.group.scale.x!==1) {
        localPlayer.x/=this.terrain.group.scale.x;
        localPlayer.z/=this.terrain.group.scale.z;
      }
      // The blow that opens a Ball lays the grass flat around where it falls
      const c = this.capture, held = c?.fx.root.visible ? c.pressed : 0;
      this.grassPress += (held - this.grassPress) * (1 - Math.exp(-dt * (held ? 9 : 2.2)));
      this.terrain.press = c && this.grassPress > 0.01
        ? { x: (c.feet.x - this.terrain.group.position.x) / this.terrain.group.scale.x, z: (c.feet.z - this.terrain.group.position.z) / this.terrain.group.scale.z, k: this.grassPress }
        : null;
      this.terrain.update(this.time, localPlayer);
    }

    const fx = (cam as unknown as { shakeEffect?: { isRunning?: boolean } }).shakeEffect;
    if (fx?.isRunning) this.rig.addShake(0.25);

    if (travel && playerPos) {
      const partner = travel.framePartner;
      const target = this.tmpA.copy(playerPos);
      if (partner) {
        target.x = (target.x + partner.x / PX) / 2;
        target.z = (target.z + partner.y / PX) / 2;
        target.y -= .17;
      }
      this.rig.updateTravel(dt, target, travel.yaw, travel.pitch, travel.zoom);
    }
    else {
      const aim = this.playerObj?.getData?.('characterAim3D') as { x: number; y: number } | null | undefined;
      // Once a throw has struck, stay over the shoulder until the Ball has answered
      const c = this.capture, waiting = c?.fx.root.visible && c.pressed && c.target;
      this.rig.setAim(aim ? { x: aim.x / PX, z: aim.y / PX } : waiting ? { x: c.feet.x, z: c.feet.z } : null);
      this.rig.update(dt, playerPos, !!this.scene.registry.get('overheadView'));
    }
    if (playerPos) {
      this.fadeOccluders(playerPos, dt);
      if (!this.isInterior) {
        this.invCamQuat.copy(this.stage.camera.quaternion).invert();
        for (const t of this.tracked.values()) {
          if (t.kind !== 'text' || !t.mesh.visible || t.obj.getData?.('characterLabelTarget3D')) continue;
          const p = this.tmpA.copy(t.mesh.position).sub(playerPos);
          if (Math.abs(p.x) > 1.6 || Math.abs(p.z) > 4) continue;
          p.y -= 1;
          p.applyQuaternion(this.invCamQuat);
          if (Math.abs(p.y) < .54 && Math.abs(p.x) < 1.28) {
            const raise = .62 - p.y;
            t.mesh.position.add(this.tmpA.set(0, raise, 0).applyQuaternion(this.stage.camera.quaternion));
          }
        }
      }
    }
    this.hatchEffect?.update(dt);
  }

  private tmpA = new THREE.Vector3();
  private readonly roadNormal = new THREE.Vector3();
  private readonly invCamQuat = new THREE.Quaternion();
  private sight = new THREE.Ray();
  private blockerBounds = new WeakMap<THREE.Object3D, { box: THREE.Box3; count: number }>();
  private fadeOccluders(playerPos: THREE.Vector3, dt: number): void {
    const t = this.terrain;
    if (!t || !t.blockers.length) return;
    const cam = this.stage.camera.position;
    const cx = cam.x, cz = cam.z;
    const px = playerPos.x, pz = playerPos.z;
    const dx = px - cx, dz = pz - cz;
    const segLen2 = dx * dx + dz * dz || 1;

    for (const b of t.blockers) {
      b.node.getWorldPosition(this.tmpA);
      const bx = this.tmpA.x, bz = this.tmpA.z;
      const k = Math.max(0, Math.min(1, ((bx - cx) * dx + (bz - cz) * dz) / segLen2));
      const qx = cx + dx * k, qz = cz + dz * k;
      const dist = Math.hypot(bx - qx, bz - qz);
      let blocking = k > 0.04 && k < 0.985 && dist < b.r;
      if (blocking && b.r > 1.5) {
        const count = b.node.children.length;
        let bounds = this.blockerBounds.get(b.node);
        if (!bounds || bounds.count !== count) {
          const box = new THREE.Box3();
          for (const child of b.node.children) if (child.visible) box.expandByObject(child);
          box.expandByScalar(0.28);
          bounds = { box, count };
          this.blockerBounds.set(b.node, bounds);
        }
        this.sight.origin.copy(cam);
        this.sight.direction.subVectors(playerPos, cam).normalize();
        blocking = bounds.box.isEmpty() || this.sight.intersectsBox(bounds.box);
      }
      const target = blocking ? 1 : 0;
      if (Math.abs(b.fade - target) < 0.01 && target === 0 && b.fade === 0) continue;
      b.fade += (target - b.fade) * Math.min(1, dt * 8);
      if (b.fade < 0.01 && target === 0) { b.fade = 0; this.applyFade(b.node, 0); continue; }
      this.applyFade(b.node, b.fade);
    }
  }

  private applyFade(node: THREE.Object3D, fade: number): void {
    node.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const ud = mesh.userData as {
        fadeMats?: Array<{ material: THREE.Material; opacity: number; transparent: boolean; depthWrite: boolean }>;
        sharedMat?: boolean;
        sharedTextures?: boolean;
      };
      if (!ud.fadeMats) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const clones = mats.map(m => m.clone());
        mesh.material = Array.isArray(mesh.material) ? clones : clones[0];
        ud.sharedTextures = ud.sharedMat === true;
        ud.sharedMat = false;
        ud.fadeMats = clones.map(material => ({
          material, opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite,
        }));
      }
      for (const { material, opacity, transparent, depthWrite } of ud.fadeMats) {
        const nextTransparent = transparent || fade > 0.01;
        if (material.transparent !== nextTransparent) {
          material.transparent = nextTransparent;
          material.needsUpdate = true;
        }
        material.opacity = opacity * (1 - fade * 0.94);
        material.depthWrite = depthWrite && fade < 0.5;
      }
    });
  }

  /** The person behind the open "Name: ..." line: the closest one to the player. */
  private findSpeaker(): Tracked | null {
    if (!spokenLine.open || !spokenLine.speaker || !this.playerObj) return null;
    const px = (this.playerObj.x ?? 0) / PX, pz = (this.playerObj.y ?? 0) / PX;
    let best: Tracked | null = null, bestDist = 4.5;
    for (const t of this.tracked.values()) {
      if (t.kind !== 'character' || !t.character || t.obj === this.playerObj || !t.mesh.visible) continue;
      const d = Math.hypot((t.obj.x ?? 0) / PX - px, (t.obj.y ?? 0) / PX - pz);
      if (d < bestDist) { best = t; bestDist = d; }
    }
    return best;
  }

  private updateHero(t: Tracked, dt: number): void {
    const riding = t.obj.getData?.('characterVehicle3D') === 'bike';
    const surfing = t.obj.getData?.('characterSurfing3D') === true;
    const surfboarding = t.obj.getData?.('characterSurfboard3D') === true;
    const waterRiding = surfing || surfboarding;
    if (!this.hero) {
      const design = this.scene.registry.get('playerGender') === 'girl' ? 'girl' : 'boy';
      this.hero = buildPlayerModel(design);
      t.mesh.add(this.hero.group);
    }
    if (surfing && !this.surfMount) {
      this.surfMount = buildSurfMountModel();
      t.mesh.add(this.surfMount.group);
    } else if (!surfing && this.surfMount) {
      this.surfMount.group.removeFromParent();
      disposeDeep(this.surfMount.group);
      this.surfMount = null;
    }
    const inner = t.relief;
    this.hero.group.visible = true;
    this.hero.setRiding?.(riding && !waterRiding);
    this.hero.setSurfing?.(waterRiding);
    if (inner) inner.visible = false;

    const p = t.mesh.position;
    const last = this.heroLast;
    const dx = last ? p.x - last.x : 0, dz = last ? p.z - last.z : 0;
    if (last) { last.x = p.x; last.z = p.z; }
    else this.heroLast = { x: p.x, z: p.z };

    // Smooth raw frame-delta velocity so stride cadence & walk→sprint transition never jitter!
    const rawSpeed = Math.min(20, Math.hypot(dx, dz) / Math.max(dt, 0.001));
    this.heroSpeed = THREE.MathUtils.damp(this.heroSpeed, rawSpeed, 15, dt);
    const speed = this.heroSpeed;
    const moving = speed > 0.32;
    this.heroWalkPhase += (moving ? strideRate(speed) : 0) * dt;

    const aiming = !!t.obj.getData?.('characterAim3D');
    // Stooping for something on the ground
    const pickAge = this.scene.time.now - Number(t.obj.getData?.('characterPick3D') ?? -99999);
    const crouching = t.obj.getData?.('characterCrouch3D') === true || (pickAge >= 0 && pickAge < 330);
    const dodgeRoll = Number(t.obj.getData?.('characterDodgeRoll3D') ?? 0);
    const throwAt = Number(t.obj.getData?.('characterThrow3D') ?? -99999);
    const throwAge = (this.scene.time.now - throwAt) / 1000;
    this.hero.setHisuiAction?.(
      crouching,
      Number.isFinite(dodgeRoll) ? dodgeRoll : 0,
      throwAge >= 0 && throwAge < 0.38 ? throwAge : aiming ? 0.012 : -1,
    );
    // The hero listens: mirrors strong emotions softly, otherwise stays open and friendly.
    const heard = this.speaker ? spokenLine.mood : 'neutral';
    this.hero.face3D?.perform(heard === 'angry' ? 'determined' : heard === 'surprised' ? 'worried' : heard, false);
    this.hero.setWalk(this.heroWalkPhase, moving, dt, speed);
    this.kickDust(p, dx, dz, dt, speed > 5 && !riding && !waterRiding && !this.isInterior);
    if (this.surfMount) {
      this.surfMount.group.visible = surfing;
      this.surfMount.update(this.time, moving, dt);
    }
    const lookAt = (t.obj.getData?.('characterAim3D') ?? t.obj.getData?.('characterLookAt3D')) as { x?: number; y?: number } | undefined;
    if ((!moving || aiming) && typeof lookAt?.x === 'number' && typeof lookAt.y === 'number'
      && Number.isFinite(lookAt.x) && Number.isFinite(lookAt.y)) {
      this.hero.face((lookAt.x / PX) - p.x, (lookAt.y / PX) - p.z, dt);
    } else {
      this.hero.face(dx, dz, dt);
    }
  }

  /** A small puff under each running foot strike. */
  private kickDust(p: THREE.Vector3, dx: number, dz: number, dt: number, on: boolean): void {
    const step = Math.floor(this.heroWalkPhase / Math.PI + RUN_CONTACT);
    if (on && step !== this.heroStep && p.y > -0.1) {
      if (!this.stepDust) {
        this.stepDust = new BattleParticles(48);
        this.root.add(this.stepDust.mesh);
      }
      const d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, side = step % 2 ? 0.07 : -0.07;
      const snow = /Snow|Baekdu|Summit/.test(this.scene.scene.key);
      this.stepDust.emit({
        n: 4, sprite: Sprite.Puff, at: this.dustAt.set(p.x + fz * side, p.y + 0.07, p.z - fx * side), spread: 0.06,
        vel: this.dustVel.set(-fx * 0.5, 0, -fz * 0.5), burst: 0.3, lift: 0.4, life: 0.5, size: 0.15, grow: 2.3,
        colors: snow ? [0xffffff, 0xe4eefa] : [0xcdbf9f, 0xb8ab8c], light: 0, power: 1, alpha: snow ? 0.55 : 0.34, drag: 3.2,
      });
    }
    this.heroStep = step;
    this.stepDust?.update(dt);
  }

  startHatchEffect(profile: HatchEffectProfile3D): boolean {
    if (!this.built) return false;
    this.stopHatchEffect();
    const loaded = getModel(profile.key);
    this.hatchEffect = new HatchEffect3D(this.stage, loaded, profile.type1, profile.key);
    pinModel(profile.key);
    this.hatchModelKey = profile.key;
    return true;
  }

  stopHatchEffect(): void {
    this.hatchEffect?.dispose();
    this.hatchEffect = null;
    if (this.hatchModelKey) {
      unpinModel(this.hatchModelKey);
      this.hatchModelKey = '';
    }
  }

  private releaseTrackedCreature(t: Tracked): void {
    if (t.creatureAlphaAura) { disposeDeep(t.creatureAlphaAura); t.creatureAlphaAura.removeFromParent(); t.creatureAlphaAura = undefined; }
    if (t.hisuiForage) { disposeDeep(t.hisuiForage.group); t.hisuiForage = undefined; }
    if (t.hisuiSmoke) { disposeDeep(t.hisuiSmoke); t.hisuiSmoke = undefined; }
    if (t.hisuiBall) { disposeDeep(t.hisuiBall); t.hisuiBall = undefined; }
    t.creatureAnimation?.dispose();
    t.creatureAnimation = undefined;
    t.creatureRig = undefined;
    t.creatureLastPos = undefined;
    t.creatureGait = undefined;
    t.creatureWalkPhase = undefined;
    t.creature?.removeFromParent();
    t.creature = undefined;
    if (t.pinnedCreatureKey) {
      unpinModel(t.pinnedCreatureKey);
      t.pinnedCreatureKey = undefined;
    }
    t.characterGlb?.removeFromParent();
    t.characterGlb = undefined;
    if (t.pinnedCharacterKey) {
      unpinModel(t.pinnedCharacterKey);
      t.pinnedCharacterKey = undefined;
    }
  }

  restore2D(): void {
    for (const o of this.hiddenFrom2D) this.show2D(o);
    for (const t of this.tracked.values()) this.show2D(t.obj);
    for (const g of this.mapGraphics) this.show2D(g);
    for (const i of this.mapImages) this.show2D(i);
  }

  apply3D(): void {
    for (const o of this.hiddenFrom2D) this.hideFrom2D(o);
    for (const t of this.tracked.values()) {
      if (t.creatureKey && !t.creature && manifestReady() && !hasModel(t.creatureKey)) {
        this.show2D(t.obj);
      } else {
        this.hideFrom2D(t.obj);
      }
    }
    for (const g of this.mapGraphics) this.hideFrom2D(g);
    for (const i of this.mapImages) this.hideFrom2D(i);
  }
}
