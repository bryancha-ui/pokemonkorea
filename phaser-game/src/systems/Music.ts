import Phaser from 'phaser';

// ── Background music (Strict Singleton Instant-Streaming Controller) ─────────
// Streams tracks immediately via cached `HTMLAudioElement` instances
// (`preload = 'auto'`), starting playback within <50 ms while enforcing a
// global single-active-BGM invariant across:
//   • Module-level singleton state (survives `registry.reset()` on New Game)
//   • Monotonic request sequence tokens (`bgmSeq`) preventing async `.play()`
//     and browser gesture-unlock races from starting two tracks concurrently
//   • Phaser `SoundManager` sweep so legacy `scene.sound.add(...)` tracks
//     (e.g. ending credits) can never overlap streaming `<audio>` BGM
//   • Cutscene video pause/resume (`pauseBgm` / `resumeBgm`)
//   • Automatic BGM ducking while one-shot jingles (`victory`, `badge`, `heal`)
//     play so musical fanfares never clash at full volume over map themes
//   • Non-clobbering `pushBgm` / `popBgm` guards so duplicate battle pushes or
//     next-scene `create()` BGM transitions cannot be overwritten on shutdown.

const BASE = 'assets/bgm/';   // relative so BGM resolves under the GitHub Pages subpath
export const TRACKS: Record<string, string> = {
  // ── Towns & cities ──
  waterfall:  BASE + 'waterfallcity3.mp3',   // Waterfall City (world hub)
  waterfallnight: BASE + 'bgm_waterfall2.mp3', // Waterfall City midnight finale
  pineneedle: BASE + 'bgm_pineneedle.mp3',  // Pine Needle Town
  sudo:       BASE + 'bgm_sudo.mp3',        // Sudo / Capital City
  deptstore:  BASE + 'bgm_deptstore.mp3',   // Department Store
  baekdu:     BASE + 'bgm_baekdu.mp3',      // Seolbong City
  geumgang:   BASE + 'bgm_geumgang.mp3',    // Geumgang City
  haean:      BASE + 'bgm_haean.mp3',       // Haean City
  dolmoe:     BASE + 'bgm_dolmoe.mp3',      // Dolmoe City
  seorae:     BASE + 'bgm_seorae.mp3',      // Seorae Town
  sunrise:    BASE + 'bgm_sunrise.mp3',     // Sunrise City
  forest:     BASE + 'bgm_forest.mp3',      // Forest City
  jejudo:     BASE + 'bgm_jejudo.mp3',      // Jeju Island
  // ── Northern 어사대 circuit (post-league) ──
  pyeongyang: BASE + 'bgm_pyeongyang.mp3',  // Pyeongyang — northern capital
  kaesong:    BASE + 'bgm_kaesong.mp3',     // Songhyeon (송현)
  nampo:      BASE + 'bgm_nampo.mp3',       // Parangpo (파랑포)
  wonsan:     BASE + 'bgm_wonsan.mp3',      // Haesol (해솔)
  hamhung:    BASE + 'bgm_hamhung.mp3',     // Gangcheoldo (강철도)
  chongjin:   BASE + 'bgm_chongjin.mp3',    // Muyeonhang (무연항)
  sinuiju:    BASE + 'bgm_sinuiju.mp3',     // Binghagwan (빙하관)
  samjiyon:   BASE + 'bgm_samjiyon.mp3',    // Samho (삼호)
  eosa:       BASE + 'bgm_eosa.mp3',        // 어사대장 exam battle (마패 circuit)
  northplaza: BASE + 'bgm_northplaza.mp3',  // Northern League forecourt
  northleaguebattle: BASE + 'bgm_northleaguebattle.mp3', // Northern League battle
  northroute: BASE + 'bgm_northroute.mp3',  // northern field routes
  railnorth:  BASE + 'bgm_railnorth.mp3',   // the rail north
  baekducheck: BASE + 'bgm_baekducheck.mp3',// Baekdu checkpoint
  northreaches: BASE + 'NorthernReachesScene.mp3', // Northern Reaches (dedicated theme)
  sacredpeak: BASE + 'bgm_sacredpeak.mp3',  // Sacred Peak
  // Northern (post-game) cities
  seolhwa:    BASE + 'bgm_seolhwa.mp3',     // Seolhwa City (gate of the north)
  nunbit:     BASE + 'bgm_nunbit.mp3',      // Nunbit Village
  cheongun:   BASE + 'bgm_cheongun.mp3',    // Cheongun City
  baekak:     BASE + 'bgm_baekak.mp3',      // Baekak City (어사대 HQ)
  hauntedhouse: BASE + 'bgm_hauntedhouse.mp3', // Haunted House
  headquarternorth: BASE + 'bgm_headquarternorth%20(2).mp3', // 노스단 아지트 (Team North HQ)
  // ── Dedicated Northern-region map themes (one file per map; filename = scene name) ──
  ryesong:          BASE + 'ryesongvalleyscene.mp3',    // Ryesong Valley
  ahobiryong:       BASE + 'AhobiryongPassScene.mp3',   // Ahobiryong Pass
  sijung:           BASE + 'SijungCoastScene.mp3',      // Sijung Coast
  chilbo:           BASE + 'ChilboHighlandsScene.mp3',  // Chilbo Highlands
  kaema:            BASE + 'KaemaPlateauScene.mp3',     // Kaema Plateau
  nampobeach:       BASE + 'NampoBeachScene.mp3',       // Parangpo Beach
  wonsanbeach:      BASE + 'WonsanBeachScene.mp3',      // Haesol Beach
  icecave:          BASE + 'SinuijuIceCaveScene.mp3',   // Binghagwan Ice Cave
  rangrimfoothills: BASE + 'RangrimFoothillsScene.mp3', // Onseong Foothills
  rangrimcavern:    BASE + 'RangrimCavernScene.mp3',    // Onseong Lower Cavern
  rangrimsnow:      BASE + 'RangrimSnowfieldScene.mp3', // Onseong Snow Ridge
  // ── Routes & field ──
  route1:     BASE + 'bgm_route1.mp3',
  route2:     BASE + 'bgm_route2.mp3',
  route3:     BASE + 'bgm_route3.mp3',
  route4:     BASE + 'bgm_route4.mp3',
  route5:     BASE + 'bgm_route5.mp3',
  route6:     BASE + 'bgm_route6.mp3',
  baekdupass: BASE + 'bgm_baekdupass.mp3',  // Seolbong Highland Pass
  baekdupeak: BASE + 'bgm_baekdupeak.mp3',  // Baekdu Peak climb
  scholarsroad: BASE + 'bgm_scholarsroad.mp3', // Scholar's Road (victory road)
  seoraepass: BASE + 'bgm_seoraepass.mp3',  // Seorae Pass
  // ── Jeju sea-voyage suite (ferry chapter) ──
  ferrydusk:  BASE + 'bgm_ferrydusk.mp3',   // Haean Port — Boarding at Dusk
  ferrynight: BASE + 'bgm_ferrynight.mp3',  // The Night Crossing (calm sailing)
  ferrystorm: BASE + 'bgm_ferrystorm.mp3',  // The Strait's Fury (storm mini-event)
  vents:      BASE + 'bgm_vents.mp3',        // Approach to the Vents (eerie volcanic arrival)
  dolmoemine: BASE + 'bgm_dolmoemine.mp3',  // Dolmoe Mine
  // ── Battle themes ──
  wild:       BASE + 'bgm_wild.mp3',
  trainer:    BASE + 'bgm_trainer.mp3',
  gymleader:  BASE + 'bgm_gymleader.mp3',
  rival:      BASE + 'bgm_rival.mp3',
  suri:       BASE + 'bgm_suri.mp3',        // Team Suri
  groupnorth: BASE + 'bgm_groupnorth.mp3',  // 노스단 (Group North)
  elitefour:  BASE + 'bgm_elitefour.mp3',   // Onnuri League Elite Four
  champion:   BASE + 'bgm_champion.mp3',    // Champion Hwangeum
  championapproach: BASE + 'champion_appoach_hwangeum.mp3', // Prelude on Hwangeum's stage, before the battle
  northelite: BASE + 'bgm_northelite.mp3',  // Northern League Elite Four
  taewang:    BASE + 'bgm_taewang.mp3',     // Northern Champion Taewang
  sovereign:  BASE + 'bgm_sovereign.mp3',   // 노스단 Sovereign-Claimant
  // ── Legendary / boss encounters ──
  nabihalmang: BASE + 'bgm_nabihalmang.mp3',
  hwanung:    BASE + 'bgm_hwanung.mp3',
  dancheong:  BASE + 'bgm_dancheong.mp3',   // The Dancheong Shield
  poongbaek:  BASE + 'bgm_poongbaek.mp3',   // 풍백 (Wind)
  woosa:      BASE + 'bgm_woosa.mp3',       // 우사 (Rain)
  woonsa:     BASE + 'bgm_woonsa.mp3',      // 운사 (Clouds)
  // ── Utility / interior ──
  title:      BASE + 'bgm_title.mp3',       // Title screen
  professorintro: BASE + 'bgm_professorintro.mp3', // Professor Song's opening narration
  center:     BASE + 'pokemoncenter.mp3',      // Pokémon Center
  mart:       BASE + 'bgm_mart.mp3',        // Poké Mart / shop
  gyminterior: BASE + 'bgm_gyminterior.mp3',// Gym interior (approaching leader)
  leagueinterior: BASE + 'bgm_leagueinterior.mp3', // League interior
  halloffame: BASE + 'bgm_halloffame.mp3',  // Hall of Fame
  evolution:  BASE + 'bgm_evolution.mp3',   // Evolution sequence
  endingcredits: BASE + 'bgm_endingcredits.mp3',  // Ending credits — first movement
  endingcredits2: BASE + 'pokemon_endingcretids.mp3', // Ending credits — second movement
};

