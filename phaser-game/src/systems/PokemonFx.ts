import Phaser from 'phaser';
import { performanceProfile } from '../engine3d/PerformanceProfile';

// ── Global "Pokémon-like" graphics layer ─────────────────────────────────────
// A scene plugin (booted for every scene) that lays a soft vignette + a warm,
// vivid colour-grade over the frame so the whole game reads more polished and
// storybook-like — no new art assets. Implemented as camera-fixed overlays (not
// shaders) so it works on every renderer. Scenes opt out with `this.noPokemonFx`.

const VIGNETTE_KEY = '__pkfx_vignette';
const DEPTH = 100000;
const REMASTER_FONT = '"Trebuchet MS", "Arial Rounded MT Bold", "Noto Sans KR", sans-serif';

function ensureVignette(scene: Phaser.Scene): void {
  if (scene.textures.exists(VIGNETTE_KEY)) return;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.32, size / 2, size / 2, size * 0.64);
  // Legends: Arceus sumi-indigo & hanji-parchment scroll framing
  g.addColorStop(0, 'rgba(24,32,52,0)');
  g.addColorStop(1, 'rgba(20,28,46,0.38)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  scene.textures.addCanvas(VIGNETTE_KEY, c);
}

export class PokemonFxPlugin extends Phaser.Plugins.ScenePlugin {
  constructor(scene: Phaser.Scene, pluginManager: Phaser.Plugins.PluginManager, pluginKey: string) {
    super(scene, pluginManager, pluginKey);
  }

  boot(): void {
    this.systems!.events.on('create', this.apply, this);
    this.systems!.events.on('addedtoscene', this.styleObject, this);
    // boot() runs once per scene INSTANCE, and Phaser reuses that instance on
    // every later start. Detaching on 'shutdown' therefore removed the grade,
    // the vignette and the remastered UI font from every scene after its first
    // visit — the second battle onward fell back to blocky 1× Courier text.
    // Only a destroyed scene may drop these listeners.
    this.systems!.events.once('destroy', this.cleanup, this);
  }

  /** Replace Phaser's blocky default Courier face as text is created. Authored
   * custom faces are preserved; only the engine default/monospace fallback is
   * remastered into the rounded, clean UI typography used across the 3DS era. */
  private styleObject(obj: Phaser.GameObjects.GameObject): void {
    if (!(obj instanceof Phaser.GameObjects.Text)) return;
    const current = obj.style.fontFamily ?? '';
    if (!current || /courier|monospace/i.test(current)) obj.setFontFamily(REMASTER_FONT);
    const isMobile = performanceProfile().mobile;
    // The mobile 1280×720 game canvas is already downscaled into a much smaller
    // physical pane. A second 2× text backing store adds memory/upload cost but
    // no visible pixels there; desktop retains the existing supersampling.
    obj.setResolution(isMobile
      ? 1
      : Math.min(2, Math.max(1, window.devicePixelRatio || 1)));
    // Hide desktop-only keyboard control cheat-sheets on touchscreens so they
    // don't clutter the bottom edge under the mobile control deck.
    if (isMobile && obj.scrollFactorX === 0 && obj.scrollFactorY === 0) {
      const txt = obj.text ?? '';
      if (/\bWASD\b[\s\S]*(?:SHIFT|SPACE)|ARROW KEYS\s*\/\s*WASD|▶\s*SPACE to advance/i.test(txt)) {
        obj.setVisible(false);
      }
    }
  }

  private apply(): void {
    const scene = this.scene as Phaser.Scene & {
      noPokemonFx?: boolean;
      disable3D?: boolean;
      interior3D?: boolean;
      playerG?: unknown;
    };
    if (!scene || scene.noPokemonFx) return;

    // Catch any objects that were present before the added-to-scene listener
    // became active (and async scenes whose first visual batch already landed).
    for (const child of scene.children.list) this.styleObject(child);

    const cam = scene.cameras?.main as (Phaser.Cameras.Scene2D.Camera & { _follow?: unknown }) | undefined;
    if (!cam) return;
    // A full-screen overlay can't cleanly cover a zoomed camera, so only grade the
    // standard (zoom = 1) scenes.
    if ((cam.zoom || 1) !== 1) return;

    // Scenes rendered in 3D already run ACES Filmic tone mapping, split-toning,
    // bloom and vignetting on the Three.js GPU composer. Skipping a second
    // full-screen Phaser SOFT_LIGHT + vignette blend pass over the transparent UI
    // canvas avoids double-compositing overhead and keeps UI text razor-sharp.
    // Note: Engine3D attaches on POST_STEP after scene.create(), so detect 3D
    // overworld maps directly via playerG / camera-follow as well.
    const pk3d = (window as unknown as { __pk3d?: { isRendering?: (s: Phaser.Scene) => boolean } }).__pk3d;
    const is3DScene = !scene.disable3D && (
      scene.scene.key.endsWith('BattleScene')
      || scene.scene.key === 'OpenWorldScene'
      || !!scene.interior3D
      || !!scene.playerG
      || !!cam._follow
      || !!pk3d?.isRendering?.(scene)
    );
    if (is3DScene) return;

    ensureVignette(scene);
    const W = scene.scale.width, H = scene.scale.height;

    // Warm, slightly vivid grade (soft-light keeps it subtle, never muddy).
    scene.add.rectangle(W / 2, H / 2, W, H, 0xffd9a0)
      .setScrollFactor(0).setDepth(DEPTH).setBlendMode(Phaser.BlendModes.SOFT_LIGHT).setAlpha(0.10);

    // Gentle vignette framing the scene.
    scene.add.image(W / 2, H / 2, VIGNETTE_KEY)
      .setScrollFactor(0).setDepth(DEPTH + 1).setDisplaySize(W, H);
  }

  private cleanup(): void {
    this.systems!.events.off('create', this.apply, this);
    this.systems!.events.off('addedtoscene', this.styleObject, this);
  }
}
