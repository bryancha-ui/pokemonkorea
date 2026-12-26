import Phaser from 'phaser';
import { showArrival } from './Showtime';
import { setBattlePartnerBond } from '../battle/HisuiStyleState';
import { REGION_NODES, nodeForScene } from '../data/RegionMap';
import { dexKeyFor } from '../data/Pokedex';
import { performanceProfile } from '../engine3d/PerformanceProfile';
import { WILD_FIELD_ROSTERS } from './HisuiFieldAction';
import { HisuiSurveySystem, showHisuiToast } from './HisuiSurveySystem';
import { Inventory, formatMoney } from './Items';
import { PartySystem } from './PartySystem';
import { MOBILE_ACTION_EVENT, isTouchDevice } from './TouchControls';
import { pokeName, pokeNameEn, t } from './i18n';
import { sfxConfirm, sfxItemGet, sfxMove } from './UiSfx';
import { SaveManager } from '../utils/SaveManager';

const TILE = 32;

// ═════════════════════════════════════════════════════════════════════════════
// 1. CINEMATIC REGION ARRIVAL CALLIGRAPHIC BANNERS & SEASONAL BIOME PARTICLES
// ═════════════════════════════════════════════════════════════════════════════

interface RegionAtmosphereDef {
  hanja: string;
  epithetEn: string;
  epithetKo: string;
  epithetJa: string;
  particle: 'petals' | 'pine' | 'snow' | 'embers' | 'seafoam' | 'fireflies' | 'dancheong';
  accent: number;
}

const REGION_ATMOSPHERE: Readonly<Record<string, RegionAtmosphereDef>> = {
  waterfall:   { hanja: '瀑布邑 · 청류폭포의 고향', epithetEn: 'Where Clear Cascades Meet the Dawn', epithetKo: '청류(淸流)가 쏟아지는 시작의 고향', epithetJa: '清流が降り注ぐ始まりの故郷', particle: 'petals', accent: 0x62c8b2 },
  route1:      { hanja: '第一路 · 봄바람 들길', epithetEn: 'Sunlit Meadow Trail to the Capital', epithetKo: '봄바람과 풀내음이 스치는 첫 여정길', epithetJa: '春風と草の香りが吹き抜ける旅立ちの道', particle: 'petals', accent: 0x84d278 },
  capitol:     { hanja: '首都城 · 왕도의 등불', epithetEn: 'Heart of Onnuri & Shadow Sanctum', epithetKo: '전통과 현대의 불빛이 교차하는 온누리의 심장', epithetJa: '伝統と現代の光が交差するオンヌリの心臓', particle: 'dancheong', accent: 0xd8a84c },
  route2:      { hanja: '第二路 · 솔바람 언덕', epithetEn: 'Breezy Wildflower Ridge', epithetKo: '무궁화와 들꽃이 피어나는 언덕길', epithetJa: 'ムクゲと野花が咲き誇る丘の道', particle: 'petals', accent: 0xe698b4 },
  pineneedle:  { hanja: '松葉村 · 천년 솔숲', epithetEn: 'Quiet Haven Beneath Ancient Pines', epithetKo: '천년 소나무 향기가 머무는 안식처', epithetJa: '千年の松の香りが漂う安らぎの里', particle: 'pine', accent: 0x64b87a },
  baekdupass:  { hanja: '雪峰嶺 · 구름 위 고개', epithetEn: 'Frost-Kissed Highland Pass', epithetKo: '구름을 뚫고 솟은 만년설의 고갯길', epithetJa: '雲を突き抜ける万年雪の峠道', particle: 'snow', accent: 0x9cd8ff },
  baekducity:  { hanja: '雪峰市 · 온천과 무도', epithetEn: 'Steaming Springs & Mountain Grit', epithetKo: '눈 녹은 온천수와 무도의 기개가 서린 도시', epithetJa: '雪解けの温泉と武道の気概が宿る街', particle: 'snow', accent: 0x88ccf8 },
  route3:      { hanja: '第三路 · 물안개 강변', epithetEn: 'Misty Riverbank & Bamboo Groves', epithetKo: '물총새가 스치는 비취빛 강변 가도', epithetJa: 'カワセミが掠める翡翠色の川辺街道', particle: 'fireflies', accent: 0x68d4c8 },
  geumgang:    { hanja: '錦江市 · 등불의 무대', epithetEn: 'Lantern-Lit Riverfront of Arts', epithetKo: '비단강 위로 유등(流燈)이 흐르는 예술의 도시', epithetJa: '錦江の上に灯籠が流れる芸術の都', particle: 'dancheong', accent: 0xf29ec4 },
  route4:      { hanja: '第四路 · 해풍 모래길', epithetEn: 'Salt-Breeze Coastal Dunes', epithetKo: '짭조름한 갯바람이 불어오는 해안 사구', epithetJa: '潮風が吹き抜ける海岸砂丘', particle: 'seafoam', accent: 0x6ec6e8 },
  haean:       { hanja: '海岸市 · 파도지기 항구', epithetEn: 'Harbor of Tides & Distant Sails', epithetKo: '푸른 파도와 남해 뱃길이 열리는 항구도시', epithetJa: '蒼い波と南海の航路が開かれる港町', particle: 'seafoam', accent: 0x4fb4ec },
  route5:      { hanja: '第五路 · 고목의 숲길', epithetEn: 'Sun-Dappled Canopy Trail', epithetKo: '이끼 낀 고목 사이로 햇살이 내리는 숲길', epithetJa: '苔むした古木の間に木漏れ日が差す森道', particle: 'fireflies', accent: 0x76cc72 },
  forest:      { hanja: '樹林市 · 신목의 성소', epithetEn: 'Sanctuary of the World-Tree', epithetKo: '태고의 신목(神木)이 숨 쉬는 초록 성소', epithetJa: '太古の神木が息づく緑の聖所', particle: 'fireflies', accent: 0x58c468 },
  route6:      { hanja: '第六路 · 바위협곡 가도', epithetEn: 'Granite Canyon & Iron Crags', epithetKo: '거대한 화강암 절벽을 가로지르는 협곡 가도', epithetJa: '巨大な花崗岩の絶壁を貫く峡谷街道', particle: 'pine', accent: 0xc8a46e },
  dolmoe:      { hanja: '石山邑 · 고인돌의 터전', epithetEn: 'Ancient Dolmens & Bedrock Quarry', epithetKo: '선사시대 고인돌과 대지의 맥이 잠든 고장', epithetJa: '先史時代の支石墓と大地の脈が眠る街', particle: 'pine', accent: 0xd4a866 },
  dolmoemine:  { hanja: '石山鑛 · 수정 맥동굴', epithetEn: 'Luminous Crystal Seams', epithetKo: '푸른 광석과 지하 수정이 공명하는 갱도', epithetJa: '蒼い鉱石と地下水晶が共鳴する坑道', particle: 'fireflies', accent: 0x7ad0f0 },
  seoraepass:  { hanja: '雪嶺路 · 은빛 눈보라길', epithetEn: ' howling Silver-Rime Ridge', epithetKo: '은빛 서리와 눈보라가 춤추는 설령', epithetJa: '銀色の霜と吹雪が舞う雪嶺', particle: 'snow', accent: 0xb2e4ff },
  seorae:      { hanja: '西來村 · 설종의 산장', epithetEn: 'Frostbell Alpine Village', epithetKo: '맑은 얼음 종소리가 울려 퍼지는 설원 마을', epithetJa: '澄んだ氷の鐘の音が響き渡る雪原の村', particle: 'snow', accent: 0xa4dcff },
  sunrise:     { hanja: '日出市 · 동해의 벼락절벽', epithetEn: 'First Light Over Stormy Cliffs', epithetKo: '동해의 첫 해돋이와 번개가 맞닿는 해안절벽', epithetJa: '東海の初日の出と稲妻が交わる断崖の街', particle: 'seafoam', accent: 0xf6c652 },
  jeju:        { hanja: '濟州島 · 현무암과 유채꽃', epithetEn: 'Volcanic Isle of Golden Canola & Guardians', epithetKo: '돌하르방과 유채꽃, 나비할망의 전설이 깃든 섬', epithetJa: '石爺と菜の花、ナビハルマンの伝説が宿る島', particle: 'petals', accent: 0xf5c84c },
  scholars:    { hanja: '儒林路 · 선비의 등용문', epithetEn: 'Path of Wisdom Toward the Summit', epithetKo: '챔피언을 향한 지혜와 용기를 시험하는 길', epithetJa: '頂点への知恵と勇気を試すソンビの道', particle: 'dancheong', accent: 0xe6bc56 },
  league:      { hanja: '溫누리殿 · 챔피언의 전당', epithetEn: 'Grand Citadel of Onnuri Champions', epithetKo: '온누리 최강의 트레이너가 오르는 영광의 전당', epithetJa: 'オンヌリ最強のトレーナーが登る栄光の殿堂', particle: 'dancheong', accent: 0xf2c85b },
  kaesong:     { hanja: '松峴府 · 천년 고도', epithetEn: 'Ancient Slate-Roofed Gateway North', epithetKo: '어사대의 첫 마패가 잠든 천년 고도', epithetJa: '御史台の最初の馬牌が眠る千年の古都', particle: 'pine', accent: 0x7ec89e },
  nampo:       { hanja: '波浪浦 · 서해 조류항', epithetEn: 'Western Estuary Harbor', epithetKo: '거센 서해 조류와 어사대의 기상이 모이는 포구', epithetJa: '荒파の西海潮流と御史台の気概が集う浦', particle: 'seafoam', accent: 0x62b8e8 },
  pyeongyang:  { hanja: '關門城 · 북방의 대성', epithetEn: 'Fortress Capital of the Northern Watch', epithetKo: '북방 어사대의 본영이 자리한 웅장한 성곽 도시', epithetJa: '北方御史台の本営が聳える雄大な城郭都市', particle: 'dancheong', accent: 0xdca858 },
  wonsan:      { hanja: '海松港 · 동북 솔해변', epithetEn: 'Pine-Fringed Eastern Bay', epithetKo: '해송과 백사장이 어우러진 동북의 명승 항구', epithetJa: '海松と白砂が調和する東北の名勝港', particle: 'seafoam', accent: 0x64c8d8 },
  hamhung:     { hanja: '鋼鐵都 · 대장간의 화로', epithetEn: 'Forge City of Tempered Iron', epithetKo: '꺼지지 않는 용광로와 강철 의지의 도시', epithetJa: '消えぬ溶鉱炉と鋼の意志の都', particle: 'embers', accent: 0xe6844e },
  chongjin:    { hanja: '霧淵港 · 해무의 북항', epithetEn: 'Mist-Veiled Northern Port', epithetKo: '짙은 해무 너머 신비로운 전설이 맴도는 항구', epithetJa: '濃い海霧の向こうに神秘の伝説が漂う北港', particle: 'snow', accent: 0x9ab8d8 },
  sinuiju:     { hanja: '氷河關 · 극한의 성채', epithetEn: 'Glacial Bastion on the Border River', epithetKo: '얼어붙은 강바람을 막아서는 빙하의 관문', epithetJa: '凍てつく川風を受け止める氷河の関門', particle: 'snow', accent: 0xa8e4ff },
  samjiyon:    { hanja: '三湖邑 · 성봉 아래 천지', epithetEn: 'Sacred Crater Lakes Beneath the Peak', epithetKo: '성봉 온성산 자락에 안긴 고요한 세 호수 마을', epithetJa: '聖峰・穏城山の麓に抱かれた静謐な三湖の里', particle: 'snow', accent: 0xbef0ff },
  northleague: { hanja: '北方殿 · 태왕의 투기장', epithetEn: 'Coliseum of the Great Northern King', epithetKo: '북방 최강의 태왕과 사천왕이 기다리는 결전지', epithetJa: '北方最強の太王と四天王が待つ決戦の地', particle: 'snow', accent: 0xe8c468 },
  summit:      { hanja: '聖峰壇 · 환웅 강림의 천단', epithetEn: 'Celestial Altar Above the Clouds', epithetKo: '풍백·우사·운사와 하늘의 뜻이 맞닿는 성봉 제단', epithetJa: '風伯・雨師・雲師と天の意志が交わる聖峰祭壇', particle: 'dancheong', accent: 0xffe484 },
};

