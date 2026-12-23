import Phaser from 'phaser';
import { stops } from '../data/TravelWorld';
import { nodeForScene } from '../data/RegionMap';
import { PartySystem } from './PartySystem';
import { showHisuiToast } from './HisuiSurveySystem';
import { t } from './i18n';
import { SaveManager } from '../utils/SaveManager';

const TILE = 32;

export interface TownRespawnSpec {
  nodeId: string;
  townScene: string;
  centerKey: string;
  returnXKey: string;
  returnYKey: string;
  x: number;
  y: number;
  nameEn: string;
  nameKo: string;
  nameJa: string;
  north?: boolean;
}

/**
 * Verified Pokémon Center doorstep coordinates for every town & city across the
 * Onnuri Peninsula (South, Jeju Island, and the Northern Eosa Circuit).
 */
export const TOWN_RESPAWN_TABLE: Readonly<Record<string, TownRespawnSpec>> = {
  waterfall: {
    nodeId: 'waterfall',
    townScene: 'WorldMapScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'returnX',
    returnYKey: 'returnY',
    x: 25 * TILE + 16,
    y: 18 * TILE + 16,
    nameEn: 'Waterfall City',
    nameKo: '폭포시티',
    nameJa: '滝シティ',
  },
  capitol: {
    nodeId: 'capitol',
    townScene: 'CapitolCityScene',
    centerKey: 'CapitolPCScene',
    returnXKey: 'capitalReturnX',
    returnYKey: 'capitalReturnY',
    x: 7 * TILE + 16,
    y: 52 * TILE + 16,
    nameEn: 'Capitol City',
    nameKo: '수도시티',
    nameJa: '首都シティ',
  },
  pineneedle: {
    nodeId: 'pineneedle',
    townScene: 'PineNeedleTownScene',
    centerKey: 'PineNeedlePCScene',
    returnXKey: 'pineReturnX',
    returnYKey: 'pineReturnY',
    x: 6 * TILE + 16,
    y: 11 * TILE + 16,
    nameEn: 'Pine Needle Town',
    nameKo: '솔잎마을',
    nameJa: '松葉タウン',
  },
  baekducity: {
    nodeId: 'baekducity',
    townScene: 'BaekduCityScene',
    centerKey: 'BaekduPCScene',
    returnXKey: 'baekduCityReturnX',
    returnYKey: 'baekduCityReturnY',
    x: 5 * TILE + 16,
    y: 12 * TILE + 16,
    nameEn: 'Seolbong City',
    nameKo: '설봉시티',
    nameJa: '雪峰シティ',
  },
  geumgang: {
    nodeId: 'geumgang',
    townScene: 'GeumgangCityScene',
    centerKey: 'GeumgangPCScene',
    returnXKey: 'geumgangCityReturnX',
    returnYKey: 'geumgangCityReturnY',
    x: 5 * TILE + 16,
    y: 12 * TILE + 16,
    nameEn: 'Geumgang City',
    nameKo: '금강시티',
    nameJa: '錦江シティ',
  },
  haean: {
    nodeId: 'haean',
    townScene: 'HaeanCityScene',
    centerKey: 'HaeanPCScene',
    returnXKey: 'haeanCityReturnX',
    returnYKey: 'haeanCityReturnY',
    x: 5 * TILE + 16,
    y: 11 * TILE + 16,
    nameEn: 'Haean City',
    nameKo: '해안시티',
    nameJa: '海岸シティ',
  },
  forest: {
    nodeId: 'forest',
    townScene: 'ForestCityScene',
    centerKey: 'ForestPCScene',
    returnXKey: 'forestCityReturnX',
    returnYKey: 'forestCityReturnY',
    x: 5 * TILE + 16,
    y: 11 * TILE + 16,
    nameEn: 'Forest City',
    nameKo: '숲시티',
    nameJa: '森シティ',
  },
  jeju: {
    nodeId: 'jeju',
    townScene: 'JejuCityScene',
    centerKey: 'JejuPCScene',
    returnXKey: 'jejuCityReturnX',
    returnYKey: 'jejuCityReturnY',
    x: 11 * TILE + 16,
    y: 12 * TILE + 16,
    nameEn: 'Jeju City',
    nameKo: '제주시티',
    nameJa: '済州シティ',
  },
  jejuport: {
    nodeId: 'jeju',
    townScene: 'JejuPortScene',
    centerKey: 'JejuPCScene',
    returnXKey: 'jejuPortReturnX',
    returnYKey: 'jejuPortReturnY',
    x: 5 * TILE + 16,
    y: 9 * TILE + 16,
    nameEn: 'Jeju Port',
    nameKo: '제주 포구',
    nameJa: '済州港',
  },
  dolmoe: {
    nodeId: 'dolmoe',
    townScene: 'DolmoeCityScene',
    centerKey: 'DolmoePCScene',
    returnXKey: 'dolmoeReturnX',
    returnYKey: 'dolmoeReturnY',
    x: 16 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Dolmoe City',
    nameKo: '돌뫼시티',
    nameJa: 'トルメシティ',
  },
  seorae: {
    nodeId: 'seorae',
    townScene: 'SeoraeTownScene',
    centerKey: 'SeoraePCScene',
    returnXKey: 'seoraeReturnX',
    returnYKey: 'seoraeReturnY',
    x: 34 * TILE + 16,
    y: 12 * TILE + 16,
    nameEn: 'Seorae Town',
    nameKo: '서래마을',
    nameJa: 'ソレタウン',
  },
  sunrise: {
    nodeId: 'sunrise',
    townScene: 'SunriseCityScene',
    centerKey: 'SunrisePCScene',
    returnXKey: 'sunriseCityReturnX',
    returnYKey: 'sunriseCityReturnY',
    x: 5 * TILE + 16,
    y: 13 * TILE + 16,
    nameEn: 'Sunrise City',
    nameKo: '일출시티',
    nameJa: '日の出シティ',
  },
  league: {
    nodeId: 'league',
    townScene: 'LeaguePlazaScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'leaguePlazaReturnX',
    returnYKey: 'leaguePlazaReturnY',
    x: 6 * TILE + 16,
    y: 24 * TILE + 16,
    nameEn: 'Onnuri League Plaza',
    nameKo: '온누리 리그 광장',
    nameJa: 'オンヌリリーグ広場',
  },
  kaesong: {
    nodeId: 'kaesong',
    townScene: 'KaesongCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'kaesongReturnX',
    returnYKey: 'kaesongReturnY',
    x: 28 * TILE + 16,
    y: 11 * TILE + 16,
    nameEn: 'Songhyeon City',
    nameKo: '송현',
    nameJa: 'ソンヒョン',
    north: true,
  },
  nampo: {
    nodeId: 'nampo',
    townScene: 'NampoCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'NampoCitySceneReturnX',
    returnYKey: 'NampoCitySceneReturnY',
    x: 4 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Parangpo',
    nameKo: '파랑포',
    nameJa: 'パラン浦',
    north: true,
  },
  pyeongyang: {
    nodeId: 'pyeongyang',
    townScene: 'PyeongyangCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'pyeongyangReturnX',
    returnYKey: 'pyeongyangReturnY',
    x: 7 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Gwanmunseong',
    nameKo: '관문성',
    nameJa: '関門城',
    north: true,
  },
  wonsan: {
    nodeId: 'wonsan',
    townScene: 'WonsanCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'WonsanCitySceneReturnX',
    returnYKey: 'WonsanCitySceneReturnY',
    x: 4 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Haesol',
    nameKo: '해솔',
    nameJa: 'ヘソル',
    north: true,
  },
  hamhung: {
    nodeId: 'hamhung',
    townScene: 'HamhungCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'HamhungCitySceneReturnX',
    returnYKey: 'HamhungCitySceneReturnY',
    x: 4 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Gangcheoldo',
    nameKo: '강철도',
    nameJa: 'カンチョルド',
    north: true,
  },
  chongjin: {
    nodeId: 'chongjin',
    townScene: 'ChongjinCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'ChongjinCitySceneReturnX',
    returnYKey: 'ChongjinCitySceneReturnY',
    x: 4 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Muyeonhang',
    nameKo: '무연항',
    nameJa: 'ムヨン港',
    north: true,
  },
  sinuiju: {
    nodeId: 'sinuiju',
    townScene: 'SinuijuCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'SinuijuCitySceneReturnX',
    returnYKey: 'SinuijuCitySceneReturnY',
    x: 4 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Binghagwan',
    nameKo: '빙하관',
    nameJa: '氷河関',
    north: true,
  },
  samjiyon: {
    nodeId: 'samjiyon',
    townScene: 'SamjiyonCityScene',
    centerKey: 'PokemonCenterScene',
    returnXKey: 'SamjiyonCitySceneReturnX',
    returnYKey: 'SamjiyonCitySceneReturnY',
    x: 4 * TILE + 16,
    y: 10 * TILE + 16,
    nameEn: 'Samho',
    nameKo: '삼호',
    nameJa: 'サムホ',
    north: true,
  },
  northleague: {
    nodeId: 'northleague',
    townScene: 'NorthernPlazaScene',
    centerKey: 'NorthernPCScene',
    returnXKey: 'northPlazaReturnX',
    returnYKey: 'northPlazaReturnY',
    x: 6 * TILE + 16,
    y: 21 * TILE + 16,
    nameEn: 'Northern League Plaza',
    nameKo: '북방 리그 광장',
    nameJa: '北方リーグ広場',
    north: true,
  },
};

