import Phaser from 'phaser';
import { t } from './i18n';
import { currentQuest, completedQuestMilestones } from './QuestGuide';
import { mobileSafeInsets } from './TouchControls';
import { BADGES } from '../data/Badges';
import { MAPAE } from '../data/Mapae';
import { HWANGEUM_STORY } from './HwangeumStory';

// ── Beginner-Friendly Global Navigation & Route Guide ────────────────────────
// Installs a Pokémon-Violet-style glassmorphic Navigation HUD + interactive
// Beginner & Route Guide modal across every playable overworld map in the game.
//
// Features:
//   1. Shortest-path BFS router over the Onnuri / Jeju / Baekdu / Northern
//      어사대 scene graph so players see the exact exit direction (↑/↓/←/→) and
//      next landmark from ANY current map.
//   2. Live local waypoint compass when the player is already on the target map
//      (pointing toward the exact Gym door, Lab, Rival trigger, Contest Hall,
//      Rest Pavilion, or Harbor NPC).
//   3. One-tap / [N]-key expandable Beginner & Route Guide modal covering
//      step-by-step route instructions, controls, healing/capture tips, and
//      badge / Mapae progress.

const NON_OVERWORLD_SCENES = new Set<string>([
  'TitleScene',
  'IntroScene',
  'StarterSelectScene',
  'WildBattleScene',
  'TrainerBattleScene',
  'GymLeaderBattleScene',
  'RivalBattleScene',
  'MenuScene',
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
  PlayerHouseScene: ['Your Home', '우리 집', '自宅'],
  SudoLabScene: ["Prof. Song's Lab", '송 박사 연구소', 'ソン博士の研究所'],
  RouteScene: ['Route 1', '1번도로', '1番道路'],
  PineNeedleTownScene: ['Pine Needle Town', '솔잎마을', 'マツバタウン'],
  Route2Scene: ['Route 2', '2번도로', '2番道路'],
  CapitolCityScene: ['Capitol City', '수도시티', 'スドシティ'],
  ShadowGymScene: ['Capitol Shadow Gym', '수도 섀도우 체육관', 'スド・シャドージム'],
  BaekduPassScene: ['Highland Pass', '설봉 고갯길', 'ソルボン峠'],
  BaekduCityScene: ['Seolbong City', '설봉시티', 'ソルボンシティ'],
  BaekduGymScene: ['Summit Dojo', '정상 도장', '頂上道場'],
  Route3Scene: ['Route 3 (Diamond Gorge)', '3번도로 (금강 협곡)', '3番道路（金剛峡谷）'],
  GeumgangCityScene: ['Geumgang City', '금강시티', 'クムガンシティ'],
  GeumgangGymScene: ['Lantern Stage Gym', '등불 무대 체육관', '灯籠舞台ジム'],
  Route4Scene: ['Route 4 (Coastal Road)', '4번도로 (해안도로)', '4番道路（海岸道路）'],
  HaeanCityScene: ['Haean City', '해안시티', 'ヘアンシティ'],
  HaeanGymScene: ['Wave Pool Gym', '파도 체육관', '波ジム'],
  Route5Scene: ['Route 5', '5번도로', '5番道路'],
  ForestCityScene: ['Forest City', '수림시티', 'スリムシティ'],
  ForestGymScene: ['World Tree Gym', '세계수 체육관', '世界樹ジム'],
  DolmoeMineScene: ['Dolmoe Mine', '돌뫼 광산', 'トルメ鉱山'],
  DolmoeCityScene: ['Dolmoe City', '돌뫼시티', 'トルメシティ'],
  DolmoeRuinsScene: ['Dolmen Ruins', '고인돌 유적', '支石墓遺跡'],
  DolmoeGymScene: ['Strength Quarry Gym', '괴력 채석장 체육관', '怪力採石場ジム'],
  SeoraePassScene: ['Seorae Pass', '서래 고개', 'ソレ峠'],
  SeoraeTownScene: ['Seorae Town', '서래마을', 'ソレタウン'],
  SeoraeGymScene: ['Seorae Ice Arena', '서래 빙상 경기장', 'ソレ氷上競技場'],
  FerryScene: ['Jeju Ferry', '제주행 여객선', '済州フェリー'],
  JejuPortScene: ['Black-Sand Harbor (Jeju)', '검은모래 항구 (제주)', '黒砂港（済州）'],
  JejuCityScene: ['Jeju City', '제주시티', '済州シティ'],
  JejuVentScene: ['Hallasan Volcanic Vents', '한라산 분화구', '漢拏山火口'],
  Route6Scene: ['Route 6', '6번도로', '6番道路'],
  SunriseCityScene: ['Sunrise City', '해돋이시티', 'サンライズシティ'],
  SunriseGymScene: ['Stormwatcher Cliffs Gym', '폭풍관측 절벽 체육관', '嵐見の断崖ジム'],
  ScholarsRoadScene: ["Scholars' Road", '선비로 (학자로)', '学者の道'],
  LeaguePlazaScene: ['Pokémon League Plaza', '포켓몬리그 광장', 'ポケモンリーグ広場'],
  PokemonLeagueScene: ['Onnuri Pokémon League', '온누리 포켓몬리그', 'オンヌリ・ポケモンリーグ'],
  BaekduCheckpointScene: ['Baekdu Checkpoint', '백두 검문소', '白頭検問所'],
  BaekduSummitScene: ['Baekdu Summit (Cheonji)', '백두산 천지 정상', '白頭山・天池頂上'],
  KaesongCityScene: ['Songhyeon City', '송현시티', 'ソンヒョンシティ'],
  NampoCityScene: ['Parangpo City', '파랑포시티', 'パランポシティ'],
  PyeongyangCityScene: ['Pyeongyang City', '평양시티', 'ピョンヤンシティ'],
  WonsanCityScene: ['Haesol City', '해솔시티', 'ヘソルシティ'],
  HamhungCityScene: ['Gangcheoldo City', '강철도시티', 'カンチョルドシティ'],
  ChongjinCityScene: ['Muyeonhang City', '무연항시티', 'ムヨンハンシティ'],
  SinuijuCityScene: ['Binghagwan City', '빙하관시티', 'ビンハグァンシティ'],
  SamjiyonCityScene: ['Samho City', '삼호시티', 'サムホシティ'],
  NorthernPlazaScene: ['Northern League Forecourt', '북방 리그 광장', '北方リーグ広場'],
  NorthLeagueColiseumScene: ['Northern League', '북방 리그', '北方リーグ'],
  NorthernReachesScene: ['Northern Reaches', '북방 변경', '北方辺境'],
  RangrimFoothillsScene: ['Rangrim Foothills', '랑림산 기슭', '狼林山麓'],
  RangrimCavernScene: ['Rangrim Cavern', '랑림 동굴', '狼林洞窟'],
  RangrimSnowfieldScene: ['Rangrim Snow Ridge', '랑림 설릉', '狼林雪嶺'],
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
  PlayerHouseScene: [edge('WorldMapScene', '↓', 'Step outside to Waterfall City', '밖(폭포시티)으로 나가기', '外（ウォーターフォールシティ）へ出る')],
  WorldMapScene: [
    edge('PlayerHouseScene', '★', 'Enter your home (southeast)', '남동쪽 우리 집 입장', '南東の自宅へ入る'),
    edge('SudoLabScene', '★', "Enter Prof. Song's Lab", '송 박사 연구소 입장', 'ソン博士の研究所へ入る'),
    edge('RouteScene', '→', 'Take the east road to Route 1', '동쪽 길로 나가 1번도로 진입', '東の道から1番道路へ進む'),
  ],
  RouteScene: [
    edge('WorldMapScene', '←', 'West exit to Waterfall City', '서쪽 출구 (폭포시티)', '西出口（ウォーターフォールシティ）'),
    edge('PineNeedleTownScene', '↑', 'North exit to Pine Needle Town', '북쪽 출구 (솔잎마을)', '北出口（マツバタウン）'),
  ],
  PineNeedleTownScene: [
    edge('RouteScene', '↓', 'South exit to Route 1', '남쪽 출구 (1번도로)', '南出口（1番道路）'),
    edge('Route2Scene', '↑', 'North exit to Route 2', '북쪽 출구 (2번도로)', '北出口（2番道路）'),
  ],
  Route2Scene: [
    edge('PineNeedleTownScene', '↓', 'South exit to Pine Needle Town', '남쪽 출구 (솔잎마을)', '南出口（マツバタウン）'),
    edge('CapitolCityScene', '↑', 'North exit to Capitol City', '북쪽 출구 (수도시티)', '北出口（スドシティ）'),
  ],
  SudoLabScene: [
    edge('CapitolCityScene', '↓', 'Exit the Lab to Capitol City', '연구소 밖(수도시티)으로 나가기', '研究所の外へ出る'),
    edge('WorldMapScene', '↓', 'Exit the Lab', '연구소 밖으로 나가기', '研究所の外へ出る'),
  ],
  ShadowGymScene: [edge('CapitolCityScene', '↓', 'South door to Capitol City', '남쪽 문 (수도시티)', '南の扉（スドシティ）')],
  CapitolCityScene: [
    edge('Route2Scene', '↓', 'South gate to Route 2', '남쪽 출구 (2번도로)', '南出口（2番道路）'),
    edge('ShadowGymScene', '★', 'Enter Capitol Shadow Gym', '수도 섀도우 체육관 입장', 'スド・シャドージムへ入る'),
    edge('SudoLabScene', '★', "Enter Prof. Song's Lab", '송 박사 연구소 입장', 'ソン博士の研究所へ入る'),
    edge('BaekduPassScene', '↑', 'North gate to Highland Pass', '북쪽 관문 (설봉 고갯길)', '北ゲート（ソルボン峠）'),
    edge('DolmoeMineScene', '→', 'East tunnel to Dolmoe Mine', '동쪽 출구 (돌뫼 광산)', '東出口（トルメ鉱山）'),
    edge('ScholarsRoadScene', '←', "West gate to Scholars' Road", '서쪽 성문 (선비로 / 학자로)', '西門（学者の道）'),
    edge('KaesongCityScene', '↑', 'North rail / road to Songhyeon', '북부 노선 (송현시티)', '北ルート（ソンヒョンシティ）'),
  ],
  BaekduPassScene: [
    edge('CapitolCityScene', '↓', 'South exit to Capitol City', '남쪽 출구 (수도시티)', '南出口（スドシティ）'),
    edge('BaekduCityScene', '↑', 'North climb to Seolbong City', '북쪽 길 (설봉시티)', '北の道（ソルボンシティ）'),
  ],
  BaekduGymScene: [edge('BaekduCityScene', '↓', 'Exit Dojo to Seolbong City', '도장 밖(설봉시티)으로 나가기', '道場の外へ出る')],
  BaekduCityScene: [
    edge('BaekduPassScene', '↓', 'South road to Highland Pass', '남쪽 길 (설봉 고갯길)', '南の道（ソルボン峠）'),
    edge('BaekduGymScene', '★', 'Enter Summit Dojo (east plaza)', '정상 도장 체육관 입장 (동쪽)', '頂上道場ジムへ入る'),
    edge('Route3Scene', '→', 'East trail to Diamond Gorge (Route 3)', '동쪽 길 (3번도로 · 금강 협곡)', '東の道（3番道路・金剛峡谷）'),
  ],
  Route3Scene: [
    edge('BaekduCityScene', '↓', 'South exit to Seolbong City', '남쪽 출구 (설봉시티)', '南出口（ソルボンシティ）'),
    edge('GeumgangCityScene', '↑', 'North gorge exit to Geumgang City', '북쪽 출구 (금강시티)', '北出口（クムガンシティ）'),
  ],
  GeumgangGymScene: [edge('GeumgangCityScene', '↓', 'Exit Gym to Geumgang City', '체육관 밖(금강시티)으로 나가기', 'ジムの外へ出る')],
  GeumgangCityScene: [
    edge('Route3Scene', '↓', 'South exit to Diamond Gorge', '남쪽 출구 (금강 협곡)', '南出口（金剛峡谷）'),
    edge('GeumgangGymScene', '★', 'Enter Lantern Stage Gym (northeast)', '북동쪽 등불 무대 체육관 입장', '北東の灯籠舞台ジムへ入る'),
    edge('Route4Scene', '↑', 'North boulevard to Coastal Road (Route 4)', '북쪽 관문 (4번도로 · 해안도로)', '北ゲート（4番道路・海岸道路）'),
  ],
  Route4Scene: [
    edge('GeumgangCityScene', '↓', 'South exit to Geumgang City', '남쪽 출구 (금강시티)', '南出口（クムガンシティ）'),
    edge('HaeanCityScene', '↑', 'North coast road to Haean City', '북쪽 출구 (해안시티)', '北出口（ヘアンシティ）'),
  ],
  HaeanGymScene: [edge('HaeanCityScene', '↓', 'Exit Gym to Haean City', '체육관 밖(해안시티)으로 나가기', 'ジムの外へ出る')],
  HaeanCityScene: [
    edge('Route4Scene', '↓', 'South road to Route 4', '남쪽 출구 (4번도로)', '南出口（4番道路）'),
    edge('HaeanGymScene', '★', 'Enter Wave Pool Gym', '해안 파도 체육관 입장', '波ジムへ入る'),
    edge('Route5Scene', '←', 'West forest trail to Route 5', '서쪽/북쪽 숲길 (5번도로)', '森の道（5番道路）'),
    edge('FerryScene', '⚓', 'Talk to Elder Dosik at the pier to board Jeju Ferry', '항구 부두의 도식 어르신과 대화해 제주행 배 탑승', '港のトシクさんに話しかけて済州フェリーに乗船'),
    edge('Route6Scene', '→', 'East cliff road to Route 6', '동쪽 해안절벽 길 (6번도로)', '東の断崖道（6番道路）'),
  ],
  Route5Scene: [
    edge('HaeanCityScene', '↓', 'Return to Haean City', '해안시티 방향 출구', 'ヘアンシティ方面'),
    edge('ForestCityScene', '↑', 'Continue through woods to Forest City', '숲길 끝 수림시티 진입', '森を抜けてスリムシティへ'),
  ],
  ForestGymScene: [edge('ForestCityScene', '↓', 'Exit Gym to Forest City', '체육관 밖(수림시티)으로 나가기', 'ジムの外へ出る')],
  ForestCityScene: [
    edge('Route5Scene', '↓', 'South road to Route 5', '남쪽 길 (5번도로)', '南の道（5番道路）'),
    edge('ForestGymScene', '★', 'Enter World Tree Gym (north canopy)', '북쪽 세계수 체육관 입장', '北の世界樹ジムへ入る'),
    edge('DolmoeMineScene', '→', 'Tunnel road toward Dolmoe', '돌뫼 광산/돌뫼시티 방향 이동', 'トルメ方面へ進む'),
  ],
  DolmoeMineScene: [
    edge('CapitolCityScene', '←', 'West tunnel to Capitol City', '서쪽 출구 (수도시티)', '西出口（スドシティ）'),
    edge('DolmoeCityScene', '→', 'Upper mine exit to Dolmoe City', '상층 갱도 출구 (돌뫼시티)', '上層坑道出口（トルメシティ）'),
  ],
  DolmoeRuinsScene: [edge('DolmoeCityScene', '→', 'East trail back to Dolmoe City', '동쪽 길 (돌뫼시티 복귀)', '東の道（トルメシティへ戻る）')],
  DolmoeGymScene: [edge('DolmoeCityScene', '↓', 'Exit Gym to Dolmoe City', '체육관 밖(돌뫼시티)으로 나가기', 'ジムの外へ出る')],
  DolmoeCityScene: [
    edge('DolmoeMineScene', '↓', 'Mine entrance', '돌뫼 광산 입구', 'トルメ鉱山入口'),
    edge('DolmoeRuinsScene', '←', 'West path to Dolmen Ruins', '서쪽 길 (고인돌 유적)', '西の道（支石墓遺跡）'),
    edge('DolmoeGymScene', '★', 'Enter Strength Quarry Gym', '괴력 채석장 체육관 입장', '怪力採石場ジムへ入る'),
    edge('SeoraePassScene', '↑', 'North mountain pass to Seorae Pass', '북쪽 설산 길 (서래 고개)', '北の雪山道（ソレ峠）'),
  ],
  SeoraePassScene: [
    edge('DolmoeCityScene', '↓', 'South trail to Dolmoe City', '남쪽 길 (돌뫼시티)', '南の道（トルメシティ）'),
    edge('SeoraeTownScene', '↑', 'North ridge to Seorae Town', '북쪽 출구 (서래마을)', '北出口（ソレタウン）'),
  ],
  SeoraeGymScene: [edge('SeoraeTownScene', '↓', 'Exit Arena to Seorae Town', '경기장 밖(서래마을)으로 나가기', '競技場の外へ出る')],
  SeoraeTownScene: [
    edge('SeoraePassScene', '↓', 'South road to Seorae Pass', '남쪽 길 (서래 고개)', '南の道（ソレ峠）'),
    edge('SeoraeGymScene', '★', 'Enter Seorae Ice Arena', '서래 빙상 경기장 체육관 입장', 'ソレ氷上競技場へ入る'),
  ],
  FerryScene: [edge('JejuPortScene', '⚓', 'Complete crossing to Jeju Harbor', '항해 후 제주 검은모래 항구 도착', '済州・黒砂港へ到着')],
  JejuPortScene: [
    edge('HaeanCityScene', '⚓', 'Take ferry back to Haean Harbor', '여객선으로 해안시티 귀환', 'フェリーでヘアンシティへ戻る'),
    edge('JejuCityScene', '↑', 'North lava-stone path to Jeju City', '북쪽 현무암 길 (제주시티)', '北の玄武岩道（済州シティ）'),
  ],
  JejuCityScene: [
    edge('JejuPortScene', '↓', 'South road to Black-Sand Harbor', '남쪽 길 (검은모래 항구)', '南の道（黒砂港）'),
    edge('JejuVentScene', '↑', 'North summit trail to Hallasan Vents', '북쪽 등반로 (한라산 분화구)', '北の登山道（漢拏山火口）'),
  ],
  JejuVentScene: [edge('JejuCityScene', '↓', 'Descend south to Jeju City', '남쪽 하산길 (제주시티)', '南の下山道（済州シティ）')],
  Route6Scene: [
    edge('HaeanCityScene', '←', 'West road to Haean City', '서쪽 길 (해안시티)', '西の道（ヘアンシティ）'),
    edge('SunriseCityScene', '→', 'East cliff trail to Sunrise City', '동쪽 해안길 (해돋이시티)', '東の海岸道（サンライズシティ）'),
  ],
  SunriseGymScene: [edge('SunriseCityScene', '↓', 'Exit Gym to Sunrise City', '체육관 밖(해돋이시티)으로 나가기', 'ジムの外へ出る')],
  SunriseCityScene: [
    edge('Route6Scene', '←', 'West exit to Route 6', '서쪽 출구 (6번도로)', '西出口（6番道路）'),
    edge('SunriseGymScene', '★', 'Enter Stormwatcher Cliffs Gym', '폭풍관측 절벽 체육관 입장', '嵐見の断崖ジムへ入る'),
  ],
  ScholarsRoadScene: [
    edge('CapitolCityScene', '↓', 'South gate to Capitol City', '남쪽 성문 (수도시티)', '南門（スドシティ）'),
    edge('LeaguePlazaScene', '↑', 'Climb north to the Pokémon League', '북쪽 정상 포켓몬리그 관문 통과', '北の頂上・ポケモンリーグゲートへ'),
  ],
  LeaguePlazaScene: [
    edge('ScholarsRoadScene', '↓', "South exit to Scholars' Road", '남쪽 출구 (선비로)', '南出口（学者の道）'),
    edge('PokemonLeagueScene', '★', 'Enter the Onnuri Pokémon League Hall', '온누리 포켓몬리그 본관 입장', 'オンヌリ・ポケモンリーグ本館へ入る'),
  ],
  NorthernReachesScene: [
    edge('RangrimFoothillsScene', '↑', 'Advance into Rangrim Foothills', '북쪽 랑림산 기슭으로 전진', '北の狼林山麓へ進む'),
  ],
  RangrimFoothillsScene: [
    edge('RangrimCavernScene', '↑', 'Enter Rangrim Cavern', '랑림 동굴 진입', '狼林洞窟へ入る'),
  ],
  RangrimCavernScene: [
    edge('RangrimSnowfieldScene', '↑', 'Ascend to Rangrim Snow Ridge', '상층 랑림 설릉으로 등반', '上層の狼林雪嶺へ登る'),
  ],
  RangrimSnowfieldScene: [
    edge('SacredPeakScene', '↑', 'Climb to the Sacred Peak summit', '성스러운 봉우리 정상 진입', '聖なる峰の頂上へ進む'),
  ],
};

interface ResolvedTarget {
  targetScene: string;
  localPoint?: { x: number; y: number };
  localAction: string;
}

/** Resolve the exact target scene and local waypoint for the player's current story state. */
function resolveStoryTarget(registry: Phaser.Data.DataManager, currentScene: string): ResolvedTarget {
  if (!registry.get('starterChosen')) {
    if (!registry.get('metMomAboutSong')) {
      return {
        targetScene: 'PlayerHouseScene',
        localPoint: currentScene === 'WorldMapScene' ? { x: 10 * 32 + 16, y: 35 * 32 + 16 } : undefined,
        localAction: t('Talk to Mom inside your home in Waterfall City.', '폭포시티 남동쪽 우리 집에 들어가 엄마와 대화하세요.', 'ウォーターフォールシティ南東の自宅でママと話そう。'),
      };
    }
    return {
      targetScene: 'SudoLabScene',
      localPoint: currentScene === 'WorldMapScene' ? { x: 25 * 32, y: 22 * 32 } : undefined,
      localAction: t("Enter Prof. Song's Lab and pick your starter Pokémon!", '송 박사 연구소에 들어가 첫 파트너 포켓몬을 선택하세요!', 'ソン博士の研究所に入り、最初のパートナーを選ぼう！'),
    };
  }

  if (!registry.get('rivalBattleDone')) {
    return {
      targetScene: 'RouteScene',
      localPoint: currentScene === 'WorldMapScene' ? { x: 38 * 32, y: 48 * 32 } : undefined,
      localAction: t('Walk east out of Waterfall City to meet your Rival!', '폭포시티 동쪽 길로 걸어 나가 라이벌과 첫 배틀을 치르세요!', 'ウォーターフォールシティの東の道へ進み、ライバルと初バトル！'),
    };
  }

  if (registry.get('trueEndDone')) {
    return {
      targetScene: currentScene,
      localAction: t('Main story complete! Press M → Town Map to fly anywhere and complete the Pokédex.', '메인 스토리 클리어! M키 → 타운맵(공중날기)으로 자유롭게 탐험하며 도감을 완성하세요.', 'メインストーリークリア！Mキー→タウンマップで自由に冒険しよう。'),
    };
  }

  if (registry.get('partIIStarted')) {
    if (!registry.get('northReachesDone')) {
      return {
        targetScene: 'NorthernReachesScene',
        localAction: t('Complete the border trial in the Northern Reaches.', '북방 변경에서 어사대장 살무의 국경 시련을 완수하세요.', '北方辺境で国境の試練を達成しよう。'),
      };
    }
    return {
      targetScene: 'SacredPeakScene',
      localAction: t('Climb Rangrim Mountain to the Sacred Peak and protect Hwanung.', '랑림산 기슭 → 동굴 → 설릉을 거쳐 성스러운 봉우리 정상으로 오르세요.', '狼林山を登り、聖なる峰の頂上でファヌンを守ろう。'),
    };
  }

  if (registry.get('northLeagueDone')) {
    return {
      targetScene: registry.get('sudoPartyDone') ? 'CapitolCityScene' : 'SudoLabScene',
      localAction: registry.get('sudoPartyDone')
        ? t('Meet Prof. Song at the Ancient Altar in Capitol City.', '수도시티 고대 제단에서 송 박사와 합류하세요.', 'スドシティの古代祭壇でソン博士と合流しよう。')
        : t("Return to Prof. Song's Lab in Capitol City for the celebration.", '수도시티 송 박사 연구소로 돌아가 축하연에 참석하세요.', 'スドシティのソン博士の研究所へ戻ろう。'),
    };
  }

  if (registry.get('championDefeated')) {
    const missing = MAPAE.find(m => !registry.get(`mapae_${m.key}`));
    if (missing) {
      const citySceneMap: Record<string, string> = {
        kaesong: 'KaesongCityScene',
        nampo: 'NampoCityScene',
        pyeongyang: 'PyeongyangCityScene',
        wonsan: 'WonsanCityScene',
        hamhung: 'HamhungCityScene',
        chongjin: 'ChongjinCityScene',
        sinuiju: 'SinuijuCityScene',
        samjiyon: 'SamjiyonCityScene',
      };
      return {
        targetScene: citySceneMap[missing.key] ?? 'KaesongCityScene',
        localAction: t(
          `Travel north to ${missing.city} and defeat ${missing.chief} for the Mapae.`,
          `북부 ${missing.cityKo}로 이동해 ${missing.chiefKo}에게 승리하고 마패를 획득하세요.`,
          `${missing.city}へ向かい、${missing.chief}に勝利してマペを獲得しよう。`,
        ),
      };
    }
    return {
      targetScene: 'NorthLeagueColiseumScene',
      localAction: t('Enter the Northern League Coliseum and challenge Taewang!', '마패 8개를 모두 모았습니다! 북방 리그에 입장해 태왕에게 도전하세요!', 'マペ8個達成！北方リーグに入りテワンに挑もう！'),
    };
  }

  if (registry.get('sunriseGymDefeated')) {
    return {
      targetScene: 'PokemonLeagueScene',
      localPoint: currentScene === 'CapitolCityScene' ? { x: 2 * 32, y: 31 * 32 } : undefined,
      localAction: currentScene === 'ScholarsRoadScene'
        ? t('Climb north! Rest at the mid-point Pavilion (row 32) to heal before Rival & League.', '북쪽 정상으로 등반하세요! 중간 쉼터 정자(SPACE)에서 포켓몬을 무료 회복할 수 있습니다.', '北の頂上へ登ろう！途中の東屋（SPACE）で全回復できる。')
        : t("Take Capitol City's west gate to Scholars' Road, pass the 8-Badge Scanner and reach the League!", '수도시티 서쪽 성문 → 선비로(학자로) 배지 스캐너 통과 → 온누리 포켓몬리그에 도전하세요!', 'スドシティ西門から学者の道へ進み、ポケモンリーグに挑もう！'),
    };
  }

  if (registry.get('seoraeGymDefeated') && (!registry.get('chapter9Done')
    || (!registry.get('nabiCaughtBeat') && registry.get('phase1Legendary') !== 'nabihalmang'))) {
    if (currentScene === 'JejuPortScene' || currentScene === 'JejuCityScene' || currentScene === 'JejuVentScene') {
      return {
        targetScene: 'JejuVentScene',
        localAction: t('Go north through Jeju City to Hallasan Volcanic Vents and rescue Nabihalmang!', '제주시티 북쪽 등반로를 따라 한라산 분화구로 올라가 나비할망을 구하세요!', '済州シティ北の登山道から火口へ向かい、ナビハルマンを救おう！'),
      };
    }
    return {
      targetScene: 'HaeanCityScene',
      localAction: t('Fly or walk to Haean City pier and talk to Elder Dosik to board the Jeju Ferry!', '해안시티 남쪽 항구 부두에서 도식 어르신에게 말을 걸어 제주행 여객선에 탑승하세요!', 'ヘアンシティの港でトシクさんに話しかけて済州フェリーに乗ろう！'),
    };
  }

  const badgeIndex = BADGES.findIndex(b => !registry.get(b.flag));
  if (badgeIndex >= 0) {
    const flag = BADGES[badgeIndex].flag;
    if (flag === 'gymLeaderDefeated') {
      return {
        targetScene: 'ShadowGymScene',
        localAction: t('Enter Capitol Shadow Gym in Capitol City and defeat Leader Jin!', '수도시티의 섀도우 체육관에 입장해 환영 방을 돌파하고 관장 진에게 승리하세요!', 'スドシティのシャドージムに入り、ジン館長に勝利しよう！'),
      };
    }
    if (flag === 'baekduGymDefeated') {
      return {
        targetScene: 'BaekduGymScene',
        localPoint: currentScene === 'BaekduCityScene' ? { x: 23 * 32 + 16, y: 11 * 32 + 16 } : undefined,
        localAction: t('Climb north from Capitol City through Highland Pass to Seolbong Summit Dojo!', '수도시티 북쪽 출구 → 설봉 고갯길 → 설봉시티 정상 도장(관장 벽산)에 도전하세요!', 'スドシティ北ゲート→ソルボン峠→ソルボンシティ頂上道場に挑もう！'),
      };
    }
    if (flag === 'geumgangGymDefeated') {
      if (currentScene === 'Route3Scene' && !registry.get('trainerDefeated_nosdan-ryeo-1')) {
        return {
          targetScene: 'Route3Scene',
          localPoint: { x: 12 * 32 + 16, y: 25 * 32 + 16 },
          localAction: t('Walk north up Diamond Gorge and defeat Commander Ryeo blocking the canyon!', '금강 협곡 중앙 길을 따라 북쪽으로 올라가 길을 막고 있는 노스단 사령관 려에게 승리하세요!', '金剛峡谷を北へ進み、道を塞ぐリョ司令官に勝利しよう！'),
        };
      }
      return {
        targetScene: 'GeumgangGymScene',
        localPoint: currentScene === 'GeumgangCityScene' ? { x: 23 * 32 + 16, y: 11 * 32 + 16 } : undefined,
        localAction: t('Take Seolbong City east exit → Route 3 → Geumgang Lantern Stage Gym (Leader Namsun)!', '설봉시티 동쪽 출구 → 3번도로(금강 협곡) 북쪽 → 금강시티 등불 무대 체육관(관장 남순)에 도전하세요!', 'ソルボン東出口→3番道路→クムガンシティ灯籠舞台ジムに挑もう！'),
      };
    }
    if (flag === 'haeanGymDefeated') {
      if (currentScene === 'GeumgangCityScene' && !registry.get(HWANGEUM_STORY.contest) && !registry.get('championDefeated')) {
        return {
          targetScene: 'GeumgangCityScene',
          localPoint: { x: 14 * 32 + 16, y: 8 * 32 + 16 },
          localAction: t('Enter the Contest Hall in central Geumgang Plaza before heading north to Route 4!', '금강시티 중앙 광장의 콘테스트 홀(SPACE)에 먼저 출전한 뒤 북쪽 4번도로로 이동하세요!', 'クムガン中央広場のコンテストホールに出場してから北の4番道路へ進もう！'),
        };
      }
      return {
        targetScene: 'HaeanGymScene',
        localAction: t('Go north from Geumgang City through Coastal Road (Route 4) to Haean Wave Gym!', '금강시티 북쪽 출구(라이벌전) → 4번도로(해안도로) → 해안시티 파도 체육관(관장 하랑)에 도전하세요!', 'クムガン北ゲート→4番道路→ヘアンシティ波ジムに挑もう！'),
      };
    }
    if (flag === 'forestGymDefeated') {
      return {
        targetScene: 'ForestGymScene',
        localAction: t('Take Route 5 from Haean City into Forest City and climb the World Tree Gym!', '해안시티에서 5번도로 숲길을 지나 수림시티 세계수 체육관(관장 녹색)에 도전하세요!', 'ヘアンシティから5番道路を通り、スリムシティ世界樹ジムに挑もう！'),
      };
    }
    if (flag === 'dolmoeGymDefeated') {
      if (!registry.get('dolmoeRuinsDone')) {
        return {
          targetScene: 'DolmoeRuinsScene',
          localAction: t('Pass through Dolmoe Mine (east of Capitol City) to Dolmoe City, then head west to Dolmen Ruins!', '수도시티 동쪽 돌뫼 광산을 통과해 돌뫼시티로 간 뒤, 서쪽 고인돌 유적에서 관장 산돌을 찾으세요!', 'トルメシティの西にある支石墓遺跡でサンドル館長を探そう！'),
        };
      }
      if (!registry.get('chapter7Done')) {
        return {
          targetScene: 'SudoLabScene',
          localAction: t("Urgent call! Fly (M → Town Map) to Capitol City and enter Prof. Song's Lab!", '긴급 호출! M키 → 타운맵 공중날기로 수도시티로 이동해 송 박사 연구소에 입장하세요!', '緊急連絡！タウンマップでスドシティへ飛び、ソン博士の研究所に入ろう！'),
        };
      }
      return {
        targetScene: 'DolmoeGymScene',
        localAction: t('Enter Strength Quarry Gym in Dolmoe City, solve the 3 rune boulders and defeat Sandol!', '돌뫼시티 괴력 채석장 체육관에 입장해 문양 바위 퍼즐을 풀고 관장 산돌에게 승리하세요!', 'トルメシティの怪力採石場ジムに入り、サンドル館長に挑もう！'),
      };
    }
    if (flag === 'seoraeGymDefeated') {
      return {
        targetScene: 'SeoraeGymScene',
        localAction: t('Climb north from Dolmoe City through Seorae Pass to Seorae Ice Arena (Leader Yeona)!', '돌뫼시티 북쪽 길 → 서래 고개 → 서래마을 빙상 경기장 체육관(관장 연아)에 도전하세요!', 'トルメ北の道→ソレ峠→ソレ氷上競技場ジムに挑もう！'),
      };
    }
    if (flag === 'sunriseGymDefeated') {
      return {
        targetScene: 'SunriseGymScene',
        localAction: t('Head east from Haean City along Route 6 to Sunrise City Stormwatcher Cliffs Gym!', '해안시티 동쪽 6번도로를 따라 해돋이시티 폭풍관측 절벽 체육관(관장 번개)에 도전하세요!', 'ヘアンシティ東の6番道路を進み、サンライズシティのジムに挑もう！'),
      };
    }
  }

  return {
    targetScene: currentScene,
    localAction: t('Press M to open Menu / Town Map and continue your adventure!', 'M키를 눌러 메뉴 및 타운맵을 열고 다음 도시로 모험을 이어가세요!', 'Mキーでメニュー／タウンマップを開き、冒険を続けよう！'),
  };
}

/** BFS shortest route from `fromScene` to `targetScene`. */
function findShortestRoute(fromScene: string, targetScene: string): { nextEdge?: NavEdge; chain: string[] } {
  if (fromScene === targetScene) return { chain: [fromScene] };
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
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI; // 0=E, 90=S, -90=N, 180=W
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
    player?: { x?: number; y?: number };
    playerG?: { x?: number; y?: number };
  };
  if (typeof s.px === 'number' && typeof s.py === 'number') return { x: s.px, y: s.py };
  if (s.player && typeof s.player.x === 'number' && typeof s.player.y === 'number') return { x: s.player.x, y: s.player.y };
  if (s.playerG && typeof s.playerG.x === 'number' && typeof s.playerG.y === 'number') return { x: s.playerG.x, y: s.playerG.y };
  return null;
}

