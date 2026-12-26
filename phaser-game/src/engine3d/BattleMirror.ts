import { arenaInlay, atmosphere } from './Atmosphere';
import Phaser from 'phaser';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { buildThemedBattleArena, resolveBattleArenaTheme } from './BattleArenaThemes';
import { buildGeographicBattleArena, resolveOutdoorBattleTheme } from './BattleGeography';
import { tickArenaAnimations } from './BattleSurfacePBR';
import { buildCharacterModel, ChoreoPose, PlayerModel } from './CharacterModel';
import { CreatureAnimator, MoveCategory } from './CreatureAnimator';
import { getModel, hasModel, isBorrowedApiModel, isCompanionOnlyModel, isRenderableModel, manifestReady, modelLoadStatus, modelNormalizedHeight, normalizeKey, pinModel, preloadModel, primeManifest, unpinModel } from './GlbModels';
import { auraMode, MoveFX3D } from './MoveFX3D';
import { RainFX, SandstormFX, SnowFX, SunFX, type WeatherFX3D } from './WeatherFX3D';
import { makeBlobShadow } from './Props';
import { CaptureFx, LightForm, makeBall, type CaptureState } from './CaptureBall';
import { ROUTINE_LENGTH, sampleChampionIntro } from './ChampionChoreo';
import {
  battle3DHoverAltitude, battle3DShapeScale, battle3DSizeScale, customStage3DScale,
  GARCHOMP_BATTLE_MULTIPLIER, spriteScale, type ModelExtent,
} from '../data/SpriteScale';
import { PartySystem } from '../systems/PartySystem';
import { battleFallbackSprite } from '../data/BattleFallbackSprites';
import { EnvProfile, ThreeStage } from './ThreeStage';
import { BATTLE_PACING } from '../systems/BattlePacing';
import { battlePokemonModelKey } from '../systems/BattlePokemonSprite';
import { playPokemonCry } from '../systems/PokemonCry';

// ── Battle mirror ────────────────────────────────────────────────────────────
// Turns the existing 2D battle scenes into a cinematic 3D arena without
// touching battle logic. Every Pokémon renders in 3D with distortion-free
// joint motion, while human NPC/trainer portraits remain crisp 2D illustrations.

type GO = Phaser.GameObjects.GameObject & {
  x?: number; y?: number; alpha?: number; visible?: boolean;
  scaleX?: number; scaleY?: number; angle?: number;
  displayWidth?: number; displayHeight?: number; flipX?: boolean;
  tintTopLeft?: number; isTinted?: boolean; tintFill?: boolean;
};

interface Combatant {
  obj: GO & Phaser.GameObjects.Image;
  holder: THREE.Group;
  shadow: THREE.Mesh;
  /** Alpha Pokémon (우두머리) crimson-amber wild aura for boss threats. */
  alphaAura: THREE.Group | null;
  side: 'player' | 'enemy';
  slot: number;
  base: { x: number; y: number } | null;
  settleTimer: number;
  lastPos: { x: number; y: number };
  speed: number;
  baseSX: number | null; baseSY: number | null;
  lastSX: number; scaleStill: number;
  glbKey: string | null;
  glb: THREE.Group | null;
  pinnedGlbKey: string | null;
  glbVerifyFrames: number;
  glbHealthTimer: number;
  rejectedGlbKey: string | null;
  targetH: number;
  baseTargetH: number;
  anim: CreatureAnimator | null;
  fainted: boolean;
  chargeLift: number;
  chargeTarget: number;
  releaseHold: number;
  flight: FlightStrike | null;
  flightTilt: number;
  flightScale: number;
  texSig: string;
  fallback2D: boolean;
  fallbackSprite: Phaser.GameObjects.Image | null;
  fallbackTextureKey: string | null;
}

/** Build an Alpha Pokémon (우두머리) wild crimson-amber flame aura. */
function createHisuiAlphaAura(radius = 1.05): THREE.Group {
  const aura = new THREE.Group();
  aura.name = 'hisui-alpha-aura';

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.72, radius * 1.18, 36),
    new THREE.MeshBasicMaterial({
      color: 0xe63222,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.035;
  outerRing.name = 'alpha-outer-ring';

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.42, radius * 0.76, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffa638,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.042;
  innerRing.name = 'alpha-inner-ring';

  const wisps = new THREE.Group();
  wisps.name = 'alpha-wisps';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const wisp = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.44, 5),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xff3b24 : 0xffb23e,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    wisp.position.set(Math.cos(a) * radius * 0.88, 0.28 + (i % 3) * 0.14, Math.sin(a) * radius * 0.88);
    wisp.userData.baseAngle = a;
    wisp.userData.baseRadius = radius * 0.88;
    wisp.userData.phase = i * 1.05;
    wisps.add(wisp);
  }

  aura.add(outerRing, innerRing, wisps);
  aura.visible = false;
  return aura;
}

const ANCHORS = {
  player: [new THREE.Vector3(-1.78, 0, 0.42), new THREE.Vector3(-2.02, 0, 0.58)],
  enemy:  [new THREE.Vector3(2.0, 0, -2.4), new THREE.Vector3(2.25, 0, -2.6)],
};

const TIMED_SPECIAL_MOVES = new Set([
  'soul ferry deluge', 'royal kiln roar', 'ice beam', 'hydro pump', 'shadow ball', 'air slash',
  'flamethrower', 'ember', 'flame burst', 'fire blast',
  'psychic', 'psybeam', 'psyshock', 'confusion', 'dark pulse', 'hex', 'ominous wind',
  'bug buzz', 'hyper voice', 'supersonic', 'energy ball', 'mega drain', 'giga drain', 'absorb', 'grave bloom',
  'sludge bomb', 'venoshock', 'moonblast', 'dazzling gleam', 'fairy wind', 'draining kiss',
  'draco meteor', 'dragon pulse', 'dragon breath', 'blizzard', 'powder snow', 'aurora beam',
  'thunderbolt',
]);

const BATTLE_SIZE_OVERRIDES: Record<string, number> = {
  nabihalmang: 1.0,
  palmcockatoo: 1.45,
  bosongnun: 0.72,
  yeomtaeja: 0.78,
  thanatoat: 1.20,
  banderado: 1.22,
  pipetiger: 0.9,
  turtleship: 1.28,
  '510': 1.65,
  '445': (spriteScale('445') / 1.15) * GARCHOMP_BATTLE_MULTIPLIER,
};

const BATTLE_YAW_OVERRIDES_DEG: Readonly<Record<string, number>> = {
  '95': 90,
  '350': -34,
  '384': -28,
  '730': 35,
  chattyscream: 30,
  kingfisher: 24,
  moransae: -75,
  '706': 35,
  poongbaek: -45,
  feldaconda: 58,
};

const BATTLE_PLAYER_YAW_OVERRIDES_DEG: Readonly<Record<string, number>> = {
  squirrel2: 52,
  mperodactyl: -40,
  feldaconda: -34,
};

const BORROWED_API_BATTLE_SCALE = 0.6;

function battleSizeOverride(textureKey: string): number {
  const borrowed = isBorrowedApiModel(textureKey) ? BORROWED_API_BATTLE_SCALE : 1;
  const explicit = BATTLE_SIZE_OVERRIDES[normalizeKey(textureKey)];
  if (explicit) return battle3DSizeScale(textureKey, explicit * borrowed);
  const staged = borrowed === 1 && modelNormalizedHeight(textureKey) === 1
    ? customStage3DScale(textureKey)
    : undefined;
  const proposed = staged ?? Math.max(1, spriteScale(textureKey) / 1.15) * borrowed;
  return battle3DSizeScale(textureKey, proposed);
}

function battleShapeScale(textureKey: string, extent: ModelExtent | undefined): number {
  if (BATTLE_SIZE_OVERRIDES[normalizeKey(textureKey)] || isBorrowedApiModel(textureKey)) return 1;
  return battle3DShapeScale(textureKey, extent);
}

function battleBaseHeight(side: 'player' | 'enemy', obj: GO | undefined, textureKey: string): number {
  const bossMult = obj?.getData?.('battleBossThreat') ? 1.22 : 1.0;
  return (side === 'enemy' ? 1.92 : 1.38)
    * bossMult
    * battleSizeOverride(textureKey);
}

const MAX_ENEMY_TOP_WORLD_Y = 2.68;
const MAX_PLAYER_TOP_WORLD_Y = 2.56;

function clampBattleHeadroom(
  side: 'player' | 'enemy',
  targetH: number,
  glbKey: string | null,
  extent: ModelExtent | undefined,
): number {
  const hover = glbKey ? battle3DHoverAltitude(glbKey) : 0;
  const extentY = extent && Number.isFinite(extent.y) && extent.y > 0.05 ? extent.y : 1;
  const maxTop = side === 'enemy'
    ? (glbKey === 'hwanwoong' ? 2.86 : MAX_ENEMY_TOP_WORLD_Y)
    : MAX_PLAYER_TOP_WORLD_Y;
  const bobMargin = hover > 0.05 ? 0.09 : 0.03;
  const maxAllowedH = Math.max(0.5, (maxTop - hover - bobMargin) / (extentY * 1.02));
  return Math.min(targetH, maxAllowedH);
}

const ELONGATED_DEPTH_RATIO = 1.5;
const ELONGATED_THREE_QUARTER_DEG = -40;
const ELONGATED_MAX_ASPECT = 3.0;
const autoYawDeg = new Map<string, number>();

function noteBattleExtent(textureKey: string, extent: ModelExtent | undefined): void {
  const k = normalizeKey(textureKey);
  if (!extent || !(extent.x > 0)) return;
  if (extent.z / extent.x < ELONGATED_DEPTH_RATIO) { autoYawDeg.set(k, 0); return; }
  const maxAspect = Math.max(ELONGATED_MAX_ASPECT, extent.x / Math.max(0.05, extent.y));
  let deg = ELONGATED_THREE_QUARTER_DEG;
  while (deg < 0) {
    const t = THREE.MathUtils.degToRad(-deg);
    const aspect = (Math.cos(t) * extent.x + Math.sin(t) * extent.z) / Math.max(0.05, extent.y);
    if (aspect <= maxAspect) break;
    deg += 2;
  }
  autoYawDeg.set(k, deg);
}

function battleYawOffset(textureKey: string, side: 'player' | 'enemy' = 'enemy'): number {
  const k = normalizeKey(textureKey);
  if (side === 'player' && BATTLE_PLAYER_YAW_OVERRIDES_DEG[k] !== undefined) {
    return THREE.MathUtils.degToRad(BATTLE_PLAYER_YAW_OVERRIDES_DEG[k]);
  }
  const auto = side === 'enemy' ? autoYawDeg.get(k) : undefined;
  return THREE.MathUtils.degToRad(BATTLE_YAW_OVERRIDES_DEG[k] ?? auto ?? 0);
}