// Short, one-shot jingles (non-looping). Active BGM ducks while a jingle plays.
export const JINGLES: Record<string, string> = {
  victory:    BASE + 'bgm_victory.mp3',     // battle victory fanfare
  badge:      BASE + 'bgm_badge.mp3',       // badge / milestone get
  heal:       BASE + 'sfx_heal.mp3',        // Pokémon Center healing chime
};

const VOLUME = 0.35;
const JINGLE_VOLUME = 0.5;
const TRACK_KEY_SET = new Set<string>([...Object.keys(TRACKS), ...Object.keys(JINGLES)]);

interface BgmHandle {
  key: string;
  readonly isPlaying: boolean;
  stop(): void;
  destroy(): void;
  setMute(muted: boolean): void;
}

const bgmElements = new Map<string, HTMLAudioElement>();
const jingleElements = new Map<string, HTMLAudioElement>();

// Module-level singleton state — survives `registry.reset()` so no `<audio>`
// element can ever become an unstoppable orphan across New Game / Continue.
let activeBgmKey = '';
let activeBgmEl: HTMLAudioElement | null = null;
let activeBgmHandle: BgmHandle | null = null;
let activeJingleKey = '';
let activeJingleEl: HTMLAudioElement | null = null;
let activeJingleHandle: BgmHandle | null = null;
let bgmSeq = 0;
let jingleSeq = 0;
let bgmPausedDepth = 0;
let pushedAmbientKey = '';
let pushedTempKey = '';
let unlockArmed = false;
let lifecycleArmed = false;
let lastGameRef: Phaser.Game | null = null;
let pendingUnlockRetry: (() => void) | null = null;