// ═════════════════════════════════════════════════════════════════════════════
// 2. 12 ANCIENT ONNURI LORE STELES (`온누리 팔도 비록 · 고문서 비석`)
// ═════════════════════════════════════════════════════════════════════════════

export interface OnnuriSteleDef {
  id: string;
  sceneKey: string;
  ratioX: number;
  ratioY: number;
  chapter: string;
  titleEn: string;
  titleKo: string;
  titleJa: string;
  bodyEn: string[];
  bodyKo: string[];
  bodyJa: string[];
  rewardMoney: number;
}

export const ONNURI_LORE_STELES: readonly OnnuriSteleDef[] = [
  {
    id: 'stele-01-origin',
    sceneKey: 'WorldMapScene',
    ratioX: 0.76, ratioY: 0.28,
    chapter: '제1비 · 청류의 서장',
    titleEn: 'Chronicle I — The Covenant of Clear Waters',
    titleKo: '팔도 비록 제1장 — 청류(淸流)의 첫 언약',
    titleJa: '八道秘録 第一章 — 清流の初盟約',
    bodyEn: [
      'Long before Poké Balls were turned from seasoned wood and tumblestone, the first settlers of Waterfall City listened to the mountain cascades.',
      'When a raging flood threatened the valley, wild Pokémon formed a living embankment beside humankind. From that day, Onnuri trainers swore never to command as masters, but to walk beside Pokémon as sworn companions.',
    ],
    bodyKo: [
      '까마득한 옛날, 규토리와 옥돌을 깎아 첫 몬스터볼을 만들기도 전에 폭포시티의 선조들은 폭포수의 울림에 귀를 기울였다.',
      '큰물이 골짜기를 덮치던 날, 산과 강의 포켓몬들이 스스로 제방이 되어 사람들을 지켰다. 그날 이후 온누리의 트레이너는 포켓몬을 지배하는 주인이 아니라 나란히 걷는 벗이 되기를 맹세했다.',
    ],
    bodyJa: [
      '遥か昔、ぼんぐりと玉石から最初のボールが作られる前、滝シティの先祖たちは滝の響きに耳を傾けていた。',
      '大洪水が谷を襲った日、野生のポケモンたちが自ら堤となって人々を守った。それ以来、オンヌリのトレーナーは支配者ではなく並走する友であることを誓ったのだ。',
    ],
    rewardMoney: 600,
  },
  {
    id: 'stele-02-craft',
    sceneKey: 'RouteScene',
    ratioX: 0.56, ratioY: 0.42,
    chapter: '제2비 · 공작의 지혜',
    titleEn: 'Chronicle II — Craft of Apricorn & Jade-Stone',
    titleKo: '팔도 비록 제2장 — 규토리와 옥돌의 장인들',
    titleJa: '八道秘録 第二章 — ぼんぐりと玉石の匠',
    bodyEn: [
      'Onnuri artisans discovered that hollowed Apricorn shells resonance-lock with carved Tumblestone ore, gently cradling a Pokémon in warmth.',
      'Yet a proud wild spirit will swat aside a careless frontal toss. Only patience in the tall grass, a veil of caster-fern smoke, or an honorable partner duel earns a wild Pokémon’s respect.',
    ],
    bodyKo: [
      '온누리의 장인들은 단단한 규토리 열매와 빛나는 옥돌 광석을 결합해 포켓몬이 편안히 깃드는 수제 몬스터볼을 빚어냈다.',
      '그러나 기세 높은 야생 포켓몬은 무례하게 정면에서 던진 볼을 단숨에 쳐낸다. 수풀과 연막 속에 숨을 죽여 다가서거나, 파트너와 정정당당히 맞붙어 실력을 증명한 자만이 마음을 얻을 수 있다.',
    ],
    bodyJa: [
      'オンヌリの匠たちは硬いぼんぐりの実と輝く玉石を合わせ、ポケモンが心地よく宿る手作りボールを生み出した。',
      'だが気高き野生ポケモンは正面からの無造作な投球を弾き返す。草むらや煙幕に身を潜めるか、相棒との正々堂々たる勝負でのみ心を開かせることができる。',
    ],
    rewardMoney: 700,
  },
  {
    id: 'stele-03-capitol',
    sceneKey: 'CapitolCityScene',
    ratioX: 0.34, ratioY: 0.44,
    chapter: '제3비 · 그림자와 왕도',
    titleEn: 'Chronicle III — Lanterns & Shadows of the Capital',
    titleKo: '팔도 비록 제3장 — 왕도의 등불과 그림자지기',
    titleJa: '八道秘録 第三章 — 王都の灯と影の守り手',
    bodyEn: [
      'Where bright palace lanterns shine, deep shadows gather. The Shadow Gym of Capitol City was founded not to worship darkness, but to watch over unseen corners where ambition festers.',
      'Even in modern times, whispers tell of rival syndicates eyeing Onnuri’s ancient geothermal veins.',
    ],
    bodyKo: [
      '궁궐의 등불이 밝을수록 그 아래 그림자 또한 깊어지는 법. 수도시티의 그림자 체육관은 어둠을 숭배하기 위해서가 아니라, 보이지 않는 곳에서 싹트는 탐욕을 감시하기 위해 세워졌다.',
      '오늘날에도 반도의 지맥과 고대 에너지를 노리는 비밀 조직들의 발자취가 왕도의 밤거리를 스치고 있다.',
    ],
    bodyJa: [
      '王宮の灯が明るいほど、その足元の影も深くなる。首都シティのシャドウジムは闇を崇めるためではなく、見えぬ場所で芽生える野心を監視するために築かれた。',
      '現代においても、半島の地脈を狙う秘密組織の影が王都の夜を掠めている。',
    ],
    rewardMoney: 800,
  },
  {
    id: 'stele-04-pines',
    sceneKey: 'PineNeedleTownScene',
    ratioX: 0.62, ratioY: 0.52,
    chapter: '제4비 · 솔숲의 숨결',
    titleEn: 'Chronicle IV — Song of the Thousand-Year Pines',
    titleKo: '팔도 비록 제4장 — 천년 솔숲과 생명의 품',
    titleJa: '八道秘録 第四章 — 千年の松林と生命の揺り籠',
    bodyEn: [
      'Travelers crossing toward Seolbong Pass rest their weary partners beneath Pine Needle Town’s resin-scented boughs.',
      'The village elders teach that a Pokémon cherished on the road—spoken to, cared for, and trusted—awakens hidden strength in its darkest hour of battle.',
    ],
    bodyKo: [
      '설봉 고개를 넘는 나그네들은 솔잎마을의 그늘 아래에서 지친 파트너와 숨을 고른다.',
      '마을 어르신들은 전한다. 길 위에서 자주 말을 건네고 교감을 나눈 파트너 포켓몬은, 절체절명의 배틀 순간 트레이너를 위해 기적 같은 저력을 발휘한다고.',
    ],
    bodyJa: [
      '雪峰峠を越える旅人たちは松葉タウンの木陰で疲れた相棒と息を整える。',
      '村の長老は語る。旅路で声をかけ絆を深めた相棒ポケモンは、絶体絶命の勝負でトレーナーのために奇跡の底力を発揮すると。',
    ],
    rewardMoney: 850,
  },
  {
    id: 'stele-05-seolbong',
    sceneKey: 'BaekduPassScene',
    ratioX: 0.48, ratioY: 0.36,
    chapter: '제5비 · 설봉의 호랑이',
    titleEn: 'Chronicle V — Vigil of the Ridge Guardians',
    titleKo: '팔도 비록 제5장 — 설봉의 눈보라와 산군(山君)의 길',
    titleJa: '八道秘録 第五章 — 雪峰の吹雪と山君の道',
    bodyEn: [
      'High upon Seolbong Pass, blizzards test the marrow of every challenger. Ancient martial artists trained bare-handed beside mountain Pokémon here, mastering crisp turn-by-turn timing, priority strikes, and unyielding endurance.',
    ],
    bodyKo: [
      '매서운 칼바람이 부는 설봉 고개는 예로부터 무도가들과 산악 포켓몬들의 수련장이었다. 상대의 수와 선공의 호흡을 읽고 정면으로 합을 겨루는 정통 대결의 이치가 이 설원에서 다듬어졌다.',
    ],
    bodyJa: [
      '鋭い吹雪が舞う雪峰峠は古来より武道家と山岳ポケモンの修練場であった。相手の手と先制の呼吸を読み、正面から技を交える正統な勝負の理はこの雪原で磨かれた。',
    ],
    rewardMoney: 950,
  },
  {
    id: 'stele-06-geumgang',
    sceneKey: 'GeumgangCityScene',
    ratioX: 0.54, ratioY: 0.48,
    chapter: '제6비 · 유등의 선율',
    titleEn: 'Chronicle VI — River of Floating Lanterns',
    titleKo: '팔도 비록 제6장 — 비단강에 띄운 천 개의 유등',
    titleJa: '八道秘録 第六章 — 錦江に浮かぶ千の灯籠',
    bodyEn: [
      'Every autumn, Geumgang citizens float paper lanterns down the river to honor Pokémon who guided lost fishing boats home through river fog.',
      'Beauty and battle are two halves of one harmony: grace steadies power, and power protects grace.',
    ],
    bodyKo: [
      '해마다 금강시티 사람들은 짙은 강안개 속에서 길을 잃은 배들을 인도해 준 포켓몬들을 기리며 천 개의 유등을 강물 위에 띄운다.',
      '아름다움과 강함은 본디 하나이니, 조화로운 마음이 곧 흔들리지 않는 승리의 검이 된다.',
    ],
    bodyJa: [
      '毎年、錦江シティの人々は川霧の中で迷った舟を導いたポケモンたちを称え、千の灯籠を川面に流す。',
      '美しさと強さは本来一つであり、調和した心こそ揺るぎない勝利の刃となる。',
    ],
    rewardMoney: 1000,
  },
  {
    id: 'stele-07-dolmoe',
    sceneKey: 'DolmoeCityScene',
    ratioX: 0.46, ratioY: 0.56,
    chapter: '제7비 · 거석의 기억',
    titleEn: 'Chronicle VII — Memory Under the Dolmens',
    titleKo: '팔도 비록 제7장 — 고인돌 아래 잠든 별자리',
    titleJa: '八道秘録 第七章 — 支石墓の下に眠る星座',
    bodyEn: [
      'Carved into the capstones of Dolmoe’s prehistoric dolmens are constellations matching the Northern Sacred Peak.',
      'Our ancestors knew the peninsula is one living spine of stone—from the southern volcanic sea all the way to the northern altar of sky.',
    ],
    bodyKo: [
      '돌뫼시티의 선사시대 고인돌 덮개돌에는 북방 성봉의 하늘과 일치하는 별자리가 새겨져 있다.',
      '선조들은 이미 알고 있었다. 남쪽 화산섬의 숨결부터 북녘 성봉의 천단까지, 온누리 반도가 하나의 거대한 용맥(龍脈)으로 이어져 있음을.',
    ],
    bodyJa: [
      'トルメシティの支石墓の蓋石には、北方の聖峰の空と一致する星座が刻まれている。',
      '先祖たちは知っていたのだ。南の火山島の息吹から北の聖峰の天壇まで、半島が一つの生きた地脈で結ばれていることを。',
    ],
    rewardMoney: 1100,
  },
  {
    id: 'stele-08-nabihalmang',
    sceneKey: 'JejuVentScene',
    ratioX: 0.52, ratioY: 0.72,
    chapter: '제8비 · 단청 날개의 할망',
    titleEn: 'Chronicle VIII — The Dancheong Wings of Jeju',
    titleKo: '팔도 비록 제8장 — 화산을 품은 단청 날개, 나비할망',
    titleJa: '八道秘録 第八章 — 火山を抱く丹青の翼・ナビハルマン',
    bodyEn: [
      'When the island crater roared in ages past, a great guardian moth spread wings of hammered metal painted in royal dancheong.',
      'Nabihalmang cannot be chained by iron rigs or greedy commands; she lends her wings only to one who shields the frightened before seeking glory.',
    ],
    bodyKo: [
      '태고적 섬의 분화구가 불길을 토해낼 때, 단청 빛깔의 금속 날개를 펼친 거대한 수호신 나비할망이 내려앉아 화산의 분노를 잠재웠다.',
      '나비할망은 결코 기계 사슬이나 욕망에 굴복하지 않는다. 영광보다 두려움에 떠는 이들을 먼저 지키는 진정한 수호자에게만 그 날개를 허락한다.',
    ],
    bodyJa: [
      '太古、島の火口が炎を噴き上げた時、丹青色の金属の翼を広げた守護神ナビハルマンが舞い降り火山の怒りを鎮めた。',
      '彼女は決して機械の鎖や欲望には屈しない。栄光よりも怯える人々を先に守る真の守護者にのみ、その翼を託すのだ。',
    ],
    rewardMoney: 1400,
  },
  {
    id: 'stele-09-eosa',
    sceneKey: 'ScholarsRoadScene',
    ratioX: 0.48, ratioY: 0.46,
    chapter: '제9비 · 어사대의 마패',
    titleEn: 'Chronicle IX — Founding of the Royal Eosa Order',
    titleKo: '팔도 비록 제9장 — 어사대(御史臺)와 팔마패의 서약',
    titleJa: '八道秘録 第九章 — 御史台と八馬牌の誓い',
    bodyEn: [
      'Centuries ago, wandering inspectors carrying bronze Mapae medallions walked Onnuri in plain clothes—settling disputes between towns and calming rampaging Alpha beasts.',
      'Beyond the League lies the Northern Eosa Circuit, where eight Mapae trials still test whether a Champion possesses wisdom equal to their strength.',
    ],
    bodyKo: [
      '수백 년 전, 구리 마패(馬牌)를 품은 어사대원들은 평복 차림으로 팔도를 누비며 마을의 분쟁을 다스리고 폭주하는 우두머리 포켓몬을 진정시켰다.',
      '리그 너머 북방 팔도에는 지금도 여덟 마패의 시험이 남아, 챔피언의 왕관이 힘뿐만 아니라 백성과 포켓몬을 위하는 어진 뜻과 함께하는지를 묻고 있다.',
    ],
    bodyJa: [
      '数百年前、銅の馬牌を懐に忍ばせた御史台は平服で八道を巡り、村々の争いを治め暴走するオヤブンを鎮めた。',
      'リーグの先の北方には今も八つの馬牌の試練が残り、王者の冠に力だけでなく仁義が宿っているかを問い続けている。',
    ],
    rewardMoney: 1500,
  },
  {
    id: 'stele-10-nosdan',
    sceneKey: 'KaesongCityScene',
    ratioX: 0.42, ratioY: 0.48,
    chapter: '제10비 · 노스단의 균열',
    titleEn: 'Chronicle X — The Schism of Nosdan',
    titleKo: '팔도 비록 제10장 — 갈라진 신념, 노스단의 기원',
    titleJa: '八道秘録 第十章 — 分かたれた信念、ノース団の起源',
    bodyEn: [
      'In Songhyeon’s archives lies a bitter truth: Nosdan began as scholars who feared the peninsula would fracture unless bound beneath a single forced sovereign.',
      'Forgetting trust, they reached for chains—turning ancient shrines into instruments of control.',
    ],
    bodyKo: [
      '송현의 고문서고에는 씁쓸한 기록이 남아 있다. 노스단의 시초는 반도의 분열을 두려워한 나머지, 신화 속 절대자의 힘을 강제로 끌어내 세상을 통제하려 했던 학자들이었다.',
      '신뢰를 잊은 두려움은 사슬이 되었고, 그들은 고대의 성소를 야망의 도구로 삼는 어긋난 길로 접어들고 말았다.',
    ],
    bodyJa: [
      'ソンヒョンの古文書庫には苦い記録が残る。ノース団の始まりは半島の分裂を恐れるあまり、神話の絶対者の力を強引に制御しようとした学者たちだった。',
      '信頼を忘れた恐れは鎖となり、彼らは古代の聖所を野心の道具へと変えてしまったのである。',
    ],
    rewardMoney: 1700,
  },
  {
    id: 'stele-11-pantheon',
    sceneKey: 'NorthernReachesScene',
    ratioX: 0.54, ratioY: 0.44,
    chapter: '제11비 · 풍백·우사·운사',
    titleEn: 'Chronicle XI — Bearers of Wind, Rain, and Cloud',
    titleKo: '팔도 비록 제11장 — 하늘의 세 사자, 풍백·우사·운사',
    titleJa: '八道秘録 第十一章 — 天の三使者、風伯・雨師・雲師',
    bodyEn: [
      'Before the Sovereign of Heaven descends, three heralds tend the seasons of Onnuri: Poongbaek who sweeps stagnant gales, Woosa who nourishes parched fields, and Woonsa who weaves thunder-clouds across the ridges.',
    ],
    bodyKo: [
      '하늘의 임금이 굽어보는 성봉 아래, 세 사자가 온누리의 사계절을 다스린다. 막힌 바람을 틔우는 풍백(風伯), 메마른 대지를 적시는 우사(雨師), 봉우리마다 구름과 우레를 빚는 운사(雲師)가 그들이다.',
    ],
    bodyJa: [
      '天の君が見守る聖峰の下、三柱の使者がオンヌリの四季を司る。風を通す風伯、乾いた大地を潤す雨師、峰々に雲と雷を紡ぐ雲師である。',
    ],
    rewardMoney: 2000,
  },
  {
    id: 'stele-12-hwanung',
    sceneKey: 'SacredPeakScene',
    ratioX: 0.62, ratioY: 0.64,
    chapter: '제12비 · 홍익의 천단',
    titleEn: 'Chronicle XII — Descent Upon the Sacred Peak',
    titleKo: '팔도 비록 제12장 — 성봉의 천단과 널리 이롭게 하는 뜻',
    titleJa: '八道秘録 第十二章 — 聖峰の天壇と弘益の志',
    bodyEn: [
      'At the highest altar of Onseong Peak, heaven asks one final question of the trainer who holds every badge, Mapae, and herald’s trust:',
      '“Will you wield strength to stand above the world, or to broadly benefit every living soul—human and Pokémon alike?”',
    ],
    bodyKo: [
      '온성산 가장 높은 천단에서 하늘은 모든 여정을 지나온 트레이너에게 마지막 물음을 던진다.',
      '“그대는 힘으로 세상 위에 군림하려 하는가, 아니면 사람과 포켓몬 모두를 널리 이롭게 하려 하는가.”',
    ],
    bodyJa: [
      '穏城山の最も高い天壇にて、天はすべての旅路を越えたトレーナーに最後の問いを投げかける。',
      '「汝は力をもって世に君臨するか、あるいは人とポケモンのすべてを広く利するか。」',
    ],
    rewardMoney: 2500,
  },
];