function combatantSignature(im: Phaser.GameObjects.Image): string {
  return `${im.texture.key}:${im.frame?.name ?? 0}:${battlePokemonModelKey(im)}`;
}

const THROW_STANDBACK = 1.35;
const BALL_TARGET_Y = 0.95;
const THROW_GRAVITY = 15;

const BALL_RADIUS = 0.17;
const HELD_BALL_SCALE = 0.38;
const FLIGHT_BALL_SCALE = 0.6;

const TRAINER_START = {
  player: new THREE.Vector3(-3.35, 0, 3.05),
  enemy: new THREE.Vector3(3.4, 0, -4.7),
};

/**
 * Sample articulated 3D battle intro & Poké Ball throw choreography for any
 * general human NPC/trainer (`duration = 3.0s`, release at `t = 2.46s`).
 * Champion Hwangeum keeps his bespoke `sampleChampionIntro` idol routine!
 */
function sampleGeneralTrainerIntro(
  modelKey: string,
  t: number,
  prevT: number,
): { pose: ChoreoPose; release: boolean; ballInHand: boolean; done: boolean } {
  const k = modelKey.toLowerCase();
  const releaseAt = 2.46;
  const release = prevT < releaseAt && t >= releaseAt;
  const ballInHand = t >= 1.55 && t < releaseAt;
  const done = t >= 3.05;

  // Phase 1 (0..1.75s): Archetype-matched confident battle stance
  // Phase 2 (1.75..2.38s): Wind back right shoulder & torso holding Poké Ball
  // Phase 3 (2.38..2.95s): Dynamic overhand throw follow-through!
  if (t < 1.75) {
    const u = Math.sin(Math.min(1, t / 0.55) * Math.PI * 0.5);
    const breath = Math.sin(t * 2.6) * 0.035;
    if (/byeoksan|black.?belt|martial|taeguk|disciple/.test(k)) {
      // Martial fighter guard stance
      return {
        pose: {
          armLX: -0.95 * u + breath, armLZ: -0.25 * u, elbowL: -1.05 * u,
          armRX: -0.75 * u - breath, armRZ: 0.28 * u, elbowR: -1.15 * u,
          legLX: -0.18 * u, legRX: 0.22 * u,
          torsoTwist: -0.22 * u, headTurn: 0.20 * u,
        },
        release, ballInHand, done,
      };
    }
    if (/saleum|gyeoul|noksaek|yeona|beauty|aroma|medium|hex|psychic/.test(k)) {
      // Poised graceful stance (right hand raised with fan/staff/gesture)
      return {
        pose: {
          armLX: 0.14 * u, armLZ: -0.16 * u, elbowL: -0.35 * u,
          armRX: -0.82 * u + breath, armRZ: 0.24 * u, elbowR: -0.88 * u,
          torsoTwist: 0.16 * u, headTilt: 0.05 * u, headTurn: -0.14 * u,
        },
        release, ballInHand, done,
      };
    }
    if (/ryeo|suri|mubaek|seollan|sovereign|노스단|nosdan|eosa|taewang|baekho|hwageum/.test(k)) {
      // Commanding officer / royal pose (one arm poised behind or across chest)
      return {
        pose: {
          armLX: -0.45 * u, armLZ: -0.18 * u, elbowL: -0.92 * u,
          armRX: -0.32 * u + breath, armRZ: 0.18 * u, elbowR: -0.48 * u,
          torsoTwist: -0.18 * u, headTurn: 0.18 * u,
        },
        release, ballInHand, done,
      };
    }
    // Energetic trainer challenge point
    return {
      pose: {
        armLX: 0.18 * u, armLZ: -0.18 * u, elbowL: -0.42 * u,
        armRX: -1.18 * u + breath, armRZ: 0.18 * u, elbowR: -0.32 * u,
        legLX: -0.10 * u, legRX: 0.12 * u,
        torsoTwist: 0.14 * u, headTurn: -0.12 * u,
      },
      release, ballInHand, done,
    };
  }

  if (t < 2.36) {
    const w = THREE.MathUtils.smoothstep(t, 1.75, 2.34);
    return {
      pose: {
        armLX: -0.55 * w, armLZ: -0.26 * w, elbowL: -0.65 * w,
        armRX: 0.72 * w, armRZ: 0.42 * w, armRY: -0.28 * w, elbowR: -1.12 * w,
        legLX: -0.22 * w, legRX: 0.26 * w,
        torsoTwist: -0.46 * w, torsoTilt: 0.06 * w,
        headTurn: 0.42 * w,
      },
      release, ballInHand, done,
    };
  }

  const f = THREE.MathUtils.smoothstep(t, 2.36, 2.74);
  const settle = t > 2.76 ? THREE.MathUtils.smoothstep(t, 2.76, 3.04) : 0;
  const kMix = 1 - settle * 0.65;
  return {
    pose: {
      armLX: THREE.MathUtils.lerp(-0.55, 0.36, f) * kMix,
      armLZ: -0.24 * kMix,
      elbowL: -0.48 * kMix,
      armRX: THREE.MathUtils.lerp(0.72, -1.52, f) * kMix,
      armRZ: THREE.MathUtils.lerp(0.42, -0.16, f) * kMix,
      armRY: THREE.MathUtils.lerp(-0.28, 0.22, f) * kMix,
      elbowR: THREE.MathUtils.lerp(-1.12, -0.18, f) * kMix,
      legLX: -0.24 * kMix,
      legRX: 0.24 * kMix,
      torsoTwist: THREE.MathUtils.lerp(-0.46, 0.38, f) * kMix,
      torsoTilt: -0.05 * f * kMix,
      headTurn: THREE.MathUtils.lerp(0.42, -0.32, f) * kMix,
    },
    release, ballInHand, done,
  };
}

interface TrainerWalker {
  obj: GO & Phaser.GameObjects.Image;
  model: PlayerModel;
  group: THREE.Group;
  t: number;
  phase: number;
  seen: boolean;
  walkIn: boolean;
  side: 'player' | 'enemy';
  start: THREE.Vector3;
  end: THREE.Vector3;
  choreo: boolean;
  isChampionRoutine: boolean;
  choreoT: number;
  threwBall: boolean;
  heldBall: THREE.Group | null;
  glb: THREE.Group | null;
  glbHand: THREE.Object3D | null;
  wantsGlb: boolean;
  glbKey: string;
  pinnedGlbKey: string | null;
  rig: Map<string, { node: THREE.Object3D; bind: THREE.Quaternion }> | null;
}

interface Pinned2DTrainer {
  side: 'player' | 'enemy';
  originalX: number;
  originalY: number;
}

interface ScreenTargetRequest {
  target: GO;
  x: number;
  y: number;
  heightRatio?: number;
}

/** A Ball at work on a battler. `handled` tells the scene that it is being shown here. */
export interface CaptureRequest { target: unknown; state: CaptureState | null; sendOut?: boolean; handled?: boolean }

interface ChargeFxRequest {
  target: GO;
  phase: 'charge' | 'release';
  mode: 'air' | 'underground' | 'charge';
  moveName?: string;
  cancelled?: boolean;
}

interface FlightStrike {
  t: number;
  dur: number;
  startLift: number;
  impact: THREE.Vector3;
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

const RIG_ROLES: Record<string, string[]> = {
  armR:   ['RightArm'],
  foreR:  ['RightForeArm'],
  handR:  ['RightHand'],
  armL:   ['LeftArm'],
  foreL:  ['LeftForeArm'],
  legR:   ['RightUpLeg'],
  legL:   ['LeftUpLeg'],
  spine:  ['Spine01', 'Spine', 'Spine1'],
  head:   ['Head'],
};

function collectRigBones(root: THREE.Object3D):
Map<string, { node: THREE.Object3D; bind: THREE.Quaternion }> {
  const byName = new Map<string, THREE.Object3D>();
  root.traverse(n => { if (n.name) byName.set(n.name, n); });
  const out = new Map<string, { node: THREE.Object3D; bind: THREE.Quaternion }>();
  for (const [role, candidates] of Object.entries(RIG_ROLES)) {
    for (const nm of candidates) {
      const node = byName.get(nm);
      if (node) { out.set(role, { node, bind: node.quaternion.clone() }); break; }
    }
  }
  return out;
}

export class BattleMirror {
  readonly scene: Phaser.Scene;
  private stage: ThreeStage;
  private rig: CameraRig;
  private root: THREE.Group;
  private combatants = new Map<GO, Combatant>();
  private trainers: TrainerWalker[] = [];
  private balls3D: {
    mesh: THREE.Group; from: THREE.Vector3; to: THREE.Vector3;
    vel: THREE.Vector3; gravity: number; t: number; dur: number;
    spinAxis: THREE.Vector3; trail: THREE.Mesh[]; trailAt: number;
  }[] = [];
  private pinned2DTrainers = new Map<GO & Phaser.GameObjects.Image, Pinned2DTrainer>();
  private hiddenBackdrops = new Set<GO>();
  private pendingObjects = new Set<GO>();
  private active3D = true;
  private time = 0;
  private motes?: (t:number)=>void;
  private built = false;
  private onAdded: (obj: Phaser.GameObjects.GameObject) => void;
  private fx: MoveFX3D;
  private pendingBursts: {
    at: THREE.Vector3; color: number; eff: number; t: number;
    moveType: string; moveName: string; power: number;
  }[] = [];
  private onMoveFx: (d: {
    attacker: GO; target: GO; color: number; category: string; effectiveness: number;
    moveType?: string; moveName?: string; power?: number;
  }) => void;
  private onScreenTarget: (d: ScreenTargetRequest) => void;
  private onCapture: (d: CaptureRequest) => void;
  private readonly captures = new Map<Combatant, { fx: CaptureFx; form: LightForm; state: CaptureState; from: THREE.Vector3 }>();
  private onChargeFx: (d: ChargeFxRequest) => void;
  private onWeather: (w: unknown) => void;
  private onHisuiStyle: (d: { side?: 'player' | 'enemy'; style?: 'normal' | 'agile' | 'strong' }) => void;
  private weatherFx: WeatherFX3D | null = null;
  private weather = 'clear';
  private readonly projectionPoint = new THREE.Vector3();
  private readonly facingVector = new THREE.Vector3();
  private readonly rigCharQuat = new THREE.Quaternion();
  private readonly rigParentQuat = new THREE.Quaternion();
  private readonly rigDelta = new THREE.Quaternion();
  private readonly rigTarget = new THREE.Quaternion();
  private readonly rigAxis = new THREE.Vector3();