function resolveAudioUrl(rel: string): string {
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL(rel, document.baseURI).toString();
  }
  return rel;
}

function effectiveBgmVolume(): number {
  return activeJingleEl ? 0 : VOLUME;
}

function getOrCreateAudio(
  cache: Map<string, HTMLAudioElement>,
  key: string,
  url: string,
  loop: boolean,
  volume: number,
): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  let el = cache.get(key);
  if (!el) {
    el = new Audio(resolveAudioUrl(url));
    el.preload = 'auto';
    el.loop = loop;
    el.volume = volume;
    cache.set(key, el);
  } else {
    el.loop = loop;
    el.volume = volume;
  }
  return el;
}

/** Guarantee that every cached BGM `<audio>` except `keep` is paused and reset. */
function silenceAllOtherBgmElements(keep: HTMLAudioElement | null): void {
  for (const el of bgmElements.values()) {
    if (el === keep) continue;
    try {
      if (!el.paused) el.pause();
      if (el.currentTime > 0) el.currentTime = 0;
    } catch { /* ignore media reset errors */ }
  }
}

/** Guarantee that every cached jingle `<audio>` except `keep` is paused and reset. */
function silenceAllOtherJingleElements(keep: HTMLAudioElement | null): void {
  for (const el of jingleElements.values()) {
    if (el === keep) continue;
    try {
      el.onended = null;
      if (!el.paused) el.pause();
      if (el.currentTime > 0) el.currentTime = 0;
    } catch { /* ignore media reset errors */ }
  }
}

