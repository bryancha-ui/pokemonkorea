import Phaser from 'phaser';
import { t } from './i18n';
import { isTouchDevice, MOBILE_ACTION_EVENT } from './TouchControls';
import { stopBgm, stopJingle, TRACKS, warmBgm } from './Music';
import { HWANUNG_ENTRANCE_VIDEO_KEY } from './HwanungEntranceVideo';

export const ENDING_CREDITS_VIDEO_URL =
  'assets/cutscenes/pokemon_korea_ending_credits_original_audio_bug_backup.mp4';

export const ENDING_BGM_VOLUME = 0.45;
export const ENDING_CREDITS_DURATION_MS = 300_000;
export const ENDING_CREDITS_BGM_KEYS = ['endingcredits'] as const;

let warmedVideoEl: HTMLVideoElement | null = null;
const warmedBgmEls = new Map<string, HTMLAudioElement>();

function resolveAssetUrl(rel: string): string {
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL(rel, document.baseURI).toString();
  }
  return rel;
}

function configureVideoElement(el: HTMLVideoElement): HTMLVideoElement {
  el.muted = true;
  el.defaultMuted = true;
  el.volume = 0;
  el.playsInline = true;
  el.preload = 'auto';
  el.disablePictureInPicture = true;
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  el.setAttribute('muted', '');
  return el;
}

/**
 * Pre-buffer the ending movie and streaming soundtrack in the background
 * (called as soon as Hwanwoong is caught / during the Sacred Peak True End
 * dialogue) so entering the ending credits starts playback on Frame 0 with
 * zero download stall and zero WebAudio full-file PCM decode freeze.
 */
export function warmEndingCreditsMedia(): void {
  if (typeof document === 'undefined') return;
  try {
    if (!warmedVideoEl) {
      const v = configureVideoElement(document.createElement('video'));
      v.src = resolveAssetUrl(ENDING_CREDITS_VIDEO_URL);
      v.load();
      warmedVideoEl = v;
    }
    for (const key of ENDING_CREDITS_BGM_KEYS) {
      const url = TRACKS[key];
      if (!url || warmedBgmEls.has(key) || typeof Audio === 'undefined') continue;
      const a = new Audio(resolveAssetUrl(url));
      a.preload = 'auto';
      a.volume = ENDING_BGM_VOLUME;
      a.load();
      warmedBgmEls.set(key, a);
    }
    warmBgm('waterfall');
  } catch {
    // Best-effort warmup; runtime playback handles fallbacks cleanly.
  }
}

function takeWarmedVideoElement(): HTMLVideoElement {
  const existing = warmedVideoEl;
  warmedVideoEl = null;
  if (existing && !existing.error) {
    configureVideoElement(existing);
    try {
      if (existing.readyState >= 1 && existing.currentTime > 0) existing.currentTime = 0;
    } catch { /* metadata still settling */ }
    return existing;
  }
  const fresh = configureVideoElement(document.createElement('video'));
  fresh.src = resolveAssetUrl(ENDING_CREDITS_VIDEO_URL);
  return fresh;
}

function takeOrCreateEndingAudio(key: string): HTMLAudioElement | null {
  const url = TRACKS[key];
  if (!url || typeof Audio === 'undefined') return null;
  const warmed = warmedBgmEls.get(key);
  if (warmed && !warmed.error) {
    warmedBgmEls.delete(key);
    try {
      if (warmed.readyState >= 1 && warmed.currentTime > 0) warmed.currentTime = 0;
    } catch { /* metadata still settling */ }
    return warmed;
  }
  const el = new Audio(resolveAssetUrl(url));
  el.preload = 'auto';
  return el;
}

export interface EndingBgmController {
  stop: () => void;
  setPaused: (paused: boolean) => void;
}

/**
 * Stream the unified five-minute ending theme via HTMLAudioElement instead of
 * Phaser WebAudio's full-file `decodeAudioData` (which previously decoded a
 * 6.9 MB / 300s MP3 into ~200 MB of uncompressed PCM RAM on transition).
 */
export function playEndingCreditsBgm(scene: Phaser.Scene): () => void {
  return createEndingCreditsBgmController(scene).stop;
}

