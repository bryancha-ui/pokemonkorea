import Phaser from 'phaser';
import { t } from './i18n';
import { currentQuest, completedQuestMilestones, selectActiveNorthernProvince } from './QuestGuide';
import { mobileSafeInsets } from './TouchControls';
import { fontScaleForScene } from './UiScale';
import { BADGES } from '../data/Badges';
import { isNorthStoryUnlocked, mapaeCount } from '../data/Mapae';
import { HWANGEUM_STORY } from './HwangeumStory';

// ── Beginner-Friendly Global Navigation & Route Guide ────────────────────────
// Installs a Pokémon-Violet-style glassmorphic Navigation HUD + interactive
// Beginner & Route Guide modal across every playable overworld map in the game.
//
// Key mobile & stage-progression guarantees:
//   1. Camera-zoom compensation (`applyScreenTransform`): Phaser 3 scales
//      `scrollFactor(0)` containers around `(W/2, H/2)` by `cameras.main.zoom`
//      (`1.4..2.0`), which previously projected `(12, 12)` to negative screen
//      coordinates off the top-left corner. Applying `1/zoom` keeps `(0, 0)` of
//      the HUD and modal pinned to exact design-screen pixels on every device.
//   2. Mobile `fontScaleForScene` layout adaptation: card width, wrap bounds and
//      modal sections expand/reflow dynamically when `UiScale` enlarges text up
//      to `2×` on phones.
//   3. Real-time stage progression: listens to `registry.events` (`changedata` /
//      `setdata`) and includes full sub-stage / mission / League floor state over
//      the complete 134-scene Onnuri + Jeju + Northern 어사대 world graph.

const NON_OVERWORLD_SCENES = new Set<string>([
  'OpenWorldScene',
  'TitleScene',
  'IntroScene',
  'GenderSelectScene',
  'StarterSelectScene',
  'WildBattleScene',
  'TrainerBattleScene',
  'GymLeaderBattleScene',
  'RivalBattleScene',
  'MenuScene',
  'RegionMapScene',
  'PokedexScene',
  'NurseryManageScene',
  'MartScene',
  'ShopScene',
  'EvolutionScene',
  'EggHatchScene',
  'HallOfFameScene',
  'LeaderboardScene',
  'PostBattleRewardScene',
  'GeumgangContestScene',
  'FerryDepartScene',
  'WaterfallFinaleScene',
]);

interface NavEdge {
  to: string;
  dirEn: string;
  dirKo: string;
  dirJa: string;
  arrow: string;
}

const SCENE_NAMES: Record<string, [string, string, string]> = {
  WorldMapScene: ['Waterfall City', '폭포시티', 'ウォーターフォールシティ'],
  PlayerHomeScene: ['Your Home (1F)', '우리 집 1층', '自宅1階'],
  PlayerRoomScene: ['Your Room (2F)', '우리 집 2층 (내 방)', '自宅2階（マイルーム）'],
  RivalHomeScene: ["Rival's House", '라이벌의 집', 'ライバルの家'],
  TownHallScene: ['Town Hall', '폭포시티 마을회관', '町役場・公民館'],
  PokemonLabScene: ["Prof. Song's Lab", '송 박사 연구소', 'ソン博士の研究所'],
  PokemonCenterScene: ['Pokémon Center', '포켓몬센터', 'ポケモンセンター'],
  RouteScene: ['Route 1', '1번도로', '1番道路'],
  CapitolCityScene: ['Capitol City', '수도시티', 'スドシティ'],
  CapitolShrineScene: ['State Shrine (Jongmyo)', '수도시티 종묘 (정전)', '宗廟（正殿）'],
  SudoLabScene: ["Prof. Song's Lab (Capitol)", '송 박사 연구소 (수도)', 'ソン博士の研究所'],
  CapitolGymScene: ['Capitol Shadow Gym', '수도 섀도우 체육관', 'スド・シャドージム'],
  CapitolGymMirrorRoomScene: ['Shadow Gym · Mirror Room', '수도 체육관 · 거울의 방', 'シャドージム・鏡の間'],
  CapitolGymVeilRoomScene: ['Shadow Gym · Veil Room', '수도 체육관 · 장막의 방', 'シャドージム・帳の間'],
  CapitolGymSanctumScene: ['Shadow Gym · Sanctum', '수도 체육관 · 성소', 'シャドージム・聖所'],
  HanRiverParkScene: ['Han River Park', '한강 시민공원', '漢江公園'],
  Route2Scene: ['Route 2', '2번도로', '2番道路'],
  PineNeedleTownScene: ['Pine Needle Town', '솔잎마을', 'マツバタウン'],
  BaekduPassScene: ['Highland Pass', '설봉 고갯길', 'ソルボン峠'],
  BaekduCityScene: ['Seolbong City', '설봉시티', 'ソルボンシティ'],
  BaekduGymScene: ['Summit Dojo', '정상 도장 체육관', '頂上道場'],
  Route3Scene: ['Route 3 (Diamond Gorge)', '3번도로 (금강 협곡)', '3番道路（金剛峡谷）'],
  GeumgangCityScene: ['Geumgang City', '금강시티', 'クムガンシティ'],
  GeumgangGymScene: ['Lantern Stage Gym', '등불 무대 체육관', '灯籠舞台ジム'],
  Route4Scene: ['Route 4 (Coastal Road)', '4번도로 (해안도로)', '4番道路（海岸道路）'],
  HaeanCityScene: ['Haean City', '해안시티', 'ヘアンシティ'],
  HaeanGymScene: ['Wave Pool Gym', '파도 체육관', '波ジム'],
  OceanScene: ['East Sea Waters', '해안 바다', '東の海'],
  Route5Scene: ['Route 5', '5번도로', '5番道路'],
  ForestShrineScene: ['Ancient Forest Shrine', '고대 숲 사당', '古代森の祠'],
  ForestCityScene: ['Forest City', '수림시티', 'スリムシティ'],
  ForestGymScene: ['World Tree Gym', '세계수 체육관', '世界樹ジム'],
  Route6Scene: ['Route 6', '6번도로', '6番道路'],
  DolmoeCityScene: ['Dolmoe City', '돌뫼시티', 'トルメシティ'],
  DolmoeRuinsScene: ['Dolmen Ruins', '고인돌 유적', '支石墓遺跡'],
  DolmoeGymScene: ['Strength Quarry Gym', '괴력 채석장 체육관', '怪力採石場ジム'],
  DolmoeMineScene: ['Dolmoe Mine', '돌뫼 광산', 'トルメ鉱山'],
  SeoraePassScene: ['Seorae Pass', '서래 고개', 'ソレ峠'],
  SeoraeTownScene: ['Seorae Town', '서래마을', 'ソレタウン'],
  SeoraeGymScene: ['Seorae Ice Arena', '서래 빙상 경기장', 'ソレ氷上競技場'],
  FerryScene: ['Jeju Ferry', '제주행 여객선', '済州フェリー'],
  JejuPortScene: ['Black-Sand Harbor (Jeju)', '검은모래 항구 (제주)', '黒砂港（済州）'],
  JejuCityScene: ['Jeju City', '제주시티', '済州シティ'],
  JejuVentsPortScene: ['Hallasan Trailhead', '한라산 등반 입구', '漢拏山登山口'],
  JejuVentScene: ['Hallasan Volcanic Vents', '한라산 분화구', '漢拏山火口'],
  SunriseCityScene: ['Sunrise City', '해돋이시티', 'サンライズシティ'],
  SunriseGymScene: ['Stormwatcher Cliffs Gym', '폭풍관측 절벽 체육관', '嵐見の断崖ジム'],
  SunriseCliff1Scene: ['Sunrise Cliffs (Lower)', '해돋이 절벽 1구간', 'サンライズ断崖1'],
  SunriseCliff2Scene: ['Sunrise Cliffs (Mid)', '해돋이 절벽 2구간', 'サンライズ断崖2'],
  SunriseCliff3Scene: ['Sunrise Cliffs (Summit)', '해돋이 절벽 정상', 'サンライズ断崖頂上'],
  ScholarsRoadScene: ["Scholars' Road", '선비로 (학자의 길)', '学者の道'],
  LeaguePlazaScene: ['Pokémon League Plaza', '포켓몬리그 광장', 'ポケモンリーグ広場'],
  PokemonLeagueScene: ['Onnuri Pokémon League', '온누리 포켓몬리그', 'オンヌリ・ポケモンリーグ'],
  KaesongCityScene: ['Songhyeon City', '송현시티', 'ソンヒョンシティ'],
  RyesongValleyScene: ['Yeoul Valley', '예성강 들녘', '礼成江平野'],
  NampoCityScene: ['Parangpo City', '파랑포시티', 'パランポシティ'],
  NampoBeachScene: ['Parangpo Beach', '파랑포 해변', 'パランポ海岸'],
  AhobiryongPassScene: ['Ahobiryong Pass', '아호비령 고개', 'アホビリョン峠'],
  WonsanCityScene: ['Haesol City', '해솔시티', 'ヘソルシティ'],
  WonsanBeachScene: ['Kalma Beach', '갈마 해변', 'カルマ海岸'],
  SijungCoastScene: ['Sijung Coast', '시중호 해안길', 'シジュン海岸'],
  HamhungCityScene: ['Gangcheoldo City', '강철도시티', 'カンチョルドシティ'],
  HamhungMineScene: ['Gangcheoldo Ore Mine', '강철도 광산', 'カンチョルド鉱山'],
  ChilboHighlandsScene: ['Yeomyeong Highlands', '여명산 길', 'ヨミョン山道'],
  ChongjinCityScene: ['Muyeonhang City', '무연항시티', 'ムヨンハンシティ'],
  FogboundManorScene: ['Fogbound Manor', '안개저택', '霧の館'],
  KaemaPlateauScene: ['Seolun Plateau', '설운고원', 'ソルン高原'],
  SinuijuCityScene: ['Binghagwan City', '빙하관시티', 'ビンハグァンシティ'],
  SinuijuIceCaveScene: ['Binghagwan Ice Cave', '빙하관 얼음 동굴', 'ビンハグァン氷の洞窟'],
  RangrimFoothillsScene: ['Onseong Foothills', '온성산 기슭', '穏城山麓'],
  RangrimCavernScene: ['Lower Cavern', '온성 하부 동굴', '下部洞窟'],
  RangrimAltarScene: ['Altar Hall', '온성 제단의 방', '祭壇の間'],
  RangrimSnowfieldScene: ['Snow Ridge', '온성 설원 능선', '雪原稜線'],
  RangrimSummitScene: ['Onseong Summit', '온성산 정상', '穏城山頂上'],
  SamjiyonCityScene: ['Samho City', '삼호시티', 'サムホシティ'],
  SamjiyonAjitRoadScene: ['Nosdan Mountain Path', '노스단 산책로', 'ノス団山道'],
  NosdanHideoutScene: ['Nosdan Hideout', '노스단 아지트', 'ノス団アジト'],
  PyeongseongCheckpointScene: ['Gwanmunseong Checkpoint', '관문성 관문', 'クァンムンソン検問所'],
  PyeongyangCityScene: ['Gwanmunseong Capital', '관문성', 'クァンムンソン'],
  NorthernPlazaScene: ['Northern League Forecourt', '북방 리그 광장', '北方リーグ広場'],
  NorthernColiseumScene: ['Northern League Coliseum', '북방 리그 콜로세움', '北方リーグ・コロシアム'],
  NorthernReachesScene: ['Northern Reaches', '북방 변경', '北方辺境'],
  SacredPeakScene: ['Sacred Peak', '성스러운 봉우리', '聖なる峰'],
};