/** Sweep Phaser's `SoundManager` so any BGM track added directly via
 *  `scene.sound.add(...)` (such as ending credits) stops when BGM changes. */
function stopPhaserManagedBgmSounds(scene?: Phaser.Scene): void {
  const mgr = scene?.game?.sound as (Phaser.Sound.BaseSoundManager & { sounds?: Phaser.Sound.BaseSound[] }) | undefined;
  const list = mgr?.sounds;
  if (!Array.isArray(list) || !list.length) return;
  for (const snd of [...list]) {
    if (snd && TRACK_KEY_SET.has(snd.key)) {
      try {
        snd.stop();
        snd.destroy();
      } catch { /* ignore */ }
    }
  }
}

/** Resume WebAudio + streaming `<audio>` BGM after the user switches apps/tabs
 *  (especially during battles on mobile browsers / WebViews). */
function tryRecoverBackgroundAudio(): void {
  if (typeof document !== 'undefined' && document.hidden) return;
  const game = lastGameRef;
  const reg = game?.registry;
  if (reg?.get('bgmMuted')) return;

  // 1. Resume Phaser's WebAudio AudioContext if OS suspended/interrupted it.
  const soundMgr = game?.sound as (Phaser.Sound.BaseSoundManager & {
    context?: AudioContext & { state?: string };
  }) | undefined;
  const ctx = soundMgr?.context;
  if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
    try { void ctx.resume().catch(() => { /* await next gesture */ }); } catch { /* ignore */ }
  }

  // 2. Run any pending initial gesture-unlock callback first.
  const fn = pendingUnlockRetry;
  if (fn) {
    pendingUnlockRetry = null;
    fn();
  }

  if (bgmPausedDepth > 0) return;

  // 3. If the active BGM `<audio>` was paused by the OS while backgrounded,
  //    resume it from its current playback position without restarting from 0.
  const wanted = (reg?.get('bgmWanted') as string | undefined) || activeBgmKey;
  if (activeBgmEl && activeBgmKey && (!wanted || activeBgmKey === wanted)) {
    if (activeBgmEl.paused) {
      silenceAllOtherBgmElements(activeBgmEl);
      activeBgmEl.muted = false;
      activeBgmEl.volume = effectiveBgmVolume();
      const mySeq = bgmSeq;
      const myEl = activeBgmEl;
      const p = myEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (bgmSeq === mySeq && activeBgmEl === myEl) {
            pendingUnlockRetry = () => {
              if (bgmSeq === mySeq && activeBgmEl === myEl && !reg?.get('bgmMuted') && bgmPausedDepth === 0) {
                myEl.muted = false;
                myEl.volume = effectiveBgmVolume();
                void myEl.play().catch(() => { /* ignore */ });
              }
            };
          }
        });
      }
    }
    return;
  }

  // 4. Fallback: if no element is active but a track is wanted, re-trigger it.
  if (wanted && TRACKS[wanted] && game) {
    const activeScene = game.scene.getScenes(true)[0];
    if (activeScene) playBgm(activeScene, wanted);
  }
}

function armGestureUnlock(scene: Phaser.Scene): void {
  lastGameRef = scene.game;
  if (typeof window === 'undefined') return;
  if (!unlockArmed) {
    unlockArmed = true;
    for (const evt of ['pointerdown', 'keydown', 'touchstart'] as const) {
      window.addEventListener(evt, tryRecoverBackgroundAudio, { passive: true });
    }
    scene.sound?.on?.(Phaser.Sound.Events.UNLOCKED, tryRecoverBackgroundAudio);
  }
  if (!lifecycleArmed) {
    lifecycleArmed = true;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          tryRecoverBackgroundAudio();
          setTimeout(tryRecoverBackgroundAudio, 120);
        }
      });
    }
    window.addEventListener('pageshow', tryRecoverBackgroundAudio);
    window.addEventListener('focus', tryRecoverBackgroundAudio);
  }
}