export function createEndingCreditsBgmController(scene: Phaser.Scene): EndingBgmController {
  stopBgm(scene);
  stopJingle(scene);
  const registry = scene.game.registry;
  let stopped = false;
  let bufferingPaused = false;
  let currentEl: HTMLAudioElement | null = null;
  let stopTimer: Phaser.Time.TimerEvent | undefined;

  const tryResumeCurrent = () => {
    if (stopped || bufferingPaused || !currentEl) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    currentEl.muted = !!registry.get('bgmMuted');
    currentEl.volume = ENDING_BGM_VOLUME;
    if (currentEl.paused) {
      const p = currentEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => { /* unlocked on next gesture */ });
    }
  };

  const onVisibility = () => {
    if (typeof document !== 'undefined' && !document.hidden) tryResumeCurrent();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    stopTimer?.remove(false);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, stop);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', tryResumeCurrent);
      window.removeEventListener('keydown', tryResumeCurrent);
      window.removeEventListener('focus', tryResumeCurrent);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
    if (currentEl) {
      currentEl.onended = null;
      try {
        currentEl.pause();
        currentEl.removeAttribute('src');
        currentEl.load();
      } catch { /* ignore media teardown errors */ }
      currentEl = null;
    }
    registry.remove('bgmSound');
    if ((ENDING_CREDITS_BGM_KEYS as readonly string[]).includes(String(registry.get('bgmKey') ?? ''))) {
      registry.remove('bgmKey');
    }
    if (registry.get('bgmWanted') === 'ending-credits-sequence') {
      registry.remove('bgmWanted');
    }
  };

  const playTrack = (index: number) => {
    if (stopped) return;
    const key = ENDING_CREDITS_BGM_KEYS[index];
    if (!key) return;
    const el = takeOrCreateEndingAudio(key);
    if (!el) return;
    if (currentEl) {
      currentEl.onended = null;
      try { currentEl.pause(); } catch { /* ignore */ }
    }
    currentEl = el;
    el.loop = index === ENDING_CREDITS_BGM_KEYS.length - 1;
    el.volume = ENDING_BGM_VOLUME;
    el.muted = !!registry.get('bgmMuted');

    const handle = {
      key,
      get isPlaying() { return !stopped && !!currentEl && !currentEl.paused && !currentEl.ended; },
      stop,
      destroy: stop,
      setMute(muted: boolean) { if (currentEl) currentEl.muted = muted; },
    };
    registry.set('bgmSound', handle);
    registry.set('bgmKey', key);
    registry.set('bgmWanted', 'ending-credits-sequence');

    if (index + 1 < ENDING_CREDITS_BGM_KEYS.length) {
      el.onended = () => playTrack(index + 1);
    }
    if (!bufferingPaused) {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => { /* unlocked on next gesture */ });
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', tryResumeCurrent, { passive: true });
    window.addEventListener('keydown', tryResumeCurrent, { passive: true });
    window.addEventListener('focus', tryResumeCurrent, { passive: true });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  stopTimer = scene.time.delayedCall(ENDING_CREDITS_DURATION_MS, stop);
  playTrack(0);

  return {
    stop,
    setPaused(paused: boolean) {
      bufferingPaused = paused;
      if (!currentEl || stopped) return;
      if (paused) {
        if (!currentEl.paused) {
          try { currentEl.pause(); } catch { /* ignore */ }
        }
      } else {
        tryResumeCurrent();
      }
    },
  };
}

/**
 * Play the five-minute 720p ending movie in a native hardware-composited DOM
 * `<video>` overlay aligned to the Phaser canvas, rather than uploading every
 * 1280×720 frame into a WebGL texture via `Phaser.GameObjects.Video` 60 times
 * per second. Eliminates per-frame GPU texture-upload stutter while keeping
 * skip controls, mobile safe framing, and legacy fallback intact.
 */