function sceneLabel(key: string): string {
  const entry = SCENE_NAMES[key];
  if (entry) return t(entry[0], entry[1], entry[2]);
  return key.replace(/Scene$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
}

function edge(to: string, arrow: string, dirEn: string, dirKo: string, dirJa: string): NavEdge {
  return { to, arrow, dirEn, dirKo, dirJa };
}

const WORLD_GRAPH: Record<string, NavEdge[]> = {
  PlayerRoomScene: [edge('PlayerHomeScene', '↓', 'Go down the stairs on the right to 1F', '오른쪽 계단을 내려가 1층 거실로 이동', '右の階段を降りて1階リビングへ')],
  PlayerHomeScene: [
    edge('PlayerRoomScene', '↑', 'Climb the stairs on the right to your 2F Room', '오른쪽 계단을 올라 2층 내 방으로 이동', '右の階段を上がって2階マイルームへ'),
    edge('WorldMapScene', '↓', 'Step outside to Waterfall City', '밖(폭포시티)으로 나가기', '外（ウォーターフォールシティ）へ出る'),
  ],
  RivalHomeScene: [edge('WorldMapScene', '↓', 'Step outside to Waterfall City', '밖(폭포시티)으로 나가기', '外へ出る')],
  TownHallScene: [edge('WorldMapScene', '↓', 'Step outside to Waterfall City', '마을회관 밖(폭포시티)으로 나가기', '外へ出る')],
  PokemonLabScene: [edge('WorldMapScene', '↓', 'Exit the Lab to Waterfall City', '연구소 밖(폭포시티)으로 나가기', '研究所の外へ出る')],
  PokemonCenterScene: [edge('WorldMapScene', '↓', 'Exit Pokémon Center', '포켓몬센터 밖으로 나가기', 'ポケモンセンターを出る')],
  WorldMapScene: [
    edge('PlayerHomeScene', '★', 'Enter your home (south-west park)', '남서쪽 우리 집 입장 (SPACE)', '南西の自宅へ入る'),
    edge('PokemonLabScene', '★', "Enter Prof. Song's Lab (north-east)", '북동쪽 송 박사 연구소 입장 (SPACE)', '北東のソン博士の研究所へ入る'),
    edge('RouteScene', '↓', 'Take the south road to Route 1', '남쪽 중앙 도로를 따라 1번도로 진입', '南の道から1番道路へ進む'),
    edge('KaesongCityScene', '🚌', 'Board the Express Bus on Main Street to Songhyeon', '중앙 도로 정류장에서 송현행 고속버스 탑승 (SPACE)', '中央通りのバスでソンヒョンへ'),
  ],
  RouteScene: [
    edge('WorldMapScene', '↑', 'North road to Waterfall City', '북쪽 길 (폭포시티)', '北の道（ウォーターフォールシティ）'),
    edge('CapitolCityScene', '↑', 'Follow Route 1 into Capitol City', '1번도로를 따라 수도시티 진입', '1番道路を進みスドシティへ'),
  ],
  CapitolShrineScene: [
    edge('CapitolCityScene', '↓', 'Step outside Jongmyo to Capitol City', '종묘 밖(수도시티)으로 나가기', '宗廟の外（スドシティ）へ出る'),
  ],
  SudoLabScene: [
    edge('CapitolCityScene', '↓', 'Exit the Lab to Capitol City', '연구소 밖(수도시티)으로 나가기', '研究所の外へ出る'),
  ],
  CapitolGymScene: [
    edge('CapitolGymMirrorRoomScene', '↑', 'Advance to Mirror Room', '다음 시련 방으로 전진', '次の試練の間へ'),
    edge('CapitolCityScene', '↓', 'South door to Capitol City', '남쪽 문 (수도시티)', '南の扉（スドシティ）'),
  ],
  CapitolGymMirrorRoomScene: [
    edge('CapitolGymVeilRoomScene', '↑', 'Advance to Veil Room', '다음 시련 방으로 전진', '次の試練の間へ'),
    edge('CapitolGymScene', '↓', 'Back to Entrance Trial', '이전 방으로 이동', '前の部屋へ'),
  ],
  CapitolGymVeilRoomScene: [
    edge('CapitolGymSanctumScene', '↑', 'Enter Leader Jin’s Sanctum', '관장 진의 성소 진입', 'ジン館長の聖所へ'),
    edge('CapitolGymMirrorRoomScene', '↓', 'Back to Mirror Room', '이전 방으로 이동', '前の部屋へ'),
  ],
  CapitolGymSanctumScene: [
    edge('CapitolCityScene', '↓', 'Return to Capitol City', '체육관 밖(수도시티)으로 나가기', 'スドシティへ出る'),
  ],
  HanRiverParkScene: [
    edge('CapitolCityScene', '←', 'West avenue back to Capitol City', '서쪽 대로 (수도시티)', '西の大通り（スドシティ）'),
  ],
  CapitolCityScene: [
    edge('RouteScene', '↓', 'South gate to Route 1', '남쪽 출구 (1번도로)', '南出口（1番道路）'),
    edge('CapitolGymScene', '★', 'Enter Capitol Shadow Gym (north-east plaza)', '북쪽 광장 수도 체육관 입장 (SPACE)', '北広場のスド・シャドージムへ入る'),
    edge('SudoLabScene', '★', "Enter Prof. Song's Lab (north-east Royal District)", '북동쪽 송 박사 연구소 입장 (SPACE)', '北東のソン博士の研究所へ入る'),
    edge('Route2Scene', '↑', 'North gate (left of Gym) to Route 2', '체육관 왼편 북쪽 관문 (2번도로)', 'ジム左の北ゲート（2番道路）'),
    edge('ScholarsRoadScene', '←', "West gate (behind Palace) to Scholars' Road", '고궁 뒤편 서쪽 길 (선비로 / 학자의 길)', '西門（学者の道）'),
    edge('HanRiverParkScene', '→', 'East boulevard to Han River Park', '동쪽 대로 (한강 시민공원)', '東の大通り（漢江公園）'),
  ],
  Route2Scene: [
    edge('CapitolCityScene', '↓', 'South exit to Capitol City', '남쪽 출구 (수도시티)', '南出口（スドシティ）'),
    edge('PineNeedleTownScene', '↑', 'North exit to Pine Needle Town', '북쪽 출구 (솔잎마을)', '北出口（マツバタウン）'),
  ],
  PineNeedleTownScene: [
    edge('Route2Scene', '↓', 'South exit to Route 2', '남쪽 출구 (2번도로)', '南出口（2番道路）'),
    edge('BaekduPassScene', '↑', 'North mountain road to Highland Pass', '북쪽 산길 (설봉 고갯길)', '北の山道（ソルボン峠）'),
  ],
  BaekduPassScene: [
    edge('PineNeedleTownScene', '↓', 'South road to Pine Needle Town', '남쪽 길 (솔잎마을)', '南の道（マツバタウン）'),
    edge('BaekduCityScene', '↑', 'North climb to Seolbong City', '북쪽 길 (설봉시티)', '北の道（ソルボンシティ）'),
  ],
  BaekduGymScene: [edge('BaekduCityScene', '↓', 'Exit Dojo to Seolbong City', '도장 밖(설봉시티)으로 나가기', '道場の外へ出る')],
  BaekduCityScene: [
    edge('BaekduPassScene', '↓', 'South road to Highland Pass', '남쪽 길 (설봉 고갯길)', '南の道（ソルボン峠）'),
    edge('BaekduGymScene', '★', 'Enter Summit Dojo (east plaza)', '동쪽 정상 도장 체육관 입장 (SPACE)', '頂上道場ジムへ入る'),
    edge('Route3Scene', '→', 'East trail to Diamond Gorge (Route 3)', '동쪽 길 (3번도로 · 금강 협곡)', '東の道（3番道路・金剛峡谷）'),
  ],
  Route3Scene: [
    edge('BaekduCityScene', '↓', 'South exit to Seolbong City', '남쪽 출구 (설봉시티)', '南出口（ソルボンシティ）'),
    edge('GeumgangCityScene', '↑', 'North gorge exit to Geumgang City', '북쪽 출구 (금강시티)', '北出口（クムガンシティ）'),
  ],
  GeumgangGymScene: [edge('GeumgangCityScene', '↓', 'Exit Gym to Geumgang City', '체육관 밖(금강시티)으로 나가기', 'ジムの外へ出る')],
  GeumgangCityScene: [
    edge('Route3Scene', '↓', 'South exit to Diamond Gorge', '남쪽 출구 (3번도로 · 금강 협곡)', '南出口（金剛峡谷）'),
    edge('GeumgangGymScene', '★', 'Enter Lantern Stage Gym (north-east)', '북동쪽 등불 무대 체육관 입장 (SPACE)', '北東の灯籠舞台ジムへ入る'),
    edge('Route4Scene', '↑', 'North boulevard to Coastal Road (Route 4)', '북쪽 관문 (4번도로 · 해안도로)', '北ゲート（4番道路・海岸道路）'),
  ],
  Route4Scene: [
    edge('GeumgangCityScene', '↓', 'South exit to Geumgang City', '남쪽 출구 (금강시티)', '南出口（クムガンシティ）'),
    edge('HaeanCityScene', '↑', 'North coast road to Haean City', '북쪽 출구 (해안시티)', '北出口（ヘアンシティ）'),
  ],
  HaeanGymScene: [edge('HaeanCityScene', '↓', 'Exit Gym to Haean City', '체육관 밖(해안시티)으로 나가기', 'ジムの外へ出る')],
  HaeanCityScene: [
    edge('Route4Scene', '↓', 'South road to Route 4', '남쪽 출구 (4번도로)', '南出口（4番道路）'),
    edge('HaeanGymScene', '★', 'Enter Wave Pool Gym', '해안 파도 체육관 입장 (SPACE)', '波ジムへ入る'),
    edge('Route5Scene', '↑', 'Forest trail to Route 5', '숲길 출구 (5번도로)', '森の道（5番道路）'),
    edge('FerryScene', '⚓', 'Talk to Elder Dosik at the pier to board Jeju Ferry', '항구 부두의 도식 어르신과 대화해 제주행 배 탑승', '港のトシクさんに話しかけて済州フェリーに乗船'),
    edge('OceanScene', '→', 'Surf out onto East Sea Waters', '동쪽 바다(해안 바다)로 파도타기', '東の海へなみのり'),
  ],
  OceanScene: [
    edge('HaeanCityScene', '←', 'West shore to Haean City', '서쪽 해안 (해안시티)', '西の海岸（ヘアンシティ）'),
    edge('Route6Scene', '↑', 'North shore to Route 6', '북쪽 해안 (6번도로)', '北の海岸（6番道路）'),
  ],
  Route5Scene: [
    edge('HaeanCityScene', '↓', 'Return to Haean City', '해안시티 방향 출구', 'ヘアンシティ方面'),
    edge('ForestShrineScene', '★', 'Enter Ancient Forest Shrine', '고대 숲 사당 진입', '古代森の祠へ'),
    edge('ForestCityScene', '↑', 'Continue through woods to Forest City', '숲길 끝 수림시티 진입', '森を抜けてスリムシティへ'),
  ],
  ForestShrineScene: [edge('Route5Scene', '↓', 'Return to Route 5', '5번도로로 복귀', '5番道路へ戻る')],
  ForestGymScene: [edge('ForestCityScene', '↓', 'Exit Gym to Forest City', '체육관 밖(수림시티)으로 나가기', 'ジムの外へ出る')],
  ForestCityScene: [
    edge('Route5Scene', '↓', 'South road to Route 5', '남쪽 길 (5번도로)', '南の道（5番道路）'),
    edge('ForestGymScene', '★', 'Enter World Tree Gym', '세계수 체육관 입장 (SPACE)', '世界樹ジムへ入る'),
    edge('Route6Scene', '→', 'East road to Route 6 (toward Dolmoe)', '동쪽 길 (6번도로 · 돌뫼시티 방면)', '東の道（6番道路・トルメ方面）'),
  ],
  Route6Scene: [
    edge('ForestCityScene', '←', 'West exit to Forest City', '서쪽 출구 (수림시티)', '西出口（スリムシティ）'),
    edge('DolmoeCityScene', '→', 'Continue along Route 6 to Dolmoe City', '6번도로를 따라 돌뫼시티 진입', '6番道路を進みトルメシティへ'),
  ],
  DolmoeRuinsScene: [edge('DolmoeCityScene', '→', 'East gate back to Dolmoe City', '동쪽 출구 (돌뫼시티 복귀)', '東出口（トルメシティへ戻る）')],
  DolmoeGymScene: [edge('DolmoeCityScene', '↓', 'Exit Gym to Dolmoe City', '체육관 밖(돌뫼시티)으로 나가기', 'ジムの外へ出る')],
  DolmoeCityScene: [
    edge('Route6Scene', '↓', 'South road to Route 6', '남쪽 출구 (6번도로)', '南出口（6番道路）'),
    edge('DolmoeRuinsScene', '←', 'West path to Dolmen Ruins', '서쪽 길 (고인돌 유적)', '西の道（支石墓遺跡）'),
    edge('DolmoeGymScene', '★', 'Enter Strength Quarry Gym', '괴력 채석장 체육관 입장 (SPACE)', '怪力採石場ジムへ入る'),
    edge('DolmoeMineScene', '↑', 'Enter Dolmoe Mine (toward Seorae)', '북쪽 돌뫼 광산 진입 (서래 방면)', '北のトルメ鉱山へ（ソレ方面）'),
  ],
  DolmoeMineScene: [
    edge('DolmoeCityScene', '↓', 'Return to Dolmoe City', '돌뫼시티 출구', 'トルメシティへ戻る'),
    edge('SeoraePassScene', '↑', 'Upper mine exit to Seorae Pass', '상층 광산 출구 (서래 고개)', '上層出口（ソレ峠）'),
  ],
  SeoraePassScene: [
    edge('DolmoeMineScene', '↓', 'South tunnel to Dolmoe Mine', '남쪽 길 (돌뫼 광산)', '南の道（トルメ鉱山）'),
    edge('SeoraeTownScene', '↑', 'North ridge to Seorae Town', '북쪽 출구 (서래마을)', '北出口（ソレタウン）'),
  ],
  SeoraeGymScene: [edge('SeoraeTownScene', '↓', 'Exit Arena to Seorae Town', '경기장 밖(서래마을)으로 나가기', '競技場の外へ出る')],
  SeoraeTownScene: [
    edge('SeoraePassScene', '↓', 'South road to Seorae Pass', '남쪽 길 (서래 고개)', '南の道（ソレ峠）'),
    edge('SeoraeGymScene', '★', 'Enter Seorae Ice Arena', '서래 빙상 경기장 체육관 입장 (SPACE)', 'ソレ氷上競技場へ入る'),
    edge('SunriseCityScene', '→', 'East mountain road to Sunrise City', '동쪽 해안산길 (해돋이시티)', '東の道（サンライズシティ）'),
  ],
  FerryScene: [
    edge('JejuPortScene', '⚓', 'Complete crossing to Jeju Harbor', '항해 후 제주 검은모래 항구 도착', '済州・黒砂港へ到着'),
    edge('HaeanCityScene', '⚓', 'Return to Haean Harbor', '해안시티 항구 복귀', 'ヘアン港へ戻る'),
  ],
  JejuPortScene: [
    edge('HaeanCityScene', '⚓', 'Take ferry back to Haean Harbor', '여객선으로 해안시티 귀환', 'フェリーでヘアンシティへ戻る'),
    edge('JejuCityScene', '↑', 'North lava-stone path to Jeju City', '북쪽 현무암 길 (제주시티)', '北の玄武岩道（済州シティ）'),
  ],
  JejuCityScene: [
    edge('JejuPortScene', '↓', 'South road to Black-Sand Harbor', '남쪽 길 (검은모래 항구)', '南の道（黒砂港）'),
    edge('JejuVentsPortScene', '↑', 'North trailhead toward Hallasan Vents', '북쪽 한라산 등반로 진입', '北の漢拏山登山口へ'),
  ],
  JejuVentsPortScene: [
    edge('JejuCityScene', '↓', 'South road to Jeju City', '남쪽 길 (제주시티)', '南の道（済州シティ）'),
    edge('JejuVentScene', '↑', 'Climb north into Hallasan Volcanic Vents', '북쪽 한라산 분화구 진입', '北の漢拏山火口へ登る'),
  ],
  JejuVentScene: [edge('JejuVentsPortScene', '↓', 'Descend south to Jeju City', '남쪽 하산길 (제주시티 방면)', '南の下山道（済州シティ方面）')],
  SunriseGymScene: [edge('SunriseCityScene', '↓', 'Exit Gym to Sunrise City', '체육관 밖(해돋이시티)으로 나가기', 'ジムの外へ出る')],
  SunriseCityScene: [
    edge('SeoraeTownScene', '←', 'West exit to Seorae Town', '서쪽 출구 (서래마을)', '西出口（ソレタウン）'),
    edge('SunriseGymScene', '★', 'Enter Stormwatcher Cliffs Gym', '폭풍관측 절벽 체육관 입장 (SPACE)', '嵐見の断崖ジムへ入る'),
    edge('SunriseCliff1Scene', '↑', 'North cliff trail', '북쪽 해돋이 절벽 등반로', '北の断崖道'),
  ],
  SunriseCliff1Scene: [
    edge('SunriseCityScene', '↓', 'Descend to Sunrise City', '남쪽 (해돋이시티)', '南（サンライズシティ）'),
    edge('SunriseCliff2Scene', '↑', 'Climb to Mid Cliffs', '상층 절벽으로 등반', '上層へ登る'),
  ],
  SunriseCliff2Scene: [
    edge('SunriseCliff1Scene', '↓', 'Descend to Lower Cliffs', '하층 절벽으로 이동', '下層へ降りる'),
    edge('SunriseCliff3Scene', '↑', 'Climb to Cliff Summit', '절벽 정상으로 등반', '頂上へ登る'),
  ],
  SunriseCliff3Scene: [edge('SunriseCliff2Scene', '↓', 'Descend from Cliff Summit', '남쪽 하산길', '南へ降りる')],
  ScholarsRoadScene: [
    edge('CapitolCityScene', '↓', 'South gate to Capitol City', '남쪽 성문 (수도시티)', '南門（スドシティ）'),
    edge('LeaguePlazaScene', '↑', 'Climb north to Pokémon League Plaza', '북쪽 정상 포켓몬리그 광장 진입', '北の頂上・ポケモンリーグ広場へ'),
  ],
  LeaguePlazaScene: [
    edge('ScholarsRoadScene', '↓', "South exit to Scholars' Road", '남쪽 출구 (선비로)', '南出口（学者の道）'),
    edge('PokemonLeagueScene', '★', 'Enter the Onnuri Pokémon League Hall', '온누리 포켓몬리그 본관 입장 (SPACE)', 'オンヌリ・ポケモンリーグ本館へ入る'),
  ],
  PokemonLeagueScene: [
    edge('LeaguePlazaScene', '↓', 'South door (1F) to League Plaza', '1층 남쪽 출구 (리그 광장)', '1階南出口（リーグ広場）'),
  ],

  // ── Northern 어사대 Circuit + Onseong Mountain + Northern League ──────────
  KaesongCityScene: [
    edge('WorldMapScene', '🚌', 'Express Bus back to Waterfall City', '고속버스로 폭포시티 귀환', '高速バスでウォーターフォールシティへ'),
    edge('RyesongValleyScene', '↑', 'North road into Yeoul Valley', '북쪽 길 (예성강 들녘)', '北の道（礼成江平野）'),
  ],
  RyesongValleyScene: [
    edge('KaesongCityScene', '↓', 'South road to Songhyeon City', '남쪽 길 (송현시티)', '南の道（ソンヒョンシティ）'),
    edge('NampoCityScene', '↑', 'North road to Parangpo City', '북쪽 길 (파랑포시티)', '北の道（パランポシティ）'),
  ],
  NampoBeachScene: [
    edge('NampoCityScene', '↓', 'South shore path back to Parangpo City', '남쪽 해안길 (파랑포시티 복귀)', '南の海岸道（パランポシティへ戻る）'),
  ],
  NampoCityScene: [
    edge('RyesongValleyScene', '↓', 'South road to Yeoul Valley', '남쪽 길 (예성강 들녘)', '南の道（礼成江平野）'),
    edge('NampoBeachScene', '🏖', 'South-west beach path to Parangpo Beach', '남서쪽 해변길 (파랑포 해변 🏖)', '南西の海岸道（パランポ海岸）'),
    edge('AhobiryongPassScene', '↑', 'North road to Ahobiryong Pass', '북쪽 길 (아호비령 고개)', '北の道（アホビリョン峠）'),
  ],
  AhobiryongPassScene: [
    edge('NampoCityScene', '↓', 'South exit to Parangpo City', '남쪽 출구 (파랑포시티)', '南出口（パランポシティ）'),
    edge('WonsanCityScene', '↑', 'North exit to Haesol City', '북쪽 출구 (해솔시티)', '北出口（ヘソルシティ）'),
  ],
  WonsanBeachScene: [
    edge('WonsanCityScene', '↑', 'Return up the beach path to Haesol City', '해변길 따라 해솔시티 복귀', '海岸道を戻りヘソルシティへ'),
  ],
  WonsanCityScene: [
    edge('AhobiryongPassScene', '↓', 'South road to Ahobiryong Pass', '남쪽 길 (아호비령 고개)', '南の道（アホビリョン峠）'),
    edge('WonsanBeachScene', '🏖', 'South-east beach path to Kalma Beach', '남동쪽 해변길 (갈마 해변 🏖)', '南東の海岸道（カルマ海岸）'),
    edge('SijungCoastScene', '↑', 'Central north road to Sijung Coast', '북쪽 중앙 도로 (시중호 해안길)', '北の中央道（シジュン海岸）'),
    edge('PyeongseongCheckpointScene', '🛡', 'North-east avenue to Gwanmunseong Checkpoint', '북동쪽 관문 길 (관문성 관문 🛡)', '北東ゲート（クァンムンソン検問所）'),
  ],
  SijungCoastScene: [
    edge('WonsanCityScene', '↓', 'South road to Haesol City', '남쪽 길 (해솔시티)', '南の道（ヘソルシティ）'),
    edge('HamhungCityScene', '↑', 'North coast road to Gangcheoldo City', '북쪽 해안길 (강철도시티)', '北の海岸道（カンチョルドシティ）'),
  ],
  HamhungMineScene: [
    edge('HamhungCityScene', '↑', 'North mine mouth back to Gangcheoldo City', '북쪽 갱도 입구 (강철도시티 복귀)', '北の坑道入口（カンチョルドシティへ戻る）'),
  ],
  HamhungCityScene: [
    edge('SijungCoastScene', '↓', 'South road to Sijung Coast', '남쪽 길 (시중호 해안길)', '南の道（シジュン海岸）'),
    edge('HamhungMineScene', '⛏', 'South-east pit road to Gangcheoldo Ore Mine', '남동쪽 갱도 길 (강철도 광산 ⛏)', '南東の坑道道（カンチョルド鉱山）'),
    edge('ChilboHighlandsScene', '↑', 'North road to Yeomyeong Highlands', '북쪽 길 (여명산 길)', '北の道（ヨミョン山道）'),
  ],
  ChilboHighlandsScene: [
    edge('HamhungCityScene', '↓', 'South road to Gangcheoldo City', '남쪽 길 (강철도시티)', '南の道（カンチョルドシティ）'),
    edge('ChongjinCityScene', '↑', 'North fog road to Muyeonhang City', '북쪽 안개 길 (무연항시티)', '北の霧道（ムヨンハンシティ）'),
  ],
  FogboundManorScene: [
    edge('ChongjinCityScene', '↑', 'North doorway back to Muyeonhang City', '북쪽 현관문 (무연항시티 복귀)', '北の扉（ムヨンハンシティへ戻る）'),
  ],
  ChongjinCityScene: [
    edge('ChilboHighlandsScene', '↓', 'South road to Yeomyeong Highlands', '남쪽 길 (여명산 길)', '南の道（ヨミョン山道）'),
    edge('FogboundManorScene', '🏚', 'South-west fog road to Fogbound Manor', '남서쪽 안개 길 (안개저택 🏚)', '南西の霧道（霧の館）'),
    edge('KaemaPlateauScene', '↑', 'North highland road to Seolun Plateau', '북쪽 고원길 (설운고원)', '北の高原道（ソルン高原）'),
  ],
  KaemaPlateauScene: [
    edge('ChongjinCityScene', '↓', 'South road to Muyeonhang City', '남쪽 길 (무연항시티)', '南の道（ムヨンハンシティ）'),
    edge('SinuijuCityScene', '↑', 'North border road to Binghagwan City', '북쪽 국경길 (빙하관시티)', '北の国境道（ビンハグァンシティ）'),
  ],
  SinuijuIceCaveScene: [
    edge('SinuijuCityScene', '↓', 'South exit back to Binghagwan City', '남쪽 출구 (빙하관시티 복귀)', '南出口（ビンハグァンシティへ戻る）'),
  ],
  SinuijuCityScene: [
    edge('KaemaPlateauScene', '↓', 'South road to Seolun Plateau', '남쪽 길 (설운고원)', '南の道（ソルン高原）'),
    edge('SinuijuIceCaveScene', '❄', 'South-east ice trail to Binghagwan Ice Cave', '남동쪽 얼음길 (빙하관 얼음 동굴 ❄)', '南東の氷道（氷の洞窟）'),
    edge('RangrimFoothillsScene', '↑', 'North climb into Onseong Foothills', '북쪽 등산로 (온성산 기슭)', '北の登山道（穏城山麓）'),
  ],
  RangrimFoothillsScene: [
    edge('SinuijuCityScene', '↓', 'South trail to Binghagwan City', '남쪽 길 (빙하관시티)', '南の道（ビンハグァンシティ）'),
    edge('RangrimCavernScene', '↑', 'Enter Lower Cavern to the north', '북쪽 동굴 입구 (온성 하부 동굴)', '北の洞窟入口（下部洞窟）'),
  ],
  RangrimCavernScene: [
    edge('RangrimFoothillsScene', '↓', 'South exit to Onseong Foothills', '남쪽 출구 (온성산 기슭)', '南出口（穏城山麓）'),
    edge('RangrimAltarScene', '↑', 'North passage into Altar Hall', '북쪽 통로 (온성 제단의 방)', '北の通路（祭壇の間）'),
  ],
  RangrimAltarScene: [
    edge('RangrimCavernScene', '↓', 'South passage to Lower Cavern', '남쪽 통로 (온성 하부 동굴)', '南の通路（下部洞窟）'),
    edge('RangrimSnowfieldScene', '↑', 'North climb to Snow Ridge', '북쪽 출구 (온성 설원 능선)', '北出口（雪原稜線）'),
    edge('SacredPeakScene', '★', 'Touch the Ancient Altar (SPACE) to ascend to Sacred Peak', '고대 제단(SPACE)을 조사해 성스러운 봉우리로 오르기', '古代祭壇（SPACE）を調べて聖なる峰へ登る'),
  ],
  RangrimSnowfieldScene: [
    edge('RangrimAltarScene', '↓', 'South descent to Altar Hall', '남쪽 길 (온성 제단의 방)', '南の道（祭壇の間）'),
    edge('RangrimSummitScene', '↑', 'Climb north to Onseong Summit', '북쪽 등반로 (온성산 정상)', '北の登山道（穏城山頂上）'),
  ],
  RangrimSummitScene: [
    edge('RangrimSnowfieldScene', '↓', 'South ridge to Snow Ridge', '남쪽 길 (온성 설원 능선)', '南の道（雪原稜線）'),
    edge('SamjiyonCityScene', '↑', 'North pass into Samho City', '북쪽 고개 (삼호시티)', '北の峠（サムホシティ）'),
  ],
  SamjiyonAjitRoadScene: [
    edge('SamjiyonCityScene', '↓', 'Return down trail to Samho City', '남쪽 산길 (삼호시티 복귀)', '南の山道（サムホシティへ戻る）'),
    edge('NosdanHideoutScene', '★', 'Enter Nosdan Hideout ahead', '정면 노스단 아지트 진입', '正面のノス団アジトへ入る'),
  ],
  NosdanHideoutScene: [
    edge('SamjiyonAjitRoadScene', '↓', 'Exit Hideout to Mountain Path', '아지트 밖(산책로)으로 나가기', '山道へ出る'),
    edge('SamjiyonCityScene', '↓', 'Return to Samho City', '삼호시티로 복귀', 'サムホシティへ戻る'),
  ],
  SamjiyonCityScene: [
    edge('RangrimSummitScene', '↓', 'South pass to Onseong Summit', '남쪽 고개 (온성산 정상)', '南の峠（穏城山頂上）'),
    edge('SamjiyonAjitRoadScene', '🥾', 'South-east mountain trail to Nosdan Hideout', '남동쪽 산책로 (노스단 산책로 · 아지트 🥾)', '南東の山道（ノス団アジトへ）'),
  ],
  PyeongseongCheckpointScene: [
    edge('WonsanCityScene', '↓', 'South road back to Haesol City', '남쪽 길 (해솔시티 복귀)', '南の道（ヘソルシティへ戻る）'),
    edge('PyeongyangCityScene', '↑', 'North gate into Gwanmunseong Capital', '북쪽 관문 통과 (관문성 진입)', '北ゲートを通過（クァンムンソンへ）'),
  ],
  PyeongyangCityScene: [
    edge('PyeongseongCheckpointScene', '↓', 'South avenue to Gwanmunseong Checkpoint', '남쪽 대로 (관문성 관문)', '南の大通り（検問所）'),
    edge('NorthernPlazaScene', '↑', 'North avenue to Northern League Forecourt', '북쪽 대로 (북방 리그 광장)', '北の大通り（北方リーグ広場）'),
  ],
  NorthernPlazaScene: [
    edge('PyeongyangCityScene', '↓', 'South gate to Gwanmunseong Capital', '남쪽 출구 (관문성)', '南出口（クァンムンソン）'),
    edge('NorthernColiseumScene', '★', 'Enter the Northern League Coliseum', '북방 리그 콜로세움 본관 입장 (SPACE)', '北方リーグ・コロシアムへ入る'),
  ],
  NorthernColiseumScene: [
    edge('NorthernPlazaScene', '↓', 'South exit (1F) to Northern League Forecourt', '1층 남쪽 출구 (북방 리그 광장)', '1階南出口（北方リーグ広場）'),
  ],
  NorthernReachesScene: [
    edge('CapitolCityScene', '↓', 'Return south to Capitol City', '남쪽 길 (수도시티 복귀)', '南の道（スドシティへ戻る）'),
    edge('SacredPeakScene', '↑', 'North pass straight to the Sacred Peak (after the 어사대 trial)', '북쪽 고개 (어사대 시련 후 · 성스러운 봉우리 직행)', '北の峠（御史台の試練後・聖なる峰へ直行）'),
  ],
  SacredPeakScene: [
    edge('RangrimAltarScene', '↓', 'Descend to Onseong Altar Hall', '남쪽 하산길 (온성 제단의 방)', '南の下山道（祭壇の間）'),
  ],
};

interface ResolvedTarget {
  targetScene: string;
  localPoint?: { x: number; y: number };
  localAction: string;
}

const SHADOW_GYM_SCENES = new Set<string>([
  'CapitolGymScene',
  'CapitolGymMirrorRoomScene',
  'CapitolGymVeilRoomScene',
  'CapitolGymSanctumScene',
]);

/** Resolve the exact target scene and local waypoint for the player's current story state. */
function resolveStoryTarget(registry: Phaser.Data.DataManager, currentScene: string): ResolvedTarget {
  const quest = currentQuest(registry, currentScene);

  if (!registry.get('starterChosen')) {
    if (!registry.get('metMomAboutSong')) {
      if (currentScene === 'PlayerRoomScene') {
        return {
          targetScene: 'PlayerHomeScene',
          localPoint: { x: 11 * 32 + 8, y: 7.75 * 32 },
          localAction: t(
            'Walk onto the stairs on the right to go down to 1F and talk to Mom!',
            '방 오른쪽 계단을 타고 1층으로 내려가 엄마와 대화하세요!',
            '右の階段から1階へ降りてお母さんと話そう！',
          ),
        };
      }
      return {
        targetScene: 'PlayerHomeScene',
        localPoint: currentScene === 'WorldMapScene' ? { x: 11 * 32 + 16, y: 36 * 32 + 16 } : undefined,
        localAction: quest.detail,
      };
    }
    return {
      targetScene: 'PokemonLabScene',
      localPoint: currentScene === 'WorldMapScene' ? { x: 33 * 32 + 16, y: 17 * 32 + 16 } : undefined,
      localAction: quest.detail,
    };
  }

  if (!registry.get('rivalBattleDone')) {
    if (!registry.get('hasRunningShoes')) {
      return {
        targetScene: 'PlayerHomeScene',
        localPoint: currentScene === 'WorldMapScene' ? { x: 11 * 32 + 16, y: 36 * 32 + 16 } : undefined,
        localAction: quest.detail,
      };
    }
    return {
      targetScene: 'RouteScene',
      localPoint: currentScene === 'WorldMapScene' ? { x: 22 * 32 + 16, y: 47 * 32 } : undefined,
      localAction: quest.detail,
    };
  }

  if (registry.get('trueEndDone')) {
    return {
      targetScene: currentScene,
      localAction: t(
        'Main story complete! Press M → Town Map to fly anywhere and complete the Pokédex.',
        '메인 스토리 클리어! M키 → 타운맵(공중날기)으로 자유롭게 탐험하며 도감을 완성하세요.',
        'メインストーリークリア！Mキー→タウンマップで自由に冒険しよう。',
      ),
    };
  }

  if (registry.get('partIIStarted')) {
    if (!registry.get('northReachesDone')) {
      return {
        targetScene: 'NorthernReachesScene',
        localAction: quest.detail,
      };
    }
    return {
      targetScene: 'SacredPeakScene',
      localPoint: currentScene === 'RangrimAltarScene' ? { x: 11 * 32 + 16, y: 13 * 32 + 16 } : undefined,
      localAction: quest.detail,
    };
  }

  if (registry.get('northLeagueDone')) {
    return {
      targetScene: 'CapitolCityScene',
      localAction: quest.detail,
    };
  }

  if (isNorthStoryUnlocked(registry, currentScene)) {
    if (!registry.get('flyHmGiven') && currentScene === 'CapitolCityScene') {
      return {
        targetScene: 'CapitolCityScene',
        localAction: quest.detail,
      };
    }
    const activeProvince = selectActiveNorthernProvince(registry, currentScene);
    if (activeProvince) {
      let localPoint: { x: number; y: number } | undefined;
      if (currentScene === 'WorldMapScene') {
        localPoint = { x: 26 * 32 + 30, y: 24 * 32 + 12 };
      } else if (activeProvince.key === 'pyeongseong' && currentScene === 'WonsanCityScene') {
        localPoint = { x: 38 * 32, y: 1.5 * 32 };
      } else if (activeProvince.key === 'pyeongseong' && currentScene === 'PyeongseongCheckpointScene') {
        localPoint = { x: 8 * 32, y: 2 * 32 };
      } else if (activeProvince.key === 'pyeongseong' && currentScene === 'PyeongyangCityScene') {
        localPoint = { x: 15.5 * 32 + 16, y: 29.2 * 32 + 16 };
      }
      return {
        targetScene: activeProvince.targetScene,
        localPoint,
        localAction: activeProvince.detail,
      };
    }
    if (!registry.get('trainerDefeated_rival-5')) {
      return {
        targetScene: 'NorthernPlazaScene',
        localPoint: currentScene === 'PyeongyangCityScene'
          ? { x: 15.5 * 32, y: 1.5 * 32 }
          : currentScene === 'NorthernPlazaScene'
            ? { x: 13 * 32, y: 9 * 32 }
            : undefined,
        localAction: quest.detail,
      };
    }
    return {
      targetScene: 'NorthernColiseumScene',
      localPoint: currentScene === 'PyeongyangCityScene'
        ? { x: 15.5 * 32, y: 1.5 * 32 }
        : currentScene === 'NorthernPlazaScene'
          ? { x: 13 * 32, y: 8.5 * 32 }
          : undefined,
      localAction: quest.detail,
    };
  }

  if (registry.get('sunriseGymDefeated')) {
    return {
      targetScene: 'PokemonLeagueScene',
      localPoint: currentScene === 'CapitolCityScene' ? { x: 6 * 32 + 16, y: 31 * 32 + 16 } : undefined,
      localAction: quest.detail,
    };
  }

  if (registry.get('seoraeGymDefeated') && (!registry.get('chapter9Done')
    || (!registry.get('nabiCaughtBeat') && registry.get('phase1Legendary') !== 'nabihalmang'))) {
    if (currentScene === 'JejuPortScene' || currentScene === 'JejuCityScene'
      || currentScene === 'JejuVentsPortScene' || currentScene === 'JejuVentScene') {
      return {
        targetScene: 'JejuVentScene',
        localAction: quest.detail,
      };
    }
    return {
      targetScene: 'HaeanCityScene',
      localAction: quest.detail,
    };
  }

  const badgeIndex = BADGES.findIndex(b => !registry.get(b.flag));
  if (badgeIndex >= 0) {
    const flag = BADGES[badgeIndex].flag;
    if (flag === 'gymLeaderDefeated') {
      return {
        targetScene: SHADOW_GYM_SCENES.has(currentScene) ? currentScene : 'CapitolGymScene',
        localPoint: currentScene === 'CapitolCityScene' ? { x: 35 * 32 + 16, y: 14 * 32 + 16 } : undefined,
        localAction: quest.detail,
      };
    }
    if (flag === 'baekduGymDefeated') {
      return {
        targetScene: 'BaekduGymScene',
        localPoint: currentScene === 'CapitolCityScene'
          ? { x: 11 * 32, y: 2 * 32 }
          : currentScene === 'BaekduCityScene'
            ? { x: 23 * 32 + 16, y: 11 * 32 + 16 }
            : undefined,
        localAction: quest.detail,
      };
    }
    if (flag === 'geumgangGymDefeated') {
      if (currentScene === 'Route3Scene' && !registry.get('trainerDefeated_nosdan-ryeo-1')) {
        return {
          targetScene: 'Route3Scene',
          localPoint: { x: 12 * 32 + 16, y: 25 * 32 + 16 },
          localAction: t(
            'Walk north up Diamond Gorge and defeat Commander Ryeo blocking the canyon!',
            '금강 협곡 중앙 길을 따라 북쪽으로 올라가 길을 막고 있는 노스단 사령관 려에게 승리하세요!',
            '金剛峡谷を北へ進み、道を塞ぐリョ司令官に勝利しよう！',
          ),
        };
      }
      return {
        targetScene: 'GeumgangGymScene',
        localPoint: currentScene === 'GeumgangCityScene' ? { x: 23 * 32 + 16, y: 11 * 32 + 16 } : undefined,
        localAction: quest.detail,
      };
    }
    if (flag === 'haeanGymDefeated') {
      if (currentScene === 'GeumgangCityScene' && !registry.get(HWANGEUM_STORY.contest) && !registry.get('championDefeated')) {
        return {
          targetScene: 'GeumgangCityScene',
          localPoint: { x: 14 * 32 + 16, y: 8 * 32 + 16 },
          localAction: t(
            'Enter the Contest Hall in central Geumgang Plaza before heading north to Route 4!',
            '금강시티 중앙 광장의 콘테스트 홀(SPACE)에 먼저 출전한 뒤 북쪽 4번도로로 이동하세요!',
            'クムガン中央広場のコンテストホールに出場してから北の4番道路へ進もう！',
          ),
        };
      }
      return {
        targetScene: 'HaeanGymScene',
        localAction: quest.detail,
      };
    }
    if (flag === 'forestGymDefeated') {
      return {
        targetScene: 'ForestGymScene',
        localAction: quest.detail,
      };
    }
    if (flag === 'dolmoeGymDefeated') {
      if (!registry.get('dolmoeRuinsDone')) {
        return {
          targetScene: 'DolmoeRuinsScene',
          localAction: quest.detail,
        };
      }
      if (!registry.get('chapter7Done')) {
        return {
          targetScene: 'SudoLabScene',
          localPoint: currentScene === 'CapitolCityScene' ? { x: 56 * 32 + 16, y: 13 * 32 + 16 } : undefined,
          localAction: quest.detail,
        };
      }
      return {
        targetScene: 'DolmoeGymScene',
        localAction: quest.detail,
      };
    }
    if (flag === 'seoraeGymDefeated') {
      return {
        targetScene: 'SeoraeGymScene',
        localAction: quest.detail,
      };
    }
    if (flag === 'sunriseGymDefeated') {
      return {
        targetScene: 'SunriseGymScene',
        localAction: quest.detail,
      };
    }
  }

  return {
    targetScene: currentScene,
    localAction: quest.detail,
  };
}

/** BFS shortest route from `fromScene` to `targetScene`. */
function findShortestRoute(
  fromScene: string,
  targetScene: string,
  registry?: Phaser.Data.DataManager,
): { nextEdge?: NavEdge; chain: string[] } {
  if (fromScene === targetScene) return { chain: [fromScene] };
  // Gwanmunseong's entrance is in north-east Haesol City (WonsanCityScene), NOT Gangcheoldo.
  // Once the player is heading to Gwanmunseong / Gwanmunseong Checkpoint from elsewhere,
  // guide them directly via Haesol City (Fly or south to Haesol) instead of routing through Gangcheoldo.
  if (
    (targetScene === 'PyeongyangCityScene' || targetScene === 'PyeongseongCheckpointScene')
    && fromScene !== 'WonsanCityScene'
    && fromScene !== 'WonsanBeachScene'
    && fromScene !== 'PyeongseongCheckpointScene'
    && fromScene !== 'PyeongyangCityScene'
    && fromScene !== 'NorthernPlazaScene'
    && fromScene !== 'NorthernColiseumScene'
  ) {
    const visitedRaw = registry?.get('visitedNodes');
    const visitedHaesol = Array.isArray(visitedRaw) && visitedRaw.includes('wonsan');
    if (registry?.get('hasFlyHM') && visitedHaesol) {
      const chain = targetScene === 'PyeongseongCheckpointScene'
        ? [fromScene, 'WonsanCityScene', 'PyeongseongCheckpointScene']
        : [fromScene, 'WonsanCityScene', 'PyeongseongCheckpointScene', 'PyeongyangCityScene'];
      return {
        nextEdge: edge(
          'WonsanCityScene',
          '✈',
          'Fly to Haesol City (Town Map [M]), then enter NE Gwanmunseong Checkpoint (🛡)',
          '타운맵(M) 공중날기로 해솔시티 이동 → 북동쪽 관문성 관문(🛡) 진입',
          'タウンマップ(M)でヘソルシティへ飛び、北東のクァンムンソン検問所(🛡)へ',
        ),
        chain,
      };
    }
    if (fromScene === 'HamhungCityScene') {
      const chain = targetScene === 'PyeongseongCheckpointScene'
        ? ['HamhungCityScene', 'SijungCoastScene', 'WonsanCityScene', 'PyeongseongCheckpointScene']
        : ['HamhungCityScene', 'SijungCoastScene', 'WonsanCityScene', 'PyeongseongCheckpointScene', 'PyeongyangCityScene'];
      return {
        nextEdge: edge(
          'SijungCoastScene',
          '↓',
          'Head south via Sijung Coast back to Haesol City (Gwanmunseong Gate is in NE Haesol)',
          '남쪽 시중호 해안길로 내려가 해솔시티 북동쪽 관문성 관문(🛡)으로 이동',
          '南のシジュン海岸を下り、ヘソルシティ北東のクァンムンソン検問所(🛡)へ',
        ),
        chain,
      };
    }
  }
  if (!WORLD_GRAPH[fromScene]) return { chain: [targetScene] };
  const visited = new Set<string>([fromScene]);
  const queue: Array<{ node: string; firstEdge?: NavEdge; path: string[] }> = [
    { node: fromScene, path: [fromScene] },
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const e of WORLD_GRAPH[cur.node] ?? []) {
      if (visited.has(e.to)) continue;
      const nextPath = [...cur.path, e.to];
      const first = cur.firstEdge ?? e;
      if (e.to === targetScene) {
        return { nextEdge: first, chain: nextPath };
      }
      visited.add(e.to);
      queue.push({ node: e.to, firstEdge: first, path: nextPath });
    }
  }
  return { chain: [targetScene] };
}