// ═════════════════════════════════════════════════════════════════════════════
// 3. ROYAL EOSA FIELD DIRECTIVES & MASS OUTBREAKS (`어사대 필드 조사 의뢰 & 대량발생`)
// ═════════════════════════════════════════════════════════════════════════════

interface ActiveOutbreak {
  sceneKey: string;
  speciesId: string | number;
  dexKey: string;
  isCustom: boolean;
  catchRate: number;
  targetCount: number;
  caughtCount: number;
  rewardMoney: number;
}

const OUTBREAK_ROUTES = [
  'RouteScene', 'Route2Scene', 'BaekduPassScene', 'Route3Scene',
  'Route4Scene', 'Route5Scene', 'DolmoeMineScene', 'SeoraePassScene', 'Route6Scene',
] as const;

function ensureActiveOutbreak(reg: Phaser.Data.DataManager): ActiveOutbreak | undefined {
  const cur = reg.get('onnuriActiveOutbreak') as ActiveOutbreak | undefined;
  if (cur && cur.sceneKey && cur.caughtCount < cur.targetCount) return cur;

  const unlockedCount = Math.min(OUTBREAK_ROUTES.length, 2 + Math.floor(HisuiSurveySystem.surveyRank(reg).rank));
  const pool = OUTBREAK_ROUTES.slice(0, Math.max(2, unlockedCount));
  const pickRoute = pool[Math.floor(Math.random() * pool.length)];
  const roster = WILD_FIELD_ROSTERS[pickRoute];
  if (!roster || !roster.length) return undefined;
  const spec = roster[Math.floor(Math.random() * roster.length)];
  const next: ActiveOutbreak = {
    sceneKey: pickRoute,
    speciesId: spec.id,
    dexKey: dexKeyFor(spec.id),
    isCustom: spec.isCustom,
    catchRate: spec.catchRate,
    targetCount: 3,
    caughtCount: 0,
    rewardMoney: 1200 + roster[0].minLv * 45,
  };
  reg.set('onnuriActiveOutbreak', next);
  return next;
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. PARTNER BOND (`파트너 유대감`) PERSISTENCE & BATTLE SYNC
// ═════════════════════════════════════════════════════════════════════════════

function bondMapFromRegistry(reg: Phaser.Data.DataManager): Record<string, number> {
  const raw = reg.get('onnuriPartnerBonds');
  if (raw && typeof raw === 'object') return { ...(raw as Record<string, number>) };
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) as Record<string, number>; } catch { /* ignore */ }
  }
  return {};
}

