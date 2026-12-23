import { markVisited } from '../data/RegionMap';
import { LeaderboardProgress } from '../systems/LeaderboardProgress';
import { LeaderboardApi } from '../systems/LeaderboardApi';

const SAVE_KEY = 'pokemon_korea_v2';
const BACKUP_KEY = 'pokemon_korea_v2_backup';
const AUTO_SAVE_SETTING_KEY = 'pokemon_korea_auto_save_v1';
const DURABLE_DB = 'pokemon_korea_saves';
const DURABLE_STORE = 'slots';
const PLAY_TIME_KEY = 'playTimeMs';
const PLAY_SESSION_STARTED_KEY = '_playSessionStartedAt';

function openDurableDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(DURABLE_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DURABLE_STORE)) req.result.createObjectStore(DURABLE_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function durableGet(key: string): Promise<string | null> {
  const db = await openDurableDb();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction(DURABLE_STORE, 'readonly').objectStore(DURABLE_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

async function durableSet(key: string, value: string): Promise<void> {
  const db = await openDurableDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DURABLE_STORE, 'readwrite');
      tx.objectStore(DURABLE_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    });
  } finally { db.close(); }
}

async function durableDelete(key: string): Promise<void> {
  const db = await openDurableDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DURABLE_STORE, 'readwrite');
      tx.objectStore(DURABLE_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB delete aborted'));
    });
  } finally { db.close(); }
}

function saveTimestamp(raw: string | null): number {
  if (!raw) return 0;
  try { return Number((JSON.parse(raw) as { timestamp?: number }).timestamp) || 0; }
  catch { return 0; }
}

function reportDurableError(action: string, error: unknown): void {
  // IndexedDB may be disabled in private browsing. localStorage remains the
  // primary synchronous path, so durable-mirror failure must not stop play.
  console.warn(`SaveManager ${action} failed:`, error);
}

// Preserve save/delete ordering. Without a queue, a slow save mirror could
// finish after New Game deleted the slot and unexpectedly resurrect old data.
let durableQueue: Promise<void> = Promise.resolve();
function queueDurable(action: string, task: () => Promise<void>): void {
  durableQueue = durableQueue.then(task, task).catch(e => reportDurableError(action, e));
}

// Transient navigation keys that must NOT be persisted (they drive one-shot transitions).
const TRANSIENT = new Set<string>([
  'returnX', 'returnY', 'routeReturnX', 'routeReturnY', 'r2ReturnX', 'r2ReturnY',
  'capitalReturnX', 'capitalReturnY', 'pineReturnX', 'pineReturnY',
  'baekduPassReturnX', 'baekduPassReturnY', 'baekduCityReturnX', 'baekduCityReturnY',
  'route3ReturnX', 'route3ReturnY', 'geumgangCityReturnX', 'geumgangCityReturnY',
  'route4ReturnX', 'route4ReturnY', 'haeanCityReturnX', 'haeanCityReturnY',
  'route5ReturnX', 'route5ReturnY', 'forestCityReturnX', 'forestCityReturnY',
  'ferryReturnX', 'ferryReturnY', 'jejuPortReturnX', 'jejuPortReturnY',
  'jejuVentReturnX', 'jejuVentReturnY',
  'route6ReturnX', 'route6ReturnY', 'sunriseCityReturnX', 'sunriseCityReturnY',
  'sunCliff1ReturnX', 'sunCliff1ReturnY', 'sunCliff2ReturnX', 'sunCliff2ReturnY',
  'sunCliff3ReturnX', 'sunCliff3ReturnY',
  'scholarsRoadReturnX', 'scholarsRoadReturnY',
  'leaguePlazaReturnX', 'leaguePlazaReturnY',
  'leagueReturnX', 'leagueReturnY',
  'northColiseumReturnX', 'northColiseumReturnY',
  'northPlazaReturnX', 'northPlazaReturnY',
  'pyeongyangReturnX', 'pyeongyangReturnY',
  'northReachesReturnX', 'northReachesReturnY',
  'sacredPeakReturnX', 'sacredPeakReturnY',
  'dolmoeReturnX', 'dolmoeReturnY', 'seoraeReturnX', 'seoraeReturnY',
  'gymPosX', 'gymPosY',
  // Live Phaser Sound objects / runtime music state — NOT serializable; must never be saved.
  'bgmSound', 'bgmJingle', 'bgmKey', 'bgmPrevKey', 'bgmMuted',
  'wildId', 'wildLevel', 'wildCustom', 'wildCatchRate', 'wildReturnScene',
  'trainerName', 'trainerKey', 'trainerPokemon', 'trainerExpPool', 'trainerReturnScene',
  'trainerBadgeFlag', 'trainerBadgeName', 'trainerBadgeTM', 'trainerWinLine',
  'bagFocusItem',
  'deptViaElevator',
  'playerSurfingWater',
  'rivalReturnScene',
  PLAY_SESSION_STARTED_KEY,
]);