function compassDirectionText(dx: number, dy: number): string {
  const distTiles = Math.round(Math.hypot(dx, dy) / 32);
  if (distTiles <= 2) return t('★ Here! Interact (SPACE)', '★ 목표 지점 도착! (SPACE 상호작용)', '★ 目的地に到着！（SPACE）');
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  let arrow = '↑';
  let label = t('North', '북쪽', '北');
  if (deg >= -22.5 && deg < 22.5) { arrow = '→'; label = t('East', '동쪽', '東'); }
  else if (deg >= 22.5 && deg < 67.5) { arrow = '↘'; label = t('Southeast', '남동쪽', '南東'); }
  else if (deg >= 67.5 && deg < 112.5) { arrow = '↓'; label = t('South', '남쪽', '南'); }
  else if (deg >= 112.5 && deg < 157.5) { arrow = '↙'; label = t('Southwest', '남서쪽', '南西'); }
  else if (deg >= 157.5 || deg < -157.5) { arrow = '←'; label = t('West', '서쪽', '西'); }
  else if (deg >= -157.5 && deg < -112.5) { arrow = '↖'; label = t('Northwest', '북서쪽', '北西'); }
  else if (deg >= -112.5 && deg < -67.5) { arrow = '↑'; label = t('North', '북쪽', '北'); }
  else { arrow = '↗'; label = t('Northeast', '북동쪽', '北東'); }
  return `${arrow} ${label} (${distTiles}${t('m', '칸', '歩')})`;
}

