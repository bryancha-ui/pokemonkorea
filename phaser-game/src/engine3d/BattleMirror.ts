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
import { MoveFX3D } from './MoveFX3D';
import { RainFX, SandstormFX, SnowFX, SunFX, type WeatherFX3D } from './WeatherFX3D';
import { makeBlobShadow, makePokeBallProp } from './Props';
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

// ── Battle mirror ────────────────────────────────────────────────────────────
// Turns the existing 2D battle scenes into a cinematic 3D arena without
// touching battle logic. A Pokémon remains its authored 2D image until its
// local GLB is fully loaded and validated; there is no sprite extrusion or
// code-built creature substitute. All battle UI stays 2D on top.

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
  side: 'player' | 'enemy';
  slot: number;
  base: { x: number; y: number } | null;
  settleTimer: number;
  lastPos: { x: number; y: number };
  speed: number;
  /** the sprite's scale at adoption — later tweened scales are applied as ratios. */
  baseSX: number | null; baseSY: number | null;
  lastSX: number; scaleStill: number;
  /** Local production GLB support. */
  glbKey: string | null;
  glb: THREE.Group | null;
  /** Cache key whose shared GPU resources back the currently attached clone. */
  pinnedGlbKey: string | null;
  glbVerifyFrames: number;
  glbHealthTimer: number;
  rejectedGlbKey: string | null;
  targetH: number;
  /** targetH before the attached GLB's proportion correction. */
  baseTargetH: number;
  /** battle motion driver (clip playback or procedural) */
  anim: CreatureAnimator | null;
  fainted: boolean;
  chargeLift: number;
  chargeTarget: number;
  /** Grace window between a two-turn move's release message and its attack FX.
   *  Airborne users stay aloft during this hand-off instead of snapping down. */
  releaseHold: number;
  /** Holder-level Fly path, shared by GLB battlers and projected 2D fallbacks. */
  flight: FlightStrike | null;
  flightTilt: number;
  flightScale: number;
  /** texture signature — rebuilt when the game swaps the sprite's texture
   *  (async PokeAPI art arriving, party switches). */
  texSig: string;
  /** A readable Phaser sprite stays on top until a validated GLB is ready. */
  fallback2D: boolean;
  /** Dedicated screen-space copy. The battle-owned sprite remains untouched so
   *  its tweens, switching and damage logic continue to be the source of truth. */
  fallbackSprite: Phaser.GameObjects.Image | null;
  fallbackTextureKey: string | null;
}

const ANCHORS = {
  // Slot 1 stays beside slot 0: intro portraits hand the spot to the Pokémon,
  // so both must occupy the same stage position. Nudged forward in -Z so even
  // broad/long player Pokémon keep their full lower body and shadow cleanly
  // visible on the battlefield above the Y=600 bottom dialogue panel.
  player: [new THREE.Vector3(-1.78, 0, 0.42), new THREE.Vector3(-2.02, 0, 0.58)],
  enemy:  [new THREE.Vector3(2.0, 0, -2.4), new THREE.Vector3(2.25, 0, -2.6)],
};

// These attacks own a staged 3D contact beat. Their target reaction must come
// from the effect's impact callback, not the generic special-cast midpoint.
const TIMED_SPECIAL_MOVES = new Set([
  'soul ferry deluge', 'royal kiln roar', 'ice beam', 'hydro pump', 'shadow ball', 'air slash',
  'flamethrower', 'ember', 'flame burst', 'fire blast',
  'psychic', 'psybeam', 'psyshock', 'confusion', 'dark pulse', 'hex', 'ominous wind',
  'bug buzz', 'hyper voice', 'supersonic', 'energy ball', 'mega drain', 'giga drain', 'absorb', 'grave bloom',
  'sludge bomb', 'venoshock', 'moonblast', 'dazzling gleam', 'fairy wind', 'draining kiss',
  'draco meteor', 'dragon pulse', 'dragon breath', 'blizzard', 'powder snow', 'aurora beam',
  'thunderbolt',
]);

// A few species are intentionally much larger than the normalised battle
// silhouette. The 2D fit already enlarges their sprite, but the 3D mirror
// clamps source-image size so high-resolution art cannot become enormous.
// Restore the authored stage presence after that safety clamp.
const BATTLE_SIZE_OVERRIDES: Record<string, number> = {
  // Nabihalmang's wingspan was crowding the opposing battler in the 3D arena;
  // keep the 2D battle art unchanged and use a smaller 3D stage size. On the
  // player's mark — which sits 5.2 units from the camera against the enemy's
  // 9.5 — 1.05 still measured 860px wide on a 1280px canvas, roughly double a
  // normal battler, so the moth filled the left half of the screen.
  // Raised from 0.82 after playtest feedback that the moth read too small.
  nabihalmang: 1.0,
  palmcockatoo: 1.45,
  bosongnun: 0.72,
  yeomtaeja: 0.78,
  thanatoat: 1.20,
  banderado: 1.22,
  pipetiger: 0.9,   // 염흥왕 — 3D silhouette read too big; ~0.8× the old 1.12
  // Large armoured dragon/ship silhouette; keep its lightweight local GLB
  // imposing without letting the cannon overlap the opposing combatant.
  turtleship: 1.28,
  // Liepard's long, low body occupies much less screen area than its normalized
  // height suggests. Counter the borrowed-model 0.6 reduction so it reads at
  // the same stage presence as other medium-sized evolved Pokémon.
  '510': 1.65,
  // Keep the official-model reduction, then enlarge the resulting Garchomp by
  // exactly 1.5×. This raises its final target from ~0.7565 to ~1.1348 without
  // changing the size of any other borrowed Pokémon model.
  '445': (spriteScale('445') / 1.15) * GARCHOMP_BATTLE_MULTIPLIER,
};

/** A few third-party GLBs use a different authored forward axis. Values rotate
 * that raw axis onto the battle mirror's conventional +Z/front direction. */
