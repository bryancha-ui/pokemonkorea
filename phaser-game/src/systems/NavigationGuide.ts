import Phaser from 'phaser';
import { isTouchDevice } from './TouchControls';
import { t } from './i18n';
import { currentQuest, completedQuestMilestones, selectActiveNorthernProvince } from './QuestGuide';
import { FieldHud } from './FieldHud';
import { Sheet, addStyle, backButton, esc } from './GameUi';
import { sfxConfirm, sfxMove } from './UiSfx';
import { BADGES } from '../data/Badges';
import { isNorthStoryUnlocked, mapaeCount } from '../data/Mapae';
import { HWANGEUM_STORY } from './HwangeumStory';

// ── Finding the way ──────────────────────────────────────────────────────────
// A compass and two lines of text in the corner of every map: what to do next,
// which way it lies, and how far. The compass opens a page with the whole route
// and the controls. Follows the registry, so it turns the moment the story does.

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

const GUIDE_STYLE = String.raw`
.ng{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:56u;min-height:0}
.ng section{display:flex;flex-direction:column;gap:14u;min-height:0}.ng p{max-width:32em}
.ng-way{list-style:none;margin:8u 0 0;padding:0}
.ng-way li{position:relative;padding:0 0 18u 34u}
.ng-way li::before{content:"";position:absolute;left:6u;top:6u;width:12u;height:12u;border-radius:50%;background:var(--ink);box-shadow:0 0 0 2u var(--soft)}
.ng-way li:not(:last-child)::after{content:"";position:absolute;left:11u;top:24u;bottom:0;border-left:2u solid rgba(195,202,214,.4)}
.ng-way .now::before{background:var(--jade);box-shadow:0 0 0 4u rgba(108,201,182,.35)}.ng-way .end::before{background:var(--red);box-shadow:0 0 0 2u var(--cream)}
.ng-way small{display:block}
.ng-keys{display:grid;grid-template-columns:1fr 1fr;gap:9u 22u}.ng-keys div{display:flex;align-items:center;gap:12u}
.ng-keys kbd{flex:none;min-width:58u;text-align:center;font:700 14u/1 system-ui,sans-serif;color:var(--ink);background:var(--cream);border-radius:6u;padding:7u 8u}
.ng-done{margin:0;padding-left:18u;color:var(--soft)}
.gu.low .ng{gap:30u}.gu.low .ng-keys{gap:5u 14u}.gu.low .ng-way li{padding-bottom:9u}
`;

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

  const COLLAPSE_KEY = 'pk_nav_hud_collapsed';
  let collapsed = false;
  try { collapsed = localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { /* ignore */ }
  const persistCollapsed = (val: boolean) => {
    collapsed = val;
    try { localStorage.setItem(COLLAPSE_KEY, val ? '1' : '0'); } catch { /* ignore */ }
  };

  const field = scene as Phaser.Scene & {terrainTiles3D?: unknown; interior3D?: boolean};
  const outdoor = !!field.terrainTiles3D && !field.interior3D && scene.scene.key !== 'DolmoeRuinsScene';
  const toggleView = () => { sfxMove(scene); scene.registry.set('overheadView', !scene.registry.get('overheadView')); };

  const hud = FieldHud.of(scene), corner = hud.part('way');
  const way = document.createElement('button');
  way.type = 'button';
  way.className = 'fh-way';
  way.setAttribute('aria-label', t('Adventure guide', '모험 길잡이', '冒険ガイド'));
  way.innerHTML = '<span class="fh-dial"><i></i></span><span class="fh-words"><b></b><span></span><small></small></span>';
  const dial = way.querySelector<HTMLElement>('.fh-dial')!, needle = dial.querySelector<HTMLElement>('i')!, words = way.querySelector<HTMLElement>('.fh-words')!;
  const row = document.createElement('div');
  row.className = 'fh-row';
  const small = (label: string, key: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fh-key';
    b.innerHTML = `${esc(label)}<kbd>${key}</kbd>`;
    b.addEventListener('pointerdown', e => { e.preventDefault(); act(); });
    row.appendChild(b);
    return b;
  };
  way.addEventListener('pointerdown', e => { e.preventDefault(); openGuide(); });
  small(t('Guide', '길잡이', 'ガイド'), 'N', () => openGuide());
  if (outdoor) small(t('View', '시점', '視点'), 'V', toggleView);
  small(t('Chronicle', '비록', '秘録'), 'J', () => { window.dispatchEvent(new Event('pokemonkorea:onnuri-chronicle')); });
  small(t('Bond', '교감', '絆'), 'Y', () => { window.dispatchEvent(new Event('pokemonkorea:onnuri-bond')); });
  if (isTouchDevice()) {
    const foldBtn = document.createElement('button');
    foldBtn.type = 'button';
    foldBtn.className = 'fh-key';
    foldBtn.setAttribute('aria-label', t('Toggle directions', '안내 접기/펼치기', 'ナビ切替'));
    const syncFoldLabel = () => { foldBtn.textContent = collapsed ? '▾' : '▴'; };
    syncFoldLabel();
    foldBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      sfxMove(scene);
      persistCollapsed(!collapsed);
      syncFoldLabel();
      lastSig = '';
      redrawCard();
    });
    row.appendChild(foldBtn);
  }
  corner.prepend(way, row);

  let guide: Sheet | null = null;
  let lastSig = '', turn = 0;
  const ANGLES: Record<string, number> = { '↑': 0, '↗': 45, '→': 90, '↘': 135, '↓': 180, '↙': 225, '←': 270, '↖': 315 };

  /** Everything the player needs to know about where to go, in plain parts. */
  const survey = () => {
    const quest = currentQuest(scene.registry, scene.scene.key);
    const resolved = resolveStoryTarget(scene.registry, scene.scene.key);
    const route = findShortestRoute(scene.scene.key, resolved.targetScene, scene.registry);
    const pos = readScenePlayerPos(scene), hereNow = scene.scene.key === resolved.targetScene;
    let line = resolved.localAction, sub = quest.destination, angle: number | null = null, arrived = false;
    if (hereNow && resolved.localPoint && pos) {
      const dx = resolved.localPoint.x - pos.x, dy = resolved.localPoint.y - pos.y, far = Math.round(Math.hypot(dx, dy) / 32);
      arrived = far <= 2;
      angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      sub = compassDirectionText(dx, dy).replace(/^[^\p{L}\p{N}]+/u, '');
    } else if (!hereNow && route.nextEdge) {
      line = t(route.nextEdge.dirEn, route.nextEdge.dirKo, route.nextEdge.dirJa);
      angle = ANGLES[route.nextEdge.arrow] ?? null;
    }
    if (!hereNow && route.chain.length > 1) {
      sub = route.chain.slice(1, 4).map(sceneLabel).join(' → ') + (route.chain.length > 4 ? ` → ${sceneLabel(resolved.targetScene)}` : '');
    }
    return { quest, resolved, route, line, sub, angle, arrived };
  };

  const redrawCard = () => {
    const w = survey();
    if (w.angle !== null) {
      // Turn the short way round
      turn += ((w.angle - turn) % 360 + 540) % 360 - 180;
      needle.style.transform = `rotate(${turn.toFixed(1)}deg)`;
    }
    dial.classList.toggle('here', w.arrived);
    const sig = `${collapsed}|${w.quest.title}|${w.quest.progress ?? ''}|${w.line}|${w.sub}`;
    if (sig === lastSig) return;
    lastSig = sig;
    way.classList.toggle('mini', collapsed);
    words.children[0].textContent = w.quest.progress ? `${w.quest.title}  ${w.quest.progress.split(' · ')[0]}` : w.quest.title;
    words.children[1].textContent = w.line;
    words.children[2].textContent = w.sub;
  };

  const closeGuide = () => { guide?.drop(); guide = null; };
  function openGuide(): void {
    if (guide) { closeGuide(); return; }
    if (!hud.root.isConnected || corner.classList.contains('off')) return;
    sfxConfirm(scene);
    addStyle('ng-style', GUIDE_STYLE);
    const w = survey(), badges = BADGES.filter(b => !!scene.registry.get(b.flag)).length, mapae = mapaeCount(scene.registry);
    const done = completedQuestMilestones(scene.registry).slice(-3).reverse();
    const stops = w.route.chain.slice(0, 7);
    const thumb: Record<string, string> = { WASD: t('Stick', '스틱', 'スティック'), Shift: 'B', Space: 'A', M: '≡', C: t('Bike', '자전거', 'じてんしゃ'), F: t('Aim', '조준', 'ねらう') };
    const key = (k: string, label: string) => `<div><kbd>${esc(isTouchDevice() ? thumb[k] ?? k : k)}</kbd><span>${esc(label)}</span></div>`;
    const draw = () => guide?.show(`<header class="gu-head">${backButton(t('Close', '닫기', '閉じる'))}<h1 class="grow">${esc(t('Adventure guide', '모험 길잡이', '冒険ガイド'))}</h1>
        <div class="gu-stat"><small>${esc(t('Gym Badges', '체육관 배지', 'ジムバッジ'))}</small><b class="num">${badges} / 8</b></div>${mapae > 0 || isNorthStoryUnlocked(scene.registry, scene.scene.key) ? `<div class="gu-stat"><small>${esc(t('Mapae', '마패', 'マペ'))}</small><b class="num">${mapae} / 8</b></div>` : ''}</header>
      <main class="ng"><section class="gu-scroll"><h2>${esc(w.quest.title)}</h2><p>${esc(w.resolved.localAction)}</p>
          <ol class="ng-way">${stops.map((x, i) => `<li class="${i === 0 ? 'now' : i === stops.length - 1 ? 'end' : ''}"><b>${esc(sceneLabel(x))}</b>${i === 0 ? `<small>${esc(w.route.chain.length > 1 ? w.line : t('You are here', '지금 여기예요', 'いま ここ'))}</small>` : ''}</li>`).join('')}</ol></section>
        <section class="gu-scroll"><b>${esc(t('Controls', '조작', 'そうさ'))}</b><div class="ng-keys">
          ${key('WASD', t('Move', '이동', '移動'))}${key('Shift', t('Run', '달리기', 'ダッシュ'))}${key('Space', t('Talk, enter, surf', '대화 · 입장 · 파도타기', '会話・入る・なみのり'))}${key('M', t('Menu and bag', '메뉴와 가방', 'メニューとバッグ'))}${key('C', t('Bicycle', '자전거', '自転車'))}${key('F', t('Hold to aim, let go to throw', '누르고 조준, 떼면 던지기', 'おして ねらい、はなして なげる'))}</div>
          <p class="dim">${esc(t('Pokémon Centers heal your team for free. With Fly you can return to any city from the Town Map.', '포켓몬센터에서는 언제든 무료로 회복할 수 있어요. 공중날기를 얻으면 마을 지도에서 가 본 도시로 바로 갈 수 있습니다.', 'ポケモンセンターでは いつでも 無料で回復。そらをとぶが あれば タウンマップから 移動できる。'))}</p>
          ${done.length ? `<b>${esc(t('So far', '지나온 길', 'これまで'))}</b><ul class="ng-done">${done.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section></main>
      <footer class="gu-foot"><button class="f gu-btn" data-first data-id="fold" data-do="fold">${esc(collapsed ? t('Show directions on screen', '화면에 길 안내 표시하기', '画面に ナビを 出す') : t('Show only the compass', '화면에는 나침반만 남기기', '画面は コンパスだけに する'))}</button><span class="grow"></span></footer>`);
    guide = new Sheet(scene, {
      act: () => { persistCollapsed(!collapsed); lastSig = ''; redrawCard(); draw(); },
      back: closeGuide,
      other: code => { if (code === 78) closeGuide(); return true; },
    }, t('Adventure guide', '모험 길잡이', '冒険ガイド'));
    draw();
  }

  const syncHudNow = () => {
    if (!scene.sys.isActive()) return;
    const sAny = scene as unknown as {
      cutsceneActive?: boolean;
      cutscene?: boolean;
      photo?: unknown;
      bigMap?: unknown;
      __hisuiCraftModal?: { active?: boolean };
      __onnuriChronicleOpen?: boolean;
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
      || !!sAny.photo
      || !!sAny.bigMap
      || !!sAny.__hisuiCraftModal?.active
      || !!sAny.__onnuriChronicleOpen
      || !!sAny.dialog?.isOpen?.()
      || !!sAny.cutsceneDialog?.isOpen?.();
    hud.show('way', !busyOverlay);
    if (!busyOverlay) redrawCard();
  };
  syncHudNow();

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
    if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || guide || corner.classList.contains('off')) return;
    if (outdoor && ev.code === 'KeyV') toggleView();
    else if (ev.code === 'KeyN') openGuide();
  };
  window.addEventListener('keydown', onKeyDown);

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    timer.remove(false);
    closeGuide();
    scene.registry.events.off('changedata', onRegistryChange);
    scene.registry.events.off('setdata', onRegistryChange);
    scene.registry.events.off('removedata', onRegistryChange);
    window.removeEventListener('keydown', onKeyDown);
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
  let stepCount = 0;
  const scanScenes = () => {
    for (const sc of game.scene.scenes) {
      if (!hooked.has(sc)) {
        hooked.add(sc);
        attachToScene(sc);
      }
    }
  };

  game.events.on(Phaser.Core.Events.READY, scanScenes);
  game.events.on(Phaser.Core.Events.STEP, () => {
    if ((++stepCount % 12) === 0) scanScenes();
  });
  scanScenes();
}