function makeHandle(key: string, el: HTMLAudioElement, onStop?: () => void): BgmHandle {
  let active = true;
  return {
    key,
    get isPlaying() {
      return active && !el.paused && !el.ended;
    },
    stop() {
      if (!active) return;
      active = false;
      el.playbackRate = 1;
      try {
        el.pause();
        if (el.currentTime > 0) el.currentTime = 0;
      } catch { /* ignore media reset errors */ }
      onStop?.();
    },
    destroy() {
      this.stop();
    },
    setMute(muted: boolean) {
      el.muted = muted;
    },
  };
}

export function playBgm(scene: Phaser.Scene, key: string): void {
  const reg = scene.game.registry;
  const muted = !!reg.get('bgmMuted');
  reg.set('bgmWanted', key);

  const url = TRACKS[key];
  if (!url) return;

  // Always silence any stray Phaser-managed BGM tracks and any non-target
  // `<audio>` elements — even if `registry` was reset externally.
  stopPhaserManagedBgmSounds(scene);

  if (muted) {
    bgmSeq++;
    pendingUnlockRetry = null;
    activeBgmHandle?.stop();
    silenceAllOtherBgmElements(null);
    activeBgmKey = '';
    activeBgmEl = null;
    activeBgmHandle = null;
    reg.remove('bgmSound');
    reg.remove('bgmKey');
    return;
  }

  // Idempotent guard: if this exact track is ALREADY our singleton active track
  // (either actively playing or already loading/awaiting gesture unlock), do NOT
  // restart from 0 or spawn a duplicate `.play()` race — just ensure all other
  // elements are silenced and registry references are intact.
  if (activeBgmKey === key && activeBgmEl && activeBgmHandle) {
    silenceAllOtherBgmElements(activeBgmEl);
    activeBgmEl.muted = false;
    activeBgmEl.volume = effectiveBgmVolume();
    reg.set('bgmSound', activeBgmHandle);
    reg.set('bgmKey', key);
    if (activeBgmEl.paused && bgmPausedDepth === 0) {
      const mySeq = bgmSeq;
      const p = activeBgmEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (bgmSeq === mySeq && activeBgmKey === key) {
            pendingUnlockRetry = () => {
              if (bgmSeq === mySeq && reg.get('bgmWanted') === key && !reg.get('bgmMuted')) {
                playBgm(scene, key);
              }
            };
          }
        });
      }
    }
    return;
  }

  const mySeq = ++bgmSeq;
  pendingUnlockRetry = null;

  // Stop outgoing track & any active jingle immediately so nothing overlaps.
  const prevReg = reg.get('bgmSound') as BgmHandle | undefined;
  if (prevReg && prevReg !== activeBgmHandle) {
    try { prevReg.stop(); prevReg.destroy(); } catch { /* ignore */ }
  }
  if (activeBgmHandle) {
    activeBgmHandle.stop();
  }
  stopJingle(scene);

  const el = getOrCreateAudio(bgmElements, key, url, true, effectiveBgmVolume());
  if (!el) return;
  silenceAllOtherBgmElements(el);
  el.muted = false;
  el.volume = effectiveBgmVolume();
  try {
    if (el.currentTime > 0) el.currentTime = 0;
  } catch { /* metadata not yet loaded — starts at 0 automatically */ }

  activeBgmKey = key;
  activeBgmEl = el;
  const handle = makeHandle(key, el, () => {
    if (activeBgmEl === el) {
      activeBgmKey = '';
      activeBgmEl = null;
      activeBgmHandle = null;
    }
  });
  activeBgmHandle = handle;
  reg.set('bgmSound', handle);
  reg.set('bgmKey', key);

  armGestureUnlock(scene);
  if (bgmPausedDepth > 0) return;

  const p = el.play();
  if (p && typeof p.then === 'function') {
    p.then(() => {
      // If another track took over while this promise was resolving, immediately pause!
      if (bgmSeq !== mySeq || activeBgmEl !== el || reg.get('bgmMuted') || bgmPausedDepth > 0) {
        try { el.pause(); } catch { /* ignore */ }
      }
    }).catch(() => {
      if (bgmSeq === mySeq && reg.get('bgmWanted') === key) {
        pendingUnlockRetry = () => {
          if (bgmSeq === mySeq && reg.get('bgmWanted') === key && !reg.get('bgmMuted')) {
            activeBgmKey = '';
            activeBgmEl = null;
            activeBgmHandle = null;
            playBgm(scene, key);
          }
        };
      }
    });
  }
}