const BATTLE_YAW_OVERRIDES_DEG: Readonly<Record<string, number>> = {
  // Onix's rig runs tail→head primarily along -X, so without this correction
  // its head points screen-left when the enemy-facing camera yaw is applied.
  '95': 90,
  // Milotic's coiled body read too straight-on; angle to a 3/4 diagonal pose
  // so its face, eyebrow fins, and serpentine coils are clearly readable.
  '350': -34,
  // Rayquaza's coiled sky-dragon silhouette reads with far more mass at a 3/4 turn.
  '384': -28,
  // Primarina's broad mane and seal-like silhouette read flat head-on. Turn it
  // toward a three-quarter profile while retaining eye contact with the arena.
  '730': 35,
  // Reveal the side planes of Chatty Scream's mask and body instead of showing
  // the local model as a completely flat, front-facing silhouette.
  chattyscream: 30,
  // Keep both eyes and the long diving silhouette readable to the camera.
  kingfisher: 24,
  // 모란새's peacock train is its whole design. Its GLB now keeps the head on
  // +Z (so the overworld follower walks head-first instead of crab-walking);
  // battle turns it into a side profile with the head toward the opponent.
  moransae: -75,
  // 미끄래곤 (Goodra) read flat head-on; show it in a three-quarter view.
  '706': 35,
  // 풍백's 2D art is a side-profile swallow; a three-quarter turn keeps the
  // regenerated model's wings and forked tail reading like that artwork.
  poongbaek: -45,
  // 비얌마담's sculpted face and red-gold eye sit on her -X/+Z three-quarter
  // side while +X is covered by dark curls; override the automatic -40° turn
  // so her face and hat silhouette clearly face the player and battle camera.
  feldaconda: 58,
};

/** Player-side yaw adjustments for side-profile / broad-wingspan GLBs whose
 *  default player→enemy heading otherwise aligns their thin plane edge-on with
 *  the foreground battle camera. */
const BATTLE_PLAYER_YAW_OVERRIDES_DEG: Readonly<Record<string, number>> = {
  squirrel2: 52,
  // 해남익룡's GLB head is on +Z; turn the player side into a profile whose
  // beak points toward the opponent instead of out at the camera.
  mperodactyl: -40,
  // Angle player-side 비얌마담 into an over-the-shoulder 3/4 battle stance so
  // her face and glowing eye peek clearly out beneath her wide dark hat brim.
  feldaconda: -34,
};

// Borrowed Pokémon-3D-API models are authored large and read oversized in the
// arena next to the game's own species, so trim every one of them to this
// fraction of its computed battle height. Named/authored models are unaffected.
const BORROWED_API_BATTLE_SCALE = 0.6;

function battleSizeOverride(textureKey: string): number {
  const borrowed = isBorrowedApiModel(textureKey) ? BORROWED_API_BATTLE_SCALE : 1;
  const explicit = BATTLE_SIZE_OVERRIDES[normalizeKey(textureKey)];
  if (explicit) return battle3DSizeScale(textureKey, explicit * borrowed);
  // The GLB pipeline deliberately clamps raw display-height influence
  // to 1.15. Restore the remainder of the authored species multiplier so large
  // Pokémon such as Garchomp and Tyranitar stay imposing in 3D as well as 2D.
  // The shared finalizer then trims species whose old 2D compensation would
  // otherwise turn a new GLB into a screen-filling model.
  // Original species without an individually authored size follow their
  // evolution stage, so a first form no longer stands as tall as a legendary.
  // A manifest `scale` is itself a hand-authored height and is left alone.
  const staged = borrowed === 1 && modelNormalizedHeight(textureKey) === 1
    ? customStage3DScale(textureKey)
    : undefined;
  const proposed = staged ?? Math.max(1, spriteScale(textureKey) / 1.15) * borrowed;
  return battle3DSizeScale(textureKey, proposed);
}

/** Proportion correction for a loaded GLB. Species tuned by hand in either
 *  size table, and borrowed API rigs (already span-limited and trimmed), keep
 *  exactly their authored presentation. */
function battleShapeScale(textureKey: string, extent: ModelExtent | undefined): number {
  if (BATTLE_SIZE_OVERRIDES[normalizeKey(textureKey)] || isBorrowedApiModel(textureKey)) return 1;
  return battle3DShapeScale(textureKey, extent);
}

/** Stage height before the per-model proportion correction.
 *  Derived deterministically from species + boss flag so a Pokémon (#430 Honchkrow
 *  etc.) renders at the exact same physical stature regardless of which trainer,
 *  roster slot, battle scene, or 2D placeholder state sent it out. The player
 *  mark sits closer to the camera (~6.4 m vs ~10.0 m), so 1.38 vs 1.92 balances
 *  foreground perspective so player and opponent creatures read at equal size. */
function battleBaseHeight(side: 'player' | 'enemy', obj: GO | undefined, textureKey: string): number {
  const bossMult = obj?.getData?.('battleBossThreat') ? 1.22 : 1.0;
  return (side === 'enemy' ? 1.92 : 1.38)
    * bossMult
    * battleSizeOverride(textureKey);
}

// Camera-frustum ceiling (world Y at each anchor) so towering bosses and
// hovering dragons always keep full head/crest clearance inside the 16:9 / mobile
// battle frame — including during idle bobbing and attack camera punch-ins.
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

// Every GLB's +Z front is turned straight at the battle camera. That is right
// for upright, face-forward designs, but a long quadruped, serpent or dragon
// seen exactly head-on collapses into a thin sliver (Tauros, Houndoom,
// Gyarados, 창해미르 measured 2–5× deeper than wide). Mainline battles show such
// bodies in a three-quarter view, head angled toward the player's side, so
// elongated models get that turn automatically. Explicit overrides still win.
const ELONGATED_DEPTH_RATIO = 1.5;
const ELONGATED_THREE_QUARTER_DEG = -40;
const ELONGATED_MAX_ASPECT = 3.0;
const autoYawDeg = new Map<string, number>();

/** Record the automatic three-quarter turn for a loaded model's proportions. */
function noteBattleExtent(textureKey: string, extent: ModelExtent | undefined): void {
  const k = normalizeKey(textureKey);
  if (!extent || !(extent.x > 0)) return;
  if (extent.z / extent.x < ELONGATED_DEPTH_RATIO) { autoYawDeg.set(k, 0); return; }
  // Very long serpents (Rayquaza, Steelix) would become five or six times wider
  // than tall at the full turn and run off the arena, so ease the angle until
  // the silhouette stays within a sane width-to-height ratio.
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
  // The automatic turn is a presentation of the opponent toward the camera;
  // the player's own Pokémon keeps squarely facing its target.
  const auto = side === 'enemy' ? autoYawDeg.get(k) : undefined;
  return THREE.MathUtils.degToRad(BATTLE_YAW_OVERRIDES_DEG[k] ?? auto ?? 0);
}

function combatantSignature(im: Phaser.GameObjects.Image): string {
  return `${im.texture.key}:${im.frame?.name ?? 0}:${battlePokemonModelKey(im)}`;
}

// Battle trainers share their side's Pokémon anchor, then retire when the
// portrait alpha fades for the send-out. Rival trainers walk in from behind.
// A Poké Ball is a fist-sized object. The held ball is parented inside the
// figure (which spawnTrainer scales by 1.6), the thrown one is in world space —
// these two numbers are the same real size expressed in those two spaces.
// Where the thrown ball is aimed and how hard gravity pulls it. Stylised, not
// physical: a short flight needs a stronger g for the drop to read at all.
// How far a throwing trainer steps back off the anchor his Pokémon will take.
const THROW_STANDBACK = 1.35;
const BALL_TARGET_Y = 0.95;
const THROW_GRAVITY = 15;