/** Direct mapping from non-node northern field scenes to their closest town key. */
const DIRECT_SCENE_TO_TOWN: Readonly<Record<string, string>> = {
  JejuPortScene: 'jejuport',
  JejuCityScene: 'jeju',
  JejuVentsPortScene: 'jeju',
  JejuVentScene: 'jeju',
  SanbangsanShrineScene: 'jeju',
  CheonjiyeonWaterfallScene: 'jeju',
  HaenyeoHotSpringScene: 'jeju',
  HallasanGardensScene: 'jeju',
  NorthernReachesScene: 'kaesong',
  RyesongValleyScene: 'kaesong',
  NampoBeachScene: 'nampo',
  PyeongseongCheckpointScene: 'pyeongyang',
  WonsanBeachScene: 'wonsan',
  SijungCoastScene: 'wonsan',
  AhobiryongPassScene: 'wonsan',
  HamhungMineScene: 'hamhung',
  ChilboHighlandsScene: 'chongjin',
  FogboundManorScene: 'chongjin',
  SinuijuIceCaveScene: 'sinuiju',
  KaemaPlateauScene: 'samjiyon',
  SamjiyonAjitRoadScene: 'samjiyon',
  NosdanHideoutScene: 'samjiyon',
  RangrimMountainScene: 'samjiyon',
  RangrimFoothillsScene: 'samjiyon',
  RangrimCavernScene: 'samjiyon',
  RangrimSnowfieldScene: 'samjiyon',
  RangrimAltarScene: 'samjiyon',
  SacredPeakScene: 'samjiyon',
};