/** Push the current track a little faster (a trainer's last Pokémon). Resets when the track stops. */
export function setBgmTempo(rate: number): void {
  if (activeBgmEl) activeBgmEl.playbackRate = rate;
}

/** Drop the music under a big moment, then bring it back. */
export function duckBgm(ms: number, level: number): void {
  const el = activeBgmEl;
  if (!el) return;
  el.volume = effectiveBgmVolume() * level;
  setTimeout(() => { if (activeBgmEl === el) el.volume = effectiveBgmVolume(); }, ms);
}

/** Pre-warm a BGM track so future transitions have zero network latency. */
export function warmBgm(key: string): void {
  const url = TRACKS[key];
  if (!url) return;
  getOrCreateAudio(bgmElements, key, url, true, VOLUME);
}

/** Temporarily pause streaming BGM (e.g. during audible cutscene videos). */
export function pauseBgm(scene?: Phaser.Scene): void {
  bgmPausedDepth++;
  if (activeBgmEl && !activeBgmEl.paused) {
    try { activeBgmEl.pause(); } catch { /* ignore */ }
  }
  if (activeJingleEl && !activeJingleEl.paused) {
    try { activeJingleEl.pause(); } catch { /* ignore */ }
  }
  void scene;
}

/** Resume streaming BGM after a cutscene video completes. */
export function resumeBgm(scene: Phaser.Scene): void {
  bgmPausedDepth = Math.max(0, bgmPausedDepth - 1);
  if (bgmPausedDepth > 0) return;
  const reg = scene.game.registry;
  if (reg.get('bgmMuted')) return;
  if (activeBgmEl && activeBgmKey) {
    silenceAllOtherBgmElements(activeBgmEl);
    activeBgmEl.volume = effectiveBgmVolume();
    const p = activeBgmEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => { /* await next gesture */ });
  } else {
    const wanted = reg.get('bgmWanted') as string | undefined;
    if (wanted && TRACKS[wanted]) playBgm(scene, wanted);
  }
}

/** Play a temporary track (e.g. a battle theme), remembering the current ambient
 *  track so `popBgm` can restore it when the battle ends. Calling `pushBgm`
 *  repeatedly with the same battle track never overwrites the saved ambient key. */
export function pushBgm(scene: Phaser.Scene, key: string): void {
  const reg = scene.game.registry;
  const current = activeBgmKey || (reg.get('bgmKey') as string) || (reg.get('bgmWanted') as string) || '';
  if (current && current !== key) {
    pushedAmbientKey = current;
    reg.set('bgmPrevKey', current);
  } else if (current && !pushedAmbientKey) {
    // Same track already playing: the Poké Mart room plays 'mart' and its shop
    // overlay pushes 'mart' again. Recording nothing made popBgm() find no
    // previous track and stopBgm() — the music died on "Back" in the shop.
    // (A nested push keeps the original ambient track recorded above.)
    pushedAmbientKey = current;
    reg.set('bgmPrevKey', current);
  } else if (!pushedAmbientKey) {
    const existingPrev = (reg.get('bgmPrevKey') as string) || '';
    if (existingPrev && existingPrev !== key) pushedAmbientKey = existingPrev;
  }
  pushedTempKey = key;
  playBgm(scene, key);
}

/** Restore the ambient track saved by `pushBgm`, UNLESS a new scene has already
 *  started a different BGM track prior to the old battle scene's shutdown event. */
export function popBgm(scene: Phaser.Scene): void {
  const reg = scene.game.registry;
  const prev = pushedAmbientKey || (reg.get('bgmPrevKey') as string | undefined) || '';
  const tempKey = pushedTempKey;
  pushedAmbientKey = '';
  pushedTempKey = '';
  reg.remove('bgmPrevKey');

  // Always stop lingering battle victory jingles on battle exit.
  if (activeJingleKey === 'victory') stopJingle(scene);

  // If another scene already took ownership of BGM with a track different from
  // the pushed battle track, never clobber the new scene's music!
  const currentWanted = (reg.get('bgmWanted') as string | undefined) || activeBgmKey;
  if (tempKey && currentWanted && currentWanted !== tempKey) {
    return;
  }

  if (prev) playBgm(scene, prev);
  else stopBgm(scene);
}