const HELD_BALL_SCALE = 0.38;
const FLIGHT_BALL_SCALE = 0.6;

const TRAINER_START = {
  player: new THREE.Vector3(-3.35, 0, 3.05),
  enemy: new THREE.Vector3(3.4, 0, -4.7),
};

interface TrainerWalker {
  obj: GO & Phaser.GameObjects.Image; // the 2D intro portrait whose alpha drives the walk
  model: PlayerModel;
  group: THREE.Group;
  t: number;               // walk-in progress 0..1
  phase: number;           // leg-swing phase
  seen: boolean;           // portrait has been visible at least once
  walkIn: boolean;         // rival enters; other major trainers hold the anchor
  side: 'player' | 'enemy';
  start: THREE.Vector3;
  end: THREE.Vector3;
  /** Champions run a keyframed stage routine instead of the walk cycle. */
  choreo: boolean;
  choreoT: number;
  threwBall: boolean;
  /** The ball rides his hand through the windup, then detaches at release. */
  heldBall: THREE.Group | null;
  /** A rigged GLB replaces the primitive figure when one is vendored for this
   *  character. The same restrained authored poses drive both versions. */
  glb: THREE.Group | null;
  glbHand: THREE.Object3D | null;
  wantsGlb: boolean;
  glbKey: string;
  pinnedGlbKey: string | null;
  /** Rig bones by role, with the bind rotation each authored pose is applied
   *  relative to. */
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
  /** Fraction of the combatant's height to target (0 = feet, 1 = top). */
  heightRatio?: number;
}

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


