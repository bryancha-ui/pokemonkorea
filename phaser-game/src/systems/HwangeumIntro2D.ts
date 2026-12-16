import Phaser from 'phaser';

// ── Champion Hwangeum's 2D intro ─────────────────────────────────────────────
// His entrance used to be a rigged GLB playing a baked "Gangnam Groove" clip and
// a procedurally posed throw. It moved, but it was never HIM: the 3D figure is a
// different drawing from the champion the rest of the game shows you.
//
// So the entrance is now hand-posed 2D artwork of the same character — a standing
// pose, two restrained stage gestures, and five throwing frames — swapped through on the
// battle portrait itself, the way a sprite-sheet character has always worked.
//
// Every frame is generated from the same reference portrait and registered to a
// single pelvis/ground pivot (x = 255, footY = 510), so the face, stage jacket,
// line weight and planted stance stay rock-solid without lateral jitter.

const DIR = 'assets/npc/hwangeum/';

/** Texture keys, in the order the routine plays them. */
export const HWANGEUM_FRAMES = {
  stand:  'hw2d_stand',
  dance1: 'hw2d_dance1',
  dance2: 'hw2d_dance2',
  dance3: 'hw2d_dance3',
  dance4: 'hw2d_dance4',
  throw1: 'hw2d_throw1',
  throw2: 'hw2d_throw2',
  throw3: 'hw2d_throw3',
  throw4: 'hw2d_throw4',
  throw5: 'hw2d_throw5',
} as const;

const FILES: Record<string, string> = {
  [HWANGEUM_FRAMES.stand]:  DIR + 'hw_stand.png',
  [HWANGEUM_FRAMES.dance1]: DIR + 'hw_dance1.png',
  [HWANGEUM_FRAMES.dance2]: DIR + 'hw_dance2.png',
  [HWANGEUM_FRAMES.dance3]: DIR + 'hw_dance3.png',
  [HWANGEUM_FRAMES.dance4]: DIR + 'hw_dance4.png',
  [HWANGEUM_FRAMES.throw1]: DIR + 'hw_throw1.png',
  [HWANGEUM_FRAMES.throw2]: DIR + 'hw_throw2.png',
  [HWANGEUM_FRAMES.throw3]: DIR + 'hw_throw3.png',
  [HWANGEUM_FRAMES.throw4]: DIR + 'hw_throw4.png',
  [HWANGEUM_FRAMES.throw5]: DIR + 'hw_throw5.png',
};

/** Queue every frame. Safe to call in any scene's preload; already-present
 *  textures are skipped. */
