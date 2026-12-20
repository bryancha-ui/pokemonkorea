// ── Region map data ───────────────────────────────────────────────────────────
// Two-phase geographic map of the Korean Peninsula:
//   • Phase 1 (before 1st Champion Hwangeum clear): South Korea + Jeju + Ulleungdo/Dokdo
//     (`region_map_south.png`, using `southNx` / `southNy`).
//   • Phase 2 (after 1st Champion Hwangeum clear / Northern story unlocked): Full Korean
//     Peninsula including the Northern 어사대 circuit, Onseong Sacred Peak and Northern League
//     (`region_map.png`, using `nx` / `ny`), projected from real-world Korean Peninsula
//     latitude & longitude coordinates.

export interface RegionNode {
  id:      string;
  /** Primary overworld scene for this place — where Fly drops you. */
  scene:   string;
  /** Short display name (English). */
  name:    string;
  /** Korean subtitle shown under the name. */
  kr:      string;
  /** Japanese display name. */
  ja?:     string;
  /** Normalised position on the full Korean Peninsula map (Phase 2). */
  nx:      number;
  ny:      number;
  /** Normalised position on the South-Korea-only map (Phase 1). */
  southNx?: number;
  southNy?: number;
  /** Label placement direction to prevent dense-cluster overlap. */
  labelDir?: 'top' | 'bottom' | 'left' | 'right';
  /** City/landmark (large marker + fly target) vs. a route/passage (small marker). */
  kind:    'city' | 'route';
  /** Can you Fly here? (only cities/landmarks). */
  fly:     boolean;
  /** Which half of the peninsula this sits in. */
  region?: 'north' | 'south';
  /** Registry return-key prefix this scene reads for its spawn, e.g. 'capital'
   *  → 'capitalReturnX' / 'capitalReturnY'. Cleared before a Fly so the scene
   *  spawns at its own default entrance. */
  returnKey?: string;
  /** Every scene that counts as being "at" this node (gyms, PCs, interiors…). */
  scenes:  string[];
}