export function getLeadPartnerBond(reg: Phaser.Data.DataManager): { key: string; name: string; bond: number } | null {
  const party = PartySystem.get(reg);
  const lead = party.find(p => p && p.hp > 0) ?? party[0];
  if (!lead) return null;
  const idKey = lead.breedingId || lead.spriteKey || lead.name;
  const map = bondMapFromRegistry(reg);
  const bond = Phaser.Math.Clamp(map[idKey] ?? 35, 0, 100);
  return { key: idKey, name: lead.name, bond };
}

export function addLeadPartnerBond(reg: Phaser.Data.DataManager, delta: number): { name: string; bond: number } | null {
  const info = getLeadPartnerBond(reg);
  if (!info) return null;
  const map = bondMapFromRegistry(reg);
  const next = Phaser.Math.Clamp(info.bond + delta, 0, 100);
  map[info.key] = next;
  reg.set('onnuriPartnerBonds', map);
  return { name: info.name, bond: next };
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. PER-SCENE IMMERSION CONTROLLER
// ═════════════════════════════════════════════════════════════════════════════

type ImmersionHostScene = Phaser.Scene & {
  playerG?: Phaser.GameObjects.Graphics;
  px?: number;
  py?: number;
  cutsceneActive?: boolean;
  bigMap?: boolean;
  photo?: boolean;
  leaving?: boolean;
  collides?: (x: number, y: number) => boolean;
  collidesAt?: (x: number, y: number) => boolean;
  blocked?: (x: number, y: number) => boolean;
  isSolid?: (x: number, y: number) => boolean;
  solid?: (x: number, y: number) => boolean;
  player?: unknown;
};

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  color: number;
  alpha: number;
}

