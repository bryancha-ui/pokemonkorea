import Phaser from 'phaser';

// ── 마패 (mapae) — the northern 어사대 tokens ─────────────────────────────────────
// The Northern League doesn't use gym badges. Each of the eight 어사대장 (Inspectorate
// Chiefs) runs a regional test; clearing it awards one 마패 (the royal-inspector's horse
// tablet). All eight 마패 + the eight southern badges make a trainer eligible for the
// Northern League. Each entry keys a registry flag `mapae_<key>` set true on victory.

export interface MapaeDef {
  key: string;
  chiefKey: string;
  city: string;
  cityKo: string;
  chief: string;
  chiefKo: string;
  icon: string;
}

export const MAPAE: MapaeDef[] = [
  { key: 'kaesong', chiefKey: 'eosa-kaesong', city: 'Songhyeon', cityKo: '송현', chief: 'Inspector Chief Hyeon', chiefKo: '어사대장 현', icon: '📜' },
  { key: 'nampo', chiefKey: 'eosa-nampo', city: 'Parangpo', cityKo: '파랑포', chief: 'Inspector Chief Haemin', chiefKo: '어사대장 해민', icon: '🌊' },
  { key: 'wonsan', chiefKey: 'eosa-wonsan', city: 'Haesol', cityKo: '해솔', chief: 'Inspector Chief Haegang', chiefKo: '어사대장 해강', icon: '🥋' },
  { key: 'hamhung', chiefKey: 'eosa-hamhung', city: 'Gangcheoldo', cityKo: '강철도', chief: 'Inspector Chief Cheolju', chiefKo: '어사대장 철주', icon: '⚙️' },
  { key: 'chongjin', chiefKey: 'eosa-chongjin', city: 'Muyeonhang', cityKo: '무연항', chief: 'Inspector Chief Mukyeong', chiefKo: '어사대장 무경', icon: '🌫️' },
  { key: 'sinuiju', chiefKey: 'eosa-sinuiju', city: 'Binghagwan', cityKo: '빙하관', chief: 'Inspector Chief Amrok', chiefKo: '어사대장 압록', icon: '🧊' },
  { key: 'samjiyon', chiefKey: 'eosa-samjiyon', city: 'Samho', cityKo: '삼호', chief: 'Inspector Chief Seolwon', chiefKo: '어사대장 설원', icon: '🏔️' },
  { key: 'pyeongseong', chiefKey: 'eosa-pyeongseong', city: 'Gwanmunseong', cityKo: '관문성', chief: 'Supreme Commander Gwang', chiefKo: '어사대 총수 광', icon: '👑' },
];

/** All playable Northern 어사대 circuit, Onseong & Northern League scene keys. */
export const NORTHERN_SCENE_KEYS: ReadonlySet<string> = new Set<string>([
  'KaesongCityScene',
  'RyesongValleyScene',
  'NampoCityScene',
  'NampoBeachScene',
  'AhobiryongPassScene',
  'WonsanCityScene',
  'WonsanBeachScene',
  'SijungCoastScene',
  'HamhungCityScene',
  'HamhungMineScene',
  'HamhungNaengmyeonScene',
  'ChilboHighlandsScene',
  'ChongjinCityScene',
  'FogboundManorScene',
  'KaemaPlateauScene',
  'SinuijuCityScene',
  'SinuijuIceCaveScene',
  'NorthernBuildingScene',
  'RangrimFoothillsScene',
  'RangrimCavernScene',
  'RangrimAltarScene',
  'RangrimSnowfieldScene',
  'RangrimSummitScene',
  'SamjiyonCityScene',
  'SamjiyonAjitRoadScene',
  'NosdanHideoutScene',
  'PyeongseongCheckpointScene',
  'PyeongyangCityScene',
  'NorthernPlazaScene',
  'NorthernPCScene',
  'NorthernColiseumScene',
]);