export function playEndingCreditsVideo(
  scene: Phaser.Scene,
  onComplete: () => void,
  onUnavailable: () => void,
  onPlaybackStarted?: () => void,
  onBufferingChange?: (buffering: boolean) => void,
): () => void {
  // Release the earlier Hwanung entrance movie from Phaser's cache before
  // starting the five-minute credits decoder.
  if (scene.cache.video.exists(HWANUNG_ENTRANCE_VIDEO_KEY)) {
    scene.cache.video.remove(HWANUNG_ENTRANCE_VIDEO_KEY);
  }

  if (typeof document === 'undefined') {
    scene.time.delayedCall(0, onUnavailable);
    return () => {};
  }

  const forcedTouch = typeof location !== 'undefined'
    && new URLSearchParams(location.search).has('touch');
  const mobile = forcedTouch || (typeof window !== 'undefined' && isTouchDevice());

  const overlay = document.createElement('div');
  overlay.dataset.role = 'ending-credits-overlay';
  overlay.style.cssText =
    'position:fixed;z-index:20;background:#000;overflow:hidden;' +
    'display:flex;align-items:center;justify-content:center;' +
    'opacity:0;transition:opacity 420ms ease-out;cursor:pointer;' +
    'touch-action:manipulation;user-select:none;-webkit-user-select:none;';

  const videoEl = takeWarmedVideoElement();
  videoEl.style.cssText =
    `width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;` +
    `padding:${mobile ? '5%' : '0'};transform:translateZ(0);background:#000;`;

  const hintEl = document.createElement('div');
  hintEl.textContent = t('Tap / A / SPACE to skip', '탭 / A / SPACE: 건너뛰기');
  hintEl.style.cssText =
    'position:absolute;right:20px;bottom:18px;z-index:2;pointer-events:none;' +
    'background:rgba(0,0,0,0.68);color:#ffffff;font-size:14px;font-weight:600;' +
    'padding:6px 11px;border-radius:6px;letter-spacing:0.01em;' +
    'font-family:"Trebuchet MS","Arial Rounded MT Bold","Noto Sans KR",sans-serif;' +
    'transition:opacity 320ms ease;';

  overlay.append(videoEl, hintEl);
  document.body.appendChild(overlay);

  const syncBounds = () => {
    const canvas = scene.game?.canvas;
    const rect = canvas?.getBoundingClientRect();
    if (rect && Number.isFinite(rect.width) && Number.isFinite(rect.height) && rect.width >= 2 && rect.height >= 2) {
      overlay.style.left = `${Math.round(rect.left)}px`;
      overlay.style.top = `${Math.round(rect.top)}px`;
      overlay.style.width = `${Math.round(rect.width)}px`;
      overlay.style.height = `${Math.round(rect.height)}px`;
      const radius = window.getComputedStyle(canvas).borderRadius;
      overlay.style.borderRadius = radius || '0px';
    } else {
      overlay.style.inset = '0';
      overlay.style.width = '100vw';
      overlay.style.height = '100vh';
      overlay.style.borderRadius = '0px';
    }
  };
  syncBounds();
  requestAnimationFrame(() => {
    syncBounds();
    overlay.style.opacity = '1';
  });

  let settled = false;
  let hasPlayed = false;
  let touchLocked = false;
  let lastActionAt = -Infinity;
  let startupTimer: Phaser.Time.TimerEvent | undefined;
  let fallbackTimer: Phaser.Time.TimerEvent | undefined;
  let hintFade: Phaser.Time.TimerEvent | undefined;
  let playbackStartNotified = false;

  const dispose = (): boolean => {
    if (settled) return false;
    settled = true;
    startupTimer?.remove(false);
    fallbackTimer?.remove(false);
    hintFade?.remove(false);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, abort);
    scene.game.scale.off(Phaser.Scale.Events.RESIZE, syncBounds);
    window.removeEventListener('resize', syncBounds);
    window.removeEventListener('pokemonkorea:mobile-layout', syncBounds);
    window.visualViewport?.removeEventListener('resize', syncBounds);
    window.visualViewport?.removeEventListener('scroll', syncBounds);
    window.removeEventListener(MOBILE_ACTION_EVENT, handleAction);
    overlay.removeEventListener('pointerdown', onOverlayPointerDown);
    videoEl.removeEventListener('ended', finish);
    videoEl.removeEventListener('error', unavailable);
    videoEl.removeEventListener('playing', onPlaying);
    videoEl.removeEventListener('play', onPlay);
    videoEl.removeEventListener('waiting', onWaiting);
    videoEl.removeEventListener('stalled', onWaiting);
    videoEl.removeEventListener('loadedmetadata', syncBounds);
    try {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    } catch { /* ignore media teardown errors */ }
    overlay.remove();
    return true;
  };

  const finish = () => {
    if (!dispose()) return;
    onComplete();
  };
  const unavailable = () => {
    if (!dispose()) return;
    onUnavailable();
  };
  const abort = () => { dispose(); };

  const showUnlockHint = () => {
    touchLocked = true;
    hintEl.style.opacity = '1';
    hintEl.textContent = t('Tap or press A to play', '탭 또는 A 버튼을 눌러 재생');
  };

  const notifyPlaying = () => {
    hasPlayed = true;
    touchLocked = false;
    startupTimer?.remove(false);
    onBufferingChange?.(false);
    if (!playbackStartNotified) {
      playbackStartNotified = true;
      onPlaybackStarted?.();
    }
    syncBounds();
    hintEl.style.opacity = '1';
    hintEl.textContent = t('Tap / A / SPACE to skip', '탭 / A / SPACE: 건너뛰기');
    hintFade?.remove(false);
    hintFade = scene.time.delayedCall(4200, () => {
      if (!settled) hintEl.style.opacity = '0.32';
    });
  };

  const onPlaying = () => notifyPlaying();
  const onPlay = () => {
    if (videoEl.readyState >= 2) notifyPlaying();
  };
  const onWaiting = () => {
    if (!hasPlayed || settled) return;
    onBufferingChange?.(true);
    hintEl.style.opacity = '1';
    hintEl.textContent = t('Buffering video...', '영상을 불러오는 중...');
  };

  const attemptPlay = (fromUserGesture: boolean) => {
    configureVideoElement(videoEl);
    try {
      const p = videoEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (!settled && videoEl.readyState >= 2) notifyPlaying();
        }).catch((err: { name?: string } | undefined) => {
          if (settled) return;
          if (!fromUserGesture && (err?.name === 'NotAllowedError' || err?.name === 'AbortError')) {
            showUnlockHint();
            return;
          }
          console.warn('[ending-credits] movie playback rejected; using in-game fallback:', err);
          unavailable();
        });
      }
    } catch (error) {
      console.warn('[ending-credits] movie unavailable; using in-game fallback:', error);
      scene.time.delayedCall(0, unavailable);
    }
  };

  const handleAction = () => {
    if (settled) return;
    const now = performance.now();
    // The mobile A button emits both a direct action event and a synthetic
    // SPACE key. Treat them as one gesture so the unlock tap cannot also skip.
    if (now - lastActionAt < 420) return;
    lastActionAt = now;
    if (touchLocked || !hasPlayed || videoEl.paused) {
      attemptPlay(true);
      return;
    }
    finish();
  };

  const onOverlayPointerDown = (e: Event) => {
    e.preventDefault();
    handleAction();
  };

  videoEl.addEventListener('ended', finish, { once: true });
  videoEl.addEventListener('error', unavailable, { once: true });
  videoEl.addEventListener('playing', onPlaying);
  videoEl.addEventListener('play', onPlay);
  videoEl.addEventListener('waiting', onWaiting);
  videoEl.addEventListener('stalled', onWaiting);
  videoEl.addEventListener('loadedmetadata', syncBounds);
  overlay.addEventListener('pointerdown', onOverlayPointerDown);
  window.addEventListener(MOBILE_ACTION_EVENT, handleAction);
  window.addEventListener('resize', syncBounds);
  window.addEventListener('pokemonkorea:mobile-layout', syncBounds);
  window.visualViewport?.addEventListener('resize', syncBounds);
  window.visualViewport?.addEventListener('scroll', syncBounds);
  scene.game.scale.on(Phaser.Scale.Events.RESIZE, syncBounds);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, abort);

  attemptPlay(false);

  // Guard against a stalled / Git-LFS pointer deployment where `<video>` never
  // reaches `playing` and isn't waiting on a user autoplay unlock.
  startupTimer = scene.time.delayedCall(8_000, () => {
    if (settled || hasPlayed || touchLocked || !videoEl.paused) return;
    console.warn('[ending-credits] movie did not start within 8s; using in-game fallback.');
    unavailable();
  });

  // Five-minute movie plus generous buffering allowance.
  fallbackTimer = scene.time.delayedCall(330_000, unavailable);
  return handleAction;
}
