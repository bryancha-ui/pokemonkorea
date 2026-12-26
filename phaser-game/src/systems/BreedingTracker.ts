import Phaser from 'phaser';
import { getLang, t } from './i18n';
import { BreedingSystem, type BreedingAdvanceResult } from './BreedingSystem';
import { PedometerSystem } from './PedometerSystem';
import { FieldHud } from './FieldHud';
import { showHisuiToast } from './HisuiSurveySystem';

/**
 * Scenes where the pedometer HUD must stay hidden:
 * - All battle scenes (`*BattleScene`)
 * - Title, new-game setup, and major cinematic / ceremony scenes
 * - Full-screen menu, management, map, and shop checkout overlays
 */
const HIDDEN_PEDOMETER_SCENES = new Set<string>([
  'TitleScene',
  'GenderSelectScene',
  'IntroScene',
  'StarterSelectScene',
  'WildBattleScene',
  'TrainerBattleScene',
  'GymLeaderBattleScene',
  'RivalBattleScene',
  'RyeoBattleTestScene',
  'EvolutionScene',
  'EggHatchScene',
  'HallOfFameScene',
  'WaterfallFinaleScene',
  'FerryDepartScene',
  'GeumgangContestScene',
  'PostBattleRewardScene',
  'MenuScene',
  'BoxScene',
  'PokedexScene',
  'RegionMapScene',
  'ShopScene',
  'NurseryManageScene',
  'LeaderboardScene',
]);

function isExcludedPedometerSceneKey(key: string | undefined): boolean {
  if (!key) return true;
  if (HIDDEN_PEDOMETER_SCENES.has(key)) return true;
  return /BattleScene$/i.test(key);
}

/**
 * Scene plugin that turns actual overworld & interior movement into pedometer
 * and nursery steps while keeping a camera-zoom-independent Pedometer HUD
 * visible across all playable exploration maps (and hidden during battles,
 * overlays, and important story/cinematic scenes).
 */
export class BreedingTrackerPlugin extends Phaser.Plugins.ScenePlugin {
  private lastX?: number;
  private lastY?: number;
  private distance = 0;
  private widgetSignature = '';
  private widgetRefreshMs = 0;
  private widgetVisible = false;

  constructor(scene: Phaser.Scene, pluginManager: Phaser.Plugins.PluginManager, pluginKey: string) {
    super(scene, pluginManager, pluginKey);
  }

  boot(): void {
    this.systems!.events.on('update', this.track, this);
    // boot() runs once per scene instance and Phaser reuses the instance on
    // every later start, so the step listener must survive a shutdown.
    this.systems!.events.on('shutdown', this.resetState, this);
    this.systems!.events.once('destroy', this.cleanup, this);
  }

  private track(_time = 0, delta = 16.67): void {
    const scene = this.scene as (Phaser.Scene & {
      px?: number; py?: number;
      tc?: number; tr?: number;
      cutsceneActive?: boolean;
      cutscene?: boolean;
      playerG?: Phaser.GameObjects.GameObject & { x?: number; y?: number };
      playerSprite?: Phaser.GameObjects.GameObject & { x?: number; y?: number };
      player?: Phaser.GameObjects.GameObject & { x?: number; y?: number };
    }) | null;
    if (!scene || !scene.sys?.isActive()) return;

    const myKey = scene.scene.key;
    if (isExcludedPedometerSceneKey(myKey)) {
      this.setWidgetVisible(false);
      this.lastX = this.lastY = undefined;
      return;
    }

    // Hide whenever any battle, ceremony, or full-screen menu/overlay scene is active,
    // and ensure only the active exploration map renders the HUD (independent of registration order).
    const activeScenes = scene.game.scene.getScenes(true);
    let anyBlockingSceneOpen = false;
    let primaryExplorationScene: Phaser.Scene | null = null;
    for (const active of activeScenes) {
      if (isExcludedPedometerSceneKey(active.scene.key)) {
        anyBlockingSceneOpen = true;
        break;
      }
      primaryExplorationScene = active;
    }

    // Also hide during active story/event cutscenes inside an exploration scene.
    const inImportantCutscene = !!scene.cutsceneActive || !!scene.cutscene;
    const position = this.explorationPosition(scene);

    if (anyBlockingSceneOpen || primaryExplorationScene !== scene || inImportantCutscene || !position) {
      this.setWidgetVisible(false);
      this.lastX = this.lastY = undefined;
      return;
    }

    this.setWidgetVisible(true);

    this.widgetRefreshMs -= Math.max(0, delta);
    if (this.widgetRefreshMs <= 0) {
      this.widgetRefreshMs = 250;
      this.refreshWidget();
    }

    const { x, y } = position;
    if (this.lastX === undefined || this.lastY === undefined) {
      this.lastX = x;
      this.lastY = y;
      return;
    }
    const moved = Math.hypot(x - this.lastX, y - this.lastY);
    this.lastX = x;
    this.lastY = y;
    // Ignore scene spawns, warps and scripted teleports; ordinary walking,
    // running and cycling stay well below this per-frame threshold.
    if (moved < 0.05 || moved > 64) return;
    this.distance += moved;
    if (this.distance < 32) return;
    const steps = Math.floor(this.distance / 32);
    this.distance -= steps * 32;
    PedometerSystem.add(scene.registry, steps);
    const result: BreedingAdvanceResult = BreedingSystem.hasStepWork(scene.registry)
      ? BreedingSystem.advanceSteps(scene.registry, steps)
      : { eggBecameReady: false };
    this.refreshWidget(true);
    if (result.eggBecameReady) {
      this.toast(
        t('The nursery found an Egg!', '키우미집에서 알이 발견되었습니다!', '育て屋でタマゴが見つかりました！'),
        '🥚',
      );
    }
    if (result.hatched) {
      this.setWidgetVisible(false);
      scene.scene.launch('EggHatchScene', {
        parentKey: scene.scene.key,
        child: result.hatched.child,
        destination: result.hatched.destination,
      });
      scene.scene.pause();
    }
  }