/** The capital is the eighth/final trial, so its gate is unlocked by the seven
 * regional tablets only. Keep this rule central so checkpoints, Fly and direct
 * scene restores cannot disagree. */
export const PYEONGSEONG_REQUIRED_MAPAE = 7;
const REGIONAL_MAPAE_KEYS = MAPAE.filter(m => m.key !== 'pyeongseong').map(m => m.key);

const flag = (key: string) => `mapae_${key}`;

/**
 * Reconcile individual `mapae_<key>` flags and cached `mapaeCount` against
 * defeated 어사대장 (`trainerDefeated_eosa-*`) and Northern League completion flags.
 * Preserves the one-time reward ceremony when returning immediately from a chief battle.
 */
export function reconcileMapae(reg: Phaser.Data.DataManager): number {
  if (reg.get('northLeagueDone')) {
    for (const m of MAPAE) {
      if (!reg.get(flag(m.key))) reg.set(flag(m.key), true);
    }
  }
  const activeTrainerKey = reg.get('trainerKey') as string | undefined;
  for (const m of MAPAE) {
    if (reg.get(`trainerDefeated_${m.chiefKey}`) && !reg.get(flag(m.key))) {
      reg.set(flag(m.key), true);
      if (activeTrainerKey === m.chiefKey) {
        reg.set(`mapaePendingCeremony_${m.key}`, true);
      }
    }
  }
  const calculated = MAPAE.reduce((n, m) => n + (reg.get(flag(m.key)) ? 1 : 0), 0);
  if (reg.get('mapaeCount') !== calculated) reg.set('mapaeCount', calculated);
  return calculated;
}

export function hasMapae(reg: Phaser.Data.DataManager, key: string): boolean {
  reconcileMapae(reg);
  return !!reg.get(flag(key));
}

export function awardMapae(reg: Phaser.Data.DataManager, key: string): void {
  reg.set(flag(key), true);
  reconcileMapae(reg);
}

/** How many of the eight 마패 the player currently holds. */
export function mapaeCount(reg: Phaser.Data.DataManager): number {
  return reconcileMapae(reg);
}

/** Count only the seven tablets earned before entering Gwanmunseong. */
export function regionalMapaeCount(reg: Phaser.Data.DataManager): number {
  reconcileMapae(reg);
  return REGIONAL_MAPAE_KEYS.reduce((n, key) => n + (reg.get(flag(key)) ? 1 : 0), 0);
}

/** Authoritative entry condition for Pyeongseong/Gwanmunseong (7+ Mapae). */
export function canEnterPyeongseong(reg: Phaser.Data.DataManager): boolean {
  return regionalMapaeCount(reg) >= PYEONGSEONG_REQUIRED_MAPAE
    || mapaeCount(reg) >= PYEONGSEONG_REQUIRED_MAPAE;
}

/** Whether Phase 2 (Northern 어사대 circuit & Northern League) is unlocked/active. */
export function isNorthStoryUnlocked(reg: Phaser.Data.DataManager, currentScene?: string): boolean {
  if (reg.get('championDefeated')
    || reg.get('hallOfFame')
    || reg.get('trainerDefeated_champion-hwangeum')
    || reg.get('northInviteSeen')
    || reg.get('northLeagueDone')) {
    return true;
  }
  if (mapaeCount(reg) > 0) return true;
  const sceneKey = currentScene || (reg.get('lastScene') as string | undefined);
  return !!sceneKey && NORTHERN_SCENE_KEYS.has(sceneKey);
}

/** Eligible for the Northern League: all 8 마패 AND southern League/8-badge clearance. */
export function northernLeagueEligible(reg: Phaser.Data.DataManager): boolean {
  const southReady = !!(
    reg.get('sunriseGymDefeated')
    || reg.get('championDefeated')
    || reg.get('hallOfFame')
    || reg.get('northInviteSeen')
  );
  return mapaeCount(reg) >= 8 && southReady;
}