function isTransientRegistryKey(k: string): boolean {
  return TRANSIENT.has(k)
    || /Return(?:X|Y|Scene)$/.test(k)
    || /^northBuilding(?:Id|Return)$/.test(k)
    || /^shipSpawn(?:Col|Row)$/.test(k);
}

export interface SaveData {
  version:   number;
  timestamp: number;
  scene:     string;
  px:        number;
  py:        number;
  /** Full snapshot of every persistent registry key (party, box, inventory, dex, flags…). */
  data:      Record<string, unknown>;
  // Convenience fields for the title-screen "Continue" preview:
  starterName?: string;
  starterLevel?: number;
}

export const SaveManager = {

  /** Start a fresh real-time segment without discarding the saved total. */
  beginPlaySession(registry: Phaser.Data.DataManager): void {
    registry.set(PLAY_SESSION_STARTED_KEY, Date.now());
  },

  /** Current accumulated play time, including the unsaved part of this session. */
  playTimeMs(registry: Phaser.Data.DataManager): number {
    const saved = Math.max(0, Number(registry.get(PLAY_TIME_KEY)) || 0);
    let started = Number(registry.get(PLAY_SESSION_STARTED_KEY));
    if (!Number.isFinite(started) || started <= 0 || started > Date.now()) {
      started = Date.now();
      registry.set(PLAY_SESSION_STARTED_KEY, started);
    }
    return saved + Math.max(0, Date.now() - started);
  },

  /** Auto-save is an install-wide preference, not part of a run. Keeping it
   *  outside SaveData means New Game and backup restore do not reset it. */
  isAutoSaveEnabled(): boolean {
    try { return localStorage.getItem(AUTO_SAVE_SETTING_KEY) !== 'off'; }
    catch { return true; }
  },

  setAutoSaveEnabled(enabled: boolean): void {
    try { localStorage.setItem(AUTO_SAVE_SETTING_KEY, enabled ? 'on' : 'off'); }
    catch { /* private browsing can reject preference writes */ }
  },

  toggleAutoSave(): boolean {
    const enabled = !this.isAutoSaveEnabled();
    this.setAutoSaveEnabled(enabled);
    return enabled;
  },

  /** Restore the newest valid save mirror before TitleScene checks Continue. */
  async bootstrapDurableStorage(): Promise<void> {
    try {
      const storage = navigator.storage;
      if (storage?.persist) void storage.persist().catch(() => false);

      for (const key of [SAVE_KEY, BACKUP_KEY]) {
        const local = localStorage.getItem(key);
        const durable = await durableGet(key);
        const newest = saveTimestamp(durable) > saveTimestamp(local) ? durable : local;
        if (newest) {
          if (newest !== local) localStorage.setItem(key, newest);
          if (newest !== durable) await durableSet(key, newest);
        }
      }
    } catch (e) { reportDurableError('bootstrap', e); }
  },

  /** Persist the game. Returns true on success, false if it couldn't be written
   *  (e.g. storage quota) — callers should surface a failure instead of assuming saved. */
  save(
    registry: Phaser.Data.DataManager,
    px: number,
    py: number,
    scene = 'WorldMapScene',
    source: 'auto' | 'manual' = 'auto',
  ): boolean {
    if (source === 'auto' && !this.isAutoSaveEnabled()) return false;
    // The Commander Ryeo popup is an isolated rehearsal. Never let its copied
    // party, battle damage, rewards, or debug flags reach the real save slot.
    if (registry.get('previewTour') || registry.get('ryeoBattleTest') || registry.get('sceneFlowTest')) return false;
    // Commit the current session segment before taking the registry snapshot.
    // The private segment start is transient; only the durable total is saved.
    const totalPlayTime = this.playTimeMs(registry);
    registry.set(PLAY_TIME_KEY, totalPlayTime);
    registry.set(PLAY_SESSION_STARTED_KEY, Date.now());
    const leaderboardSnapshot = LeaderboardProgress.sync(registry);
    // Remember the current resumable scene/position so menu/battle saves (which
    // don't know the scene) can record it correctly instead of defaulting to WorldMap.
    registry.set('lastScene', scene);
    registry.set('lastX', px);
    registry.set('lastY', py);
    // Record that this place has been visited (drives Fly destinations on the map).
    markVisited(registry, scene);
    // Snapshot the WHOLE registry except transient keys AND any non-serializable value
    // (a live Phaser object slipping into the registry would otherwise throw and, before,
    // silently wipe the whole save).
    const all = registry.getAll() as Record<string, unknown>;
    const data: Record<string, unknown> = {};
    for (const k of Object.keys(all)) {
      if (isTransientRegistryKey(k)) continue;
      const v = all[k];
      try { JSON.stringify(v); } catch { continue; }   // skip non-serializable values
      data[k] = v;
    }
    // Save-screen summary reflects the CURRENT party lead (name + level), not the
    // stale starterName/starterLevel registry values (which don't track evolutions or
    // every level-up). Fall back to the starter fields if the party can't be read.
    let leadName  = (registry.get('starterName')  as string) ?? '';
    let leadLevel = (registry.get('starterLevel') as number) ?? 5;
    try {
      const party = JSON.parse((registry.get('party') as string) ?? '[]') as { name?: string; level?: number }[];
      if (party[0]?.name) leadName = party[0].name;
      if (typeof party[0]?.level === 'number') leadLevel = party[0].level;
    } catch { /* keep the fallbacks */ }
    const payload: SaveData = {
      version: 2,
      timestamp: Date.now(),
      scene, px, py, data,
      starterName:  leadName,
      starterLevel: leadLevel,
    };
    try {
      const raw = JSON.stringify(payload);
      localStorage.setItem(SAVE_KEY, raw);
      queueDurable('mirror save', () => durableSet(SAVE_KEY, raw));
      LeaderboardApi.queue(leaderboardSnapshot);
      return true;
    } catch (e) {
      console.error('SaveManager.save failed:', e);
      return false;
    }
  },

  /** Save only when the player has enabled automatic saving. Explicit menu/F5
   *  saves continue to call save() and always work. */
  autoSave(registry: Phaser.Data.DataManager, px: number, py: number, scene = 'WorldMapScene'): boolean {
    return this.save(registry, px, py, scene, 'auto');
  },

  load(): SaveData | null {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw) as SaveData;
      if (data.version !== 2 || !data.data) return null;
      return data;
    } catch {
      return null;
    }
  },

  restore(registry: Phaser.Data.DataManager, data: SaveData): void {
    // Reset any dirty in-memory session flags first so returning to TitleScene
    // or restoring a backup never leaks unsaved progress into the loaded save.
    const wasMuted = !!registry.get('bgmMuted');
    registry.reset();
    if (wasMuted && !('bgmMuted' in data.data)) registry.set('bgmMuted', true);
    // Write back every saved key — restores party, box, inventory, money, dex, flags…
    for (const k of Object.keys(data.data)) {
      registry.set(k, data.data[k]);
    }
    const retiredCheonji = data.scene === 'CheonjiScene' || data.data['lastScene'] === 'CheonjiScene';
    const sceneKey = retiredCheonji ? 'RangrimAltarScene' : data.scene;
    const px = retiredCheonji ? 11 * 32 + 16 : data.px;
    const py = retiredCheonji ? 17 * 32 + 16 : data.py;
    if (retiredCheonji) {
      registry.set('lastScene', 'RangrimAltarScene');
      registry.set('lastX', px);
      registry.set('lastY', py);
      registry.set('rgAltarReturnX', px);
      registry.set('rgAltarReturnY', py);
    }
    // Position for the target scene to pick up. WorldMap reads the generic returnX/Y;
    // the 어사대 cities / beaches / mine read '<SceneKey>ReturnX/Y', so set both so the
    // player resumes exactly where they saved rather than at the scene's default spawn.
    registry.set('returnX', px);
    registry.set('returnY', py);
    if (sceneKey) {
      registry.set(sceneKey + 'ReturnX', px);
      registry.set(sceneKey + 'ReturnY', py);
    }
    this.beginPlaySession(registry);
  },

  exists(): boolean {
    return !!localStorage.getItem(SAVE_KEY);
  },

  /** Delete the save — but keep a one-slot backup first so a mistaken New Game is recoverable. */
  delete(): void {
    const cur = localStorage.getItem(SAVE_KEY);
    if (cur) {
      try { localStorage.setItem(BACKUP_KEY, cur); } catch { /* quota */ }
    }
    localStorage.removeItem(SAVE_KEY);
    queueDurable('delete mirror', async () => {
      if (cur) await durableSet(BACKUP_KEY, cur);
      await durableDelete(SAVE_KEY);
    });
  },

  hasBackup(): boolean {
    return !!localStorage.getItem(BACKUP_KEY);
  },

  /** Restore the backed-up save into the main slot (e.g. after an accidental New Game). */
  restoreBackup(): boolean {
    const b = localStorage.getItem(BACKUP_KEY);
    if (!b) return false;
    try {
      localStorage.setItem(SAVE_KEY, b);
      queueDurable('restore mirror', () => durableSet(SAVE_KEY, b));
      return true;
    } catch { return false; }
  },

  formatDate(ts: number): string {
    return new Date(ts).toLocaleString('ko-KR', {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  },
};