function shouldMountOnScene(scene: Phaser.Scene): boolean {
  const key = scene.scene.key;
  if (!key || NON_OVERWORLD_SCENES.has(key)) return false;
  if (/Battle|Intro|Title|Credits|Contest|Reward|Menu|Shop|Mart/i.test(key)) return false;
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

  const fullCardW = 336;
  const miniCardW = 212;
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

  const headerText = tagUi(scene.add.text(38, 9, '', {
    fontSize: '12px', color: '#ffe57f', fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
    wordWrap: { width: fullCardW - 134 },
  }));
  const stepText = tagUi(scene.add.text(14, 31, '', {
    fontSize: '11.5px', color: '#eef6ff',
    stroke: '#040a16', strokeThickness: 2,
    wordWrap: { width: fullCardW - 26 }, lineSpacing: 2,
  }));
  const compassText = tagUi(scene.add.text(14, 62, '', {
    fontSize: '11px', color: '#7ee6ff', fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
    wordWrap: { width: fullCardW - 26 },
  }));

  const helpPillBg = tagUi(scene.add.graphics());
  const helpPillTxt = tagUi(scene.add.text(fullCardW - 36, 16, t('? [N]', '? 가이드', '? [N]'), {
    fontSize: '10.5px', color: '#0d1626', fontStyle: 'bold',
  }).setOrigin(1, 0.5));

  const collapseBtnBg = tagUi(scene.add.graphics());
  const collapseBtnTxt = tagUi(scene.add.text(fullCardW - 16, 16, collapsed ? '+' : '−', {
    fontSize: '13px', color: '#ffe57f', fontStyle: 'bold',
  }).setOrigin(0.5));

  const panel = tagUi(scene.add.graphics());
  const emblem = tagUi(scene.add.graphics());
  const emblemIcon = tagUi(scene.add.text(20, 17, '🧭', { fontSize: '12.5px' }).setOrigin(0.5));

  const hitZone = tagUi(scene.add.rectangle(fullCardW / 2, 42, fullCardW, 84, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true }));
  const collapseHit = tagUi(scene.add.rectangle(fullCardW - 16, 16, 24, 24, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true }));

  const hud = scene.add.container(12, 12, [
    panel, emblem, emblemIcon, headerText, helpPillBg, helpPillTxt,
    collapseBtnBg, collapseBtnTxt, stepText, compassText, hitZone, collapseHit,
  ]).setScrollFactor(0).setDepth(420);
  hud.setData('no3d', true);

  let modal: Phaser.GameObjects.Container | null = null;
  let lastSig = '';

  const redrawCard = () => {
    const quest = currentQuest(scene.registry);
    const resolved = resolveStoryTarget(scene.registry, scene.scene.key);
    const route = findShortestRoute(scene.scene.key, resolved.targetScene);
    const pos = readScenePlayerPos(scene);

    const activeW = collapsed ? miniCardW : fullCardW;
    const rawTitle = quest.progress ? `${quest.title} (${quest.progress})` : quest.title;
    const titleLine = collapsed && rawTitle.length > 12 ? `${rawTitle.slice(0, 11)}…` : rawTitle;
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

    const sig = `${collapsed}|${titleLine}|${navLine}|${compassLine}`;
    if (sig === lastSig) return;
    lastSig = sig;

    helpPillTxt.setText(collapsed ? '?' : t('? [N]', '? 가이드', '? [N]'));
    const pillW = Math.ceil(helpPillTxt.width) + 12;
    const rightControlsW = pillW + 34;

    headerText.setWordWrapWidth(Math.max(72, activeW - 38 - rightControlsW));
    headerText.setText(titleLine);
    stepText.setVisible(!collapsed).setText(navLine);
    compassText.setVisible(!collapsed).setText(compassLine);
    collapseBtnTxt.setText(collapsed ? '+' : '−');

    const headerBottom = Math.max(26, 9 + Math.ceil(headerText.height));
    let totalH = headerBottom + 8;
    if (!collapsed) {
      stepText.setY(headerBottom + 3);
      const stepBottom = stepText.y + Math.ceil(stepText.height);
      compassText.setY(stepBottom + 4);
      totalH = compassText.y + Math.ceil(compassText.height) + 9;
    }

    panel.clear();
    panel.fillStyle(0x020612, 0.42);
    panel.fillRoundedRect(2, 4, activeW, totalH, 13);
    panel.fillStyle(0x091428, 0.86);
    panel.fillRoundedRect(0, 0, activeW, totalH, 13);
    panel.fillStyle(0xffffff, 0.05);
    panel.fillRoundedRect(2, 2, activeW - 4, Math.min(24, Math.round(totalH * 0.42)), 11);
    panel.lineStyle(1.5, 0xf4c84b, 0.88);
    panel.strokeRoundedRect(0, 0, activeW, totalH, 13);

    emblem.clear();
    emblem.fillStyle(0xf7c948, 0.95);
    emblem.fillCircle(20, 17, 10);

    const collapseX = activeW - 16;
    collapseBtnBg.clear();
    collapseBtnBg.fillStyle(0x182d52, 0.95);
    collapseBtnBg.fillRoundedRect(collapseX - 10, 7, 20, 18, 6);
    collapseBtnBg.lineStyle(1, 0xf4c84b, 0.7);
    collapseBtnBg.strokeRoundedRect(collapseX - 10, 7, 20, 18, 6);
    collapseBtnTxt.setPosition(collapseX, 16);
    collapseHit.setPosition(collapseX, 16);

    const pillRight = collapseX - 14;
    helpPillBg.clear();
    helpPillBg.fillStyle(0xf7c948, 0.95);
    helpPillBg.fillRoundedRect(pillRight - pillW, 7, pillW, 18, 9);
    helpPillTxt.setPosition(pillRight - 6, 16);

    hitZone.setPosition((activeW - 28) / 2, totalH / 2).setSize(activeW - 28, totalH);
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
    const mw = Math.min(720, W - 36);
    const mh = Math.min(500, H - 36);
    const mx = Math.round((W - mw) / 2);
    const my = Math.round((H - mh) / 2);

    const quest = currentQuest(scene.registry);
    const resolved = resolveStoryTarget(scene.registry, scene.scene.key);
    const route = findShortestRoute(scene.scene.key, resolved.targetScene);
    const earnedBadges = BADGES.filter(b => !!scene.registry.get(b.flag)).length;
    const earnedMapae = MAPAE.filter(m => !!scene.registry.get(`mapae_${m.key}`)).length;
    const milestones = completedQuestMilestones(scene.registry);

    const fullChain = route.chain.map(sceneLabel).join('  →  ');

    const backdrop = tagUi(scene.add.rectangle(W / 2, H / 2, W, H, 0x020611, 0.72)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', closeModal));

    const card = tagUi(scene.add.graphics());
    card.fillStyle(0x0b162c, 0.97);
    card.fillRoundedRect(mx, my, mw, mh, 18);
    card.lineStyle(2, 0xf4c84b, 0.95);
    card.strokeRoundedRect(mx, my, mw, mh, 18);
    card.fillStyle(0x15274a, 0.9);
    card.fillRoundedRect(mx + 14, my + 52, mw - 28, 128, 12);
    card.fillStyle(0x10203d, 0.9);
    card.fillRoundedRect(mx + 14, my + 190, mw - 28, 136, 12);
    card.fillStyle(0x10203d, 0.9);
    card.fillRoundedRect(mx + 14, my + 336, mw - 28, mh - 392, 12);

    // Prevent clicks inside card body from closing immediately unless on Close button
    const cardBlocker = tagUi(scene.add.rectangle(W / 2, H / 2, mw, mh, 0xffffff, 0.001).setInteractive());

    const title = tagUi(scene.add.text(mx + 22, my + 16, t(
      '🧭 Adventure & Beginner Navigation Guide',
      '🧭 모험 길찾기 & 초보 트레이너 가이드',
      '🧭 冒険ナビ＆初心者トレーナーガイド',
    ), {
      fontSize: '18px', color: '#ffe57f', fontStyle: 'bold',
    }));

    const progressTag = tagUi(scene.add.text(mx + mw - 22, my + 19, t(
      `Badges ${earnedBadges}/8` + (earnedMapae > 0 || scene.registry.get('championDefeated') ? ` · Mapae ${earnedMapae}/8` : ''),
      `체육관 배지 ${earnedBadges}/8` + (earnedMapae > 0 || scene.registry.get('championDefeated') ? ` · 마패 ${earnedMapae}/8` : ''),
      `バッジ ${earnedBadges}/8` + (earnedMapae > 0 || scene.registry.get('championDefeated') ? ` · マペ ${earnedMapae}/8` : ''),
    ), {
      fontSize: '13px', color: '#7ee6ff', fontStyle: 'bold',
    }).setOrigin(1, 0));

    const sec1 = tagUi(scene.add.text(mx + 26, my + 62, [
      `★ ${t('Current Objective', '현재 목표', '現在の目標')}: ${quest.title}  (${quest.destination})`,
      `• ${resolved.localAction}`,
      `• ${t('Recommended Route', '추천 이동 경로', 'おすすめルート')}: ${fullChain}`,
    ].join('\n'), {
      fontSize: '13px', color: '#f4f9ff', wordWrap: { width: mw - 52 }, lineSpacing: 5,
    }));

    const sec2 = tagUi(scene.add.text(mx + 26, my + 200, [
      t('🎮 Controls & Convenience', '🎮 기본 조작 & 편의 기능', '🎮 基本操作＆便利機能'),
      t(
        '• Move: WASD / Arrow Keys (or touch joystick)   • Run: Hold SHIFT   • Talk / Enter / Surf: SPACE (or A)',
        '• 이동: WASD / 방향키 (모바일 조이스틱)   • 달리기: SHIFT 누른 채 이동   • 대화 / 건물 입장 / 파도타기: SPACE (또는 A)',
        '• 移動: WASD / 矢印キー   • ダッシュ: SHIFT   • 会話 / 入場 / なみのり: SPACE（またはA）',
      ),
      t(
        '• Menu / Bag / Party / Town Map (Fly): M or B   • Bike toggle: C   • Toggle this Guide: N (tap HUD)',
        '• 메뉴 / 가방 / 포켓몬 / 타운맵(공중날기): M 또는 B키   • 자전거 탑승: C키   • 가이드 열기/닫기: N키 (좌상단 카드 탭)',
        '• メニュー / バッグ / タウンマップ（そらをとぶ）: M または B   • 自転車: C   • ガイド開閉: N',
      ),
      t(
        '• Quick Save: Menu → Save (auto-save runs automatically upon entering every map!)',
        '• 저장: M 메뉴 → 리포트 저장 (모든 맵 이동 시 자동 저장도 함께 작동합니다!)',
        '• レポート: Mメニューから保存（マップ移動時にオートセーブも作動します）',
      ),
    ].join('\n'), {
      fontSize: '12.5px', color: '#dcebff', wordWrap: { width: mw - 52 }, lineSpacing: 5,
    }));

    const milestoneSummary = milestones.length
      ? milestones.slice(-2).join(' · ')
      : t('Just getting started — enjoy your journey across Onnuri!', '이제 막 모험 시작 — 온누리 지방 여정을 즐겨보세요!', '冒険の始まり — オンヌリ地方を旅しよう！');

    const sec3 = tagUi(scene.add.text(mx + 26, my + 344, [
      t('💡 First-Time Trainer Tips', '💡 처음 플레이하는 분을 위한 핵심 팁', '💡 初心者トレーナーへのコツ'),
      t(
        '• Free Healing: Visit any red-roofed Pokémon Center (or Rest Pavilion) and press SPACE at the counter.',
        '• 포켓몬 무료 회복: 빨간 지붕 포켓몬센터(또는 선비로 쉼터 정자) 카운터에서 SPACE를 누르면 즉시 전체 회복됩니다.',
        '• 無料回復: 赤い屋根のポケモンセンター（または東屋）でSPACEを押すと全回復できます。',
      ),
      t(
        '• Catching Pokémon: Lower wild HP into yellow/red, then open BAG → Poké Balls! Fast travel anywhere visited via Town Map.',
        '• 포켓몬 포획 & 빠른 이동: 야생 포켓몬 체력을 낮춘 뒤 [가방 → 몬스터볼]을 던지세요! 한 번 방문한 도시는 타운맵으로 즉시 이동 가능합니다.',
        '• 捕獲＆高速移動: 野生ポケモンのHPを減らしてバッグからボールを投げよう！訪れた街へはタウンマップで飛べます。',
      ),
      `• ${t('Recent Milestones', '최근 달성 기록', '最近の達成記録')}: ${milestoneSummary}`,
    ].join('\n'), {
      fontSize: '12px', color: '#cfe8ff', wordWrap: { width: mw - 52 }, lineSpacing: 4,
    }));

    const toggleHudBtn = tagUi(scene.add.text(mx + 24, my + mh - 24, collapsed
      ? t('Show Full HUD Widget', '좌상단 길찾기 카드 펼치기', 'ナビカードを広げる')
      : t('Minimize HUD Widget', '좌상단 길찾기 카드 접기', 'ナビカードを折りたたむ'), {
      fontSize: '12.5px', color: '#ffe57f', backgroundColor: '#1b3158', padding: { x: 10, y: 6 }, fontStyle: 'bold',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      persistCollapsed(!collapsed);
      lastSig = '';
      redrawCard();
      closeModal();
    }));

    const closeBtn = tagUi(scene.add.text(mx + mw - 24, my + mh - 24, t('Close [N / ESC]', '닫기 [N / ESC]', '閉じる [N / ESC]'), {
      fontSize: '13px', color: '#0b1424', backgroundColor: '#f4c84b', padding: { x: 14, y: 6 }, fontStyle: 'bold',
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true }).on('pointerdown', closeModal));

    modal = scene.add.container(0, 0, [
      backdrop, cardBlocker, card, title, progressTag, sec1, sec2, sec3, toggleHudBtn, closeBtn,
    ]).setScrollFactor(0).setDepth(950);
    modal.setData('no3d', true);
  };

  hitZone.on('pointerdown', openGuideModal);

  const place = () => {
    const safe = mobileSafeInsets(scene.scale.width, scene.scale.height);
    const topOffset = scene.scale.width < 920 ? 44 : 12;
    hud.setPosition(safe.left + 12, safe.top + topOffset);
  };
  place();
  redrawCard();

  const timer = scene.time.addEvent({
    delay: 350,
    loop: true,
    callback: () => {
      if (!scene.sys.isActive()) return;
      const sAny = scene as unknown as {
        cutsceneActive?: boolean;
        cutscene?: boolean;
        dialog?: { isOpen?: () => boolean };
      };
      const busyOverlay = scene.scene.isActive('MenuScene')
        || scene.scene.isActive('ShopScene')
        || scene.scene.isActive('MartScene')
        || scene.scene.isActive('NurseryManageScene')
        || !!sAny.cutsceneActive
        || !!sAny.cutscene
        || !!sAny.dialog?.isOpen?.();
      hud.setVisible(!busyOverlay);
      if (!busyOverlay) redrawCard();
    },
  });

  const onKeyDown = (ev: KeyboardEvent) => {
    if (!scene.sys.isActive()) return;
    const tag = (ev.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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
    window.removeEventListener('keydown', onKeyDown);
    scene.scale.off('resize', place);
    window.removeEventListener('pokemonkorea:mobile-layout', place);
    anyScene.__pkNavMounted = false;
  });
}

/** Globally install the beginner-friendly Navigation Guide across all overworld scenes. */
export function installNavigationGuide(game: Phaser.Game): void {
  const attachToScene = (scene: Phaser.Scene) => {
    if (!shouldMountOnScene(scene)) return;
    scene.events.on(Phaser.Scenes.Events.CREATE, () => {
      // Defer one tick so the scene's own UI & camera zoom are initialized.
      scene.time.delayedCall(20, () => {
        if (scene.sys.isActive()) mountSceneNavigationHud(scene);
      });
    });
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