// ── Rigged-character posing ──────────────────────────────────────────────────
// Meshy's auto-rig ships mixamo-style bone names. Map the roles the authored
// choreography needs; anything missing is simply skipped, so a rig with a
// different naming scheme degrades instead of throwing.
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
  // Phaser adds factory-created objects to the display list before the caller's
  // fluent setup runs. Defer classification until the next frame so Graphics
  // have their draw commands and Images have final no3d tags/sizing.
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
  private onChargeFx: (d: ChargeFxRequest) => void;
  private onWeather: (w: unknown) => void;
  /** Exactly one world-space weather system follows the authoritative battle
   * state. Replacing it atomically prevents rain/snow/sand particles leaking
   * into the next weather or the next battle. */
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
    primeManifest();                 // local production GLB models, if the game ships any
    this.preloadBattleModels();
    stage.setEnvironment(this.buildArena());
    rig.setMode('battle');
    this.fx = new MoveFX3D(this.root);
    this.onMoveFx = (d) => {
      // Give the move callout a brief anticipation beat before the visible
      // action, matching the cadence of the production battle reference.
      scene.time.delayedCall(BATTLE_PACING.effectWindupMs, () => this.handleMoveFx(d));
    };
    this.onScreenTarget = (d) => this.projectCombatantToScreen(d);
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

      // Fly's release message precedes playMoveFX by 300 ms. Keep the user at
      // altitude across that gap; handleMoveFx replaces this hold with the dive.
      // The timeout is also a safe landing path when the released move misses.
      cb.chargeTarget = Math.max(2.9, cb.chargeLift);
      cb.releaseHold = 0.9;
      if (moveKey === 'fly') this.fx.flyWindup(cb.holder.position.clone(), cb.targetH);
      this.rig.focusOn(cb.holder.position, 0.72);
    };
    this.onWeather = (w) => this.setWeather(String(w ?? 'clear'));
    scene.events.on('pk3d-movefx', this.onMoveFx);
    scene.events.on('pk3d-screen-target', this.onScreenTarget);
    scene.events.on('pk3d-chargefx', this.onChargeFx);
    scene.events.on('pk3d-weather', this.onWeather);
    this.onAdded = (obj) => this.pendingObjects.add(obj as GO);
    scene.events.on('addedtoscene', this.onAdded);
    for (const obj of scene.children.list) this.consider(obj as GO);
    this.built = true;
  }

  /** Apply volumetric field weather and matching 3D sky/light grading. */
  private setWeather(w: string): void {
    const weather = /^(clear|rain|sun|sand|snow)$/.test(w) ? w as 'clear' | 'rain' | 'sun' | 'sand' | 'snow' : 'clear';
    if (weather === this.weather) return;
    this.weather = weather;
    this.stage.setBattleWeather(weather);
    this.clearWeatherFx();

    // Keep every weather present on mobile while reducing only particle count.
    // The sky, lighting, fog and animation remain identical across tiers.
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

  destroy(): void {
    this.scene.events.off('addedtoscene', this.onAdded);
    this.scene.events.off('pk3d-movefx', this.onMoveFx);
    this.scene.events.off('pk3d-screen-target', this.onScreenTarget);
    this.scene.events.off('pk3d-chargefx', this.onChargeFx);
    this.scene.events.off('pk3d-weather', this.onWeather);
    this.clearWeatherFx();
    this.fx.clearPersistentStatuses();
    for (const cb of this.combatants.values()) {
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

  /** Read the authoritative Pokemon object used by each battle-scene variant.
   *  TypeScript private fields are ordinary properties at runtime, so this
   *  keeps the visual mirror decoupled from battle rules and scene subclasses. */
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

  /** Return the live Phaser-screen position of a point on a 3D combatant. */
  private projectCombatantToScreen(d: ScreenTargetRequest): void {
    if (!this.active3D) return;        // an unmirrored transition keeps its own UI
    const cb = this.combatants.get(d.target);
    if (!cb) return;                  // unmirrored objects keep their own fallback

    const p = this.projectionPoint.copy(cb.holder.position);
    const hoverY = cb.glbKey ? battle3DHoverAltitude(cb.glbKey) : 0;
    const heightRatio = Math.min(1, Math.max(0, d.heightRatio ?? 0.52));
    p.y += hoverY + cb.targetH * heightRatio;  // aim at the airborne/grounded torso

    const camera = this.stage.camera;
    camera.updateMatrixWorld();
    p.project(camera);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.z < -1 || p.z > 1) return;

    d.x = (p.x + 1) * 0.5 * this.scene.scale.width;
    d.y = (1 - p.y) * 0.5 * this.scene.scale.height;
  }

  /** Mirror a 2D move as a 3D effect: special = orb projectile with an arc,
   *  physical = impact burst timed to the (already-mirrored) lunge. */
  private handleMoveFx(d: {
    attacker: GO; target: GO; color: number; category: string;
    moveType?: string; moveName?: string; power?: number; effectiveness: number;
  }): void {
    const atk = this.combatants.get(d.attacker);
    const tgt = this.combatants.get(d.target);
    if (!atk || !tgt) return;
    const atkHover = atk.glbKey ? battle3DHoverAltitude(atk.glbKey) : 0;
    const tgtHover = tgt.glbKey ? battle3DHoverAltitude(tgt.glbKey) : 0;
    const from = atk.holder.position.clone(); from.y += 1.0 + atkHover;
    const to = tgt.holder.position.clone(); to.y += 0.9 + tgtHover;
    const dir = tgt.holder.position.clone().sub(atk.holder.position);
    const category = (d.category === 'special' || d.category === 'status' ? d.category : 'physical') as MoveCategory;
    // Stronger moves swing harder; PokeAPI power tops out around 120.
    const powerScale = 0.7 + Math.min(1.2, (d.power ?? 60) / 100) * 0.6;
    const moveKey = (d.moveName ?? '').toLowerCase().replace(/-/g, ' ').trim();
    const isCloseCombat = category === 'physical' && moveKey === 'close combat';

    if (category === 'physical' && moveKey === 'fly') {
      this.startFlightStrike(atk, tgt);
      atk.anim?.flightAttack(dir, powerScale);
      this.rig.focusOn(atk.holder.position, 0.86);
      this.fx.flyDive(from, to, d.color, d.power ?? 90, d.effectiveness, () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.42 : 1.12);
        this.rig.focusOn(tgt.holder.position, 0.94);
        this.rig.addShake((d.effectiveness > 1 ? 0.92 : 0.68));
      });
      return;
    }

    if (isCloseCombat) {
      atk.anim?.comboAttack(dir, powerScale);
      this.rig.focusOn(tgt.holder.position, 0.9);
      this.fx.closeCombatCombo(from, to, d.color, d.power ?? 120, d.effectiveness, (index) => {
        tgt.anim?.hit(index === 3 ? 1.35 : 0.72 + index * 0.08);
        this.rig.focusOn(tgt.holder.position, index === 3 ? 0.9 : 0.72);
        this.rig.addShake((index === 3 ? 0.72 : 0.32) * (d.effectiveness > 1 ? 1.25 : 1));
      });
      return;
    }

    if (category === 'physical' && (moveKey === 'rock throw' || moveKey === 'rock tomb')) {
      atk.anim?.attack('special', dir, powerScale);
      this.rig.focusOn(tgt.holder.position, 0.86);
      const onRockImpact = () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.38 : 1.08);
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
      atk.anim?.attack('special', dir, powerScale);
      this.rig.focusOn(tgt.holder.position, 0.82);
      const onRockImpact = () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.35 : 1.05);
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
      // Draining Kiss is a charming forward kiss-lunge + vitality siphon,
      // distinct from Moonblast's stationary overhead moonbeam.
      atk.anim?.attack('physical', dir, powerScale * 0.88);
      this.rig.focusOn(atk.holder.position, 0.72);
      this.fx.playSpecial(from, to, d.moveType ?? 'fairy', d.moveName ?? 'Draining Kiss', d.color,
        d.power ?? 50, d.effectiveness, () => {
          tgt.anim?.hit(d.effectiveness > 1 ? 1.25 : 0.95);
          this.rig.focusOn(tgt.holder.position, 0.84);
          this.rig.addShake(d.effectiveness > 1 ? 0.62 : 0.44);
          this.scene.time.delayedCall(260, () => {
            if (atk.holder.parent) this.rig.focusOn(atk.holder.position, 0.68);
          });
        });
      return;
    }

    if (category === 'special' && TIMED_SPECIAL_MOVES.has(moveKey)) {
      atk.anim?.attack('special', dir, powerScale);
      this.rig.focusOn(atk.holder.position, 0.72);
      this.fx.playSpecial(from, to, d.moveType ?? 'normal', d.moveName ?? 'Move', d.color,
        d.power ?? 80, d.effectiveness, () => {
          tgt.anim?.hit(d.effectiveness > 1 ? 1.3 : 1);
          this.rig.focusOn(tgt.holder.position, 0.86);
          this.rig.addShake(d.effectiveness > 1 ? 0.72 : 0.52);
        });
      return;
    }

    // Damaging moves act out an attack and impact. Utility moves instead hold
    // on the affected Pokémon so a heal/rank aura never looks like self-damage.
    if (category !== 'status') {
      atk.anim?.attack(category, dir, powerScale, () => {
        tgt.anim?.hit(d.effectiveness > 1 ? 1.3 : 1);
        this.rig.focusOn(tgt.holder.position, 0.7);
        this.rig.addShake(d.effectiveness > 1 ? 0.7 : 0.45);
      });
    } else {
      this.rig.focusOn(atk.holder.position, 0.5);
    }

    if (category === 'special') {
      this.fx.playSpecial(from, to, d.moveType ?? 'normal', d.moveName ?? 'Move', d.color, d.power ?? 60, d.effectiveness, () => {
        if (!atk.anim) {                      // relief battlers: FX drives the beat
          tgt.anim?.hit(1);
          this.rig.focusOn(tgt.holder.position, 0.8);
          this.rig.addShake(d.effectiveness > 1 ? 0.7 : 0.45);
        }
      });
    } else if (category === 'physical') {
      this.pendingBursts.push({
        at: to.clone(), color: d.color, eff: d.effectiveness, t: 0.18,
        moveType: d.moveType ?? 'normal', moveName: d.moveName ?? 'Move', power: d.power ?? 60,
      });
      if (!atk.anim) this.rig.focusOn(tgt.holder.position, 0.6);
    } else {
      // Status move: a layered type aura on the user, no fake projectile.
      this.fx.statusAura(atk.holder.position.clone(), d.moveType ?? 'normal', d.moveName ?? 'Status', d.color);
    }
  }

  /** Begin the cinematic holder-level Fly path. Holder motion is deliberate:
   *  Woonsa and other custom species often use a projected 2D fallback, while
   *  production species use GLBs. Moving their common anchor keeps both paths
   *  on the same ascent, dive, contact and landing beats. */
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

  /** Resolve charge and Fly root motion before either GLB rendering or fallback
   *  projection. Previously this ran only below the `!cb.glb` early return,
   *  which is why Woonsa visibly stayed on the ground. */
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

  // ── Arena ──
  /** Build either a story interior or the geography of the return map. */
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

  // ── Sprite adoption ──
  private consider(obj: GO): void {
    if (this.combatants.has(obj) || this.hiddenBackdrops.has(obj)) return;
    // Retained trainer images still need their projected stage position.
    // Screen-space HUD elements need no mirror processing.
    if (obj.getData?.('battleUi2D') && !(obj instanceof Phaser.GameObjects.Image)) return;

    // Every battle scene tags its arena. A newly opened panel can be any size.
    if (obj instanceof Phaser.GameObjects.Graphics) {
      if (obj.getData('pk3dBackdrop')) {
        this.hiddenBackdrops.add(obj);
        this.scene.cameras.main.ignore(obj);
      }
      return;
    }
    // 2D projectile orbs (circles) are replaced by the 3D move effects.
    if (obj instanceof Phaser.GameObjects.Arc) {
      this.hiddenBackdrops.add(obj);
      this.scene.cameras.main.ignore(obj);
      return;
    }
    if (!(obj instanceof Phaser.GameObjects.Image) && !(obj instanceof Phaser.GameObjects.Sprite)) return;
    const im = obj as GO & Phaser.GameObjects.Image;
    // Explicit 2D artwork always wins over trainer/model tags. Major battle
    // portraits use this to stay on Phaser's foreground above the 3D arena.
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
    // A scene can promote a battle trainer to a walking 3D character (the rival
    // striding in toward the player) by tagging its intro portrait with
    // `battleTrainer: 'boy' | 'girl'`. Spawn the 3D walker and keep the flat 2D
    // portrait off the render layer while it plays.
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

    // Fullscreen art = backdrop → hide (the 3D arena replaces it).
    if (dw >= W * 0.85 && dh >= H * 0.85) {
      this.hiddenBackdrops.add(im);
      this.scene.cameras.main.ignore(im);
      return;
    }
    // Named trainer portraits can become narrower than 70px after fitPortrait()
    // (Baekho's tall artwork is 56px wide). Never mistake an explicitly pinned
    // trainer for a UI icon or it remains in Phaser's upper-left battle layer
    // instead of being handed to the enemy Pokémon's 3D arena anchor.
    if (!pokemonSide && !trainerAtEnemy && (dw < 70 || dh < 70)) return; // icons stay 2D
    // Battle layout puts the ENEMY zone in the upper screen area and the
    // player's in the lower-left — classify by both axes so intro portraits
    // (drawn upper-middle at the enemy spot) never land on the player side.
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
    // The holder remains at the authoritative battle anchor while a screen-space
    // 2D copy is shown. It becomes visible only after a validated GLB attaches.
    holder.rotation.y = side === 'player' ? Math.PI * 0.88 : Math.PI * 0.06;
    holder.visible = false;

    this.root.add(holder);
    const taggedFitted = Number(im.getData?.('battlePokemonFittedScale'));
    const initBaseScale = Number.isFinite(taggedFitted) && taggedFitted > 1e-4 ? taggedFitted : null;
    const combatant: Combatant = {
      obj: im, holder, shadow, side, slot,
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
      // Volumetric GLB models read smaller than flat art at equal height (they have
      // real depth), so give them extra presence — SwSh-scale battlers.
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
    this.combatants.set(im, combatant);
    // Before the asynchronous manifest resolves, reserve the stage mark without
    // exposing 2D art. Only a manifest-confirmed absence may use the authored
    // sprite; a registered Pokémon stays consistently 3D while its GLB loads.
    if (manifestReady() && !combatant.glbKey) this.use2DFallback(combatant);
    else this.reserve3DOnlySlot(combatant);
  }

  /** Rebind a battler when the battle scene swaps its species/texture. */
  private refreshCombatant(cb: Combatant): boolean {
    const im = cb.obj;
    const modelKey = battlePokemonModelKey(im);
    const taggedFitted = Number(im.getData?.('battlePokemonFittedScale'));
    const nextBaseScale = Number.isFinite(taggedFitted) && taggedFitted > 1e-4 ? taggedFitted : null;
    cb.base = null;
    cb.settleTimer = 0;
    cb.baseSX = nextBaseScale; cb.baseSY = nextBaseScale; cb.scaleStill = 0;   // re-settle on the new art
    // Keep the attached model's proportion correction when only the 2D art
    // behind the same species changed (async sprite arrival, form refresh).
    const shape = cb.baseTargetH > 0 ? cb.targetH / cb.baseTargetH : 1;
    cb.baseTargetH = battleBaseHeight(cb.side, im, modelKey);
    cb.targetH = cb.baseTargetH * shape;
    // A different creature key means a different production GLB (or no GLB).
    const nk = hasModel(modelKey) && !isCompanionOnlyModel(modelKey) ? modelKey : null;
    if (cb.rejectedGlbKey !== modelKey) cb.rejectedGlbKey = null;
    if (nk !== cb.glbKey && (cb.glb || cb.pinnedGlbKey)) {
      this.releaseCombatantGlb(cb);
      cb.shadow.visible = false;
      cb.glbVerifyFrames = 0;
      cb.glbHealthTimer = 0;
    }
    if (!cb.glb) cb.targetH = cb.baseTargetH;   // correction belongs to the departed model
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

  /** Keep a registered battler's mark empty until its real GLB is ready. This
   * prevents a one-frame 2D flash and preserves the project's 3D-only policy. */
  private reserve3DOnlySlot(cb: Combatant): void {
    cb.fallback2D = false;
    cb.holder.visible = false;
    cb.shadow.visible = false;
    this.scene.cameras.main.ignore(cb.obj);
    this.destroyFallbackSprite(cb);
  }

  /** Show a dedicated 2D copy at the projected battle anchor. Keeping the
   * battle-owned sprite hidden and untouched prevents its pre-intro/off-screen
   * coordinates from leaking into the 3D presentation. */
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

    // TitleScene normally has these ready. This on-demand path also makes a
    // directly launched/debug battle recover correctly.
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

  /** Copy visual state from the real battler but pin the copy's feet to the
   * live 3D ground anchor. This keeps send-out/faint/tint animation intact. */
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
    // The holder carries two-turn ascent and Fly's full dive path. Project that
    // live position (not the static arena anchor) so custom 2D battlers such as
    // Woonsa visibly follow exactly the same motion as GLB battlers.
    const feet = this.projectionPoint.copy(cb.holder.position).project(camera);
    if (!Number.isFinite(feet.x) || !Number.isFinite(feet.y) || feet.z < -1 || feet.z > 1) {
      im.setVisible(false);
      return;
    }

    // Preserve the battle scene's intended visual extent even when the legacy
    // sprite has a different source resolution or aspect ratio from HQ art.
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
    // Registered Pokémon remain 3D-only even after a malformed asset is
    // rejected. Showing the authored sprite here would reintroduce mixed 2D/3D
    // battles; the loader can recover on a later scene/session instead.
    this.reserve3DOnlySlot(cb);
  }

  /**
   * Start decoding every model this battle can show before it is needed.
   *
   * A registered Pokémon's mark stays empty until its GLB is ready, and a model
   * was only requested when its sprite first appeared — so the opponent's next
   * Pokémon, and every party switch, arrived visibly after its send-out line.
   * The party and a trainer's queued roster are known up front; warm them now,
   * active battlers first so they still win the decode queue.
   */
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
      // A wild encounter's species is already in the registry while the scene
      // is still awaiting its battle data — begin decoding it immediately.
      if (scene.scene.key === 'WildBattleScene') {
        const wildId = scene.registry.get('wildId') as string | number | undefined;
        if (typeof wildId === 'number') keys.push(`wild-${wildId}`);
        else if (wildId) keys.push(wildId);
      }
      // Interleave: lead + first opponent, then the benches.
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

  /** Detach a battle clone before releasing its shared cache entry. */
  private releaseCombatantGlb(cb: Combatant): void {
    cb.anim = null;
    cb.glb?.removeFromParent();
    cb.glb = null;
    if (cb.pinnedGlbKey) {
      unpinModel(cb.pinnedGlbKey);
      cb.pinnedGlbKey = null;
    }
  }

  /** Trainer GLBs use the same shared cache and need the same lifetime rule. */
  private releaseTrainerGlb(w: TrainerWalker): void {
    w.glb?.removeFromParent();
    w.glb = null;
    if (w.pinnedGlbKey) {
      unpinModel(w.pinnedGlbKey);
      w.pinnedGlbKey = null;
    }
  }

  /** Local yaw that points a battler's +Z/front axis straight at the live
   *  battle camera. Model-specific axis fixes remain baked inside the GLB. */
  private cameraFacingYaw(holder: THREE.Group): number {
    const toCamera = this.facingVector.copy(this.stage.camera.position).sub(holder.position);
    return Math.atan2(toCamera.x, toCamera.z) - holder.rotation.y;
  }

  // ── Battle trainer walk-in (rival striding toward the player) ──
  private spawnTrainer(
    im: GO & Phaser.GameObjects.Image,
    design: 'boy' | 'girl',
    modelKey: string,
    walkIn: boolean,
    side: 'player' | 'enemy',
    choreo = false,
  ): void {
    if (this.trainers.some(w => w.obj === im)) return;
    const model = buildCharacterModel(modelKey, design);
    model.group.scale.multiplyScalar(1.6);
    // A vendored rigged GLB supersedes the primitive figure for ANY trainer that
    // ships one — including the Champion's later cut-in, which is not
    // choreographed but must still be the good model.
    //
    // The manifest is fetched asynchronously, so whether one exists cannot be
    // known here. Start the stand-in HIDDEN and let updateTrainers reveal it
    // only once the model is known to be missing or to have failed; otherwise
    // the low-poly figure visibly flashes for the second or two a 9 MB GLB
    // takes to arrive.
    const useProtagonistRig = modelKey === 'npc_hwangeum' || modelKey === 'champion-hwangeum';
    const wantsGlb = !useProtagonistRig;
    model.group.visible = useProtagonistRig;
    const holder = new THREE.Group();
    holder.add(model.group, makeBlobShadow(0.5));
    const start = TRAINER_START[side].clone();
    // A trainer who throws must not be standing on the square his Pokémon lands
    // on — otherwise the ball is aimed at his own feet. But the walk-in start
    // mark is too far back: the arena's stage riser occludes anything standing
    // there. Step back just far enough to clear the anchor, along the line to
    // the opponent, and stay in front of the scenery.
    const anchor = ANCHORS[side][0];
    const foeAnchor = ANCHORS[side === 'player' ? 'enemy' : 'player'][0];
    const end = anchor.clone();
    if (choreo) {
      const back = foeAnchor.clone().sub(anchor).setY(0).normalize().multiplyScalar(-THROW_STANDBACK);
      end.add(back);
    }
    holder.position.copy(walkIn ? start : end);
    holder.visible = false;
    this.root.add(holder);
    this.trainers.push({
      obj: im, model, group: holder, t: walkIn ? 0 : 1,
      phase: 0, seen: false, walkIn, side, start, end,
      choreo: choreo && !!model.setChoreo, choreoT: 0, threwBall: false, heldBall: null,
      glb: null, glbHand: null, wantsGlb, glbKey: modelKey, pinnedGlbKey: null,
      rig: null,
    });
    // The flat 2D portrait stays off the render layer while the 3D walker plays;
    // its alpha tween still drives the walk-in / retirement.
    this.scene.cameras.main.ignore(im);
  }

  /** Trainers are not Pokémon: when no authored character GLB exists, retain
   * their original 2D portrait instead of inventing a primitive replacement. */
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
      // Once it has appeared, the portrait fading out (Pokémon send-out) or the
      // scene tearing it down retires the walker.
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
      // Adopt the rigged GLB the moment the loader has it. Until then (and
      // forever, if it never arrives) the procedural figure keeps performing,
      // so the intro never depends on an asset download succeeding.
      if (w.wantsGlb && !w.glb && manifestReady() && !hasModel(w.glbKey)) {
        this.use2DTrainer(w);
        continue;
      }
      if (w.wantsGlb && !w.glb && hasModel(w.glbKey)) {
        const loaded = getModel(w.glbKey);
        if (loaded && isRenderableModel(loaded.group)) {
          w.model.group.visible = false;
          const g = loaded.group;
          // GlbModels normalises every model to height 1. The procedural figure
          // this replaces stands ~1.15 units at its own 1.6 scale, so match that
          // rather than the raw normalised height — otherwise he towers over the
          // arena and overruns the frame during the camera punch-in.
          g.scale.setScalar(1.85);
          w.group.add(g);
          w.glb = g;
          pinModel(w.glbKey);
          w.pinnedGlbKey = w.glbKey;
          w.rig = collectRigBones(g);
          // The hand bone carries the ball through the windup. Meshy rigs use
          // mixamo-style names; fall back to any node whose name mentions a
          // right hand so a differently-named rig still works.
          w.glbHand = w.rig?.get('handR')?.node ?? null;
        } else if (modelLoadStatus(w.glbKey) === 'failed') {
          this.use2DTrainer(w);
          continue;
        }
      }

      // A choreographed trainer (the Champion's opening routine) drives its
      // limbs from the keyframe track instead of the procedural walk cycle.
      if (w.choreo && visible) {
        const prev = w.choreoT;
        w.choreoT += dt;
        const { pose, release, ballInHand, done } = sampleChampionIntro(w.choreoT, prev);
        const toFoe = this.facingVector
          .copy(ANCHORS[w.side === 'player' ? 'enemy' : 'player'][0]).sub(w.end);
        w.model.face(toFoe.x, toFoe.z, dt);
        if (w.glb) {
          w.glb.rotation.y = w.model.group.rotation.y;
          // Do not play the GLB's full-body dance clip here. Its root motion and
          // the battle anchor used to move the same character at once, causing
          // the visible vibration. Fixed-foot authored gestures now drive the
          // complete intro and throw.
          this.applyPoseToRig(w, pose);
          w.glb.position.y = 0;
        } else {
          w.model.setChoreo?.(pose);
        }
        // The ball is a real object in his grip for the whole windup, so the
        // throw starts from something the eye has already been tracking.
        if (ballInHand && !w.heldBall && !w.threwBall) this.attachBall(w);
        // Push the camera in for the throw. At the default battle framing he is
        // barely 120px tall, and no amount of keyframe work reads at that size.
        // Re-asserted every frame because focus decays on its own.
        if (w.choreoT > 2.55 && w.choreoT < 4.05) {
          this.rig.focusOn(
            this.projectionPoint.copy(w.group.position).setY(w.group.position.y + 1.25),
            1,
          );
        }
        if (release && !w.threwBall) {
          w.threwBall = true;
          this.launchBall3D(w);
        }
        if (done) w.choreo = false;      // hand back to the idle/walk rig
        continue;
      }
      if (visible && w.walkIn) w.t = Math.min(1, w.t + dt / 1.5);
      const e = 1 - Math.pow(1 - w.t, 3);       // easeOutCubic
      w.group.position.x = THREE.MathUtils.lerp(w.start.x, w.end.x, e);
      w.group.position.z = THREE.MathUtils.lerp(w.start.z, w.end.z, e);
      const moving = visible && w.walkIn && w.t < 1;
      if (moving) w.phase += dt * 9;
      else w.phase += dt * 2.1;
      w.model.setWalk(w.phase, moving, dt);     // sets group.position.y (bob)
      const facing = moving
        ? this.facingVector.copy(w.end).sub(w.start)
        : this.facingVector.copy(ANCHORS[w.side === 'player' ? 'enemy' : 'player'][0]).sub(w.end);
      w.model.face(facing.x, facing.z, dt);
    }
  }


  /** Apply an authored ChoreoPose to a rigged GLB.
   *
   *  The pose was authored against the primitive figure, whose joints rotate
   *  about the CHARACTER's axes. A rig's bones each have their own local frame
   *  (an A-pose arm bone does not point down -Y), so feeding the same numbers
   *  into `bone.rotation.x` would produce garbage. Instead every angle is
   *  applied as a rotation about a character-space axis, converted into that
   *  bone's parent space — which makes the authored numbers mean the same
   *  thing on any rig. */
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
    // Roles with no authored angle still need resetting off the clip pose.
    const reset = (role: string) => {
      const b = rig.get(role);
      if (!b) return;
      this.rigTarget.copy(b.bind);
      b.node.quaternion.copy(this.rigTarget);
    };

    const X = AXIS_X, Y = AXIS_Y, Z = AXIS_Z;
    reset('armR'); reset('foreR'); reset('armL'); reset('foreL');
    reset('legR'); reset('legL'); reset('spine'); reset('head');
    // Two-axis joints are composed by rotating twice about character axes.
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

  /** Put the ball in his hand for the windup. Parenting it to the forearm means
   *  it inherits the whole coil for free — no separate animation to keep in
   *  sync with the arm. */
  private attachBall(w: TrainerWalker): void {
    const hand = w.glbHand ?? w.model.rightHandAttach?.();
    if (!hand) return;
    const ball = makePokeBallProp();
    ball.scale.setScalar(HELD_BALL_SCALE);
    ball.position.set(0, -0.15, 0.03);      // sitting in the palm
    hand.add(ball);
    w.heldBall = ball;
  }

  /** Release: hand the ball from the grip to the world and let it fly. The
   *  release point and direction are read from where the hand actually IS at
   *  that frame, so the trajectory always agrees with the pose that threw it. */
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
    const ball = w.heldBall ?? makePokeBallProp();
    ball.scale.setScalar(FLIGHT_BALL_SCALE);
    ball.position.copy(from);
    this.root.add(ball);
    w.heldBall = null;

    // The trainer and their Pokémon share one stage anchor (the portrait hands
    // the spot over to the creature), so aiming at that anchor aimed the throw
    // at his OWN FEET — a zero-distance, straight-down trajectory. That, not the
    // easing, is what made it read as dropping the ball. Throw ACROSS the arena
    // toward the challenger instead, and burst it at chest height out in front.
    const to = ANCHORS[w.side][0].clone().setY(BALL_TARGET_Y);
    const flat = this.facingVector.copy(to).sub(from).setY(0);
    const dist = flat.length();

    // Real projectile motion rather than a lerp with a sine bump. Solving for
    // the launch velocity that reaches the target in `dur` under gravity gives
    // a baseball trajectory: it leaves the hand fast and nearly flat, then
    // drops away at the end. The old sine arc rode a straight high-to-low line,
    // so the dominant motion was always downward.
    const dur = THREE.MathUtils.clamp(dist / 11, 0.3, 0.5);
    const vel = to.clone().sub(from).divideScalar(dur);
    vel.y += 0.5 * THROW_GRAVITY * dur;      // the upward bias gravity will cancel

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

      // Motion trail: a short ribbon of fading ghosts. At this speed the ball
      // would otherwise strobe across the arena in three discrete frames.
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
        this.fx.burst(b.to.clone(), 0xffe9a8, 1, 0.85);
        this.root.remove(b.mesh);
        for (const ghost of b.trail) this.root.remove(ghost);
        this.balls3D.splice(i, 1);
        continue;
      }

      // p = p0 + v·t − ½g·t²
      const tt = b.t * b.dur;
      b.mesh.position.copy(b.from).addScaledVector(b.vel, tt);
      b.mesh.position.y -= 0.5 * b.gravity * tt * tt;
      // Spin about the axis perpendicular to travel — a thrown ball tumbles
      // forward, it does not roll about its own heading.
      b.mesh.rotateOnAxis(b.spinAxis, dt * 34);
    }
  }

  /** Keep a retained 2D trainer's feet on the same projected ground anchor as
   *  the Pokémon for that side. The portrait remains crisp Phaser artwork while
   *  following camera drift and punch-ins from the 3D battle. */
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
      // Honour the animator's published offset. A pinned portrait is re-seated on
      // its anchor every frame, so any x/y an animation writes is overwritten
      // before it draws — which silently discarded ALL of the champion's dance
      // motion in 3D battles and left ten hard texture cuts with no movement
      // between them. The routine publishes its weight shift through these two
      // data keys precisely so the pin can add it back.
      const dx = Number(im.getData?.('pin2DOffsetX')) || 0;
      const dy = Number(im.getData?.('pin2DOffsetY')) || 0;
      im.setPosition(
        anchorX + (originX - 0.5) * (im.displayWidth ?? 0) + dx,
        anchorY - (1 - originY) * (im.displayHeight ?? 0) + dy,
      );
    }
  }

  // ── Frame sync ──
  update(dt: number): void {
    if (!this.built) return;
    this.weatherFx?.update(dt);
    // Objects emitted through addedtoscene are only constructors at that point.
    // Jin's async scene exposed this race: its new Graphics had an empty command
    // buffer here, then the fullscreen 2D backdrop was drawn after we had already
    // rejected it. Classify the completed objects one frame later instead.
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
    // Slow only the particles/projectiles; input, UI and camera remain crisp.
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

      // The game swaps sprite textures at runtime (async PokeAPI art arriving
      // and party switches). Rebind the production model/fallback when it does.
      const sig = combatantSignature(o);
      if (sig !== cb.texSig) {
        cb.texSig = sig;
        this.refreshCombatant(cb);
      }

      // The manifest loads asynchronously, so a creature adopted before it
      // arrived still resolves to its local GLB once the list is in. Until that
      // moment, and for species without a local GLB, the 2D image remains live.
      const modelKey = battlePokemonModelKey(cb.obj);
      if (!cb.glbKey && !cb.glb && cb.rejectedGlbKey !== modelKey
          && hasModel(modelKey) && !isCompanionOnlyModel(modelKey)) {
        cb.glbKey = modelKey;
      }

      // Swap only after the local GLB has completely loaded and passed geometry
      // validation. No relief/procedural mesh is ever exposed in the meantime.
      if (cb.glbKey && !cb.glb) {
        const loaded = getModel(cb.glbKey);
        if (loaded && isRenderableModel(loaded.group)) {
          const model = loaded.group;
          noteBattleExtent(cb.glbKey, loaded.extent);
          // Enemy Pokémon present their front to the battle camera. The old
          // fixed zero yaw only followed the world axis, so models such as
          // Cerrapin appeared side-on in the diagonal battle composition.
          // The player's own model faces the opponent across the field.
          if (cb.side === 'player') {
            const dir = this.facingVector.copy(ANCHORS.enemy[0]).sub(ANCHORS.player[cb.slot]);
            model.rotation.y = Math.atan2(dir.x, dir.z) - cb.holder.rotation.y + battleYawOffset(cb.glbKey, 'player');
          } else {
            model.rotation.y = this.cameraFacingYaw(cb.holder) + battleYawOffset(cb.glbKey);
          }
          cb.glb = model;
          // The manifest is authoritative by now (getModel resolved through it),
          // so re-derive the base size: a combatant adopted before it arrived
          // could not yet know its borrowed/authored-height status.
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
          // Any clips inside the GLB drive the model; otherwise the animator
          // moves the whole mesh procedurally.
          const hoverAltitude = battle3DHoverAltitude(cb.glbKey);
          cb.anim = new CreatureAnimator(model, loaded.animations);
          cb.anim.setBase(hoverAltitude);
          cb.anim.setFacing(model.rotation.y);
          cb.shadow.scale.setScalar(hoverAltitude > 0 ? Math.max(0.62, 1 - hoverAltitude * 0.26) : 1);
          cb.fallback2D = false;
          this.destroyFallbackSprite(cb);
          cb.holder.visible = true;
          cb.shadow.visible = true;
          // Recheck the first animated frames because a malformed baked clip can
          // invalidate an otherwise valid static scene.
          cb.glbVerifyFrames = 2;
          cb.glbHealthTimer = 0;
        } else if (loaded) {
          this.rejectGlbModel(cb);
        } else if (modelLoadStatus(cb.glbKey) === 'failed') {
          this.rejectGlbModel(cb);
        }
      }

      // This must run before the fallback early return: many custom Pokémon do
      // not ship a GLB, but still need the same charge lift and Fly trajectory.
      this.updateCombatantStageMotion(cb, dt);
      if (!cb.glb) {
        this.fx.removePersistentStatus(cb.holder);
        // Wait until model intent is authoritative. Registered species never
        // reveal 2D; only a manifest-confirmed absence takes the fallback path.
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

      // Capture the "settled" position once the sprite is visible and still.
      const vis = (o.visible !== false) && ((o.alpha ?? 1) > 0.85);
      if (vis && Math.abs(dx) + Math.abs(dy) < 0.6) {
        cb.settleTimer += dt;
        if (cb.settleTimer > 0.25 && !cb.base) cb.base = { x, y };
      } else if (!vis) {
        cb.settleTimer = 0;
      }

      // Prefer the authoritative fitted scale stored by fitBattlePokemonSprite
      // before any send-out tween (0.16x -> 1.0x) ran; fall back to settled
      // scale capture only for untagged sprites.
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
      // Phaser may briefly report different X/Y scales during sprite swaps.
      // A 3D mesh must keep one uniform scale or the original pixel art is
      // visibly stretched into a tall/wide accordion shape.
      const uniformRel = (relX + relY) / 2;
      // Track the subtle camera drift/punch-ins so every opposing 3D model
      // continues to face forward throughout the battle, not only on spawn.
      if (cb.side === 'enemy') {
        cb.anim?.setFacing(this.cameraFacingYaw(cb.holder) + battleYawOffset(cb.glbKey ?? battlePokemonModelKey(cb.obj)));
      }
      // Fainting: the battle fades/drops the sprite — play the topple once.
      const down = (o.alpha ?? 1) < 0.5 || o.visible === false;
      if (down && !cb.fainted && cb.base) { cb.fainted = true; cb.anim?.faint(); }
      if (!down && cb.fainted) {
        cb.fainted = false;
        // A send-out/switch also fades the shared Phaser image. That fade is
        // not a knockout: reset the held topple before showing the new mon.
        cb.anim?.standUp();
      }
      cb.anim?.update(dt, cb.targetH * uniformRel);
      // Verify only the initial animated frames after attach (catches malformed
      // baked clips without running a full-vertex Box3 CPU traversal every 2s).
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
      this.fx.syncPersistentStatus(
        cb.holder,
        this.combatantStatus(cb),
        cb.targetH * uniformRel,
        cb.holder.visible && !down,
      );
    }
    for (const d of dead) {
      const cb = this.combatants.get(d);
      if (cb) {
        this.fx.removePersistentStatus(cb.holder);
        this.releaseCombatantGlb(cb);
        this.destroyFallbackSprite(cb);
        this.root.remove(cb.holder);
        this.combatants.delete(d);
      }
    }

    // 2D camera shake → 3D shake (existing battle code shakes on hits).
    const cam = this.scene.cameras?.main as unknown as { shakeEffect?: { isRunning?: boolean } } | undefined;
    if (cam?.shakeEffect?.isRunning) this.rig.addShake(0.4);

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