export const REGION_NODES: RegionNode[] = [
  // ── Northern region (revealed after 1st Champion Hwangeum clear) ──────────
  { id: 'summit', scene: 'RangrimAltarScene', name: 'Onseong · Sacred Peak', kr: '온성산 · 성봉', ja: '穏城山・聖峰',
    nx: 0.5350, ny: 0.0950, labelDir: 'top', kind: 'city', fly: true, region: 'north', returnKey: 'rgAltar',
    scenes: ['RangrimAltarScene', 'SacredPeakScene'] },

  { id: 'samjiyon', scene: 'SamjiyonCityScene', name: 'Samho', kr: '삼호', ja: 'サムホ',
    nx: 0.5900, ny: 0.1850, labelDir: 'right', kind: 'city', fly: true, region: 'north', returnKey: 'SamjiyonCityScene',
    scenes: ['SamjiyonCityScene', 'SamjiyonAjitRoadScene', 'NosdanHideoutScene'] },

  { id: 'chongjin', scene: 'ChongjinCityScene', name: 'Muyeonhang', kr: '무연항', ja: 'ムヨン港',
    nx: 0.7150, ny: 0.1150, labelDir: 'right', kind: 'city', fly: true, region: 'north', returnKey: 'ChongjinCityScene',
    scenes: ['ChongjinCityScene', 'FogboundManorScene'] },

  { id: 'sinuiju', scene: 'SinuijuCityScene', name: 'Binghagwan', kr: '빙하관', ja: '氷河関',
    nx: 0.2750, ny: 0.2350, labelDir: 'left', kind: 'city', fly: true, region: 'north', returnKey: 'SinuijuCityScene',
    scenes: ['SinuijuCityScene', 'SinuijuIceCaveScene'] },

  { id: 'hamhung', scene: 'HamhungCityScene', name: 'Gangcheoldo', kr: '강철도', ja: 'カンチョルド',
    nx: 0.6000, ny: 0.2850, labelDir: 'right', kind: 'city', fly: true, region: 'north', returnKey: 'HamhungCityScene',
    scenes: ['HamhungCityScene', 'HamhungMineScene', 'HamhungNaengmyeonScene'] },

  { id: 'northleague', scene: 'NorthernPlazaScene', name: 'Northern League', kr: '북방 리그', ja: '北方リーグ',
    nx: 0.4350, ny: 0.2380, labelDir: 'top', kind: 'city', fly: true, region: 'north', returnKey: 'northPlaza',
    scenes: ['NorthernPlazaScene', 'NorthernColiseumScene', 'NorthernPCScene'] },

  { id: 'wonsan', scene: 'WonsanCityScene', name: 'Haesol', kr: '해솔', ja: 'ヘソル',
    nx: 0.5450, ny: 0.3750, labelDir: 'right', kind: 'city', fly: true, region: 'north', returnKey: 'WonsanCityScene',
    scenes: ['WonsanCityScene', 'WonsanBeachScene'] },

  { id: 'pyeongyang', scene: 'PyeongyangCityScene', name: 'Gwanmunseong', kr: '관문성', ja: '関門城',
    nx: 0.4150, ny: 0.3260, labelDir: 'left', kind: 'city', fly: true, region: 'north', returnKey: 'pyeongyang',
    scenes: ['PyeongyangCityScene', 'PyeongseongCheckpointScene'] },

  { id: 'nampo', scene: 'NampoCityScene', name: 'Parangpo', kr: '파랑포', ja: 'パラン浦',
    nx: 0.3300, ny: 0.3950, labelDir: 'left', kind: 'city', fly: true, region: 'north', returnKey: 'NampoCityScene',
    scenes: ['NampoCityScene', 'NampoBeachScene'] },

  { id: 'kaesong', scene: 'KaesongCityScene', name: 'Songhyeon', kr: '송현', ja: 'ソンヒョン',
    nx: 0.4150, ny: 0.4600, labelDir: 'left', kind: 'city', fly: true, region: 'north', returnKey: 'KaesongCityScene',
    scenes: ['KaesongCityScene', 'RyesongValleyScene'] },

  // ── Onnuri (South Korea — shown in Phase 1 South map & Phase 2 Full map) ──
  { id: 'waterfall', scene: 'WorldMapScene', name: 'Waterfall City', kr: '폭포시티', ja: '滝シティ',
    nx: 0.4085, ny: 0.6163, southNx: 0.3939, southNy: 0.2286, labelDir: 'left',
    kind: 'city', fly: true, region: 'south', returnKey: 'return',
    scenes: ['WorldMapScene', 'PlayerHomeScene', 'PlayerRoomScene', 'RivalHomeScene', 'TownHallScene', 'PokemonCenterScene', 'StarterSelectScene'] },

  { id: 'route1', scene: 'RouteScene', name: 'Route 1', kr: '1번 도로', ja: '1番道路',
    nx: 0.4360, ny: 0.5880, southNx: 0.4067, southNy: 0.2138,
    kind: 'route', fly: false, region: 'south', returnKey: 'route',
    scenes: ['RouteScene'] },

  { id: 'capitol', scene: 'CapitolCityScene', name: 'Capitol City', kr: '수도시티', ja: '首都シティ',
    nx: 0.4650, ny: 0.5720, southNx: 0.4194, southNy: 0.1989, labelDir: 'bottom',
    kind: 'city', fly: true, region: 'south', returnKey: 'capital',
    scenes: ['CapitolCityScene', 'CapitolTowerScene', 'CapitolGymScene',
             'CapitolGymMirrorRoomScene', 'CapitolGymVeilRoomScene', 'CapitolGymSanctumScene', 'CapitolPCScene',
             'CapitolPalaceScene', 'CapitolAssemblyScene', 'CapitolLibraryScene', 'CapitolShrineScene',
             'CapitolMarketScene', 'SudoLabScene', 'SeoulScene', 'HanRiverParkScene'] },

  { id: 'scholars', scene: 'ScholarsRoadScene', name: "Scholar's Road", kr: '선비의 길', ja: 'ソンビの道',
    nx: 0.4600, ny: 0.5380, southNx: 0.4142, southNy: 0.1743,
    kind: 'route', fly: false, region: 'south', returnKey: 'scholarsRoad',
    scenes: ['ScholarsRoadScene'] },

  { id: 'league', scene: 'LeaguePlazaScene', name: 'Pokémon League', kr: '포켓몬 리그', ja: 'ポケモンリーグ',
    nx: 0.4550, ny: 0.5050, southNx: 0.4082, southNy: 0.1529, labelDir: 'left',
    kind: 'city', fly: true, region: 'south', returnKey: 'leaguePlaza',
    scenes: ['LeaguePlazaScene', 'PokemonLeagueScene'] },

  { id: 'route2', scene: 'Route2Scene', name: 'Route 2', kr: '2번 도로', ja: '2番道路',
    nx: 0.4980, ny: 0.5580, southNx: 0.4481, southNy: 0.1858,
    kind: 'route', fly: false, region: 'south', returnKey: 'r2',
    scenes: ['Route2Scene'] },

  { id: 'pineneedle', scene: 'PineNeedleTownScene', name: 'Pine Needle Town', kr: '솔잎마을', ja: '松葉タウン',
    nx: 0.5260, ny: 0.5440, southNx: 0.4752, southNy: 0.1660, labelDir: 'top',
    kind: 'city', fly: true, region: 'south', returnKey: 'pine',
    scenes: ['PineNeedleTownScene', 'PineNeedlePCScene', 'PineNeedleStudioScene', 'NurseryScene'] },

  { id: 'baekdupass', scene: 'BaekduPassScene', name: 'Seolbong Pass', kr: '설봉 고개', ja: '雪峰峠',
    nx: 0.5600, ny: 0.5180, southNx: 0.5023, southNy: 0.1364,
    kind: 'route', fly: false, region: 'south', returnKey: 'baekduPass',
    scenes: ['BaekduPassScene', 'CliffClimbScene'] },

  { id: 'baekducity', scene: 'BaekduCityScene', name: 'Seolbong City', kr: '설봉시티', ja: '雪峰シティ',
    nx: 0.5920, ny: 0.4960, southNx: 0.5294, southNy: 0.1134, labelDir: 'top',
    kind: 'city', fly: true, region: 'south', returnKey: 'baekduCity',
    scenes: ['BaekduCityScene', 'BaekduPCScene', 'BaekduGymScene'] },

  { id: 'route3', scene: 'Route3Scene', name: 'Route 3', kr: '3번 도로', ja: '3番道路',
    nx: 0.6250, ny: 0.6050, southNx: 0.5625, southNy: 0.2220,
    kind: 'route', fly: false, region: 'south', returnKey: 'route3',
    scenes: ['Route3Scene'] },

  { id: 'geumgang', scene: 'GeumgangCityScene', name: 'Geumgang City', kr: '금강시티', ja: '錦江シティ',
    nx: 0.6350, ny: 0.6680, southNx: 0.5655, southNy: 0.3536, labelDir: 'right',
    kind: 'city', fly: true, region: 'south', returnKey: 'geumgangCity',
    scenes: ['GeumgangCityScene', 'GeumgangPCScene', 'GeumgangGymScene', 'GeumgangContestScene'] },

  { id: 'route4', scene: 'Route4Scene', name: 'Route 4', kr: '4번 도로', ja: '4番道路',
    nx: 0.6300, ny: 0.7450, southNx: 0.5760, southNy: 0.4688,
    kind: 'route', fly: false, region: 'south', returnKey: 'route4',
    scenes: ['Route4Scene'] },

  { id: 'haean', scene: 'HaeanCityScene', name: 'Haean City', kr: '해안시티', ja: '海岸シティ',
    nx: 0.6120, ny: 0.8150, southNx: 0.5745, southNy: 0.5939, labelDir: 'right',
    kind: 'city', fly: true, region: 'south', returnKey: 'haeanCity',
    scenes: ['HaeanCityScene', 'HaeanPCScene', 'HaeanGymScene'] },

  { id: 'route5', scene: 'Route5Scene', name: 'Route 5', kr: '5번 도로', ja: '5番道路',
    nx: 0.5250, ny: 0.8150, southNx: 0.4992, southNy: 0.5971,
    kind: 'route', fly: false, region: 'south', returnKey: 'route5',
    scenes: ['Route5Scene', 'ForestShrineScene'] },

  { id: 'forest', scene: 'ForestCityScene', name: 'Forest City', kr: '숲시티', ja: '森シティ',
    nx: 0.4480, ny: 0.7750, southNx: 0.4315, southNy: 0.5412, labelDir: 'left',
    kind: 'city', fly: true, region: 'south', returnKey: 'forestCity',
    scenes: ['ForestCityScene', 'ForestPCScene', 'ForestGymScene'] },

  { id: 'route6', scene: 'Route6Scene', name: 'Route 6', kr: '6번 도로', ja: '6番道路',
    nx: 0.4920, ny: 0.7150, southNx: 0.4526, southNy: 0.4096,
    kind: 'route', fly: false, region: 'south', returnKey: 'route6',
    scenes: ['Route6Scene'] },

  { id: 'dolmoe', scene: 'DolmoeCityScene', name: 'Dolmoe City', kr: '돌뫼 시티', ja: 'トルメシティ',
    nx: 0.5380, ny: 0.6580, southNx: 0.4902, southNy: 0.3108, labelDir: 'left',
    kind: 'city', fly: true, region: 'south', returnKey: 'dolmoe',
    scenes: ['DolmoeCityScene', 'DolmoeGymScene', 'DolmoeRuinsScene'] },

  { id: 'dolmoemine', scene: 'DolmoeMineScene', name: 'Dolmoe Mine', kr: '돌뫼 광산', ja: 'トルメ鉱山',
    nx: 0.5650, ny: 0.6280, southNx: 0.5128, southNy: 0.2681,
    kind: 'route', fly: false, region: 'south', returnKey: 'dolmoeMine',
    scenes: ['DolmoeMineScene'] },

  { id: 'seoraepass', scene: 'SeoraePassScene', name: 'Seorae Pass', kr: '설령 고개', ja: '雪嶺峠',
    nx: 0.5900, ny: 0.5980, southNx: 0.5294, southNy: 0.2253,
    kind: 'route', fly: false, region: 'south', returnKey: 'seoraePass',
    scenes: ['SeoraePassScene'] },

  { id: 'seorae', scene: 'SeoraeTownScene', name: 'Seorae Town', kr: '서래 마을', ja: 'ソレタウン',
    nx: 0.6180, ny: 0.5680, southNx: 0.5444, southNy: 0.1792, labelDir: 'right',
    kind: 'city', fly: true, region: 'south', returnKey: 'seorae',
    scenes: ['SeoraeTownScene', 'SeoraeGymScene'] },

  { id: 'sunrise', scene: 'SunriseCityScene', name: 'Sunrise City', kr: '일출시티', ja: '日の出シティ',
    nx: 0.6720, ny: 0.7350, southNx: 0.6046, southNy: 0.4491, labelDir: 'right',
    kind: 'city', fly: true, region: 'south', returnKey: 'sunriseCity',
    scenes: ['SunriseCityScene', 'SunrisePCScene', 'SunriseGymScene',
             'SunriseCliff1Scene', 'SunriseCliff2Scene', 'SunriseCliff3Scene'] },

  { id: 'ferry', scene: 'FerryScene', name: 'Ferry', kr: '여객선', ja: '連絡船',
    nx: 0.5050, ny: 0.8920, southNx: 0.4721, southNy: 0.7584,
    kind: 'route', fly: false, region: 'south', returnKey: 'ferry',
    scenes: ['FerryScene', 'OceanScene'] },

  { id: 'jeju', scene: 'JejuCityScene', name: 'Jeju City', kr: '제주시티', ja: '済州シティ',
    nx: 0.3960, ny: 0.9320, southNx: 0.3863, southNy: 0.8867, labelDir: 'right',
    kind: 'city', fly: true, region: 'south', returnKey: 'jejuCity',
    scenes: ['JejuCityScene', 'JejuPortScene', 'JejuPCScene', 'JejuVentScene'] },
];

/** Which node (if any) a given scene belongs to. */
export function nodeForScene(sceneKey: string): RegionNode | undefined {
  return REGION_NODES.find(n => n.scenes.includes(sceneKey));
}

// Minimal structural view of Phaser's registry, so this data module stays engine-light.
type Reg = { get(key: string): unknown; set(key: string, value: unknown): void };

const VISITED_KEY = 'visitedNodes';

/** Mark the node that owns `sceneKey` as visited (called whenever a scene saves). */
export function markVisited(registry: Reg, sceneKey: string): void {
  const node = nodeForScene(sceneKey);
  if (!node) return;
  const raw = registry.get(VISITED_KEY);
  const list: string[] = Array.isArray(raw) ? (raw as string[]) : [];
  if (!list.includes(node.id)) {
    list.push(node.id);
    registry.set(VISITED_KEY, list);
  }
}

/** The set of node ids the player has visited. */
export function visitedNodeIds(registry: Reg): Set<string> {
  const raw = registry.get(VISITED_KEY);
  return new Set(Array.isArray(raw) ? (raw as string[]) : []);
}

/** The Fly move's canonical display name (what a Pokémon "knows"). */
export const FLY_MOVE = 'Fly';