  constructor(scene: Phaser.Scene, stage: ThreeStage, rig: CameraRig) {
    this.scene = scene;
    this.stage = stage;
    this.rig = rig;
    this.root = stage.resetWorld();
    primeManifest();
    this.preloadBattleModels();
    stage.arena = this.buildArena();
    stage.setEnvironment(stage.arena);
    rig.setMode('battle');
    this.fx = new MoveFX3D(this.root);
    this.fx.onContact = () => this.landHit();
    scene.events.on('pk3d-finale', this.finale);
    this.onMoveFx = (d) => {
      scene.time.delayedCall(BATTLE_PACING.effectWindupMs, () => this.handleMoveFx(d));
    };
    this.onScreenTarget = (d) => this.projectCombatantToScreen(d);
    this.onCapture = (d) => this.setCapture(d);
    this.onChargeFx = (d) => {
      const cb = this.combatants.get(d.target);
      if (!cb) return;
      const moveKey = (d.moveName ?? '').toLowerCase().replace(/-/g, ' ').trim();
      if (d.phase === 'charge') {
        cb.flight = null;
        cb.releaseHold = 0;
        cb.chargeTarget = d.mode === 'air' ? 2.9 : d.mode === 'underground' ? -0.65 : 0.75;
        const focus = cb.holder.position.clone();
        if (d.mode === 'air') {
          focus.y += 1.9;
          this.fx.flyTakeoff(cb.holder.position.clone(), cb.targetH);
        }
        this.rig.focusOn(focus, 0.78);
        return;
      }

      if (d.cancelled || d.mode !== 'air') {
        cb.releaseHold = 0;
        cb.chargeTarget = 0;
        return;
      }

      cb.chargeTarget = Math.max(2.9, cb.chargeLift);
      cb.releaseHold = 0.9;
      if (moveKey === 'fly') this.fx.flyWindup(cb.holder.position.clone(), cb.targetH);
      this.rig.focusOn(cb.holder.position, 0.72);
    };
    this.onWeather = (w) => this.setWeather(String(w ?? 'clear'));
    this.onHisuiStyle = (d) => {
      if (!d?.style || d.style === 'normal') return;
      const side = d.side === 'enemy' ? 'enemy' : 'player';
      const cb = [...this.combatants.values()].find(c => c.side === side);
      const anchor = cb ? cb.holder.position.clone() : ANCHORS[side][0].clone();
      if (d.style === 'agile') {
        this.fx.burst(anchor.clone().add(new THREE.Vector3(0, 0.72, 0)), 0x4fd2f2, 1.05, 0.75);
        this.fx.burst(anchor.clone().add(new THREE.Vector3(0, 0.35, 0)), 0xcff8ff, 0.76, 0.55);
        this.rig.focusOn(anchor, 0.74);
        this.rig.addShake(0.24);
      } else {
        this.fx.burst(anchor.clone().add(new THREE.Vector3(0, 0.78, 0)), 0xf05832, 1.25, 0.95);
        this.fx.burst(anchor.clone().add(new THREE.Vector3(0, 0.42, 0)), 0xffd668, 0.92, 0.72);
        this.rig.focusOn(anchor, 0.88);
        this.rig.addShake(0.46);
      }
    };
    scene.events.on('pk3d-movefx', this.onMoveFx);
    scene.events.on('pk3d-screen-target', this.onScreenTarget);
    scene.events.on('pk3d-capture', this.onCapture);
    scene.events.on('pk3d-chargefx', this.onChargeFx);
    scene.events.on('pk3d-weather', this.onWeather);
    scene.events.on('pk3d-hisui-style', this.onHisuiStyle);
    this.onAdded = (obj) => this.pendingObjects.add(obj as GO);
    scene.events.on('addedtoscene', this.onAdded);
    for (const obj of scene.children.list) this.consider(obj as GO);
    this.built = true;
  }

  private setWeather(w: string): void {
    const weather = /^(clear|rain|sun|sand|snow)$/.test(w) ? w as 'clear' | 'rain' | 'sun' | 'sand' | 'snow' : 'clear';
    if (weather === this.weather) return;
    this.weather = weather;
    this.stage.setBattleWeather(weather);
    this.clearWeatherFx();

    const constrained = this.stage.performance.constrained;
    if (weather === 'rain') this.weatherFx = new RainFX(constrained ? 300 : 520);
    else if (weather === 'sun') this.weatherFx = new SunFX(constrained ? 55 : 90);
    else if (weather === 'sand') this.weatherFx = new SandstormFX(constrained ? 250 : 420);
    else if (weather === 'snow') this.weatherFx = new SnowFX(constrained ? 280 : 420);
    if (this.weatherFx) this.root.add(this.weatherFx.object);
  }

  private clearWeatherFx(): void {
    if (!this.weatherFx) return;
    this.root.remove(this.weatherFx.object);
    this.weatherFx.dispose();
    this.weatherFx = null;
  }