function readScenePlayerPos(scene: Phaser.Scene): { x: number; y: number } | null {
  const s = scene as unknown as {
    px?: number;
    py?: number;
    tc?: number;
    tr?: number;
    player?: { x?: number; y?: number };
    playerG?: { x?: number; y?: number };
    playerSprite?: { x?: number; y?: number };
  };
  if (typeof s.px === 'number' && typeof s.py === 'number') return { x: s.px, y: s.py };
  if (s.playerSprite && typeof s.playerSprite.x === 'number' && typeof s.playerSprite.y === 'number') {
    return { x: s.playerSprite.x, y: s.playerSprite.y };
  }
  if (s.playerG && typeof s.playerG.x === 'number' && typeof s.playerG.y === 'number') {
    return { x: s.playerG.x, y: s.playerG.y };
  }
  if (s.player && typeof s.player.x === 'number' && typeof s.player.y === 'number') {
    return { x: s.player.x, y: s.player.y };
  }
  if (typeof s.tc === 'number' && typeof s.tr === 'number') return { x: s.tc * 32 + 16, y: s.tr * 32 + 16 };
  return null;
}

/**
 * Pin a `scrollFactor(0)` container to exact design-screen coordinates `(screenX, screenY)`
 * regardless of `cameras.main.zoom`. Without this, Phaser scales `scrollFactor(0)` objects
 * around `(W/2, H/2)` by `camera.zoom`, pushing `(12, 12)` off the top-left of the screen!
 */