export function preloadHwangeumFrames(scene: Phaser.Scene): void {
  for (const [key, url] of Object.entries(FILES)) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** True once every frame is resident, i.e. the 2D routine can actually play. */
export function hwangeumFramesReady(scene: Phaser.Scene): boolean {
  return Object.keys(FILES).every(key => scene.textures.exists(key));
}

interface Beat { key: string; hold: number; dx?: number; dy?: number }

/**
 * The routine, as (frame, hold-in-ms) pairs.
 *
 * Keep the Champion planted on one stage mark. Two poised stage gestures retain
 * his performer charisma while keeping his feet and centre of gravity grounded.
 */
const DANCE: Beat[] = [
  { key: HWANGEUM_FRAMES.stand,  hold: 340 },
  { key: HWANGEUM_FRAMES.dance1, hold: 600 },
  { key: HWANGEUM_FRAMES.stand,  hold: 280 },
  { key: HWANGEUM_FRAMES.dance4, hold: 600 },
  { key: HWANGEUM_FRAMES.stand,  hold: 480 },
];

/**
 * The throw, timed cleanly across aligned keyframes without artificial rotation
 * or back-and-forth offset snaps (which previously fought the 3D anchor pin and
 * swung his planted feet in mid-air). The wind-up gathers smoothly, strides into
 * release, and settles gently back to neutral.
 */
const THROW: (Beat & { release?: boolean })[] = [
  { key: HWANGEUM_FRAMES.throw1, hold: 400, dx: 0,  dy: 0 },
  { key: HWANGEUM_FRAMES.throw2, hold: 340, dx: -3, dy: 0 },
  { key: HWANGEUM_FRAMES.throw3, hold: 150, dx: 1,  dy: 0 },
  { key: HWANGEUM_FRAMES.throw4, hold: 180, dx: 5,  dy: 0, release: true },
  { key: HWANGEUM_FRAMES.throw5, hold: 440, dx: 4,  dy: 0 },
  { key: HWANGEUM_FRAMES.stand,  hold: 260, dx: 0,  dy: 0 },
];

export interface HwangeumIntroOptions {
  /** Fired on the frame the ball leaves his hand. */
  onRelease?: () => void;
  /** Fired once the whole routine has settled back to standing. */
  onDone?: () => void;
  /** Called for every frame swap so the caller can re-fit its portrait box. */
  onFrame?: (key: string) => void;
}

/** Total wall-clock length of the routine, for callers that need to time around it. */
export const HWANGEUM_INTRO_MS =
  DANCE.reduce((n, b) => n + b.hold, 0)
  + THROW.reduce((n, b) => n + b.hold, 0);
/** When the ball leaves his hand, measured from the start of the routine. */
export const HWANGEUM_RELEASE_MS = (() => {
  let t = DANCE.reduce((n, b) => n + b.hold, 0);
  for (const beat of THROW) {
    if (beat.release) return t;
    t += beat.hold;
  }
  return t;
})();

/** True when BattleMirror owns the portrait's screen coordinates on POST_STEP.
 *  Writing stale homeX/homeY during Phaser's tween update would yank the sprite
 *  between the initial 2D position and the live 3D camera anchor every frame. */
function isPinnedIn3D(scene: Phaser.Scene, portrait: Phaser.GameObjects.Image): boolean {
  if (!portrait.getData('battleTrainer2DAnchor')) return false;
  const engine = (globalThis as unknown as {
    __pk3d?: { isRendering?: (sc: Phaser.Scene) => boolean };
  }).__pk3d;
  return !!engine?.isRendering?.(scene);
}

/**
 * Play the full dance-then-throw routine on `portrait`.
 * Returns a stop() that cancels cleanly if the scene shuts down mid-routine.
 */
export function playHwangeumIntro(
  scene: Phaser.Scene,
  portrait: Phaser.GameObjects.Image,
  options: HwangeumIntroOptions = {},
): () => void {
  const beats = [...DANCE, ...THROW];
  const homeX = portrait.x, homeY = portrait.y, homeAngle = portrait.angle;
  const baseScaleX = portrait.scaleX, baseScaleY = portrait.scaleY;
  const off = { dx: 0, dy: 0 };
  const publish = () => {
    portrait.setData('pin2DOffsetX', off.dx);
    portrait.setData('pin2DOffsetY', off.dy);
    if (!isPinnedIn3D(scene, portrait)) {
      portrait.setPosition(homeX + off.dx, homeY + off.dy);
    }
  };

  let cancelled = false;
  let timer: Phaser.Time.TimerEvent | undefined;
  let offsetTween: Phaser.Tweens.Tween | undefined;
  let settleTween: Phaser.Tweens.Tween | undefined;
  let index = 0;

  /** Stop only motion created by this routine; portrait alpha fades belong to
   *  the battle scene and must remain untouched. */
  const cleanup = () => {
    offsetTween?.stop();
    settleTween?.stop();
    offsetTween = undefined;
    settleTween = undefined;
  };

  const step = () => {
    if (cancelled || !portrait.scene) return;
    const beat = beats[index] as Beat & { release?: boolean };
    cleanup();
    portrait.setTexture(beat.key);
    portrait.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    portrait.setAngle(homeAngle);
    options.onFrame?.(beat.key);

    // Subtle vertical Cushion on pose arrival (1.5% breath) without shifting feet
    if (beat.key === HWANGEUM_FRAMES.dance1 || beat.key === HWANGEUM_FRAMES.dance4 || beat.release) {
      portrait.setScale(baseScaleX * 0.992, baseScaleY * 1.012);
      settleTween = scene.tweens.add({
        targets: portrait,
        scaleX: baseScaleX,
        scaleY: baseScaleY,
        duration: Math.min(220, beat.hold * 0.65),
        ease: 'Cubic.Out',
      });
    } else {
      portrait.setScale(baseScaleX, baseScaleY);
    }

    const targetDx = beat.dx ?? 0;
    const targetDy = beat.dy ?? 0;
    if (Math.abs(off.dx - targetDx) < 0.05 && Math.abs(off.dy - targetDy) < 0.05) {
      off.dx = targetDx;
      off.dy = targetDy;
      publish();
    } else {
      offsetTween = scene.tweens.add({
        targets: off,
        dx: targetDx,
        dy: targetDy,
        duration: Math.max(90, Math.round(beat.hold * 0.85)),
        ease: 'Sine.InOut',
        onUpdate: publish,
      });
    }
    if (beat.release) options.onRelease?.();

    index++;
    if (index >= beats.length) {
      timer = scene.time.delayedCall(beat.hold, () => {
        if (cancelled || !portrait.scene) return;
        cleanup();
        off.dx = 0; off.dy = 0;
        portrait.setData('pin2DOffsetX', 0).setData('pin2DOffsetY', 0);
        if (!isPinnedIn3D(scene, portrait)) portrait.setPosition(homeX, homeY);
        portrait.setScale(baseScaleX, baseScaleY).setAngle(homeAngle);
        options.onDone?.();
      });
      return;
    }
    timer = scene.time.delayedCall(beat.hold, step);
  };

  step();
  return () => {
    cancelled = true;
    timer?.remove();
    cleanup();
    if (portrait.scene) {
      portrait.setData('pin2DOffsetX', 0).setData('pin2DOffsetY', 0);
      if (!isPinnedIn3D(scene, portrait)) portrait.setPosition(homeX, homeY);
      portrait.setScale(baseScaleX, baseScaleY).setAngle(homeAngle);
    }
  };
}

/**
 * The ball he just released, drawn in 2D and flown to the send-out mark.
 *
 * Real projectile motion rather than a sine arc: the ball leaves his hand with a
 * velocity and falls under gravity, which is what makes it read as thrown rather
 * than slid across the screen. `onLand` is the cue for the send-out.
 */
export function throwChampionBall(
  scene: Phaser.Scene,
  fromX: number, fromY: number,
  toX: number, toY: number,
  onLand: () => void,
): void {
  const ball = scene.add.container(fromX, fromY).setDepth(9);
  const g = scene.add.graphics();
  const R = 11;
  g.fillStyle(0xd8342c, 1);
  g.slice(0, 0, R, Phaser.Math.DegToRad(180), Phaser.Math.DegToRad(360), false); g.fillPath();
  g.fillStyle(0xf2f2f0, 1);
  g.slice(0, 0, R, Phaser.Math.DegToRad(0), Phaser.Math.DegToRad(180), false); g.fillPath();
  g.fillStyle(0x24262b, 1); g.fillRect(-R, -1.8, R * 2, 3.6);
  g.lineStyle(1.6, 0x24262b, 1); g.strokeCircle(0, 0, R);
  g.fillStyle(0x24262b, 1); g.fillCircle(0, 0, 3.8);
  g.fillStyle(0xf2f2f0, 1); g.fillCircle(0, 0, 2.2);
  ball.add(g);

  const DUR = 460, GRAV = 2600;              // px/s²
  const dur = DUR / 1000;
  const vx = (toX - fromX) / dur;
  // Solve for the launch speed that lands on the mark at exactly `dur`.
  const vy = (toY - fromY) / dur - 0.5 * GRAV * dur;

  let t = 0;
  const spin = scene.tweens.add({ targets: ball, angle: 540, duration: DUR, ease: 'Linear' });
  const flight = scene.time.addEvent({
    delay: 16, loop: true, callback: () => {
      if (!ball.scene) { flight.remove(); return; }
      t += 0.016;
      const k = Math.min(1, t / dur);
      ball.setPosition(fromX + vx * t, fromY + vy * t + 0.5 * GRAV * t * t);
      if (k < 1 && Math.random() < 0.75) {
        const ghost = scene.add.circle(ball.x, ball.y, 5, 0xffe9a8, 0.45).setDepth(8);
        scene.tweens.add({ targets: ghost, alpha: 0, scale: 0.35, duration: 180, onComplete: () => ghost.destroy() });
      }
      if (k >= 1) {
        flight.remove();
        spin.stop();
        const flash = scene.add.circle(toX, toY, 10, 0xfff4c2, 0.92).setDepth(10);
        scene.tweens.add({
          targets: flash, radius: 58, alpha: 0, duration: 260, ease: 'Cubic.Out',
          onComplete: () => flash.destroy(),
        });
        ball.destroy();
        onLand();
      }
    },
  });
}