  private disposeAlphaAura(cb: Combatant): void {
    if (!cb.alphaAura) return;
    cb.alphaAura.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material?.dispose();
      }
    });
    cb.alphaAura.removeFromParent();
    cb.alphaAura = null;
  }

  private syncAlphaAuraAttachment(cb: Combatant): void {
    const isBoss = Boolean(cb.obj.getData?.('battleBossThreat'));
    if (isBoss && !cb.alphaAura) {
      cb.alphaAura = createHisuiAlphaAura(Math.max(0.88, Math.min(1.55, cb.baseTargetH * 0.52)));
      cb.holder.add(cb.alphaAura);
    } else if (!isBoss && cb.alphaAura) {
      this.disposeAlphaAura(cb);
    }
  }

  private animateAlphaAura(cb: Combatant, visible: boolean): void {
    if (!cb.alphaAura) return;
    cb.alphaAura.visible = visible;
    if (!visible) return;
    const t = this.time;
    const pulse = 0.94 + 0.10 * Math.sin(t * 4.4);
    const outer = cb.alphaAura.getObjectByName('alpha-outer-ring') as THREE.Mesh | undefined;
    const inner = cb.alphaAura.getObjectByName('alpha-inner-ring') as THREE.Mesh | undefined;
    const wisps = cb.alphaAura.getObjectByName('alpha-wisps') as THREE.Group | undefined;
    if (outer) {
      outer.scale.setScalar(pulse);
      (outer.material as THREE.MeshBasicMaterial).opacity = 0.34 + 0.14 * (0.5 + 0.5 * Math.sin(t * 4.8));
    }
    if (inner) {
      inner.scale.setScalar(1.04 - (pulse - 0.94) * 0.5);
      (inner.material as THREE.MeshBasicMaterial).opacity = 0.26 + 0.12 * (0.5 + 0.5 * Math.cos(t * 5.2));
    }
    if (wisps) {
      for (const child of wisps.children) {
        const wisp = child as THREE.Mesh;
        const baseA = (wisp.userData.baseAngle as number) ?? 0;
        const baseR = (wisp.userData.baseRadius as number) ?? 0.9;
        const phase = (wisp.userData.phase as number) ?? 0;
        const cycle = (t * 0.85 + phase) % 1;
        const ang = baseA + t * 0.72;
        wisp.position.set(
          Math.cos(ang) * baseR * (1 - cycle * 0.16),
          0.18 + cycle * 0.85,
          Math.sin(ang) * baseR * (1 - cycle * 0.16),
        );
        const fade = Math.sin(cycle * Math.PI);
        wisp.scale.set(0.85 + fade * 0.35, 0.75 + fade * 0.55, 0.85 + fade * 0.35);
        (wisp.material as THREE.MeshBasicMaterial).opacity = 0.62 * fade;
      }
    }
  }

  destroy(): void {
    this.scene.events.off('addedtoscene', this.onAdded);
    this.scene.events.off('pk3d-finale', this.finale);
    this.scene.events.off('pk3d-movefx', this.onMoveFx);
    this.scene.events.off('pk3d-screen-target', this.onScreenTarget);
    this.scene.events.off('pk3d-capture', this.onCapture);
    for (const cb of [...this.captures.keys()]) this.endCapture(cb);
    this.scene.events.off('pk3d-chargefx', this.onChargeFx);
    this.scene.events.off('pk3d-weather', this.onWeather);
    this.scene.events.off('pk3d-hisui-style', this.onHisuiStyle);
    this.clearWeatherFx();
    this.fx.clearPersistentStatuses();
    for (const cb of this.combatants.values()) {
      this.disposeAlphaAura(cb);
      this.releaseCombatantGlb(cb);
      this.destroyFallbackSprite(cb);
    }
    this.combatants.clear();
    for (const w of this.trainers) {
      this.releaseTrainerGlb(w);
      this.root.remove(w.group);
    }
    this.trainers.length = 0;
    this.pinned2DTrainers.clear();
    this.hiddenBackdrops.clear();
    this.pendingObjects.clear();
  }

  private combatantStatus(cb: Combatant): string {
    const state = this.scene as unknown as Record<string, unknown>;
    const keys = cb.side === 'player'
      ? ['player', 'playerPokemon']
      : ['wild', 'enemy', 'rival', 'enemyPokemon'];
    for (const key of keys) {
      const mon = state[key] as { status?: unknown } | undefined;
      if (mon && typeof mon.status === 'string') return mon.status;
    }
    return 'none';
  }

  private setCapture(d: CaptureRequest): void {
    const cb = this.active3D ? this.combatants.get(d.target as GO) : undefined;
    if (!cb) return;
    d.handled = true;
    if (!d.state) { this.endCapture(cb); return; }
    const running = this.captures.get(cb);
    if (running) { running.state = d.state; return; }
    // Thrown from beside whoever is throwing: a catch crosses the field, a send-out does not
    const from = cb.side === 'player' || !d.sendOut ? ANCHORS.player[0].clone().add(this.facingVector.set(-0.95, 1.25, 1.35)) : ANCHORS.enemy[0].clone().add(this.facingVector.set(1.3, 1.35, -0.9));
    const fx = new CaptureFx(BALL_RADIUS);
    this.root.add(fx.root);
    this.captures.set(cb, { fx, form: new LightForm(), state: d.state, from });
    this.stage.requestMeshPreparation();
  }

  private endCapture(cb: Combatant): void {
    const c = this.captures.get(cb);
    if (!c) return;
    c.form.dispose(); c.fx.dispose(); cb.holder.scale.setScalar(1);
    this.captures.delete(cb);
  }

  private updateCaptures(): void {
    for (const [cb, c] of this.captures) {
      const st = c.state, feet = this.shotPos.copy(ANCHORS[cb.side][cb.slot]), hover = cb.glbKey ? battle3DHoverAltitude(cb.glbKey) : 0;
      c.fx.update(st, { from: c.from, feet, tall: Math.max(0.5, cb.targetH + hover * 0.6) }, this.stage.camera, this.time);
      if (cb.glb) c.form.set(cb.glb, LightForm.during(st), CaptureFx.light(st.ballKey));
      const left = CaptureFx.remains(st);
      cb.holder.scale.setScalar(Math.max(0.02, left));
      cb.holder.position.lerp(c.fx.mouth, (1 - left) ** 1.6);
      if (left < 0.03) cb.holder.visible = false;
      cb.shadow.visible = cb.shadow.visible && left > 0.92;
      // One slow walk toward the Ball while it decides, then back; nothing sharper
      if (cb.side === 'enemy' && (st.stage === 'drop' || st.stage === 'rest' || st.stage === 'shake' || (st.stage === 'caught' && st.k < 1))) {
        const eye = this.shotLook.copy(ANCHORS.player[0]).sub(feet).setY(0).normalize().multiplyScalar(3.1).add(feet).setY(1.15).clone();
        this.rig.direct(eye, feet.clone().setY(0.35), { amount: 0.62, hold: 0.25 });
      }
      if (st.stage === 'break' && st.k < 0.1) this.rig.addShake(0.3);
    }
  }

  private projectCombatantToScreen(d: ScreenTargetRequest): void {
    if (!this.active3D) return;
    const cb = this.combatants.get(d.target);
    if (!cb) return;

    const p = this.projectionPoint.copy(cb.holder.position);
    const hoverY = cb.glbKey ? battle3DHoverAltitude(cb.glbKey) : 0;
    const heightRatio = Math.min(1, Math.max(0, d.heightRatio ?? 0.52));
    p.y += hoverY + cb.targetH * heightRatio;

    const camera = this.stage.camera;
    camera.updateMatrixWorld();
    p.project(camera);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.z < -1 || p.z > 1) return;

    d.x = (p.x + 1) * 0.5 * this.scene.scale.width;
    d.y = (1 - p.y) * 0.5 * this.scene.scale.height;
  }

  private beat: { atk: Combatant; tgt: Combatant; power: number; eff: number; rush: boolean } | null = null;
  /** Seconds of slowed time left after a decisive hit. */
  private slowTime = 0;
  /** Whoever the latest move was aimed at. */
  private struck: Combatant | null = null;
  private readonly shotPos = new THREE.Vector3();
  private readonly shotLook = new THREE.Vector3();

  /** Compose the wind-up shot and remember who is about to be hit. */
  private stageMove(
    atk: Combatant, tgt: Combatant, from: THREE.Vector3, to: THREE.Vector3,
    category: MoveCategory, power: number, eff: number, moveName = '',
  ): void {
    const dir = to.clone().sub(from).setY(0);
    const gap = dir.length();
    dir.normalize();
    // Stay on the home side of the action line so left and right never swap.
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    if (side.z < 0) side.negate();
    if (category === 'status') {
      // Keep the whole field in view and only glance at whoever the move acts on
      this.rig.focusOn((auraMode(moveName) === 'sap' ? tgt : atk).holder.position, 0.5);
      return;
    }
    this.beat = { atk, tgt, power, eff, rush: category === 'physical' };
    // One gentle shot per move, held until the hit has landed
    if (category === 'physical') {
      this.shotLook.copy(from).lerp(to, 0.56).setY(0.8);
      this.shotPos.copy(this.shotLook).addScaledVector(side, gap * 0.72 + 3.6).addScaledVector(dir, -0.7).setY(2);
    } else {
      this.shotLook.copy(from).lerp(to, 0.6).setY(0.9);
      this.shotPos.copy(atk.holder.position).addScaledVector(dir, -3).addScaledVector(side, 3.2).setY(1.9 + atk.targetH * 0.25);
    }
    this.rig.direct(this.shotPos, this.shotLook, { amount: 0.42, hold: 1.25 });
  }

  /** The deciding blow: the arena hangs in the air while the camera leans in. */
  private readonly finale = (): void => {
    this.slowTime = 0.95;
    const tgt = this.struck;
    if (tgt) this.rig.focusOn(tgt.holder.position, 1.6);
  };

  /** The hit lands: the frame rattles, and decisive blows hang for a moment. */
  private landHit(): void {
    const b = this.beat;
    if (!b) return;
    this.beat = null;
    const decisive = b.eff > 1 || b.power >= 110;
    if (decisive && b.eff > 0) { this.slowTime = Math.max(this.slowTime, 0.09); this.rig.addShake(0.32); }
  }

  private handleMoveFx(d: {
    attacker: GO; target: GO; color: number; category: string;
    moveType?: string; moveName?: string; power?: number; effectiveness: number;
  }): void {
    const atk = this.combatants.get(d.attacker);
    const tgt = this.combatants.get(d.target);
    if (!atk || !tgt) return;
    this.struck = tgt;
    const atkHover = atk.glbKey ? battle3DHoverAltitude(atk.glbKey) : 0;
    const tgtHover = tgt.glbKey ? battle3DHoverAltitude(tgt.glbKey) : 0;
    const from = atk.holder.position.clone(); from.y += 1.0 + atkHover;
    const to = tgt.holder.position.clone(); to.y += 0.9 + tgtHover;
    const dir = tgt.holder.position.clone().sub(atk.holder.position);
    const category = (d.category === 'special' || d.category === 'status' ? d.category : 'physical') as MoveCategory;
    const powerScale = 0.7 + Math.min(1.2, (d.power ?? 60) / 100) * 0.6;
    const moveName = d.moveName ?? 'Move';
    const moveType = d.moveType ?? 'normal';
    const moveKey = moveName.toLowerCase().replace(/-/g, ' ').trim();
    const isCloseCombat = category === 'physical' && moveKey === 'close combat';
    this.fx.prepare(moveType);
    this.stageMove(atk, tgt, from, to, category, d.power ?? 60, d.effectiveness, d.moveName);

    if (category === 'physical' && moveKey === 'fly') {
      this.startFlightStrike(atk, tgt);
      atk.anim?.flightAttack(dir, powerScale);
      this.rig.focusOn(atk.holder.position, 0.86);
      this.fx.flyDive(from, to, d.color, d.power ?? 90, d.effectiveness, () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.42 : 1.12, dir);
        this.rig.focusOn(tgt.holder.position, 0.94);
        this.rig.addShake((d.effectiveness > 1 ? 0.92 : 0.68));
      });
      return;
    }

    if (isCloseCombat) {
      atk.anim?.comboAttack(dir, powerScale);
      this.rig.focusOn(tgt.holder.position, 0.9);
      this.fx.closeCombatCombo(from, to, d.color, d.power ?? 120, d.effectiveness, (index) => {
        tgt.anim?.hit(index === 3 ? 1.35 : 0.72 + index * 0.08, dir);
        this.rig.focusOn(tgt.holder.position, index === 3 ? 0.9 : 0.72);
        this.rig.addShake((index === 3 ? 0.72 : 0.32) * (d.effectiveness > 1 ? 1.25 : 1));
      });
      return;
    }

    if (category === 'physical' && (moveKey === 'rock throw' || moveKey === 'rock tomb')) {
      atk.anim?.attack('special', dir, powerScale, undefined, moveName, moveType);
      this.rig.focusOn(tgt.holder.position, 0.86);
      const onRockImpact = () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.38 : 1.08, dir);
        this.rig.focusOn(tgt.holder.position, 0.9);
        this.rig.addShake((moveKey === 'rock tomb' ? 0.7 : 0.64) * (d.effectiveness > 1 ? 1.2 : 1));
      };
      if (moveKey === 'rock tomb') {
        this.fx.rockTomb(to, d.color, d.power ?? 60, d.effectiveness, onRockImpact);
      } else {
        this.fx.rockThrow(to, d.color, d.power ?? 50, d.effectiveness, onRockImpact);
      }
      return;
    }

    if (category === 'physical' && (moveKey === 'rock slide' || moveKey === 'stone shower' || moveKey === 'stone edge')) {
      atk.anim?.attack('special', dir, powerScale, undefined, moveName, moveType);
      this.rig.focusOn(tgt.holder.position, 0.82);
      const onRockImpact = () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.35 : 1.05, dir);
        this.rig.focusOn(tgt.holder.position, 0.86);
        this.rig.addShake((moveKey === 'stone edge' ? 0.72 : 0.62) * (d.effectiveness > 1 ? 1.2 : 1));
      };
      if (moveKey === 'stone edge') {
        this.fx.stoneEdge(to, d.color, d.power ?? 100, d.effectiveness, onRockImpact);
      } else {
        this.fx.rockSlide(to, d.color, d.power ?? 75, d.effectiveness, onRockImpact);
      }
      return;
    }

    if (moveKey === 'draining kiss') {
      atk.anim?.attack('physical', dir, powerScale * 0.88, undefined, moveName, moveType);
      this.rig.focusOn(atk.holder.position, 0.72);
      this.fx.playSpecial(from, to, d.moveType ?? 'fairy', d.moveName ?? 'Draining Kiss', d.color,
        d.power ?? 50, d.effectiveness, () => {
          tgt.anim?.hit(d.effectiveness > 1 ? 1.25 : 0.95, dir);
          this.rig.focusOn(tgt.holder.position, 0.84);
          this.rig.addShake(d.effectiveness > 1 ? 0.62 : 0.44);
          this.scene.time.delayedCall(260, () => {
            if (atk.holder.parent) this.rig.focusOn(atk.holder.position, 0.68);
          });
        });
      return;
    }

    if (category === 'special' && TIMED_SPECIAL_MOVES.has(moveKey)) {
      atk.anim?.attack('special', dir, powerScale, undefined, moveName, moveType);
      this.rig.focusOn(atk.holder.position, 0.72);
      this.fx.playSpecial(from, to, moveType, moveName, d.color,
        d.power ?? 80, d.effectiveness, () => {
          tgt.anim?.hit(d.effectiveness > 1 ? 1.3 : 1, dir);
          this.rig.focusOn(tgt.holder.position, 0.86);
          this.rig.addShake(d.effectiveness > 1 ? 0.72 : 0.52);
        });
      return;
    }

    if (category !== 'status') {
      atk.anim?.attack(category, dir, powerScale, () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.3 : 1, dir);
        this.rig.focusOn(tgt.holder.position, 0.7);
        this.rig.addShake(d.effectiveness > 1 ? 0.7 : 0.45);
      }, moveName, moveType);
    } else {
      atk.anim?.attack('status', dir, powerScale, undefined, moveName, moveType);
      this.rig.focusOn(atk.holder.position, 0.5);
    }

    if (category === 'special') {
      this.fx.playSpecial(from, to, moveType, moveName, d.color, d.power ?? 60, d.effectiveness, () => {
        if (!atk.anim) {
          tgt.anim?.hit(1, dir);
          this.rig.focusOn(tgt.holder.position, 0.8);
          this.rig.addShake(d.effectiveness > 1 ? 0.7 : 0.45);
        }
      });
    } else if (category === 'physical') {
      this.pendingBursts.push({
        at: to.clone(), color: d.color, eff: d.effectiveness, t: 0.18,
        moveType, moveName, power: d.power ?? 60,
      });
      if (!atk.anim) this.rig.focusOn(tgt.holder.position, 0.6);
    } else {
      this.fx.statusAura((auraMode(d.moveName ?? '') === 'sap' ? tgt : atk).holder.position.clone(), moveType, d.moveName ?? 'Status', d.color);
    }
  }

  private startFlightStrike(attacker: Combatant, target: Combatant): void {
    const origin = ANCHORS[attacker.side][attacker.slot];
    const targetAt = target.holder.position.clone();
    const impact = origin.clone().lerp(targetAt, 0.84);
    impact.y = 0.22;
    attacker.flight = {
      t: 0,
      dur: 1.1,
      startLift: Math.max(2.65, attacker.chargeLift),
      impact,
    };
    attacker.chargeLift = attacker.flight.startLift;
    attacker.chargeTarget = 0;
    attacker.releaseHold = 0;
  }

  private updateCombatantStageMotion(cb: Combatant, dt: number): void {
    const anchor = ANCHORS[cb.side][cb.slot];
    cb.holder.position.copy(anchor);

    if (cb.releaseHold > 0 && !cb.flight) {
      cb.releaseHold = Math.max(0, cb.releaseHold - dt);
      if (cb.releaseHold === 0) cb.chargeTarget = 0;
    }

    const flight = cb.flight;
    if (!flight) {
      cb.chargeLift += (cb.chargeTarget - cb.chargeLift) * (1 - Math.exp(-8 * dt));
      if (Math.abs(cb.chargeLift) < 0.002 && cb.chargeTarget === 0) cb.chargeLift = 0;
      cb.holder.position.y = cb.chargeLift;
      cb.flightTilt = 0;
      cb.flightScale = 1;
      return;
    }

    flight.t = Math.min(flight.dur, flight.t + dt);
    const k = flight.t / flight.dur;
    const forward = flight.impact.clone().sub(anchor).setY(0);
    if (forward.lengthSq() < 1e-6) forward.set(cb.side === 'player' ? 1 : -1, 0, 0);
    forward.normalize();
    const side = new THREE.Vector3(-forward.z, 0, forward.x);
    const tiltSign = cb.side === 'player' ? 1 : -1;

    if (k < 0.16) {
      const gather = k / 0.16;
      const pulse = Math.sin(gather * Math.PI);
      cb.holder.position.y = flight.startLift + pulse * 0.24;
      cb.holder.position.addScaledVector(side, Math.sin(gather * Math.PI * 2) * 0.08);
      cb.flightTilt = tiltSign * pulse * 5;
      cb.flightScale = 1 + pulse * 0.045;
    } else if (k < 0.58) {
      const local = (k - 0.16) / 0.42;
      const travel = local * local * (3 - 2 * local);
      cb.holder.position.lerpVectors(anchor, flight.impact, travel);
      cb.holder.position.y = THREE.MathUtils.lerp(flight.startLift, flight.impact.y, travel)
        + Math.sin(local * Math.PI) * 0.12;
      cb.holder.position.addScaledVector(side, Math.sin(local * Math.PI) * 0.17);
      cb.flightTilt = tiltSign * (8 + travel * 13);
      cb.flightScale = 1 + Math.sin(local * Math.PI) * 0.07;
    } else if (k < 0.72) {
      const recoil = (k - 0.58) / 0.14;
      const pop = Math.sin(recoil * Math.PI);
      cb.holder.position.copy(flight.impact).addScaledVector(forward, -pop * 0.32);
      cb.holder.position.y = flight.impact.y + pop * 0.44;
      cb.flightTilt = tiltSign * (21 * (1 - recoil) - pop * 8);
      cb.flightScale = 1 + pop * 0.1;
    } else {
      const local = (k - 0.72) / 0.28;
      const recover = 1 - Math.pow(1 - local, 3);
      cb.holder.position.lerpVectors(flight.impact, anchor, recover);
      cb.holder.position.y = THREE.MathUtils.lerp(flight.impact.y, 0, recover)
        + Math.sin(local * Math.PI) * 0.62;
      cb.flightTilt = -tiltSign * Math.sin(local * Math.PI) * 9;
      cb.flightScale = 1 + Math.sin(local * Math.PI) * 0.035;
    }

    this.rig.focusOn(k < 0.58 ? cb.holder.position : flight.impact, k < 0.58 ? 0.42 : 0.56);
    if (flight.t >= flight.dur) {
      cb.flight = null;
      cb.chargeLift = 0;
      cb.chargeTarget = 0;
      cb.flightTilt = 0;
      cb.flightScale = 1;
      cb.holder.position.copy(anchor);
    }
  }

  private buildArena(): EnvProfile {
    const theme = resolveBattleArenaTheme(this.scene);
    if (theme) {
      buildThemedBattleArena(this.root, theme);
      arenaInlay(this.root,theme);
      this.motes=atmosphere(this.root,theme.accent,theme.motif==='frost',true);
      return 'interior';
    }
    const landscape=resolveOutdoorBattleTheme(this.scene);
    const env=buildGeographicBattleArena(this.root,landscape);
    this.motes=atmosphere(this.root,landscape?.accent??0xfff8bb,env==='snow',true);
    return env;
  }

  private consider(obj: GO): void {
    if (this.combatants.has(obj) || this.hiddenBackdrops.has(obj)) return;
    if (obj.getData?.('battleUi2D') && !(obj instanceof Phaser.GameObjects.Image)) return;

    if (obj instanceof Phaser.GameObjects.Graphics) {
      if (obj.getData('pk3dBackdrop')) {
        this.hiddenBackdrops.add(obj);
        this.scene.cameras.main.ignore(obj);
      }
      return;
    }
    if (obj instanceof Phaser.GameObjects.Arc) {
      this.hiddenBackdrops.add(obj);
      this.scene.cameras.main.ignore(obj);
      return;
    }
    if (!(obj instanceof Phaser.GameObjects.Image) && !(obj instanceof Phaser.GameObjects.Sprite)) return;
    const im = obj as GO & Phaser.GameObjects.Image;
    if ((im as Phaser.GameObjects.Image).getData?.('no3d')) {
      const side = (im as Phaser.GameObjects.Image).getData?.('battleTrainer2DAnchor') as ('player' | 'enemy' | undefined);
      if ((side === 'player' || side === 'enemy') && !this.pinned2DTrainers.has(im)) {
        this.pinned2DTrainers.set(im, {
          side,
          originalX: im.x ?? 0,
          originalY: im.y ?? 0,
        });
      }
      return;
    }
    const trainerDesign = (im as Phaser.GameObjects.Image).getData?.('battleTrainer') as ('boy' | 'girl' | undefined);
    const trainerAtEnemy = !!(im as Phaser.GameObjects.Image).getData?.('battleTrainerEnemyAnchor');
    const trainerAtPlayer = !!(im as Phaser.GameObjects.Image).getData?.('battleTrainerPlayerAnchor');
    const pokemonSide = (im as Phaser.GameObjects.Image).getData?.('battlePokemonSide') as ('player' | 'enemy' | undefined);
    const trainerModelKey = (im as Phaser.GameObjects.Image).getData?.('characterModel3DKey') as string | undefined;
    if (trainerDesign || trainerAtEnemy || trainerAtPlayer) {
      const taggedGender = (im as Phaser.GameObjects.Image).getData?.('characterGender3D') as ('boy' | 'girl' | undefined);
      this.spawnTrainer(
        im,
        trainerDesign ?? taggedGender ?? (trainerModelKey?.includes('girl') ? 'girl' : 'boy'),
        trainerModelKey ?? im.texture.key,
        !!trainerDesign,
        trainerAtPlayer ? 'player' : 'enemy',
        !!(im as Phaser.GameObjects.Image).getData?.('battleChoreo'),
      );
      return;
    }
    const dw = im.displayWidth ?? 0, dh = im.displayHeight ?? 0;
    const W = this.scene.scale.width, H = this.scene.scale.height;

    if (dw >= W * 0.85 && dh >= H * 0.85) {
      this.hiddenBackdrops.add(im);
      this.scene.cameras.main.ignore(im);
      return;
    }
    if (!pokemonSide && !trainerAtEnemy && (dw < 70 || dh < 70)) return;
    const side: 'player' | 'enemy' = pokemonSide ?? (trainerAtEnemy ? 'enemy'
      : ((im.y ?? 0) < H * 0.32 || (im.x ?? 0) > W * 0.6) ? 'enemy' : 'player');
    const slot = pokemonSide || trainerAtEnemy ? 0
      : [...this.combatants.values()].filter(cb => cb.side === side).length % 2;

    const modelKey = battlePokemonModelKey(im);
    const baseTargetH = battleBaseHeight(side, im, modelKey);
    const holder = new THREE.Group();
    const shadow = makeBlobShadow(Math.min(1.5, Math.max(0.42, dw / 190)));
    shadow.visible = false;
    holder.add(shadow);

    const anchor = ANCHORS[side][slot];
    holder.position.copy(anchor);
    holder.rotation.y = side === 'player' ? Math.PI * 0.88 : Math.PI * 0.06;
    holder.visible = false;

    this.root.add(holder);
    const taggedFitted = Number(im.getData?.('battlePokemonFittedScale'));
    const initBaseScale = Number.isFinite(taggedFitted) && taggedFitted > 1e-4 ? taggedFitted : null;
    const combatant: Combatant = {
      obj: im, holder, shadow, alphaAura: null, side, slot,
      base: null, settleTimer: 0,
      lastPos: { x: im.x ?? 0, y: im.y ?? 0 }, speed: 0,
      baseSX: initBaseScale, baseSY: initBaseScale,
      lastSX: Math.abs(im.scaleX ?? 1), scaleStill: 0,
      glbKey: !trainerAtEnemy && hasModel(modelKey) && !isCompanionOnlyModel(modelKey) ? modelKey : null,
      glb: null,
      pinnedGlbKey: null,
      glbVerifyFrames: 0,
      glbHealthTimer: 0,
      rejectedGlbKey: null,
      targetH: baseTargetH,
      baseTargetH,
      anim: null,
      fainted: false,
      chargeLift: 0,
      chargeTarget: 0,
      releaseHold: 0,
      flight: null,
      flightTilt: 0,
      flightScale: 1,
      texSig: combatantSignature(im),
      fallback2D: true,
      fallbackSprite: null,
      fallbackTextureKey: null,
    };
    this.syncAlphaAuraAttachment(combatant);
    this.combatants.set(im, combatant);
    if (manifestReady() && !combatant.glbKey) this.use2DFallback(combatant);
    else this.reserve3DOnlySlot(combatant);
  }

  private refreshCombatant(cb: Combatant): boolean {
    const im = cb.obj;
    const modelKey = battlePokemonModelKey(im);
    const taggedFitted = Number(im.getData?.('battlePokemonFittedScale'));
    const nextBaseScale = Number.isFinite(taggedFitted) && taggedFitted > 1e-4 ? taggedFitted : null;
    cb.base = null;
    cb.settleTimer = 0;
    cb.baseSX = nextBaseScale; cb.baseSY = nextBaseScale; cb.scaleStill = 0;
    const shape = cb.baseTargetH > 0 ? cb.targetH / cb.baseTargetH : 1;
    cb.baseTargetH = battleBaseHeight(cb.side, im, modelKey);
    cb.targetH = cb.baseTargetH * shape;
    this.syncAlphaAuraAttachment(cb);
    const nk = hasModel(modelKey) && !isCompanionOnlyModel(modelKey) ? modelKey : null;
    if (cb.rejectedGlbKey !== modelKey) cb.rejectedGlbKey = null;
    if (nk !== cb.glbKey && (cb.glb || cb.pinnedGlbKey)) {
      this.releaseCombatantGlb(cb);
      cb.shadow.visible = false;
      cb.glbVerifyFrames = 0;
      cb.glbHealthTimer = 0;
    }
    if (!cb.glb) cb.targetH = cb.baseTargetH;
    cb.glbKey = nk;
    cb.fainted = false;
    cb.anim?.standUp();
    if (cb.glb) {
      cb.fallback2D = false;
      this.destroyFallbackSprite(cb);
      cb.shadow.visible = true;
    } else {
      this.destroyFallbackSprite(cb);
      if (!manifestReady() || nk) this.reserve3DOnlySlot(cb);
      else this.use2DFallback(cb);
    }
    return true;
  }

  private reserve3DOnlySlot(cb: Combatant): void {
    cb.fallback2D = false;
    cb.holder.visible = false;
    cb.shadow.visible = false;
    this.scene.cameras.main.ignore(cb.obj);
    this.destroyFallbackSprite(cb);
  }

  private use2DFallback(cb: Combatant): void {
    const speciesKey = cb.rejectedGlbKey ?? battlePokemonModelKey(cb.obj);
    if (!manifestReady() || hasModel(speciesKey)) {
      this.reserve3DOnlySlot(cb);
      return;
    }
    cb.fallback2D = true;
    cb.holder.visible = false;
    cb.shadow.visible = false;
    this.scene.cameras.main.ignore(cb.obj);
    this.ensureFallbackSprite(cb);
    this.syncFallback2DCombatant(cb);
  }

  private ensureFallbackSprite(cb: Combatant): void {
    if (cb.fallbackSprite?.scene) return;

    const speciesKey = cb.rejectedGlbKey ?? battlePokemonModelKey(cb.obj);
    const authored = battleFallbackSprite(speciesKey);
    const initialKey = authored && this.scene.textures.exists(authored.key)
      ? authored.key
      : cb.obj.texture.key;
    const sprite = this.scene.add.image(0, 0, initialKey)
      .setOrigin(cb.obj.originX, cb.obj.originY)
      .setDepth(cb.obj.depth)
      .setData('no3d', true);
    cb.fallbackSprite = sprite;
    cb.fallbackTextureKey = authored?.key ?? initialKey;

    if (authored && !this.scene.textures.exists(authored.key)) {
      const event = `filecomplete-image-${authored.key}`;
      this.scene.load.once(event, () => {
        if (cb.fallback2D && cb.fallbackSprite?.scene) {
          cb.fallbackSprite.setTexture(authored.key);
          this.syncFallback2DCombatant(cb);
        }
      });
      this.scene.load.image(authored.key, authored.url);
      if (!this.scene.load.isLoading()) this.scene.load.start();
    }
  }

  private destroyFallbackSprite(cb: Combatant): void {
    if (cb.fallbackSprite?.scene) cb.fallbackSprite.destroy();
    cb.fallbackSprite = null;
    cb.fallbackTextureKey = null;
  }

  private syncFallback2DCombatant(cb: Combatant, dt = 0): void {
    if (!this.active3D || !cb.fallback2D) return;
    this.ensureFallbackSprite(cb);
    const im = cb.fallbackSprite;
    if (!im?.scene) return;

    const source = cb.obj;
    const x = source.x ?? 0;
    const y = source.y ?? 0;
    const dx = x - cb.lastPos.x;
    const dy = y - cb.lastPos.y;
    cb.speed = cb.speed * 0.82 + (Math.abs(dx) + Math.abs(dy)) * 0.18;
    cb.lastPos.x = x;
    cb.lastPos.y = y;
    const visibleAndSettled = source.visible !== false && (source.alpha ?? 1) > 0.85;
    if (visibleAndSettled && Math.abs(dx) + Math.abs(dy) < 0.6) {
      cb.settleTimer += dt;
      if (cb.settleTimer > 0.25 && !cb.base) cb.base = { x, y };
    } else if (!visibleAndSettled) {
      cb.settleTimer = 0;
    }

    const camera = this.stage.camera;
    camera.updateMatrixWorld();
    const feet = this.projectionPoint.copy(cb.holder.position).project(camera);
    if (!Number.isFinite(feet.x) || !Number.isFinite(feet.y) || feet.z < -1 || feet.z > 1) {
      im.setVisible(false);
      return;
    }

    const sourceExtent = Math.max(Math.abs(source.displayWidth ?? 0), Math.abs(source.displayHeight ?? 0));
    const frameExtent = Math.max(1, im.frame.realWidth || im.width, im.frame.realHeight || im.height);
    im.setScale((sourceExtent / frameExtent) * cb.flightScale)
      .setFlipX(!!source.flipX)
      .setFlipY(!!source.flipY)
      .setAngle((source.angle ?? 0) + cb.flightTilt)
      .setAlpha(source.alpha ?? 1)
      .setVisible(source.visible !== false && (source.alpha ?? 1) > 0.001);

    const tint = source as { tintTopLeft?: number; isTinted?: boolean; tintFill?: boolean };
    if (tint.isTinted && tint.tintTopLeft !== undefined) {
      if (tint.tintFill) im.setTintFill(tint.tintTopLeft);
      else im.setTint(tint.tintTopLeft);
    } else {
      im.clearTint();
    }

    const anchorX = (feet.x + 1) * 0.5 * this.scene.scale.width;
    const anchorY = (1 - feet.y) * 0.5 * this.scene.scale.height;
    const offsetX = cb.base ? (source.x - cb.base.x) : 0;
    const offsetY = cb.base ? (source.y - cb.base.y) : 0;
    im.setPosition(
      anchorX + (im.originX - 0.5) * im.displayWidth + offsetX,
      anchorY - (1 - im.originY) * im.displayHeight + offsetY,
    );
  }

  private syncFallback2DCombatants(dt: number): void {
    for (const cb of this.combatants.values()) {
      if (cb.fallback2D) this.syncFallback2DCombatant(cb, dt);
    }
  }

  private rejectGlbModel(cb: Combatant): void {
    cb.rejectedGlbKey = cb.glbKey ?? battlePokemonModelKey(cb.obj);
    this.releaseCombatantGlb(cb);
    cb.glbKey = null;
    cb.glbVerifyFrames = 0;
    cb.glbHealthTimer = 0;
    cb.anim = null;
    cb.shadow.visible = false;
    this.reserve3DOnlySlot(cb);
  }

  private preloadBattleModels(): void {
    try {
      const scene = this.scene as Phaser.Scene & {
        enemyQueue?: Array<{ id?: number; custom?: string }>;
      };
      const keys: string[] = [];
      const queue = Array.isArray(scene.enemyQueue) ? scene.enemyQueue : [];
      const party = PartySystem.get(scene.registry).filter(entry => entry && entry.hp > 0);
      const enemyKey = (spec: { id?: number; custom?: string } | undefined) =>
        spec?.custom ?? (spec?.id ? `te-${spec.id}` : undefined);
      if (scene.scene.key === 'WildBattleScene') {
        const wildId = scene.registry.get('wildId') as string | number | undefined;
        if (typeof wildId === 'number') keys.push(`wild-${wildId}`);
        else if (wildId) keys.push(wildId);
      }
      const rounds = Math.max(party.length, queue.length);
      for (let i = 0; i < rounds && keys.length < 12; i++) {
        const mine = party[i]?.spriteKey;
        if (mine) keys.push(mine);
        const theirs = enemyKey(queue[i]);
        if (theirs) keys.push(theirs);
      }
      for (const key of keys) preloadModel(key);
    } catch (error) {
      console.warn('[engine3d] battle model preload skipped:', error);
    }
  }

  private releaseCombatantGlb(cb: Combatant): void {
    cb.anim = null;
    cb.glb?.removeFromParent();
    cb.glb = null;
    if (cb.pinnedGlbKey) {
      unpinModel(cb.pinnedGlbKey);
      cb.pinnedGlbKey = null;
    }
  }

  private releaseTrainerGlb(w: TrainerWalker): void {
    w.glb?.removeFromParent();
    w.glb = null;
    if (w.pinnedGlbKey) {
      unpinModel(w.pinnedGlbKey);
      w.pinnedGlbKey = null;
    }
  }

  private cameraFacingYaw(holder: THREE.Group): number {
    const toCamera = this.facingVector.copy(this.stage.camera.position).sub(holder.position);
    return Math.atan2(toCamera.x, toCamera.z) - holder.rotation.y;
  }

  private spawnTrainer(
    im: GO & Phaser.GameObjects.Image,
    _design: 'boy' | 'girl',
    _modelKey: string,
    _walkIn: boolean,
    side: 'player' | 'enemy',
    _choreo = false,
  ): void {
    // Keep all battle NPCs and trainers as their original authored 2D illustrations.
    im.setData?.('no3d', true);
    im.setData?.('battleTrainer2DAnchor', side);
    if (!this.pinned2DTrainers.has(im)) {
      this.pinned2DTrainers.set(im, {
        side,
        originalX: im.x ?? 0,
        originalY: im.y ?? 0,
      });
    }
  }

  private use2DTrainer(w: TrainerWalker): void {
    w.wantsGlb = false;
    w.model.group.visible = false;
    w.group.visible = false;
    if (!this.pinned2DTrainers.has(w.obj)) {
      this.pinned2DTrainers.set(w.obj, {
        side: w.side,
        originalX: w.obj.x ?? 0,
        originalY: w.obj.y ?? 0,
      });
    }
    const cam = this.scene.cameras.main as Phaser.Cameras.Scene2D.Camera & { id: number };
    const filterable = w.obj as unknown as { cameraFilter?: number };
    if (typeof filterable.cameraFilter === 'number') filterable.cameraFilter &= ~cam.id;
  }

  private updateTrainers(dt: number): void {
    for (let i = this.trainers.length - 1; i >= 0; i--) {
      const w = this.trainers[i];
      const o = w.obj;
      const alpha = o.alpha ?? 1;
      const visible = !!(o as GO).scene && o.visible !== false && alpha > 0.05;
      w.group.visible = visible;
      if (visible) w.seen = true;
      if (w.seen && (!(o as GO).scene || alpha < 0.06)) {
        this.releaseTrainerGlb(w);
        this.root.remove(w.group);
        this.trainers.splice(i, 1);
        continue;
      }
      if (!w.wantsGlb && !w.glb && !w.model.group.visible) {
        this.use2DTrainer(w);
        continue;
      }
      if (w.wantsGlb && !w.glb && manifestReady() && !hasModel(w.glbKey)) {
        // Fall back smoothly to the 2D-illustration-matched 3D CharacterModel rig!
        w.wantsGlb = false;
        w.model.group.visible = true;
      }
      if (w.wantsGlb && !w.glb && hasModel(w.glbKey)) {
        const loaded = getModel(w.glbKey);
        if (loaded && isRenderableModel(loaded.group)) {
          w.model.group.visible = false;
          const g = loaded.group;
          g.scale.setScalar(1.85);
          w.group.add(g);
          w.glb = g;
          pinModel(w.glbKey);
          w.pinnedGlbKey = w.glbKey;
          w.rig = collectRigBones(g);
          w.glbHand = w.rig?.get('handR')?.node ?? null;
        } else if (modelLoadStatus(w.glbKey) === 'failed') {
          w.wantsGlb = false;
          w.model.group.visible = true;
        }
      }

      if (w.choreo && visible) {
        const prev = w.choreoT;
        w.choreoT += dt;
        const { pose, release, ballInHand, done } = w.isChampionRoutine
          ? sampleChampionIntro(w.choreoT, prev)
          : sampleGeneralTrainerIntro(w.glbKey, w.choreoT, prev);
        const toFoe = this.facingVector
          .copy(ANCHORS[w.side === 'player' ? 'enemy' : 'player'][0]).sub(w.end);
        w.model.face(toFoe.x, toFoe.z, dt);
        if (w.glb) {
          w.glb.rotation.y = w.model.group.rotation.y;
          this.applyPoseToRig(w, pose);
          w.glb.position.y = 0;
        } else {
          w.model.setChoreo?.(pose);
        }
        if (ballInHand && !w.heldBall && !w.threwBall) this.attachBall(w);
        if (w.isChampionRoutine && w.choreoT > 2.55 && w.choreoT < 4.05) {
          this.rig.focusOn(
            this.projectionPoint.copy(w.group.position).setY(w.group.position.y + 1.25),
            1,
          );
        }
        if (release && !w.threwBall) {
          w.threwBall = true;
          this.launchBall3D(w);
        }
        if (done) w.choreo = false;
        continue;
      }
      if (visible && w.walkIn) w.t = Math.min(1, w.t + dt / 1.5);
      const e = 1 - Math.pow(1 - w.t, 3);
      w.group.position.x = THREE.MathUtils.lerp(w.start.x, w.end.x, e);
      w.group.position.z = THREE.MathUtils.lerp(w.start.z, w.end.z, e);
      const moving = visible && w.walkIn && w.t < 1;
      if (moving) w.phase += dt * 9;
      else w.phase += dt * 2.1;
      w.model.setWalk(w.phase, moving, dt);
      const facing = moving
        ? this.facingVector.copy(w.end).sub(w.start)
        : this.facingVector.copy(ANCHORS[w.side === 'player' ? 'enemy' : 'player'][0]).sub(w.end);
      w.model.face(facing.x, facing.z, dt);
    }
  }

  private applyPoseToRig(w: TrainerWalker, pose: ChoreoPose): void {
    const rig = w.rig;
    if (!rig || !w.glb) return;
    const charQ = w.glb.getWorldQuaternion(this.rigCharQuat);

    const rotate = (role: string, axis: THREE.Vector3, angle: number) => {
      const b = rig.get(role);
      if (!b || !angle) return;
      const parent = b.node.parent;
      const axisParent = this.rigAxis.copy(axis).applyQuaternion(charQ);
      if (parent) {
        axisParent.applyQuaternion(
          this.rigParentQuat.copy(parent.getWorldQuaternion(this.rigParentQuat)).invert(),
        );
      }
      this.rigDelta.setFromAxisAngle(axisParent.normalize(), angle);
      this.rigTarget.copy(b.bind).premultiply(this.rigDelta);
      b.node.quaternion.copy(this.rigTarget);
    };
    const reset = (role: string) => {
      const b = rig.get(role);
      if (!b) return;
      this.rigTarget.copy(b.bind);
      b.node.quaternion.copy(this.rigTarget);
    };

    const X = AXIS_X, Y = AXIS_Y, Z = AXIS_Z;
    reset('armR'); reset('foreR'); reset('armL'); reset('foreL');
    reset('legR'); reset('legL'); reset('spine'); reset('head');
    rotate('armR', X, pose.armRX ?? 0);
    rotate('foreR', X, pose.elbowR ?? 0);
    rotate('armL', X, pose.armLX ?? 0);
    rotate('foreL', X, pose.elbowL ?? 0);
    rotate('legR', X, pose.legRX ?? 0);
    rotate('legL', X, pose.legLX ?? 0);
    rotate('spine', Y, pose.torsoTwist ?? 0);
    rotate('head', Y, pose.headTurn ?? 0);
    void Z;
  }

  private attachBall(w: TrainerWalker): void {
    const hand = w.glbHand ?? w.model.rightHandAttach?.();
    if (!hand) return;
    const ball = makeBall('pokeball', BALL_RADIUS).group;
    ball.scale.setScalar(HELD_BALL_SCALE);
    ball.position.set(0, -0.02, 0.03);
    hand.add(ball);
    w.heldBall = ball;
  }

  private launchBall3D(w: TrainerWalker): void {
    const from = new THREE.Vector3();
    if (w.heldBall) {
      w.heldBall.getWorldPosition(from);
      w.heldBall.removeFromParent();
    } else if (w.model.rightHandWorld) {
      w.model.rightHandWorld(from);
    } else {
      from.copy(w.group.position).add(new THREE.Vector3(0, 1.15, 0));
    }
    const ball = w.heldBall ?? makeBall('pokeball', BALL_RADIUS).group;
    ball.scale.setScalar(FLIGHT_BALL_SCALE);
    ball.position.copy(from);
    this.root.add(ball);
    w.heldBall = null;

    const to = ANCHORS[w.side][0].clone().setY(BALL_TARGET_Y);
    const flat = this.facingVector.copy(to).sub(from).setY(0);
    const dist = flat.length();

    const dur = THREE.MathUtils.clamp(dist / 11, 0.3, 0.5);
    const vel = to.clone().sub(from).divideScalar(dur);
    vel.y += 0.5 * THROW_GRAVITY * dur;

    const travel = flat.normalize();
    const spinAxis = new THREE.Vector3().crossVectors(travel, new THREE.Vector3(0, 1, 0)).normalize();
    this.balls3D.push({
      mesh: ball, from, to, vel, gravity: THROW_GRAVITY, t: 0, dur,
      spinAxis: spinAxis.lengthSq() > 0.01 ? spinAxis : new THREE.Vector3(1, 0, 0),
      trail: [], trailAt: 0,
    });
  }

  private updateBalls3D(dt: number): void {
    for (let i = this.balls3D.length - 1; i >= 0; i--) {
      const b = this.balls3D[i];
      b.t += dt / b.dur;

      b.trailAt -= dt;
      if (b.t < 1 && b.trailAt <= 0) {
        b.trailAt = 0.016;
        const ghost = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 8, 6),
          new THREE.MeshBasicMaterial({
            color: 0xfff0c0, transparent: true, opacity: 0.5,
            blending: THREE.AdditiveBlending, depthWrite: false,
          }),
        );
        ghost.position.copy(b.mesh.position);
        this.root.add(ghost);
        b.trail.push(ghost);
      }
      for (let g = b.trail.length - 1; g >= 0; g--) {
        const ghost = b.trail[g];
        const mat = ghost.material as THREE.MeshBasicMaterial;
        mat.opacity -= dt * 3.4;
        ghost.scale.multiplyScalar(1 - dt * 2.2);
        if (mat.opacity <= 0.02) {
          this.root.remove(ghost);
          ghost.geometry.dispose();
          mat.dispose();
          b.trail.splice(g, 1);
        }
      }

      if (b.t >= 1) {
        this.fx.burst(b.to.clone(), 0xffe494, 1.08, 0.9);
        this.fx.burst(b.to.clone().add(new THREE.Vector3(0, 0.34, 0)), 0xf7f5ee, 0.78, 0.65);
        this.fx.burst(b.to.clone().add(new THREE.Vector3(0, 0.68, 0)), 0xff9b4a, 0.56, 0.5);
        this.root.remove(b.mesh);
        for (const ghost of b.trail) this.root.remove(ghost);
        this.balls3D.splice(i, 1);
        continue;
      }

      const tt = b.t * b.dur;
      b.mesh.position.copy(b.from).addScaledVector(b.vel, tt);
      b.mesh.position.y -= 0.5 * b.gravity * tt * tt;
      b.mesh.rotateOnAxis(b.spinAxis, dt * 34);
    }
  }

  private syncPinned2DTrainers(): void {
    if (!this.active3D || !this.pinned2DTrainers.size) return;
    const camera = this.stage.camera;
    camera.updateMatrixWorld();
    for (const [im, pinned] of this.pinned2DTrainers) {
      if (!im.scene) {
        this.pinned2DTrainers.delete(im);
        continue;
      }
      const feet = this.projectionPoint.copy(ANCHORS[pinned.side][0]).project(camera);
      if (!Number.isFinite(feet.x) || !Number.isFinite(feet.y) || feet.z < -1 || feet.z > 1) continue;
      const anchorX = (feet.x + 1) * 0.5 * this.scene.scale.width;
      const anchorY = (1 - feet.y) * 0.5 * this.scene.scale.height;
      const originX = Number.isFinite(im.originX) ? im.originX : 0.5;
      const originY = Number.isFinite(im.originY) ? im.originY : 0.5;
      const dx = Number(im.getData?.('pin2DOffsetX')) || 0;
      const dy = Number(im.getData?.('pin2DOffsetY')) || 0;
      im.setPosition(
        anchorX + (originX - 0.5) * (im.displayWidth ?? 0) + dx,
        anchorY - (1 - originY) * (im.displayHeight ?? 0) + dy,
      );
    }
  }

  update(dt: number): void {
    if (!this.built) return;
    this.weatherFx?.update(dt);
    if (this.pendingObjects.size) {
      const ready = [...this.pendingObjects];
      this.pendingObjects.clear();
      for (const obj of ready) {
        if (obj.scene) this.consider(obj);
      }
    }
    this.time += dt;
    this.motes?.(this.time);
    tickArenaAnimations(this.root, this.time);
    if (this.slowTime > 0) {
      this.slowTime -= dt;
      dt *= 0.22;
    }
    this.fx.update(dt * BATTLE_PACING.threeDEffectTimeScale);
    this.updateTrainers(dt);
    this.updateBalls3D(dt);
    for (let i = this.pendingBursts.length - 1; i >= 0; i--) {
      const p = this.pendingBursts[i];
      p.t -= dt * BATTLE_PACING.threeDEffectTimeScale;
      if (p.t <= 0) {
        this.fx.physicalImpact(p.at, p.moveType, p.moveName, p.color, p.power, p.eff);
        this.rig.addShake(p.eff > 1 ? 0.7 : 0.45);
        this.pendingBursts.splice(i, 1);
      }
    }

    const dead: GO[] = [];
    for (const cb of this.combatants.values()) {
      const o = cb.obj;
      if (!o.scene) { dead.push(o); continue; }

      const sig = combatantSignature(o);
      if (sig !== cb.texSig) {
        cb.texSig = sig;
        this.refreshCombatant(cb);
      }
      this.syncAlphaAuraAttachment(cb);

      const modelKey = battlePokemonModelKey(cb.obj);
      if (!cb.glbKey && !cb.glb && cb.rejectedGlbKey !== modelKey
          && hasModel(modelKey) && !isCompanionOnlyModel(modelKey)) {
        cb.glbKey = modelKey;
      }

      if (cb.glbKey && !cb.glb) {
        const loaded = getModel(cb.glbKey);
        if (loaded && isRenderableModel(loaded.group)) {
          const model = loaded.group;
          noteBattleExtent(cb.glbKey, loaded.extent);
          if (cb.side === 'player') {
            const dir = this.facingVector.copy(ANCHORS.enemy[0]).sub(ANCHORS.player[cb.slot]);
            model.rotation.y = Math.atan2(dir.x, dir.z) - cb.holder.rotation.y + battleYawOffset(cb.glbKey, 'player');
          } else {
            model.rotation.y = this.cameraFacingYaw(cb.holder) + battleYawOffset(cb.glbKey);
          }
          cb.glb = model;
          cb.baseTargetH = battleBaseHeight(cb.side, cb.obj, cb.glbKey);
          cb.targetH = clampBattleHeadroom(
            cb.side,
            cb.baseTargetH * battleShapeScale(cb.glbKey, loaded.extent),
            cb.glbKey,
            loaded.extent,
          );
          cb.holder.add(model);
          pinModel(cb.glbKey);
          cb.pinnedGlbKey = cb.glbKey;
          this.stage.requestMeshPreparation();
          const hoverAltitude = battle3DHoverAltitude(cb.glbKey);
          cb.anim = new CreatureAnimator(model, loaded.animations);
          cb.anim.setBase(hoverAltitude);
          cb.anim.setFacing(model.rotation.y);
          cb.anim.entrance(Boolean(cb.obj.getData?.('battleBossThreat')));
          cb.shadow.scale.setScalar(hoverAltitude > 0 ? Math.max(0.62, 1 - hoverAltitude * 0.26) : 1);
          cb.fallback2D = false;
          this.destroyFallbackSprite(cb);
          cb.holder.visible = true;
          cb.shadow.visible = true;
          cb.glbVerifyFrames = 2;
          cb.glbHealthTimer = 0;
        } else if (loaded) {
          this.rejectGlbModel(cb);
        } else if (modelLoadStatus(cb.glbKey) === 'failed') {
          this.rejectGlbModel(cb);
        }
      }

      this.updateCombatantStageMotion(cb, dt);
      if (!cb.glb) {
        this.fx.removePersistentStatus(cb.holder);
        this.animateAlphaAura(cb, false);
        if (!manifestReady() || cb.glbKey || hasModel(modelKey)) {
          if (cb.fallback2D) this.reserve3DOnlySlot(cb);
        } else if (!cb.fallback2D) {
          this.use2DFallback(cb);
        }
        continue;
      }

      const x = o.x ?? 0, y = o.y ?? 0;
      const dx = x - cb.lastPos.x, dy = y - cb.lastPos.y;
      cb.speed = cb.speed * 0.82 + (Math.abs(dx) + Math.abs(dy)) * 0.18;
      cb.lastPos.x = x;
      cb.lastPos.y = y;

      const vis = (o.visible !== false) && ((o.alpha ?? 1) > 0.85);
      if (vis && Math.abs(dx) + Math.abs(dy) < 0.6) {
        cb.settleTimer += dt;
        if (cb.settleTimer > 0.25 && !cb.base) cb.base = { x, y };
      } else if (!vis) {
        cb.settleTimer = 0;
      }

      const taggedSX = Number(o.getData?.('battlePokemonFittedScale'));
      if (Number.isFinite(taggedSX) && taggedSX > 1e-4) {
        cb.baseSX = taggedSX;
        cb.baseSY = taggedSX;
      }
      const curSX = Math.abs(o.scaleX ?? 1);
      if (Math.abs(curSX - cb.lastSX) < 1e-4 && (o.alpha ?? 1) > 0.85 && o.visible !== false) {
        cb.scaleStill += dt;
        if (cb.scaleStill > 0.25 && cb.baseSX === null && curSX > 1e-4) {
          cb.baseSX = curSX;
          cb.baseSY = Math.abs(o.scaleY ?? 1) || curSX;
        }
      } else {
        cb.scaleStill = 0;
      }
      cb.lastSX = curSX;
      const relX = cb.baseSX ? Math.min(3, Math.max(0.2, curSX / cb.baseSX)) : 1;
      const relY = cb.baseSY ? Math.min(3, Math.max(0.2, Math.abs(o.scaleY ?? 1) / cb.baseSY)) : 1;
      const uniformRel = (relX + relY) / 2;
      if (cb.side === 'enemy') {
        cb.anim?.setFacing(this.cameraFacingYaw(cb.holder) + battleYawOffset(cb.glbKey ?? battlePokemonModelKey(cb.obj)));
      }
      const down = (o.alpha ?? 1) < 0.5 || o.visible === false;
      if (down && !cb.fainted && cb.base && !this.captures.has(cb)) {
        cb.fainted = true;
        cb.anim?.faint();
        for (const other of this.combatants.values()) {
          if (other.side !== cb.side && !other.fainted) this.scene.time.delayedCall(900, () => other.anim?.cheer());
        }
        playPokemonCry(this.scene, cb.glbKey ?? battlePokemonModelKey(cb.obj), 'faint', {
          isAlpha: Boolean(cb.obj.getData?.('battleBossThreat')),
          pan: cb.side === 'player' ? -0.35 : 0.35,
        });
      }
      if (!down && cb.fainted) {
        cb.fainted = false;
        cb.anim?.standUp();
      }
      if (cb.anim) {
        const foe = (this.scene as unknown as Record<string, { hp?: number; maxHp?: number } | undefined>)[cb.side];
        cb.anim.setCondition(cb.targetH, foe?.maxHp ? (foe.hp ?? 0) / foe.maxHp : 1);
        cb.anim.update(dt, cb.targetH * uniformRel);
      }
      if (cb.glbVerifyFrames > 0) {
        if (!isRenderableModel(cb.glb)) {
          this.rejectGlbModel(cb);
          continue;
        }
        --cb.glbVerifyFrames;
      }
      cb.glb.visible = (o.alpha ?? 1) > 0.05;

      cb.holder.visible = (o.visible !== false) && ((o.alpha ?? 1) > 0.02);
      cb.shadow.visible = cb.holder.position.y < 0.5;
      this.animateAlphaAura(cb, cb.holder.visible && !down && cb.holder.position.y < 0.45);
      this.fx.syncPersistentStatus(
        cb.holder,
        this.combatantStatus(cb),
        cb.targetH * uniformRel,
        cb.holder.visible && !down,
      );
    }
    this.updateCaptures();
    for (const d of dead) {
      const cb = this.combatants.get(d);
      if (cb) {
        this.endCapture(cb);
        this.fx.removePersistentStatus(cb.holder);
        this.disposeAlphaAura(cb);
        this.releaseCombatantGlb(cb);
        this.destroyFallbackSprite(cb);
        this.root.remove(cb.holder);
        this.combatants.delete(d);
      }
    }

    const cam = this.scene.cameras?.main as unknown as { shakeEffect?: { isRunning?: boolean } } | undefined;
    if (cam?.shakeEffect?.isRunning) this.rig.addShake(0.4);

    const orbitYaw = Number(this.scene.registry.get('battleCameraOrbitYaw') ?? 0);
    const orbitPitch = Number(this.scene.registry.get('battleCameraOrbitPitch') ?? 0);
    this.rig.setBattleOrbit(orbitYaw, orbitPitch);
    this.rig.update(dt, null);
    this.syncFallback2DCombatants(dt);
    this.syncPinned2DTrainers();
  }

  restore2D(): void {
    this.active3D = false;
    const cam = this.scene.cameras?.main as (Phaser.Cameras.Scene2D.Camera & { id: number }) | undefined;
    const unhide = (o: GO) => {
      const filterable = o as unknown as { cameraFilter?: number };
      if (cam && typeof filterable.cameraFilter === 'number') filterable.cameraFilter &= ~cam.id;
    };
    for (const cb of this.combatants.values()) unhide(cb.obj);
    for (const cb of this.combatants.values()) cb.fallbackSprite?.setVisible(false);
    for (const w of this.trainers) unhide(w.obj);
    for (const b of this.hiddenBackdrops) unhide(b);
    for (const [im, pinned] of this.pinned2DTrainers) {
      im.setPosition(pinned.originalX, pinned.originalY);
    }
  }

  apply3D(): void {
    this.active3D = true;
    const cam = this.scene.cameras?.main;
    if (!cam) return;
    for (const cb of this.combatants.values()) {
      cam.ignore(cb.obj);
      if (cb.fallback2D) this.syncFallback2DCombatant(cb);
    }
    for (const w of this.trainers) {
      if (!this.pinned2DTrainers.has(w.obj)) cam.ignore(w.obj);
    }
    for (const b of this.hiddenBackdrops) cam.ignore(b);
  }
}
