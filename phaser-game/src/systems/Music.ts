import Phaser from 'phaser';

// ── Background music (Instant Streaming Architecture) ────────────────────────
// Previously `playBgm` called `scene.load.audio(key, url)` + WebAudio
// `decodeAudioData`, which blocked BGM playback for 2.5–3.5 seconds on every new
// map entry until the entire multi-megabyte MP3 finished downloading and decoding.
//
// We now stream tracks immediately via cached `HTMLAudioElement` instances
// (`preload = 'auto'`), starting playback within <50 ms as soon as the first audio
// frames buffer, while keeping a Phaser-Sound-compatible handle in `registry`
// (`bgmSound`, `bgmKey`, `bgmWanted`, `bgmMuted`) and automatically resuming on
// the first user gesture when browser autoplay policy defers initial playback.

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
  baekdupeak: BASE + 'bgm_baekdupeak.mp3',  // Baekdu Peak climb / Cheonji gate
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
  cheonji:    BASE + 'bgm_cheonji.mp3',     // Spirit of Cheonji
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

// Short, one-shot jingles that play OVER the current music (non-looping).
export const JINGLES: Record<string, string> = {
  victory:    BASE + 'bgm_victory.mp3',     // battle victory fanfare
  badge:      BASE + 'bgm_badge.mp3',       // badge / milestone get
  heal:       BASE + 'sfx_heal.mp3',        // Pokémon Center healing chime
};

const VOLUME = 0.35;
const JINGLE_VOLUME = 0.5;

interface BgmHandle {
  key: string;
  readonly isPlaying: boolean;
  stop(): void;
  destroy(): void;
  setMute(muted: boolean): void;
}

const bgmElements = new Map<string, HTMLAudioElement>();
const jingleElements = new Map<string, HTMLAudioElement>();
let unlockArmed = false;
let pendingUnlockRetry: (() => void) | null = null;

function resolveAudioUrl(rel: string): string {
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL(rel, document.baseURI).toString();
  }
  return rel;
}

function getOrCreateAudio(cache: Map<string, HTMLAudioElement>, key: string, url: string, loop: boolean, volume: number): HTMLAudioElement | null {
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

function armGestureUnlock(scene: Phaser.Scene): void {
  if (unlockArmed || typeof window === 'undefined') return;
  unlockArmed = true;
  const retry = () => {
    const fn = pendingUnlockRetry;
    if (fn) {
      pendingUnlockRetry = null;
      fn();
    }
  };
  for (const evt of ['pointerdown', 'keydown', 'touchstart'] as const) {
    window.addEventListener(evt, retry, { passive: true });
  }
  scene.sound?.on?.(Phaser.Sound.Events.UNLOCKED, retry);
}

function makeHandle(key: string, el: HTMLAudioElement): BgmHandle {
  let active = true;
  return {
    key,
    get isPlaying() {
      return active && !el.paused && !el.ended;
    },
    stop() {
      if (!active) return;
      active = false;
      try {
        el.pause();
        el.currentTime = 0;
      } catch { /* ignore media reset errors */ }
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
  if (muted) return;

  const curKey = reg.get('bgmKey') as string | undefined;
  const cur = reg.get('bgmSound') as BgmHandle | undefined;
  if (curKey === key && cur && cur.isPlaying) return;

  const url = TRACKS[key];
  if (!url) return;

  // Stop outgoing track immediately so previous map BGM never bleeds over.
  if (cur) {
    cur.stop();
    cur.destroy();
    reg.remove('bgmSound');
    reg.remove('bgmKey');
  }
  stopJingle(scene);

  const el = getOrCreateAudio(bgmElements, key, url, true, VOLUME);
  if (!el) return;
  el.muted = muted;
  try {
    if (el.currentTime > 0) el.currentTime = 0;
  } catch { /* metadata not yet loaded — starts at 0 automatically */ }

  const handle = makeHandle(key, el);
  reg.set('bgmSound', handle);
  reg.set('bgmKey', key);

  armGestureUnlock(scene);
  const startPlayback = () => {
    if (reg.get('bgmWanted') !== key || reg.get('bgmMuted')) return;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Browser autoplay blocked before first user interaction — queue immediate retry
        if (reg.get('bgmWanted') === key) {
          pendingUnlockRetry = () => {
            if (reg.get('bgmWanted') === key && !reg.get('bgmMuted')) {
              playBgm(scene, key);
            }
          };
        }
      });
    }
  };
  startPlayback();
}

/** Pre-warm a BGM track so future transitions have zero network latency. */
export function warmBgm(key: string): void {
  const url = TRACKS[key];
  if (!url) return;
  getOrCreateAudio(bgmElements, key, url, true, VOLUME);
}

/** Play a temporary track (e.g. a battle theme), remembering the current ambient
 *  track so `popBgm` can restore it when the battle ends. */
export function pushBgm(scene: Phaser.Scene, key: string): void {
  const reg = scene.game.registry;
  const activeKey = (reg.get('bgmKey') as string) || (reg.get('bgmWanted') as string) || '';
  reg.set('bgmPrevKey', activeKey);
  playBgm(scene, key);
}

/** Restore the ambient track saved by `pushBgm`. */
export function popBgm(scene: Phaser.Scene): void {
  const reg = scene.game.registry;
  const prev = reg.get('bgmPrevKey') as string | undefined;
  reg.remove('bgmPrevKey');
  if (prev) playBgm(scene, prev);
  else stopBgm(scene);
}

export function stopBgm(scene: Phaser.Scene): void {
  const reg = scene.game.registry;
  pendingUnlockRetry = null;
  const cur = reg.get('bgmSound') as BgmHandle | undefined;
  if (cur) { cur.stop(); cur.destroy(); }
  reg.remove('bgmSound');
  reg.remove('bgmKey');
  reg.remove('bgmWanted');
}

/** Stop a currently-playing one-shot jingle (if any). */
export function stopJingle(scene: Phaser.Scene): void {
  const reg = scene.game.registry;
  const j = reg.get('bgmJingle') as BgmHandle | undefined;
  if (j) { j.stop(); j.destroy(); }
  reg.remove('bgmJingle');
}

/** Play a short one-shot jingle (victory fanfare, badge get) OVER the current BGM. */
export function playJingle(scene: Phaser.Scene, key: string): void {
  if (scene.game.registry.get('bgmMuted')) return;
  const url = JINGLES[key];
  if (!url) return;
  stopJingle(scene);
  const el = getOrCreateAudio(jingleElements, key, url, false, JINGLE_VOLUME);
  if (!el) return;
  el.muted = false;
  try { el.currentTime = 0; } catch { /* ignore */ }
  const handle = makeHandle(key, el);
  scene.game.registry.set('bgmJingle', handle);
  const p = el.play();
  if (p && typeof p.catch === 'function') p.catch(() => { /* ignore locked jingle */ });
}

/** Toggle mute. Returns the new muted state. */
export function toggleBgmMute(scene: Phaser.Scene): boolean {
  const reg = scene.game.registry;
  const muted = !reg.get('bgmMuted');
  reg.set('bgmMuted', muted);
  const cur = reg.get('bgmSound') as BgmHandle | undefined;
  if (cur) cur.setMute(muted);
  if (!muted) {
    const wanted = reg.get('bgmWanted') as string | undefined;
    if (wanted && (!cur || !cur.isPlaying)) {
      playBgm(scene, wanted);
    }
  }
  return muted;
}