class SceneImmersionController {
  alive = true;
  private particleGfx?: Phaser.GameObjects.Graphics;
  private particles: AmbientParticle[] = [];
  private particleKind: RegionAtmosphereDef['particle'] = 'petals';

  private steleDef?: OnnuriSteleDef;
  private stelePos?: { x: number; y: number };
  private steleMarker?: Phaser.GameObjects.Container;
  private stelePrompt?: Phaser.GameObjects.Text;

  private keyY?: Phaser.Input.Keyboard.Key;
  private keyJ?: Phaser.Input.Keyboard.Key;
  private keyE?: Phaser.Input.Keyboard.Key;
  private lastBondTime = 0;
  private particleStepAccum = 0;

  constructor(
    private readonly scene: ImmersionHostScene,
    private readonly lastAnnouncedNode: { id: string },
  ) {
    const reg = scene.registry;
    const isTest = !!(reg.get('sceneFlowTest') || reg.get('previewTour') || reg.get('ryeoBattleTest'));
    const key = scene.scene.key;

    // Sync Partner Bond onto active battle lead if this is a Battle Scene!
    if (key === 'WildBattleScene' || key === 'TrainerBattleScene' || key === 'GymLeaderBattleScene' || key === 'RivalBattleScene') {
      scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncBattleLeadBond, this);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
      return;
    }

    if (isTest) {
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
      return;
    }

    const node = key === 'OpenWorldScene' ? undefined : nodeForScene(key);
    const atm = node ? REGION_ATMOSPHERE[node.id] : undefined;

    const isIndoorBannerExcluded = key === 'PokemonCenterScene' || /PCScene$/.test(key)
      || !!(scene as unknown as { interior3D?: boolean }).interior3D;

    // 1. Calligraphic Region Arrival Scroll Banner + Seasonal Biome Particles
    if (node && atm && !isIndoorBannerExcluded) {
      this.initBiomeParticles(atm.particle);
      if (this.lastAnnouncedNode.id !== node.id) {
        this.lastAnnouncedNode.id = node.id;
        this.showRegionArrivalBanner(node.kr, node.name, node.ja ?? node.name, atm);
      }
    }

    // 2. Active Outbreak Arrival Notice
    const outbreak = ensureActiveOutbreak(reg);
    if (outbreak && outbreak.sceneKey === key) {
      scene.time.delayedCall(1550, () => {
        if (!this.alive || !this.scene.scene.isActive()) return;
        showHisuiToast(this.scene, {
          badge: t('EOSA REPORT', '어사대 생태특보', '御史台特報'),
          title: t(
            `Mass Outbreak: ${pokeName(outbreak.dexKey)} spotted here! (${outbreak.caughtCount}/${outbreak.targetCount})`,
            `✨ 대량발생 감지! 이 지역에 ${pokeName(outbreak.dexKey)} 무리가 출현했습니다 (${outbreak.caughtCount}/${outbreak.targetCount})`,
            `✨ 大量発生！この地域に${pokeName(outbreak.dexKey)}の群れが出現中 (${outbreak.caughtCount}/${outbreak.targetCount})`,
          ),
          subtitle: t(
            'Catch 3 to complete the Royal Eosa Directive for bonus funds & materials!',
            '3마리 포획 시 어사대 필드 조사 보수 및 희귀 공작 재료 지급! ([J] 비록·현황)',
            '3匹捕獲で御史台調査報酬を獲得！ ([J] 秘録・調査帳)',
          ),
          accent: 0x56d8e8,
          holdMs: 3000,
        });
      });
    }

    // 3. Ancient Onnuri Lore Stele (`온누리 팔도 비록`) placement
    const stele = ONNURI_LORE_STELES.find(s => s.sceneKey === key);
    if (stele) {
      this.spawnLoreStele(stele);
    }

    // 4. Partner Interaction `[Y]` & Chronicle Archive `[J]`
    this.setupImmersionKeys();

    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private syncBattleLeadBond(): void {
    const mon = (this.scene as unknown as { player?: unknown }).player;
    if (!mon || typeof mon !== 'object') return;
    const info = getLeadPartnerBond(this.scene.registry);
    if (info) {
      setBattlePartnerBond(mon as Parameters<typeof setBattlePartnerBond>[0], info.bond);
    }
  }

  private isBusy(): boolean {
    if (!this.alive || !this.scene.scene.isActive()) return true;
    if (this.scene.cutsceneActive || this.scene.bigMap || this.scene.photo || this.scene.leaving) return true;
    if ((this.scene as unknown as { __pkDialogOpen?: boolean }).__pkDialogOpen) return true;
    if ((this.scene as unknown as { __hisuiCraftModal?: Phaser.GameObjects.Container }).__hisuiCraftModal?.active) return true;
    if ((this.scene as unknown as { __onnuriChronicleOpen?: boolean }).__onnuriChronicleOpen) return true;
    if (this.scene.scene.isActive('MenuScene') || this.scene.scene.isActive('PokedexScene') || this.scene.scene.isActive('EvolutionScene')) {
      return true;
    }
    return false;
  }

  private playerPos(): { x: number; y: number } {
    const pg = this.scene.playerG;
    const x = typeof this.scene.px === 'number' ? this.scene.px : (pg?.x ?? 0);
    const y = typeof this.scene.py === 'number' ? this.scene.py : (pg?.y ?? 0);
    return { x, y };
  }

  // ── 1. Korean Sumi-Ink & Dancheong Region Arrival Banner ───────────────────

  private showRegionArrivalBanner(kr: string, en: string, ja: string, atm: RegionAtmosphereDef): void {
    const card = {
      title: t(en, kr, ja), hanja: atm.hanja.split('·')[0].trim(),
      epithet: t(atm.epithetEn, atm.epithetKo, atm.epithetJa).trim(), accent: atm.accent,
    };
    this.scene.registry.set('pk3dArrival', this.scene.scene.key);
    // Wait until the 3D world is on screen, so the title lands on the view it names
    const since = performance.now();
    const look = () => {
      if (!this.alive || !this.scene.scene.isActive()) return;
      const engine = (window as unknown as { __pk3d?: { isRendering(scene: Phaser.Scene): boolean } }).__pk3d;
      if (engine && !engine.isRendering(this.scene) && performance.now() - since < 5000) window.setTimeout(look, 120);
      else if (!this.isBusy()) showArrival(this.scene, card);
    };
    window.setTimeout(look, 350);
  }

  private syncCameraOverlayTransform(obj: Phaser.GameObjects.Container | Phaser.GameObjects.Graphics, screenX: number, screenY: number): void {
    const cam = this.scene.cameras?.main;
    if (!cam) return;
    const zoom = Math.max(0.01, cam.zoom || 1);
    const cx = cam.x + cam.width / 2;
    const cy = cam.y + cam.height / 2;
    obj.setScale(1 / zoom);
    obj.setPosition(cx + (screenX - cx) / zoom, cy + (screenY - cy) / zoom);
  }

  // ── 2. Screen-Space Ambient Biome Particles ────────────────────────────────