export function stopBgm(scene: Phaser.Scene): void {
  const reg = scene.game.registry;
  bgmSeq++;
  pendingUnlockRetry = null;
  const cur = reg.get('bgmSound') as BgmHandle | undefined;
  if (cur && cur !== activeBgmHandle) {
    try { cur.stop(); cur.destroy(); } catch { /* ignore */ }
  }
  if (activeBgmHandle) activeBgmHandle.stop();
  silenceAllOtherBgmElements(null);
  stopPhaserManagedBgmSounds(scene);
  activeBgmKey = '';
  activeBgmEl = null;
  activeBgmHandle = null;
  reg.remove('bgmSound');
  reg.remove('bgmKey');
  reg.remove('bgmWanted');
}

/** Restore ducked BGM volume once a jingle finishes or is stopped. */
function restoreDuckedBgmVolume(scene?: Phaser.Scene): void {
  if (!activeBgmEl) return;
  const muted = !!(scene?.game?.registry?.get('bgmMuted'));
  activeBgmEl.volume = muted ? 0 : VOLUME;
}

/** Stop a currently-playing one-shot jingle (if any). */
export function stopJingle(scene: Phaser.Scene): void {
  jingleSeq++;
  const reg = scene.game.registry;
  const j = reg.get('bgmJingle') as BgmHandle | undefined;
  if (j && j !== activeJingleHandle) {
    try { j.stop(); j.destroy(); } catch { /* ignore */ }
  }
  if (activeJingleHandle) activeJingleHandle.stop();
  silenceAllOtherJingleElements(null);
  activeJingleKey = '';
  activeJingleEl = null;
  activeJingleHandle = null;
  reg.remove('bgmJingle');
  restoreDuckedBgmVolume(scene);
}

/** Play a short one-shot jingle (victory fanfare, badge get, heal chime),
 *  temporarily ducking any active BGM so two musical tracks never overlap. */
export function playJingle(scene: Phaser.Scene, key: string): void {
  if (scene.game.registry.get('bgmMuted')) return;
  const url = JINGLES[key];
  if (!url) return;
  stopJingle(scene);
  const myJingleSeq = ++jingleSeq;
  const el = getOrCreateAudio(jingleElements, key, url, false, JINGLE_VOLUME);
  if (!el) return;
  silenceAllOtherJingleElements(el);
  el.muted = false;
  el.volume = JINGLE_VOLUME;
  try { if (el.currentTime > 0) el.currentTime = 0; } catch { /* ignore */ }

  // Duck active BGM cleanly for the duration of the jingle.
  if (activeBgmEl) activeBgmEl.volume = 0;

  activeJingleKey = key;
  activeJingleEl = el;
  const handle = makeHandle(key, el, () => {
    if (activeJingleEl === el) {
      activeJingleKey = '';
      activeJingleEl = null;
      activeJingleHandle = null;
      restoreDuckedBgmVolume(scene);
    }
  });
  activeJingleHandle = handle;
  scene.game.registry.set('bgmJingle', handle);

  el.onended = () => {
    if (jingleSeq !== myJingleSeq) return;
    el.onended = null;
    if (activeJingleEl === el) {
      activeJingleKey = '';
      activeJingleEl = null;
      activeJingleHandle = null;
      scene.game.registry.remove('bgmJingle');
      restoreDuckedBgmVolume(scene);
    }
  };

  const p = el.play();
  if (p && typeof p.catch === 'function') {
    p.catch(() => {
      if (jingleSeq === myJingleSeq) {
        activeJingleKey = '';
        activeJingleEl = null;
        activeJingleHandle = null;
        restoreDuckedBgmVolume(scene);
      }
    });
  }
}

/** Toggle mute. Returns the new muted state. */
export function toggleBgmMute(scene: Phaser.Scene): boolean {
  const reg = scene.game.registry;
  const muted = !reg.get('bgmMuted');
  reg.set('bgmMuted', muted);
  if (muted) {
    if (activeBgmHandle) activeBgmHandle.setMute(true);
    silenceAllOtherBgmElements(activeBgmEl);
    stopJingle(scene);
  } else {
    if (activeBgmHandle && activeBgmEl) {
      activeBgmHandle.setMute(false);
      activeBgmEl.volume = effectiveBgmVolume();
    }
    const wanted = (reg.get('bgmWanted') as string | undefined) || activeBgmKey;
    if (wanted && (!activeBgmHandle || !activeBgmHandle.isPlaying)) {
      playBgm(scene, wanted);
    }
  }
  return muted;
}