  /** Detect player world coordinates across every outdoor & interior scene convention. */
  private explorationPosition(scene: Phaser.Scene & {
    px?: number; py?: number;
    tc?: number; tr?: number;
    playerG?: Phaser.GameObjects.GameObject & { x?: number; y?: number };
    playerSprite?: Phaser.GameObjects.GameObject & { x?: number; y?: number };
    player?: Phaser.GameObjects.GameObject & { x?: number; y?: number };
  }): { x: number; y: number } | null {
    if (isExcludedPedometerSceneKey(scene.scene.key)) return null;
    if (Number.isFinite(scene.px) && Number.isFinite(scene.py)) {
      return { x: scene.px!, y: scene.py! };
    }
    if (Number.isFinite(scene.playerG?.x) && Number.isFinite(scene.playerG?.y)) {
      return { x: scene.playerG!.x!, y: scene.playerG!.y! };
    }
    if (Number.isFinite(scene.playerSprite?.x) && Number.isFinite(scene.playerSprite?.y)) {
      return { x: scene.playerSprite!.x!, y: scene.playerSprite!.y! };
    }
    if (Number.isFinite(scene.player?.x) && Number.isFinite(scene.player?.y)) {
      return { x: scene.player!.x!, y: scene.player!.y! };
    }
    if (Number.isFinite(scene.tc) && Number.isFinite(scene.tr)) {
      return { x: scene.tc! * 32 + 16, y: scene.tr! * 32 + 16 };
    }
    const camera = scene.cameras?.main as (Phaser.Cameras.Scene2D.Camera & {
      _follow?: Phaser.GameObjects.GameObject & { x?: number; y?: number };
    }) | undefined;
    const follow = camera?._follow;
    return Number.isFinite(follow?.x) && Number.isFinite(follow?.y)
      ? { x: follow!.x!, y: follow!.y! }
      : null;
  }

  private setWidgetVisible(visible: boolean): void {
    if (this.widgetVisible === visible || !this.scene) return;
    this.widgetVisible = visible;
    if (visible || this.widgetSignature) FieldHud.of(this.scene).show('steps', visible);
  }

  private lastNurseryRaw: unknown = undefined;
  private cachedEggSteps: number | null = null;

  /** Steps walked, and how far the egg has to go. */
  private refreshWidget(force = false): void {
    const scene = this.scene;
    if (!scene) return;
    const total = PedometerSystem.get(scene.registry);
    const rawNursery = scene.registry.get('pokemonNursery');
    if (force || rawNursery !== this.lastNurseryRaw) {
      this.lastNurseryRaw = rawNursery;
      const egg = BreedingSystem.getState(scene.registry).carriedEgg;
      this.cachedEggSteps = egg ? egg.stepsRemaining : null;
    }
    const signature = `${getLang()}:${total}:${this.cachedEggSteps ?? ''}`;
    if (signature === this.widgetSignature) return;
    this.widgetSignature = signature;
    const n = total.toLocaleString('ko-KR');
    FieldHud.of(scene).part('steps').innerHTML = `<b>${n}</b> ${t('steps', '걸음', '歩')}`
      + (this.cachedEggSteps === null ? '' : `<div>${t(`Egg hatches in ${this.cachedEggSteps}`, `알 부화까지 ${this.cachedEggSteps}걸음`, `タマゴ あと${this.cachedEggSteps}歩`)}</div>`);
  }

  private toast(message: string, icon: string): void {
    if (this.scene) showHisuiToast(this.scene, { badge: icon, title: message, accent: 0xb98a2c, holdMs: 3200 });
  }

  private cleanup(): void {
    this.systems!.events.off('update', this.track, this);
    this.systems!.events.off('shutdown', this.resetState, this);
    this.resetState();
  }

  private resetState(): void {
    this.lastX = this.lastY = undefined;
    this.distance = 0;
    this.widgetSignature = '';
    this.widgetRefreshMs = 0;
    this.widgetVisible = false;
    this.lastNurseryRaw = undefined;
    this.cachedEggSteps = null;
  }
}