  private initBiomeParticles(kind: RegionAtmosphereDef['particle']): void {
    this.particleKind = kind;
    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    this.particleGfx = this.scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(440)
      .setData('no3d', true);

    const count = kind === 'snow' ? 22 : 15;
    const palette: Record<RegionAtmosphereDef['particle'], number[]> = {
      petals:    [0xffc6d9, 0xffe4ee, 0xffb2cc],
      pine:      [0x96d89e, 0xc8e8a8, 0x7ac084],
      snow:      [0xffffff, 0xdcf2ff, 0xc4e8ff],
      embers:    [0xff823a, 0xffc85a, 0xff5a2a],
      seafoam:   [0xbef2ff, 0x8ce0ff, 0xffffff],
      fireflies: [0xffe97a, 0xc8ff8a, 0xfff4b2],
      dancheong: [0xffe08a, 0xffb49a, 0x9ce8d8],
    };
    const cols = palette[kind];

    this.particles = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: kind === 'embers' || kind === 'fireflies' ? (Math.random() - 0.5) * 14 : -14 - Math.random() * 18,
      vy: kind === 'embers' ? -18 - Math.random() * 20
        : kind === 'fireflies' ? (Math.random() - 0.5) * 10
          : 16 + Math.random() * 22,
      r: kind === 'snow' ? 1.6 + Math.random() * 1.8 : 2.0 + Math.random() * 1.8,
      phase: i * 0.9 + Math.random() * Math.PI * 2,
      color: cols[i % cols.length],
      alpha: kind === 'fireflies' ? 0.55 : 0.44,
    }));
  }

  private updateParticles(dt: number): void {
    if (!this.particleGfx || !this.particleGfx.active) return;
    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    this.syncCameraOverlayTransform(this.particleGfx, 0, 0);
    this.particleGfx.clear();

    if (this.scene.bigMap || this.scene.photo) return;

    for (const p of this.particles) {
      p.phase += dt * 1.9;
      p.x += (p.vx + Math.sin(p.phase) * 11) * dt;
      p.y += (p.vy + Math.cos(p.phase * 0.7) * 5) * dt;

      if (p.x < -12) p.x = W + 10;
      if (p.x > W + 12) p.x = -10;
      if (p.y < -12) p.y = H + 10;
      if (p.y > H + 12) p.y = -10;

      const pulse = this.particleKind === 'fireflies'
        ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase * 1.8))
        : 0.8 + 0.2 * Math.sin(p.phase);
      this.particleGfx.fillStyle(p.color, p.alpha * pulse);
      if (this.particleKind === 'petals' || this.particleKind === 'pine') {
        this.particleGfx.fillEllipse(p.x, p.y, p.r * 2.1, p.r * 1.15);
      } else {
        this.particleGfx.fillCircle(p.x, p.y, p.r);
      }
    }
  }

  // ── 3. Collectible Ancient Onnuri Lore Stele (`온누리 팔도 비록`) ──────────

  private isBlocked(x: number, y: number): boolean {
    try {
      if (this.scene.collides) return !!this.scene.collides(x, y);
      if (this.scene.collidesAt) return !!this.scene.collidesAt(x, y);
      if (this.scene.blocked) return !!this.scene.blocked(x, y);
      if (this.scene.isSolid) return !!this.scene.isSolid(x, y);
      if (this.scene.solid) return !!this.scene.solid(x, y);
      return false;
    } catch {
      return false;
    }
  }

  private spawnLoreStele(stele: OnnuriSteleDef): void {
    const b = this.scene.cameras.main.getBounds();
    if (b.width < TILE * 6 || b.height < TILE * 6) return;

    const p = this.playerPos();
    const targetX = Math.floor((b.left + b.width * stele.ratioX) / TILE) * TILE + 16;
    const targetY = Math.floor((b.top + b.height * stele.ratioY) / TILE) * TILE + 16;

    let chosen: { x: number; y: number } | undefined;
    for (let rad = 0; rad <= 9 && !chosen; rad++) {
      for (let dr = -rad; dr <= rad && !chosen; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (rad > 0 && Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const cx = targetX + dc * TILE;
          const cy = targetY + dr * TILE;
          if (cx < b.left + TILE * 2 || cx > b.right - TILE * 2 || cy < b.top + TILE * 2 || cy > b.bottom - TILE * 2) continue;
          if (Math.hypot(cx - p.x, cy - p.y) < TILE * 2.5) continue;
          if (!this.isBlocked(cx, cy) && !this.isBlocked(cx, cy + 12)) {
            chosen = { x: cx, y: cy };
            break;
          }
        }
      }
    }
    if (!chosen) return;

    this.steleDef = stele;
    this.stelePos = chosen;

    const discovered = this.discoveredSteleSet().has(stele.id);

    // 3D forage/monument proxy + glowing jade-granite rune tablet in world space
    this.scene.add.image(chosen.x, chosen.y, '__WHITE')
      .setDisplaySize(22, 22)
      .setAlpha(0.04)
      .setDepth(13)
      .setData('hisuiResourceNode3D', { kind: 'tumblestone', active: !discovered });

    const marker = this.scene.add.container(chosen.x, chosen.y).setDepth(34).setData('no3d', true);
    const g = this.scene.add.graphics().setData('no3d', true);
    g.fillStyle(0x0a1422, 0.42);
    g.fillEllipse(0, 8, 26, 9);
    g.fillStyle(0x3b4654, 0.96);
    g.fillRoundedRect(-9, -20, 18, 26, 4);
    g.lineStyle(1.5, discovered ? 0x6ad6b8 : 0xf4c856, 0.95);
    g.strokeRoundedRect(-9, -20, 18, 26, 4);
    g.fillStyle(discovered ? 0x6ad6b8 : 0xffe27a, 0.9);
    g.fillCircle(0, -8, 3.2);
    const tag = this.scene.add.text(0, -24, discovered ? '📜' : '✨📜', {
      fontSize: '12px',
    }).setOrigin(0.5, 1).setData('no3d', true);
    const hitZone = this.scene.add.rectangle(0, -8, 44, 48, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .setData('no3d', true);
    hitZone.on('pointerdown', () => {
      if (this.isBusy() || !this.stelePos) return;
      const p = this.playerPos();
      if (Math.hypot(p.x - this.stelePos.x, p.y - this.stelePos.y) < TILE * 2.8) {
        this.interactWithStele();
      }
    });
    marker.add([g, tag, hitZone]);
    this.steleMarker = marker;

    this.stelePrompt = this.scene.add.text(chosen.x, chosen.y - 38, '', {
      fontSize: '11.5px',
      color: '#ffe999',
      backgroundColor: '#0c1628e6',
      padding: { x: 9, y: 5 },
      fontStyle: 'bold',
      stroke: '#040812',
      strokeThickness: 2,
    }).setOrigin(0.5, 1).setDepth(245).setVisible(false).setInteractive({ useHandCursor: true }).setData('no3d', true);
    this.stelePrompt.on('pointerdown', () => {
      if (!this.isBusy()) this.interactWithStele();
    });
  }

  private discoveredSteleSet(): Set<string> {
    const raw = this.scene.registry.get('onnuriStelesRead');
    if (Array.isArray(raw)) return new Set(raw as string[]);
    if (typeof raw === 'string') {
      try { return new Set(JSON.parse(raw) as string[]); } catch { /* ignore */ }
    }
    return new Set();
  }

  private interactWithStele(): void {
    if (!this.steleDef) return;
    const set = this.discoveredSteleSet();
    const firstTime = !set.has(this.steleDef.id);
    if (firstTime) {
      set.add(this.steleDef.id);
      this.scene.registry.set('onnuriStelesRead', [...set]);
      Inventory.addMoney(this.scene.registry, this.steleDef.rewardMoney);
      HisuiSurveySystem.addMaterial(this.scene.registry, 'tumblestone', 2);
      HisuiSurveySystem.addMaterial(this.scene.registry, 'apricorn', 2);
      const pos = this.playerPos();
      SaveManager.autoSave(this.scene.registry, pos.x, pos.y, this.scene.scene.key);
      sfxItemGet(this.scene);
    } else {
      sfxConfirm(this.scene);
    }
    this.openChronicleModal(this.steleDef.id, firstTime ? this.steleDef.rewardMoney : 0);
  }

  // ── 4. Real-Time Partner Field Bonding (`[Y]` 파트너 교감) & Chronicle (`[J]`) ──

  private setupImmersionKeys(): void {
    const onY = () => {
      if (this.isBusy()) return;
      this.interactWithPartner();
    };
    const onJ = () => {
      if (this.scene.cutsceneActive || this.scene.leaving) return;
      if ((this.scene as unknown as { __onnuriChronicleOpen?: boolean }).__onnuriChronicleOpen) return;
      this.openChronicleModal();
    };
    const onE = () => {
      if (this.isBusy() || !this.steleDef || !this.stelePos) return;
      const p = this.playerPos();
      if (Math.hypot(p.x - this.stelePos.x, p.y - this.stelePos.y) < TILE * 1.9) {
        this.interactWithStele();
      }
    };

    window.addEventListener('pokemonkorea:onnuri-bond', onY);
    window.addEventListener('pokemonkorea:onnuri-chronicle', onJ);
    window.addEventListener(MOBILE_ACTION_EVENT, onE);

    const kb = this.scene.input.keyboard;
    if (kb) {
      this.keyY = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Y);
      this.keyJ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.J);
      this.keyE = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
      this.keyY.on('down', onY);
      this.keyJ.on('down', onJ);
      this.keyE.on('down', onE);
    }

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pokemonkorea:onnuri-bond', onY);
      window.removeEventListener('pokemonkorea:onnuri-chronicle', onJ);
      window.removeEventListener(MOBILE_ACTION_EVENT, onE);
      this.keyY?.off('down', onY);
      this.keyJ?.off('down', onJ);
      this.keyE?.off('down', onE);
    });
  }

  private interactWithPartner(): void {
    const now = this.scene.time.now;
    if (now - this.lastBondTime < 2200) return;
    this.lastBondTime = now;

    const updated = addLeadPartnerBond(this.scene.registry, 6);
    if (!updated) return;

    sfxConfirm(this.scene);
    const p = this.playerPos();
    const heart = this.scene.add.text(p.x, p.y - 30, updated.bond >= 80 ? '💛✨' : '💛', {
      fontSize: '15px',
    }).setOrigin(0.5).setDepth(320).setData('no3d', true);
    this.scene.tweens.add({
      targets: heart,
      y: p.y - 58,
      alpha: 0,
      duration: 850,
      ease: 'Cubic.Out',
      onComplete: () => heart.destroy(),
    });

    const pName = pokeNameEn(updated.name);
    const reactionsKo = [
      `${pName}(이)가 기쁜 듯이 어깨에 머리를 비볐다!`,
      `${pName}(이)가 발맞춰 걸으며 든든한 눈빛을 보낸다!`,
      `${pName}(이)가 상쾌한 바람을 맞으며 활기차게 몸을 흔들었다!`,
      `${pName}(이)가 수풀 사이에서 반짝이는 공작 재료를 물어왔다!`,
    ];
    const reactionsEn = [
      `${pName} happily nuzzled your shoulder!`,
      `${pName} walks proudly in step beside you!`,
      `${pName} shook off the breeze with bright eyes!`,
      `${pName} found a shiny crafting material nearby!`,
    ];
    const pick = Math.floor(Math.random() * reactionsKo.length);
    let bonusLine = t(
      `Partner Bond: ${updated.bond}/100 (75+ unlocks Battle Endure & Crit Awakening!)`,
      `파트너 유대감: ${updated.bond}/100 (75 이상 달성 시 배틀 기적 버티기·급소 각성!)`,
      `相棒の絆: ${updated.bond}/100 (75以上でバトル覚醒効果！)`,
    );
    if (pick === 3) {
      HisuiSurveySystem.addMaterial(this.scene.registry, 'apricorn', 1);
      bonusLine = t(`Found 🌰 Apricorn +1 · `, `🌰 규토리 +1 발견! · `, `🌰 ぼんぐり +1 · `) + bonusLine;
    }

    showHisuiToast(this.scene, {
      badge: t('BOND [Y]', '파트너 교감 [Y]', '相棒との絆 [Y]'),
      title: t(reactionsEn[pick], reactionsKo[pick], reactionsEn[pick]),
      subtitle: bonusLine,
      accent: 0xf4c856,
      holdMs: 2200,
    });
  }

  private openChronicleModal(initialSteleId?: string, firstReward = 0): void {
    const host = this.scene as unknown as { __onnuriChronicleOpen?: boolean };
    if (host.__onnuriChronicleOpen) return;
    host.__onnuriChronicleOpen = true;

    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    const root = this.scene.add.container(0, 0)
      .setScrollFactor(0)
      .setDepth(540)
      .setData('no3d', true);
    this.syncCameraOverlayTransform(root, 0, 0);

    const discovered = this.discoveredSteleSet();
    const list = ONNURI_LORE_STELES;
    let selectedIdx = Math.max(0, initialSteleId ? list.findIndex(s => s.id === initialSteleId) : 0);
    if (selectedIdx < 0) selectedIdx = 0;

    const dim = this.scene.add.rectangle(W / 2, H / 2, W, H, 0x040812, 0.78)
      .setInteractive()
      .setData('no3d', true);
    const card = this.scene.add.rectangle(W / 2, H / 2, 860, 520, 0x0f1b2e, 0.97)
      .setStrokeStyle(2.4, 0xe2b653, 0.95)
      .setData('no3d', true);
    const parchment = this.scene.add.rectangle(W / 2 + 125, H / 2 + 18, 550, 396, 0xf5edd9, 0.97)
      .setStrokeStyle(1.6, 0xc89e46, 0.9)
      .setData('no3d', true);

    const header = this.scene.add.text(W / 2 - 398, H / 2 - 234,
      t(
        `📜 Onnuri Eight-Province Chronicles (${discovered.size}/${list.length})`,
        `📜 온누리 팔도 비록 · 어사대 현장 수첩 (${discovered.size}/${list.length} 해독)`,
        `📜 オンヌリ八道秘録・御史台手帳 (${discovered.size}/${list.length})`,
      ),
      { fontSize: '18px', color: '#ffe89c', fontStyle: 'bold' },
    ).setData('no3d', true);

    const outbreak = ensureActiveOutbreak(this.scene.registry);
    const bondInfo = getLeadPartnerBond(this.scene.registry);
    const outbreakNode = outbreak ? REGION_NODES.find(n => n.scenes.includes(outbreak.sceneKey)) : undefined;
    const statusLine = this.scene.add.text(W / 2 - 398, H / 2 - 204,
      [
        outbreak
          ? t(
              `✨ Outbreak: ${pokeName(outbreak.dexKey)} @ ${outbreakNode?.name ?? outbreak.sceneKey} (${outbreak.caughtCount}/${outbreak.targetCount})`,
              `✨ 생태 대량발생: [${outbreakNode?.kr ?? outbreak.sceneKey}] ${pokeName(outbreak.dexKey)} (${outbreak.caughtCount}/${outbreak.targetCount})`,
              `✨ 大量発生: ${pokeName(outbreak.dexKey)} (${outbreak.caughtCount}/${outbreak.targetCount})`,
            )
          : '',
        bondInfo
          ? t(
              `💛 Partner Bond (${pokeNameEn(bondInfo.name)}): ${bondInfo.bond}/100 [Press Y on field]`,
              `💛 파트너 유대감 (${pokeNameEn(bondInfo.name)}): ${bondInfo.bond}/100 [필드에서 Y키로 교감]`,
              `💛 相棒の絆 (${pokeNameEn(bondInfo.name)}): ${bondInfo.bond}/100 [Yキー]`,
            )
          : '',
      ].filter(Boolean).join('   ·   '),
      { fontSize: '12px', color: '#9ee8ff', fontStyle: 'bold' },
    ).setData('no3d', true);

    const closeBtn = this.scene.add.text(W / 2 + 404, H / 2 - 236, isTouchDevice() ? t('✕ Close', '✕ 닫기', '✕ 閉じる') : t('✕ Close [ESC]', '✕ 닫기 [ESC]', '✕ 閉じる'), {
      fontSize: '15px', color: '#ffd584', backgroundColor: '#1b2d48', padding: { x: 14, y: 8 }, fontStyle: 'bold',
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setData('no3d', true);

    const contentTitle = this.scene.add.text(W / 2 - 126, H / 2 - 156, '', {
      fontSize: '17px', color: '#1b2538', fontStyle: 'bold', wordWrap: { width: 500 },
    }).setData('no3d', true);
    const contentBody = this.scene.add.text(W / 2 - 126, H / 2 - 108, '', {
      fontSize: '14.5px', color: '#263248', lineSpacing: 8, wordWrap: { width: 502, useAdvancedWrap: true },
    }).setData('no3d', true);
    const contentFooter = this.scene.add.text(W / 2 - 126, H / 2 + 178, '', {
      fontSize: '12.5px', color: '#8c2e22', fontStyle: 'bold',
    }).setData('no3d', true);

    root.add([dim, card, parchment, header, statusLine, closeBtn, contentTitle, contentBody, contentFooter]);

    const tabButtons: Phaser.GameObjects.Text[] = [];
    list.forEach((st, idx) => {
      const unlocked = discovered.has(st.id);
      const rowY = H / 2 - 166 + idx * 32;
      const btn = this.scene.add.text(
        W / 2 - 398,
        rowY,
        unlocked ? `📜 ${st.chapter}` : `🔒 ${st.chapter}`,
        {
          fontSize: '12.5px',
          color: unlocked ? '#fbf5e6' : '#7c8da6',
          backgroundColor: '#16263f',
          padding: { x: 9, y: 4 },
          fontStyle: 'bold',
        },
      ).setFixedSize(232, 26).setInteractive({ useHandCursor: true }).setData('no3d', true);
      btn.on('pointerdown', () => {
        selectedIdx = idx;
        sfxMove(this.scene);
        renderSelected(0);
      });
      tabButtons.push(btn);
      root.add(btn);
    });

    const renderSelected = (rewardJustEarned: number) => {
      const st = list[selectedIdx];
      const unlocked = discovered.has(st.id);
      tabButtons.forEach((b, i) => {
        b.setBackgroundColor(i === selectedIdx ? '#2c4a78' : '#16263f');
      });
      if (unlocked) {
        contentTitle.setText(t(st.titleEn, st.titleKo, st.titleJa));
        contentBody.setText(t(st.bodyEn.join('\n\n'), st.bodyKo.join('\n\n'), st.bodyJa.join('\n\n')));
        contentFooter.setText(
          rewardJustEarned > 0
            ? t(
                `✨ Deciphered! Royal Eosa Stipend +${formatMoney(rewardJustEarned)} & Crafting Materials +4`,
                `✨ 첫 해독 보수! 어사대 연구 장려금 +${formatMoney(rewardJustEarned)} · 옥돌/규토리 +4 획득`,
                `✨ 解読報酬！ +${formatMoney(rewardJustEarned)}`,
              )
            : t('✓ Recorded in your Onnuri Chronicle.', '✓ 온누리 팔도 비록에 영구 기록됨', '✓ 秘録に記録済み'),
        );
      } else {
        const hintNode = REGION_NODES.find(n => n.scenes.includes(st.sceneKey));
        contentTitle.setText(t('Undeciphered Ancient Stele', '미해독 고문서 비석', '未解読の古碑'));
        contentBody.setText(t(
          `An ancient granite monument awaits somewhere in ${hintNode?.name ?? st.sceneKey}.\n\nApproach the glowing jade stele on the field and press [E] to decipher its inscription.`,
          `[${hintNode?.kr ?? st.sceneKey}] 어딘가에 잠든 고문서 비석입니다.\n\n필드에서 빛나는 비석에 다가가 [E] 키를 누르면 고대의 기록을 해독하고 연구 장려금을 받을 수 있습니다.`,
          `【${hintNode?.ja ?? st.sceneKey}】のどこかに眠る石碑です。近づいて[E]で解読できます。`,
        ));
        contentFooter.setText('');
      }
    };

    renderSelected(firstReward);

    const close = () => {
      host.__onnuriChronicleOpen = false;
      escKey?.off('down', close);
      root.destroy(true);
    };
    closeBtn.on('pointerdown', close);
    dim.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (Math.abs(ptr.x - W / 2) > 432 || Math.abs(ptr.y - H / 2) > 262) close();
    });
    const escKey = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    escKey?.once('down', close);
  }

  private onPostUpdate(_time: number, deltaMs: number): void {
    if (!this.alive) return;
    const dt = Math.min(0.08, Math.max(0.001, deltaMs / 1000));
    if (performanceProfile().mobile) {
      this.particleStepAccum += dt;
      if (this.particleStepAccum >= 0.032) {
        this.updateParticles(this.particleStepAccum);
        this.particleStepAccum = 0;
      }
    } else {
      this.updateParticles(dt);
    }

    if (this.steleDef && this.stelePos && this.stelePrompt) {
      if (this.isBusy()) {
        this.stelePrompt.setVisible(false);
      } else {
        const p = this.playerPos();
        const near = Math.hypot(p.x - this.stelePos.x, p.y - this.stelePos.y) < TILE * 1.85;
        if (near) {
          const read = this.discoveredSteleSet().has(this.steleDef.id);
          const touch = isTouchDevice();
          this.stelePrompt
            .setText(
              touch
                ? (read
                  ? t('📜 Tap or [A] Read Onnuri Stele', '📜 터치 또는 [A] 팔도 비록 비석 읽기', '📜 タップで石碑を読む')
                  : t('✨ Tap or [A] Decipher Ancient Stele!', '✨ 터치 또는 [A] 고문서 비석 해독하기!', '✨ タップで古碑を解読！'))
                : (read
                  ? t('📜 [E] Read Onnuri Stele · [J] All Chronicles', '📜 [E] 팔도 비록 비석 읽기 · [J] 전체 열람', '📜 [E] 石碑を読む')
                  : t('✨ [E] Decipher Ancient Onnuri Stele!', '✨ [E] 온누리 고문서 비석 해독하기!', '✨ [E] 古碑を解読する！')),
            )
            .setVisible(true);
        } else {
          this.stelePrompt.setVisible(false);
        }
      }
    }
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncBattleLeadBond, this);
    this.particleGfx?.destroy();
    this.steleMarker?.destroy(true);
    this.stelePrompt?.destroy();
  }
}

