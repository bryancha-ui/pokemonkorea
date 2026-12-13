import Phaser from 'phaser';
import { tr } from './i18n';
import { fitCutsceneVideo } from './CutsceneVideoLayout';
import { pauseBgm, resumeBgm } from './Music';

export const HWANUNG_ENTRANCE_VIDEO_KEY = 'hwanung-entrance-final';
const HWANUNG_ENTRANCE_VIDEO_URL = 'assets/cutscenes/hwanung_entrance_final.mp4';

/** Queue the shared Hwanung entrance movie without duplicating its video-cache entry. */
export function preloadHwanungEntranceVideo(scene: Phaser.Scene) {
  if (!scene.cache.video.exists(HWANUNG_ENTRANCE_VIDEO_KEY)) {
    scene.load.video(HWANUNG_ENTRANCE_VIDEO_KEY, HWANUNG_ENTRANCE_VIDEO_URL);
    console.log('Loading Hwanung entrance video from:', HWANUNG_ENTRANCE_VIDEO_URL);
  } else {
    console.log('Hwanung entrance video already cached');
  }
}

/**
 * Play the generated 16:9 entrance movie as a screen-space cutscene.
 *
 * Returns the SPACE / tap action used by the owning scene. Unsupported media,
 * loading errors, autoplay restrictions and scene shutdowns are all handled so
 * the finale can never be left soft-locked by the optional movie.
 */
export function playHwanungEntranceVideo(
  scene: Phaser.Scene,
  onComplete: () => void,
  onDisposed?: () => void,
): (() => void) | undefined {
  if (!scene.cache.video.exists(HWANUNG_ENTRANCE_VIDEO_KEY)) {
    console.error('Hwanung entrance video not found in cache:', HWANUNG_ENTRANCE_VIDEO_KEY);
    // Try to reload the video as a fallback. Return a live action immediately
    // so the owning scene can still wire SPACE while the asynchronous retry is
    // loading; the old code returned undefined and lost that input connection.
    let retryAction: (() => void) | undefined;
    let skipRequested = false;
    scene.load.video(HWANUNG_ENTRANCE_VIDEO_KEY, HWANUNG_ENTRANCE_VIDEO_URL);
    scene.load.once('complete', () => {
      if (scene.cache.video.exists(HWANUNG_ENTRANCE_VIDEO_KEY)) {
        console.log('Video reloaded successfully, retrying playback');
        // Retry playback after reload
        setTimeout(() => {
          retryAction = playHwanungEntranceVideo(scene, onComplete, onDisposed);
          if (skipRequested) retryAction?.();
        }, 100);
      } else {
        console.error('Video reload failed, skipping video');
        onComplete();
      }
    });
    scene.load.start();
    return () => {
      if (retryAction) retryAction();
      else skipRequested = true;
    };
  }
  console.log('Playing Hwanung entrance video:', HWANUNG_ENTRANCE_VIDEO_KEY);

  const W = scene.scale.width, H = scene.scale.height;
  const cx = W / 2, cy = H / 2;
  const zoom = scene.cameras.main.zoom || 1;
  const screenScale = 1 / zoom;

  const backdrop = scene.add.rectangle(cx, cy, W, H, 0x000000, 1);
  const video = scene.add.video(cx, cy, HWANUNG_ENTRANCE_VIDEO_KEY);
  const touchLayer = scene.add.rectangle(cx, cy, W, H, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true });
  const hint = scene.add.text(W - 24, H - 22, tr('탭 / SPACE: 건너뛰기'), {
    fontSize: '16px', color: '#ffffff', backgroundColor: '#00000099',
    padding: { x: 9, y: 5 },
  }).setOrigin(1, 1);
  const root = scene.add.container(0, 0, [backdrop, video, touchLayer, hint])
    .setScrollFactor(0).setDepth(500)
    .setScale(screenScale)
    .setPosition(cx * (1 - screenScale), cy * (1 - screenScale));

  let settled = false;
  let fallbackTimer: Phaser.Time.TimerEvent | undefined;
  let startupTimer: Phaser.Time.TimerEvent | undefined;
  let musicPaused = false;

  const dispose = () => {
    if (settled) return false;
    settled = true;
    fallbackTimer?.remove(false);
    startupTimer?.remove(false);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, abort);
    video.off(Phaser.GameObjects.Events.VIDEO_COMPLETE, finish);
    video.off(Phaser.GameObjects.Events.VIDEO_ERROR, finish);
    video.off(Phaser.GameObjects.Events.VIDEO_UNSUPPORTED, finish);
    video.off(Phaser.GameObjects.Events.VIDEO_LOCKED, showUnlockHint);
    video.off(Phaser.GameObjects.Events.VIDEO_PLAY, showSkipHint);
    video.off(Phaser.GameObjects.Events.VIDEO_PLAYING, showSkipHint);
    video.off(Phaser.GameObjects.Events.VIDEO_CREATED, fitVideo);
    touchLayer.off('pointerdown', handleAction);
    if (video.isPlaying()) video.stop();
    root.destroy(true);
    if (musicPaused) {
      scene.sound.resumeAll();
      resumeBgm(scene);
    }
    onDisposed?.();
    return true;
  };
  const finish = () => {
    if (!dispose()) return;
    onComplete();
  };
  const abort = () => { dispose(); };
  const fitVideo = () => fitCutsceneVideo(scene, video);
  const showUnlockHint = () => hint.setText(tr('탭하여 영상 재생'));
  const showSkipHint = () => {
    startupTimer?.remove(false);
    fitVideo();
    hint.setText(tr('탭 / SPACE: 건너뛰기'));
  };
  const handleAction = () => {
    // A first real gesture unlocks audible video on restrictive mobile browsers.
    // Once playback is underway, the same gesture is the skip action.
    if (video.touchLocked || !video.isPlaying()) {
      video.play(false);
      return;
    }
    finish();
  };

  video.once(Phaser.GameObjects.Events.VIDEO_COMPLETE, finish);
  video.once(Phaser.GameObjects.Events.VIDEO_ERROR, (error: unknown) => {
    console.error('Hwanung entrance video error:', error);
    finish();
  });
  video.once(Phaser.GameObjects.Events.VIDEO_UNSUPPORTED, () => {
    console.error('Hwanung entrance video unsupported');
    finish();
  });
  video.on(Phaser.GameObjects.Events.VIDEO_LOCKED, showUnlockHint);
  video.on(Phaser.GameObjects.Events.VIDEO_PLAY, showSkipHint);
  video.on(Phaser.GameObjects.Events.VIDEO_PLAYING, showSkipHint);
  video.on(Phaser.GameObjects.Events.VIDEO_CREATED, fitVideo);
  touchLayer.on('pointerdown', handleAction);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, abort);

  scene.sound.pauseAll();
  pauseBgm(scene);
  musicPaused = true;
  
  // Add error handling for mobile devices
  try {
    video.play(false);
  } catch (error) {
    console.error('Error playing Hwanung entrance video:', error);
    finish();
  }
  
  // A corrupt deployment can still populate Phaser's cache while the browser
  // never reaches VIDEO_PLAY (for example, a Git LFS pointer served as MP4).
  // Continue to the in-engine Hwanung descent instead of holding a black screen.
  startupTimer = scene.time.delayedCall(5000, () => {
    if (settled || video.isPlaying() || video.touchLocked) return;
    console.error('Hwanung entrance video did not start; using the in-engine reveal');
    finish();
  });
  fallbackTimer = scene.time.delayedCall(30000, finish);
  return handleAction;
}
