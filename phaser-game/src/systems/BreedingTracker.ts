import Phaser from 'phaser';
import { getLang, t } from './i18n';
import { BreedingSystem, type BreedingAdvanceResult } from './BreedingSystem';
import { PedometerSystem } from './PedometerSystem';
import { mobileSafeInsets } from './TouchControls';
import { fontScaleForScene } from './UiScale';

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
 * Pin a `scrollFactor(0)` container to exact design-screen coordinates `(screenX, screenY)`
 * regardless of `cameras.main.zoom`. Phaser 3 scales `scrollFactor(0)` objects around
 * `(W/2, H/2)` by `camera.zoom`, which previously pushed top-right HUD widgets off-screen
 * on every zoomed map (`zoom = 1.4..2.0`).
 */
function pinContainerToScreen(
  container: Phaser.GameObjects.Container,
  screenX: number,
  screenY: number,
  scene: Phaser.Scene,
): void {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const rawZoom = scene.cameras?.main?.zoom;
  const zoom = typeof rawZoom === 'number' && Number.isFinite(rawZoom) && rawZoom > 0 ? rawZoom : 1;
  const s = 1 / zoom;
  container.setScale(s);
  container.setPosition(W * 0.5 * (1 - s) + screenX * s, H * 0.5 * (1 - s) + screenY * s);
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
  private widgetContainer?: Phaser.GameObjects.Container;
  private widgetBg?: Phaser.GameObjects.Graphics;
  private widgetText?: Phaser.GameObjects.Text;
  private widgetSignature = '';
  private widgetRefreshMs = 0;
  private widgetVisible = false;
  private lastLayoutKey = '';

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

    this.ensureWidget();
    this.syncWidgetScreenPosition();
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
    if (this.widgetVisible === visible) return;
    this.widgetVisible = visible;
    this.widgetContainer?.setVisible(visible);
  }

  /** Compact glassmorphic top-right Pedometer HUD pinned in screen-space across all camera zooms. */
  private ensureWidget(): void {
    if (this.widgetContainer?.active && this.widgetBg?.active && this.widgetText?.active) return;
    const scene = this.scene;
    if (!scene) return;
    const S = Math.max(1, fontScaleForScene(scene));
    const isMobile = S > 1.08;
    const baseFont = isMobile ? '10px' : '12.5px';

    const bg = scene.add.graphics();
    bg.setScrollFactor(0, 0).setData('no3d', true).setData('pedometerHud', true);

    const txt = scene.add.text(0, 0, '', {
      fontSize: baseFont,
      color: '#eef6ff',
      fontStyle: 'bold',
      align: 'right',
      lineSpacing: Math.round(3 * S),
      stroke: '#040a16',
      strokeThickness: 2,
    }).setOrigin(1, 0).setScrollFactor(0, 0);
    txt.setData('no3d', true).setData('pedometerHud', true);

    const container = scene.add.container(0, 0, [bg, txt])
      .setScrollFactor(0)
      .setDepth(999900);
    container.setData('pedometerHud', true);
    container.setData('no3d', true);

    this.widgetBg = bg;
    this.widgetText = txt;
    this.widgetContainer = container;
    this.widgetSignature = '';
    this.lastLayoutKey = '';
    this.refreshWidget(true);
  }

  private syncWidgetScreenPosition(force = false): void {
    const scene = this.scene;
    if (!scene || !this.widgetContainer?.active) return;
    const W = scene.scale.width;
    const H = scene.scale.height;
    const safe = mobileSafeInsets(W, H);
    const zoom = scene.cameras?.main?.zoom || 1;
    const key = `${W}x${H}:${zoom.toFixed(3)}:${safe.right}:${safe.top}`;
    if (!force && key === this.lastLayoutKey) return;
    this.lastLayoutKey = key;
    // Pin container's local (0, 0) to the top-right safe anchor; children extend leftward (-X) and downward (+Y).
    pinContainerToScreen(this.widgetContainer, W - safe.right - 14, safe.top + 14, scene);
  }

  private lastNurseryRaw: unknown = undefined;
  private cachedEggSteps: number | null = null;

  private refreshWidget(force = false): void {
    const scene = this.scene;
    if (!scene || !this.widgetText?.active || !this.widgetBg?.active) return;
    const total = PedometerSystem.get(scene.registry);
    const rawNursery = scene.registry.get('pokemonNursery');
    if (force || rawNursery !== this.lastNurseryRaw) {
      this.lastNurseryRaw = rawNursery;
      const egg = BreedingSystem.getState(scene.registry).carriedEgg;
      this.cachedEggSteps = egg ? egg.stepsRemaining : null;
    }
    const S = Math.max(1, fontScaleForScene(scene));
    const signature = `${getLang()}:${total}:${this.cachedEggSteps ?? ''}:${S.toFixed(2)}`;
    if (!force && signature === this.widgetSignature) return;
    this.widgetSignature = signature;

    const totalText = total.toLocaleString('ko-KR');
    this.widgetText.setText(
      this.cachedEggSteps !== null
        ? t(
            `👟 PEDOMETER · ${totalText} steps\n🥚 ${this.cachedEggSteps} steps to hatch`,
            `👟 만보기 · ${totalText}걸음\n🥚 부화까지 ${this.cachedEggSteps}걸음`,
            `👟 歩数計 · ${totalText}歩\n🥚 孵化まであと${this.cachedEggSteps}歩`,
          )
        : t(
            `👟 PEDOMETER\nTotal ${totalText} steps`,
            `👟 만보기\n누적 ${totalText}걸음`,
            `👟 歩数計\n累計 ${totalText}歩`,
          ),
    );

    const padX = Math.round(12 * S);
    const padY = Math.round(8 * S);
    const boxW = Math.max(Math.round(176 * S), Math.ceil(this.widgetText.width) + padX * 2);
    const boxH = Math.max(Math.round(46 * S), Math.ceil(this.widgetText.height) + padY * 2);
    const radius = Math.round(12 + (S - 1) * 4);

    this.widgetText.setPosition(-padX, padY);

    this.widgetBg.clear();
    this.widgetBg.fillStyle(0x020612, 0.42);
    this.widgetBg.fillRoundedRect(-boxW + 2, 4, boxW, boxH, radius);
    this.widgetBg.fillStyle(0x0b162b, 0.90);
    this.widgetBg.fillRoundedRect(-boxW, 0, boxW, boxH, radius);
    this.widgetBg.fillStyle(0xffffff, 0.05);
    this.widgetBg.fillRoundedRect(-boxW + 2, 2, boxW - 4, Math.min(22, Math.round(boxH * 0.42)), Math.max(6, radius - 2));
    this.widgetBg.lineStyle(1.6, 0x6fa4e8, 0.92);
    this.widgetBg.strokeRoundedRect(-boxW, 0, boxW, boxH, radius);
  }

  private toast(message: string, icon: string): void {
    const scene = this.scene;
    if (!scene?.add || !scene.cameras?.main) return;
    const w = scene.scale.width;
    const bg = scene.add.rectangle(0, 0, 620, 64, 0x182338, 0.96)
      .setStrokeStyle(2, 0xffe28a).setScrollFactor(0);
    bg.setData('no3d', true);
    const text = scene.add.text(0, 0, `${icon}  ${message}`, {
      fontSize: '20px', color: '#ffffff', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5).setScrollFactor(0);
    text.setData('no3d', true);
    const holder = scene.add.container(0, 0, [bg, text]).setScrollFactor(0).setDepth(999998);
    holder.setData('no3d', true);
    pinContainerToScreen(holder, w / 2, 78, scene);
    scene.tweens.add({
      targets: [bg, text],
      alpha: 0,
      y: -20,
      delay: 3200,
      duration: 500,
      onComplete: () => holder.destroy(true),
    });
  }

  private cleanup(): void {
    this.systems!.events.off('update', this.track, this);
    this.systems!.events.off('shutdown', this.resetState, this);
    this.resetState();
  }

  private resetState(): void {
    this.lastX = this.lastY = undefined;
    this.distance = 0;
    this.widgetContainer = undefined;
    this.widgetBg = undefined;
    this.widgetText = undefined;
    this.widgetSignature = '';
    this.widgetRefreshMs = 0;
    this.widgetVisible = false;
    this.lastLayoutKey = '';
    this.lastNurseryRaw = undefined;
    this.cachedEggSteps = null;
  }
}