export function installOnnuriImmersionSuite(game: Phaser.Game): void {
  const controllers = new WeakMap<Phaser.Scene, SceneImmersionController>();
  const lastAnnouncedNode = { id: '' };

  // Listen for field catches to advance Mass Outbreak Royal Eosa Directives!
  game.events.on('onnuri:field-catch', (ev: { sceneKey: string; dexKey: string; isOutbreak?: boolean }) => {
    const reg = game.registry;
    addLeadPartnerBond(reg, 2);
    const cur = reg.get('onnuriActiveOutbreak') as ActiveOutbreak | undefined;
    if (!cur || cur.sceneKey !== ev.sceneKey) return;
    if (cur.dexKey !== ev.dexKey && !ev.isOutbreak) return;
    cur.caughtCount++;
    if (cur.caughtCount >= cur.targetCount) {
      Inventory.addMoney(reg, cur.rewardMoney);
      HisuiSurveySystem.addMaterial(reg, 'smoke_bomb', 2);
      HisuiSurveySystem.addMaterial(reg, 'tumblestone', 3);
      reg.remove('onnuriActiveOutbreak');
      ensureActiveOutbreak(reg);
      const active = game.scene.getScene(ev.sceneKey);
      if (active && active.scene.isActive()) {
        sfxItemGet(active);
        showHisuiToast(active, {
          badge: t('DIRECTIVE CLEAR!', '어사대 조사 완수!', '調査達成！'),
          title: t(
            `Outbreak Survey Complete! Earned ${formatMoney(cur.rewardMoney)}!`,
            `대량발생 생태 조사 완수! 포상금 ${formatMoney(cur.rewardMoney)} · 연막탄+2 · 옥돌+3 획득!`,
            `大量発生調査完了！報酬 ${formatMoney(cur.rewardMoney)} を獲得！`,
          ),
          subtitle: t(
            'A new Mass Outbreak report has been posted in your [J] Chronicle!',
            '새로운 지역의 생태 대량발생 특보가 [J] 어사대 수첩에 갱신되었습니다!',
            '新たな大量発生情報が[J]手帳に更新されました！',
          ),
          accent: 0x52e0a4,
          holdMs: 3200,
        });
      }
    } else {
      reg.set('onnuriActiveOutbreak', { ...cur });
    }
  });

  let stepTick = 0;
  const attach = () => {
    for (const rawScene of game.scene.getScenes(true)) {
      const key = rawScene.scene.key;
      if (key === 'TitleScene' || key === 'IntroScene' || key === 'GenderSelectScene'
        || key === 'StarterSelectScene' || key === 'MenuScene' || key === 'PokedexScene'
        || key === 'PostBattleRewardScene' || key === 'EvolutionScene' || key === 'ShopScene') {
        continue;
      }
      if (controllers.get(rawScene)?.alive) continue;

      const isBattle = key === 'WildBattleScene' || key === 'TrainerBattleScene'
        || key === 'GymLeaderBattleScene' || key === 'RivalBattleScene';
      const host = rawScene as ImmersionHostScene;
      if (!isBattle) {
        const cam = host.cameras?.main;
        const follow = (cam as (Phaser.Cameras.Scene2D.Camera & { _follow?: unknown }) | undefined)?._follow;
        if (!cam || (!host.playerG && !follow)) continue;
      }
      controllers.set(rawScene, new SceneImmersionController(host, lastAnnouncedNode));
    }
  };

  game.events.on(Phaser.Core.Events.READY, attach);
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    if ((++stepTick % 6) === 0) attach();
  });
}