/** Remember this Pokémon Center when entered manually. */
export function recordLastCenter(scene: Phaser.Scene, returnScene: string): void {
  const reg = scene.game.registry;
  reg.set('lastCenterKey', scene.scene.key);
  reg.set('lastCenterReturn', returnScene);
}

/** The blackout line, using the player's chosen name. */
export function blackoutMessage(reg: Phaser.Data.DataManager): string {
  const name = (reg.get('playerName') as string)?.trim();
  return name
    ? t(`${name} blacked out…`, `${name}의 눈앞이 캄캄해졌다…`, `${name}の 目の前が 真っ暗になった……`)
    : t('Everything went dark…', '눈앞이 캄캄해졌다…', '目の前が 真っ暗になった……');
}

function nearestTownByWorldCoords(wx: number, wz: number, allowNorth: boolean): TownRespawnSpec {
  let best = TOWN_RESPAWN_TABLE.waterfall;
  let bestDist = Infinity;
  for (const stop of stops) {
    const spec = TOWN_RESPAWN_TABLE[stop.id];
    if (!spec) continue;
    if (spec.north && !allowNorth) continue;
    const d = Math.hypot(stop.x - wx, stop.z - wz);
    if (d < bestDist) {
      bestDist = d;
      best = spec;
    }
  }
  return best;
}

/**
 * Determine the geographically nearest accessible town to where the player
 * lost the battle or blacked out on the field.
 */