function applyScreenTransform(
  container: Phaser.GameObjects.Container,
  screenX: number,
  screenY: number,
  scene: Phaser.Scene,
): number {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const rawZoom = scene.cameras?.main?.zoom;
  const zoom = typeof rawZoom === 'number' && Number.isFinite(rawZoom) && rawZoom > 0 ? rawZoom : 1;
  const s = 1 / zoom;
  container.setScale(s);
  container.setPosition(W * 0.5 * (1 - s) + screenX * s, H * 0.5 * (1 - s) + screenY * s);
  return zoom;
}

function shouldMountOnScene(scene: Phaser.Scene): boolean {
  const key = scene.scene.key;
  if (!key || NON_OVERWORLD_SCENES.has(key)) return false;
  if (/Battle|Intro|Title|Credits|Contest|Reward|Menu|Shop|Mart|Pokedex|RegionMap/i.test(key)) return false;
  return true;
}

function mountSceneNavigationHud(scene: Phaser.Scene): void {
  const anyScene = scene as unknown as { __pkNavMounted?: boolean };
  if (anyScene.__pkNavMounted) return;
  anyScene.__pkNavMounted = true;

  // Hide legacy static quest banner in WorldMapScene if present so there's only
  // ONE unified, interactive Navigation HUD in the top-left corner.
  for (const child of scene.children.list) {
    if (child instanceof Phaser.GameObjects.Container && child.depth === 400 && child.scrollFactorX === 0) {
      child.setVisible(false);
    }
  }

  // `installFontScaling` multiplies scene.add.text fontSize by `S = fontScaleForScene(scene)`
  // (1.0 on desktop, up to 2.0 on compact phones). Scale card dimensions & padding
  // with `S`, while slightly moderating base font sizes on mobile so the HUD stays
  // compact, crisp, and completely unclipped inside the top-left safe zone.
  const S = Math.max(1, fontScaleForScene(scene));
  const isMobile = S > 1.08;
  const fullCardW = Math.min(540, Math.round(336 + (S - 1) * 196));
  const miniCardW = Math.min(344, Math.round(212 + (S - 1) * 124));
  const padX = Math.round(13 + (S - 1) * 5);
  const padTop = Math.round(9 + (S - 1) * 4);
  const emblemR = Math.round(10 + (S - 1) * 4);
  const emblemCx = padX + emblemR;
  const headerLeft = emblemCx + emblemR + Math.round(8 + (S - 1) * 3);
  const btnH = Math.round(18 + (S - 1) * 10);
  const btnW = Math.round(20 + (S - 1) * 10);
  const headerRowCy = padTop + Math.round(btnH * 0.5);

  const COLLAPSE_KEY = 'pk_nav_hud_collapsed';
  let collapsed = false;
  try { collapsed = localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { /* ignore */ }
  const persistCollapsed = (val: boolean) => {
    collapsed = val;
    try { localStorage.setItem(COLLAPSE_KEY, val ? '1' : '0'); } catch { /* ignore */ }
  };

  const tagUi = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
    const anyObj = obj as unknown as { setScrollFactor?: (x: number, y?: number) => void; setData?: (k: string, v: unknown) => void };
    anyObj.setScrollFactor?.(0, 0);
    anyObj.setData?.('no3d', true);
    return obj;
  };

  // Base font sizes before UiScale's `× S` multiplier (`10px × 2.0 = 20px` on phone).
  const titleFont = isMobile ? '10.5px' : '12px';
  const stepFont = isMobile ? '9.5px' : '11.5px';
  const compassFont = isMobile ? '9.5px' : '11px';
  const pillFont = isMobile ? '9px' : '10.5px';
  const collapseFont = isMobile ? '11px' : '13px';
  const iconFont = isMobile ? '10.5px' : '12.5px';

  const headerText = tagUi(scene.add.text(headerLeft, padTop, '', {
    fontSize: titleFont, color: '#ffe57f', fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
    wordWrap: { width: fullCardW - headerLeft - 90, useAdvancedWrap: true },
  }));
  const stepText = tagUi(scene.add.text(padX, 32, '', {
    fontSize: stepFont, color: '#eef6ff',
    stroke: '#040a16', strokeThickness: 2,
    wordWrap: { width: fullCardW - padX * 2, useAdvancedWrap: true },
    lineSpacing: Math.round(2 * S),
  }));
  const compassText = tagUi(scene.add.text(padX, 64, '', {
    fontSize: compassFont, color: '#7ee6ff', fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
    wordWrap: { width: fullCardW - padX * 2, useAdvancedWrap: true },
  }));

  const helpPillBg = tagUi(scene.add.graphics());
  const helpPillTxt = tagUi(scene.add.text(fullCardW - 36, headerRowCy, t('? [N]', '? 가이드', '? [N]'), {
    fontSize: pillFont, color: '#0d1626', fontStyle: 'bold',
  }).setOrigin(1, 0.5));

  const collapseBtnBg = tagUi(scene.add.graphics());
  const collapseBtnTxt = tagUi(scene.add.text(fullCardW - padX, headerRowCy, collapsed ? '+' : '−', {
    fontSize: collapseFont, color: '#ffe57f', fontStyle: 'bold',
  }).setOrigin(0.5));

  const panel = tagUi(scene.add.graphics());
  const emblem = tagUi(scene.add.graphics());
  const emblemIcon = tagUi(scene.add.text(emblemCx, headerRowCy, '🧭', { fontSize: iconFont }).setOrigin(0.5));

  const hitZone = tagUi(scene.add.rectangle(fullCardW / 2, 42, fullCardW, 84, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true }));
  const collapseHit = tagUi(scene.add.rectangle(fullCardW - padX, headerRowCy, btnW + 10, btnH + 10, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true }));

  const hud = scene.add.container(14, 14, [
    panel, emblem, emblemIcon, headerText, helpPillBg, helpPillTxt,
    collapseBtnBg, collapseBtnTxt, stepText, compassText, hitZone, collapseHit,
  ]).setScrollFactor(0).setDepth(420);
  hud.setData('no3d', true);

  let modal: Phaser.GameObjects.Container | null = null;
  const field = scene as Phaser.Scene & {terrainTiles3D?: unknown; interior3D?: boolean};
  const outdoor = !!field.terrainTiles3D && !field.interior3D && scene.scene.key !== 'DolmoeRuinsScene';
  const toggleView = () => scene.registry.set('overheadView', !scene.registry.get('overheadView'));
  const tools = tagUi(scene.add.container(0, 0));
  if (outdoor) {
    const button = (label: string, x: number, callback: () => void) => {
      const text = tagUi(scene.add.text(x, 0, label, {
        fontSize: isMobile ? '11px' : '13px', color: '#ffe6a2', fontStyle: 'bold',
        padding: { x: 12, y: 8 },
      })).setInteractive({ useHandCursor: true }).on('pointerdown', callback);
      const bg = tagUi(scene.add.graphics()).fillStyle(0x091428, .87).fillRoundedRect(x, 0, text.width, text.height, 12);
      tools.add([bg, text]);
      return text.width;
    };
    button(t('View', '시점', '視点') + (isMobile ? '' : '  V'), 0, toggleView);
    hud.add(tools);
  }
  let lastSig = '';
  let lastZoom = -1;

  const place = () => {
    const W = scene.scale.width;
    const H = scene.scale.height;
    const safe = mobileSafeInsets(W, H);
    const sx = safe.left + 14;
    const sy = safe.top + 14;
    lastZoom = applyScreenTransform(hud, sx, sy, scene);
    if (modal) applyScreenTransform(modal, 0, 0, scene);
  };

  const redrawCard = () => {
    const quest = currentQuest(scene.registry, scene.scene.key);
    const resolved = resolveStoryTarget(scene.registry, scene.scene.key);
    const route = findShortestRoute(scene.scene.key, resolved.targetScene, scene.registry);
    const pos = readScenePlayerPos(scene);

    const activeW = collapsed ? miniCardW : fullCardW;
    const rawTitle = quest.progress ? `${quest.title} (${quest.progress})` : quest.title;
    const compactProgress = quest.progress ? quest.progress.split(' · ')[0] : '';
    const titleLine = collapsed
      ? (compactProgress
        ? `${quest.title.length > 7 ? `${quest.title.slice(0, 6)}…` : quest.title} (${compactProgress})`
        : (rawTitle.length > 13 ? `${rawTitle.slice(0, 12)}…` : rawTitle))
      : rawTitle;
    let navLine = '';
    if (collapsed) {
      navLine = '';
    } else if (scene.scene.key === resolved.targetScene) {
      navLine = resolved.localAction;
    } else if (route.nextEdge) {
      const nextStepDir = t(route.nextEdge.dirEn, route.nextEdge.dirKo, route.nextEdge.dirJa);
      navLine = `${route.nextEdge.arrow} ${nextStepDir}`;
    } else {
      navLine = resolved.localAction;
    }

    let compassLine = '';
    if (scene.scene.key === resolved.targetScene && resolved.localPoint && pos) {
      compassLine = `📍 ${compassDirectionText(resolved.localPoint.x - pos.x, resolved.localPoint.y - pos.y)}`;
    } else if (route.chain.length > 1) {
      const compactChain = route.chain.slice(0, 4).map(sceneLabel).join(' → ')
        + (route.chain.length > 4 ? ` → ${sceneLabel(resolved.targetScene)}` : '');
      compassLine = `🗺️ ${compactChain}`;
    } else {
      compassLine = `📍 ${quest.destination}`;
    }

    const sig = `${collapsed}|${titleLine}|${navLine}|${compassLine}|${resolved.targetScene}`;
    if (sig === lastSig) return;
    lastSig = sig;

    helpPillTxt.setText(collapsed ? '?' : t('? [N]', '? 가이드', '? [N]'));
    const pillPadX = Math.round(7 * S);
    const pillW = Math.ceil(helpPillTxt.width) + pillPadX * 2;
    const collapseX = activeW - padX - Math.round(btnW * 0.5);
    const pillRight = collapseX - Math.round(btnW * 0.5) - Math.round(6 * S);
    const pillLeft = pillRight - pillW;

    headerText.setPosition(headerLeft, padTop);
    headerText.setWordWrapWidth(Math.max(68, pillLeft - headerLeft - Math.round(8 * S)));
    headerText.setText(titleLine);

    stepText.setWordWrapWidth(activeW - padX * 2);
    stepText.setVisible(!collapsed).setText(navLine);
    compassText.setWordWrapWidth(activeW - padX * 2);
    compassText.setVisible(!collapsed).setText(compassLine);
    collapseBtnTxt.setText(collapsed ? '+' : '−');

    const minHeaderBottom = padTop + Math.max(btnH, emblemR * 2);
    const headerBottom = Math.max(minHeaderBottom, padTop + Math.ceil(headerText.height));
    let totalH = headerBottom + padTop;
    if (!collapsed) {
      stepText.setPosition(padX, headerBottom + Math.round(5 * S));
      const stepBottom = stepText.y + Math.ceil(stepText.height);
      compassText.setPosition(padX, stepBottom + Math.round(4 * S));
      totalH = compassText.y + Math.ceil(compassText.height) + padTop;
    }

    tools.y = totalH + 7;
    const radius = Math.round(13 + (S - 1) * 4);
    panel.clear();
    panel.fillStyle(0x020612, 0.42);
    panel.fillRoundedRect(2, 4, activeW, totalH, radius);
    panel.fillStyle(0x091428, 0.88);
    panel.fillRoundedRect(0, 0, activeW, totalH, radius);
    panel.fillStyle(0xffffff, 0.05);
    panel.fillRoundedRect(2, 2, activeW - 4, Math.min(28, Math.round(totalH * 0.4)), Math.max(6, radius - 2));
    panel.lineStyle(1.6, 0xf4c84b, 0.9);
    panel.strokeRoundedRect(0, 0, activeW, totalH, radius);

    emblem.clear();
    emblem.fillStyle(0xf7c948, 0.95);
    emblem.fillCircle(emblemCx, headerRowCy, emblemR);
    emblemIcon.setPosition(emblemCx, headerRowCy);

    collapseBtnBg.clear();
    collapseBtnBg.fillStyle(0x182d52, 0.95);
    collapseBtnBg.fillRoundedRect(collapseX - btnW / 2, headerRowCy - btnH / 2, btnW, btnH, Math.round(6 * S));
    collapseBtnBg.lineStyle(1, 0xf4c84b, 0.72);
    collapseBtnBg.strokeRoundedRect(collapseX - btnW / 2, headerRowCy - btnH / 2, btnW, btnH, Math.round(6 * S));
    collapseBtnTxt.setPosition(collapseX, headerRowCy);
    collapseHit.setPosition(collapseX, headerRowCy).setSize(btnW + 12, btnH + 12);

    helpPillBg.clear();
    helpPillBg.fillStyle(0xf7c948, 0.95);
    helpPillBg.fillRoundedRect(pillLeft, headerRowCy - btnH / 2, pillW, btnH, Math.round(btnH / 2));
    helpPillTxt.setPosition(pillRight - pillPadX, headerRowCy);

    const openZoneW = Math.max(48, collapseX - btnW / 2 - 6);
    hitZone.setPosition(openZoneW / 2, totalH / 2).setSize(openZoneW, totalH);
  };

  collapseHit.on('pointerdown', () => {
    persistCollapsed(!collapsed);
    lastSig = '';
    redrawCard();
  });

  const closeModal = () => {
    if (!modal) return;
    modal.destroy(true);
    modal = null;
  };

  const openGuideModal = () => {
    if (modal) { closeModal(); return; }
    const W = scene.scale.width;
    const H = scene.scale.height;
    const safe = mobileSafeInsets(W, H);
    const mw = isMobile
      ? Math.min(1180, W - Math.max(28, safe.left + safe.right + 20))
      : Math.min(760, W - 40);
    const maxMh = H - Math.max(24, safe.top + safe.bottom + 16);

    const quest = currentQuest(scene.registry, scene.scene.key);
    const resolved = resolveStoryTarget(scene.registry, scene.scene.key);
    const route = findShortestRoute(scene.scene.key, resolved.targetScene, scene.registry);
    const earnedBadges = BADGES.filter(b => !!scene.registry.get(b.flag)).length;
    const earnedMapae = mapaeCount(scene.registry);
    const showMapaeTag = earnedMapae > 0 || isNorthStoryUnlocked(scene.registry, scene.scene.key);
    const milestones = completedQuestMilestones(scene.registry);
    const fullChain = route.chain.map(sceneLabel).join('  →  ');

    const titleSz = isMobile ? '13px' : '18px';
    const tagSz = isMobile ? '10px' : '13px';
    const bodySz = isMobile ? '9.5px' : '12.5px';
    const tipSz = isMobile ? '9px' : '12px';
    const btnSz = isMobile ? '10px' : '12.5px';
    const innerPad = Math.round(20 + (S - 1) * 6);
    const boxInX = Math.round(14 + (S - 1) * 4);
    const textWrapW = mw - (boxInX + innerPad) * 2 + boxInX;

    const title = tagUi(scene.add.text(0, 0, t(
      '🧭 Adventure & Navigation Guide',
      '🧭 모험 길찾기 & 트레이너 가이드',
      '🧭 冒険ナビ＆トレーナーガイド',
    ), {
      fontSize: titleSz, color: '#ffe57f', fontStyle: 'bold',
    }));

    const progressTag = tagUi(scene.add.text(0, 0, t(
      `Badges ${earnedBadges}/8` + (showMapaeTag ? ` · Mapae ${earnedMapae}/8` : ''),
      `배지 ${earnedBadges}/8` + (showMapaeTag ? ` · 마패 ${earnedMapae}/8` : ''),
      `バッジ ${earnedBadges}/8` + (showMapaeTag ? ` · マペ ${earnedMapae}/8` : ''),
    ), {
      fontSize: tagSz, color: '#7ee6ff', fontStyle: 'bold',
    }).setOrigin(1, 0.5));

    const sec1 = tagUi(scene.add.text(0, 0, [
      `★ ${t('Current Objective', '현재 목표', '現在の目標')}: ${quest.title}  (${quest.destination}${quest.progress ? ` · ${quest.progress}` : ''})`,
      `• ${resolved.localAction}`,
      `• ${t('Recommended Route', '추천 이동 경로', 'おすすめルート')}: ${fullChain}`,
    ].join('\n'), {
      fontSize: bodySz, color: '#f4f9ff',
      wordWrap: { width: textWrapW, useAdvancedWrap: true },
      lineSpacing: Math.round(3 * S),
    }));

    const sec2 = tagUi(scene.add.text(0, 0, [
      t('🎮 Controls & Convenience', '🎮 기본 조작 & 편의 기능', '🎮 基本操作＆便利機能'),
      t(
        '• Move: WASD / Arrows (or joystick)  • Run: SHIFT  • Talk / Enter / Surf: SPACE (or A)',
        '• 이동: WASD / 방향키 (모바일 패드)  • 달리기: SHIFT  • 대화 / 입장 / 파도타기: SPACE (또는 A)',
        '• 移動: WASD / 矢印キー  • ダッシュ: SHIFT  • 会話 / 入場 / なみのり: SPACE（またはA）',
      ),
      t(
        '• Menu / Bag / Party / Town Map (Fly): M or B  • Bike: C  • Guide Toggle: N (tap HUD)',
        '• 메뉴 / 가방 / 포켓몬 / 타운맵(공중날기): M 또는 B  • 자전거: C  • 가이드 열기/닫기: N (좌상단 탭)',
        '• メニュー / バッグ / タウンマップ: M または B  • 自転車: C  • ガイド開閉: N',
      ),
    ].join('\n'), {
      fontSize: tipSz, color: '#dcebff',
      wordWrap: { width: textWrapW, useAdvancedWrap: true },
      lineSpacing: Math.round(3 * S),
    }));

    const milestoneSummary = milestones.length
      ? milestones.slice(-2).join(' · ')
      : t('Just getting started — enjoy your journey across Onnuri!', '이제 막 모험 시작 — 온누리 지방 여정을 즐겨보세요!', '冒険の始まり — オンヌリ地方を旅しよう！');

    const sec3 = tagUi(scene.add.text(0, 0, [
      t('💡 Trainer Tips & Recent Progress', '💡 핵심 팁 & 최근 달성 기록', '💡 コツ＆最近の達成記録'),
      t(
        '• Free Healing at any Pokémon Center counter (SPACE). Fast-travel to visited cities via Town Map once HM Fly is earned.',
        '• 빨간 지붕 포켓몬센터 카운터(SPACE)에서 무료 전체 회복! 방문한 도시는 공중날기 획득 후 타운맵에서 즉시 이동 가능합니다.',
        '• ポケモンセンターで無料全回復！訪れた街へはタウンマップで飛べます。',
      ),
      `• ${t('Recent Milestones', '최근 달성', '最近の達成')}: ${milestoneSummary}`,
    ].join('\n'), {
      fontSize: tipSz, color: '#cfe8ff',
      wordWrap: { width: textWrapW, useAdvancedWrap: true },
      lineSpacing: Math.round(3 * S),
    }));

    const toggleHudBtn = tagUi(scene.add.text(0, 0, collapsed
      ? t('Expand HUD Widget', '길찾기 카드 펼치기', 'ナビカードを広げる')
      : t('Minimize HUD Widget', '길찾기 카드 접기', 'ナビカードを折りたたむ'), {
      fontSize: btnSz, color: '#ffe57f', backgroundColor: '#1b3158',
      padding: { x: 10, y: 6 }, fontStyle: 'bold',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      persistCollapsed(!collapsed);
      lastSig = '';
      redrawCard();
      closeModal();
    }));

    const closeBtn = tagUi(scene.add.text(0, 0, t('Close [N / ESC]', '닫기 [N / ESC]', '閉じる [N / ESC]'), {
      fontSize: btnSz, color: '#0b1424', backgroundColor: '#f4c84b',
      padding: { x: 14, y: 6 }, fontStyle: 'bold',
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true }).on('pointerdown', closeModal));

    // Measure dynamic section heights so enlarged mobile fonts never clip or overlap.
    const boxPadY = Math.round(8 * S);
    const gapY = Math.round(8 * S);
    const headerH = Math.max(Math.ceil(title.height), Math.ceil(progressTag.height)) + Math.round(16 * S);
    const b1H = Math.ceil(sec1.height) + boxPadY * 2;
    const b2H = Math.ceil(sec2.height) + boxPadY * 2;
    const b3H = Math.ceil(sec3.height) + boxPadY * 2;
    const footerH = Math.max(Math.ceil(toggleHudBtn.height), Math.ceil(closeBtn.height)) + Math.round(18 * S);
    const showSec3 = headerH + b1H + gapY + b2H + gapY + b3H + footerH <= maxMh;
    const contentH = headerH + b1H + gapY + b2H + (showSec3 ? gapY + b3H : 0) + footerH;
    const mh = Math.min(maxMh, Math.max(320, contentH));
    const mx = Math.round((W - mw) / 2);
    const my = Math.round((H - mh) / 2);

    const backdrop = tagUi(scene.add.rectangle(W / 2, H / 2, W * 2, H * 2, 0x020611, 0.74)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', closeModal));
    const cardBlocker = tagUi(scene.add.rectangle(W / 2, H / 2, mw, mh, 0xffffff, 0.001).setInteractive());

    const card = tagUi(scene.add.graphics());
    card.fillStyle(0x0b162c, 0.97);
    card.fillRoundedRect(mx, my, mw, mh, 18);
    card.lineStyle(2, 0xf4c84b, 0.95);
    card.strokeRoundedRect(mx, my, mw, mh, 18);

    const headerCy = my + Math.round(headerH * 0.5);
    title.setOrigin(0, 0.5).setPosition(mx + innerPad, headerCy);
    progressTag.setPosition(mx + mw - innerPad, headerCy);

    let curY = my + headerH;
    card.fillStyle(0x15274a, 0.92);
    card.fillRoundedRect(mx + boxInX, curY, mw - boxInX * 2, b1H, 12);
    sec1.setPosition(mx + innerPad, curY + boxPadY);
    curY += b1H + gapY;

    card.fillStyle(0x10203d, 0.92);
    card.fillRoundedRect(mx + boxInX, curY, mw - boxInX * 2, b2H, 12);
    sec2.setPosition(mx + innerPad, curY + boxPadY);
    curY += b2H + gapY;

    sec3.setVisible(showSec3);
    if (showSec3) {
      card.fillStyle(0x10203d, 0.92);
      card.fillRoundedRect(mx + boxInX, curY, mw - boxInX * 2, b3H, 12);
      sec3.setPosition(mx + innerPad, curY + boxPadY);
    }

    const footerCy = my + mh - Math.round(footerH * 0.5);
    toggleHudBtn.setPosition(mx + innerPad, footerCy);
    closeBtn.setPosition(mx + mw - innerPad, footerCy);

    modal = scene.add.container(0, 0, [
      backdrop, cardBlocker, card, title, progressTag, sec1, sec2, sec3, toggleHudBtn, closeBtn,
    ]).setScrollFactor(0).setDepth(950);
    modal.setData('no3d', true);
    applyScreenTransform(modal, 0, 0, scene);
  };

  hitZone.on('pointerdown', openGuideModal);

  place();
  redrawCard();

  const syncHudNow = () => {
    if (!scene.sys.isActive()) return;
    const currentZoom = scene.cameras?.main?.zoom || 1;
    if (Math.abs(currentZoom - lastZoom) > 0.001) place();
    const sAny = scene as unknown as {
      cutsceneActive?: boolean;
      cutscene?: boolean;
      dialog?: { isOpen?: () => boolean };
      cutsceneDialog?: { isOpen?: () => boolean };
    };
    const busyOverlay = scene.scene.isActive('MenuScene')
      || scene.scene.isActive('RegionMapScene')
      || scene.scene.isActive('PokedexScene')
      || scene.scene.isActive('ShopScene')
      || scene.scene.isActive('MartScene')
      || scene.scene.isActive('NurseryManageScene')
      || !!sAny.cutsceneActive
      || !!sAny.cutscene
      || !!sAny.dialog?.isOpen?.()
      || !!sAny.cutsceneDialog?.isOpen?.();
    hud.setVisible(!busyOverlay);
    if (!busyOverlay) redrawCard();
  };

  // Immediate updates whenever any stage/badge/trainer/puzzle registry key is set or mutated.
  const onRegistryChange = () => {
    lastSig = '';
    syncHudNow();
  };
  scene.registry.events.on('changedata', onRegistryChange);
  scene.registry.events.on('setdata', onRegistryChange);
  scene.registry.events.on('removedata', onRegistryChange);

  const timer = scene.time.addEvent({
    delay: 280,
    loop: true,
    callback: syncHudNow,
  });

  const onKeyDown = (ev: KeyboardEvent) => {
    if (!scene.sys.isActive()) return;
    const tag = (ev.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (outdoor && !ev.repeat && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !modal) {
      if (ev.code === 'KeyV' && hud.visible) toggleView();
    }
    if (ev.key === 'n' || ev.key === 'N') {
      openGuideModal();
    } else if (ev.key === 'Escape' && modal) {
      closeModal();
    }
  };
  window.addEventListener('keydown', onKeyDown);
  scene.scale.on('resize', place);
  window.addEventListener('pokemonkorea:mobile-layout', place);

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    timer.remove(false);
    closeModal();
    scene.registry.events.off('changedata', onRegistryChange);
    scene.registry.events.off('setdata', onRegistryChange);
    scene.registry.events.off('removedata', onRegistryChange);
    window.removeEventListener('keydown', onKeyDown);
    scene.scale.off('resize', place);
    window.removeEventListener('pokemonkorea:mobile-layout', place);
    anyScene.__pkNavMounted = false;
  });
}

/** Globally install the beginner-friendly Navigation Guide across all overworld scenes. */
export function installNavigationGuide(game: Phaser.Game): void {
  const attachToScene = (scene: Phaser.Scene) => {
    if (!shouldMountOnScene(scene) || '__deferredScene' in scene) return;
    const onCreate = () => {
      // Defer one tick so the scene's own UI & camera zoom are initialized.
      scene.time.delayedCall(20, () => {
        if (scene.sys.isActive()) mountSceneNavigationHud(scene);
      });
    };
    scene.events.on(Phaser.Scenes.Events.CREATE, onCreate);
    // A lazily loaded scene can complete create() between two STEP scans.
    if (scene.sys.isActive()) onCreate();
  };

  const hooked = new WeakSet<Phaser.Scene>();
  const scanScenes = () => {
    for (const sc of game.scene.scenes) {
      if (!hooked.has(sc)) {
        hooked.add(sc);
        attachToScene(sc);
      }
    }
  };

  game.events.on(Phaser.Core.Events.READY, scanScenes);
  game.events.on(Phaser.Core.Events.STEP, scanScenes);
  scanScenes();
}