export function resolveNearestTownRespawn(scene: Phaser.Scene): TownRespawnSpec {
  const reg = scene.game.registry;
  const allowNorth = !!(reg.get('hallOfFame') || reg.get('championDefeated') || reg.get('northUnlocked'));

  // Identify which overworld/field scene the player was exploring when defeated
  const activeKey = scene.scene.key;
  const originScene = (
    activeKey === 'WildBattleScene' ? (reg.get('wildReturnScene') as string | undefined)
      : activeKey === 'TrainerBattleScene' ? (reg.get('trainerReturnScene') as string | undefined)
        : activeKey === 'GymLeaderBattleScene' ? 'CapitolCityScene'
          : activeKey === 'RivalBattleScene' ? 'WorldMapScene'
            : activeKey
  ) || (reg.get('lastScene') as string | undefined) || 'WorldMapScene';

  // 1. OpenWorldScene 3D continuous peninsula coordinates → exact Euclidean nearest town!
  if (originScene === 'OpenWorldScene') {
    const host = scene as Phaser.Scene & { px?: number; py?: number };
    const trip = reg.get('openTrip') as { x?: number; z?: number; from?: string } | undefined;
    const wx = typeof host.px === 'number' && activeKey === 'OpenWorldScene'
      ? host.px / TILE
      : (typeof trip?.x === 'number' ? trip.x : 70);
    const wz = typeof host.py === 'number' && activeKey === 'OpenWorldScene'
      ? host.py / TILE
      : (typeof trip?.z === 'number' ? trip.z : 212);
    return nearestTownByWorldCoords(wx, wz, allowNorth);
  }

  // 2. Direct town/northern province lookup
  const directKey = DIRECT_SCENE_TO_TOWN[originScene];
  if (directKey && TOWN_RESPAWN_TABLE[directKey]) {
    const spec = TOWN_RESPAWN_TABLE[directKey];
    if (!spec.north || allowNorth) return spec;
  }

  // 3. RegionMap node lookup → if already a town node, respawn there; if a route/pass/mine,
  //    measure geographic Euclidean distance in TravelWorld coordinates to the nearest town!
  const node = nodeForScene(originScene);
  if (node) {
    const exactTown = TOWN_RESPAWN_TABLE[node.id];
    if (exactTown && (!exactTown.north || allowNorth)) {
      return exactTown;
    }
    const stop = stops.find(s => s.id === node.id);
    if (stop) {
      return nearestTownByWorldCoords(stop.x, stop.z, allowNorth || node.region === 'north');
    }
  }

  // 4. Fallback to last visited center's town if valid, else Waterfall City
  const lastReturn = (reg.get('lastCenterReturn') as string | undefined) ?? '';
  const fallbackNode = nodeForScene(lastReturn);
  if (fallbackNode && TOWN_RESPAWN_TABLE[fallbackNode.id]) {
    return TOWN_RESPAWN_TABLE[fallbackNode.id];
  }
  return TOWN_RESPAWN_TABLE.waterfall;
}

/**
 * Defeat / Whiteout Respawn:
 * Fully heals the party and respawns the player directly at the **nearest town**
 * (outside its Pokémon Center doorstep) with an arrival recovery banner.
 */
export function blackoutToCenter(scene: Phaser.Scene): void {
  const reg = scene.game.registry;
  const target = resolveNearestTownRespawn(scene);

  const trip = reg.get('openTrip') as { from?: string } | undefined;
  if (trip) {
    if (trip.from && scene.scene.isSleeping(trip.from)) scene.scene.stop(trip.from);
    reg.remove('openTrip');
  }

  PartySystem.healAll(reg);

  // Position player cleanly at the nearest town's Pokémon Center doorstep
  reg.set(target.returnXKey, target.x);
  reg.set(target.returnYKey, target.y);
  reg.set(`${target.townScene}ReturnX`, target.x);
  reg.set(`${target.townScene}ReturnY`, target.y);
  reg.set('lastScene', target.townScene);
  reg.set('lastX', target.x);
  reg.set('lastY', target.y);
  reg.set('lastCenterKey', target.centerKey);
  reg.set('lastCenterReturn', target.townScene);
  reg.set('pcReturnScene', target.townScene);

  if (!reg.get('sceneFlowTest') && !reg.get('ryeoBattleTest') && !reg.get('previewTour')) {
    SaveManager.autoSave(reg, target.x, target.y, target.townScene);
  }

  const game = scene.game;
  scene.cameras.main.fadeOut(700, 0, 0, 0, () => {
    scene.scene.start(target.townScene);
    window.setTimeout(() => {
      const destScene = game.scene.getScene(target.townScene);
      if (destScene && destScene.scene.isActive()) {
        showHisuiToast(destScene, {
          badge: t('RECOVERED', '기력 회복', '体力回復'),
          title: t(
            `Respawned at ${target.nameEn}!`,
            `가장 가까운 마을 [${target.nameKo}]로 귀환해 기력을 회복했다!`,
            `一番近い街【${target.nameJa}】へ戻り、元気を取り戻した！`,
          ),
          subtitle: t(
            'All Pokémon in your party have been fully healed.',
            '지닌 포켓몬 전원의 체력과 상태이상이 모두 회복되었습니다.',
            '手持ちのポケモン全員が完全に回復しました。',
          ),
          accent: 0x52c4a6,
          holdMs: 2800,
        });
      }
    }, 360);
  });
}
