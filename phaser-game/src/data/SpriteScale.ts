import { customPokemonStage } from './CustomBattle';
import offlineBundleJson from './pokemon-offline.json';

/**
 * Battle display-size multiplier for physically-large Pokémon. All sprites are
 * normally fit to the same on-screen size; these get scaled up so leviathans,
 * towering totems and legendaries actually look big. 1 = normal.
 *
 * Keyed by sprite key (the battle texture key). Add or tune entries freely.
 */
export const SPRITE_SCALE: Record<string, number> = {
  // ── Huge ──
  arctorodon:   1.75,   // Rock/Ice leviathan
  daejangseung: 1.55,   // towering totem-of-totems
  // ── Legendaries / very large ──
  hwanwoong:    2.05,
  nabihalmang:  1.45,
  'nosdan-sovereign': 1.4,
  poongbaek:    1.35,
  woosa:        1.35,
  woonsa:       1.35,
  // ── Tuned-down designs ──
  // Stone swift: a small first-form bird. 0.18 over-corrected the old 0.72 and
  // left a 35px speck in battle; this keeps it clearly small but readable.
  disguijar:    0.6,
  vipour:       0.6,   // shrink the starter to 60%
  bosongnun:    0.72,  // small snow spirit; keep both GLB and 2D fallback compact
  // ── Big final-stage designs ──
  snoqueen:     1.24,  // final-stage snow sovereign (> luninari)
  thanatoat:    1.32,
  feldaconda:   1.32,
  seuphaisin:   1.3,
  honutomb:     1.25,
  banderado:    1.30,
  beardiedragon: 1.32,
  liondance:    1.24,
  moransae:     1.25,
  mperodactyl:  1.52,
  longroffe:    1.34,
  noeryong:     1.09,
  palossandx:   1.36,
  komodread:    1.25,
  yeomtaeja:    0.78,  // mid-stage flame prince was oversized at 1.5×
  namsoon:      1.4,
  // ── Mid-stage starters — larger than stage-1, smaller than final stage ──
  scorpent:     1.14,
  munklift:     1.14,
  onnujang:     1.14,
  pipetiger:     1.2,   // flame-king tiger: its 3D GLB frequently falls back to 2D,
                        //                   and the old 0.675 made that fallback tiny
  tyranitar:     1.45,
  garchomp:      1.45,
  palmcockatoo: 2.2,   // large crest/body; clears the 3D size-bias floor visibly
  ssangdungori: 0.90,  // stage-1 twin ducklings (< evolved ampere)
  ampere:       1.18,
};

/** PokéAPI species use different texture prefixes depending on whether they are
 * wild, owned, or trainer-controlled. Keep physical size consistent across all
 * of those forms instead of maintaining three aliases for every large species. */
const NUMERIC_SPECIES_SCALE: Record<number, number> = {
  42: 1.38,   // Golbat (골뱃)
  62: 0.88,   // Poliwrath (강챙이 — trimmed another 20% for battle)
  67: 1.40,   // Machoke (근육몬)
  68: 1.58,   // Machamp (괴력몬)
  76: 1.12,   // Golem (딱구리 — trimmed from oversized boulder)
  82: 1.06,   // Magneton (레어코일 — enlarged above Magnemite)
  95: 2.10,   // Onix — 1.4× larger than the former 1.50 battle presentation
  112: 1.52,  // Rhydon (코뿌리)
  120: 1.06,  // Staryu (별가사리 — enlarged, < Starmie)
  121: 1.16,  // Starmie (아쿠스타 — slightly enlarged, > Staryu)
  128: 1.38,  // Tauros (켄타로스 — restored full bull stature)
  130: 1.50,  // Gyarados (갸라도스)
  131: 1.18,  // Lapras (라프라스 — trimmed from oversized presentation)
  143: 1.58,  // Snorlax (잠만보)
  149: 1.52,  // Dragonite (망나뇽)
  184: 1.12,  // Azumarill (마릴리 — enlarged)
  208: 1.55,  // Steelix (강철톤 — imposing without clipping top of mobile frame)
  212: 1.42,  // Scizor (핫삼)
  217: 1.22,  // Ursaring (링곰 — reduced ~25%)
  226: 1.26,  // Mantine (만타인 — slightly reduced)
  230: 1.44,  // Kingdra (킹드라 — enlarged from undersized borrowed shrink)
  248: 1.58,  // Tyranitar (마기라스)
  297: 1.38,  // Hariyama (하리뭉 — slightly reduced)
  306: 1.40,  // Aggron
  308: 1.32,  // Medicham (요가램)
  321: 1.75,  // Wailord
  350: 1.56,  // Milotic (밀로틱)
  373: 1.16,  // Salamence (보만다 — trimmed from oversized airborne span)
  376: 1.16,  // Metagross (메타그로스 — reduced 25% from 1.54)
  384: 1.65,  // Rayquaza (레쿠쟈 — imposing coiled legendary stature)
  395: 1.48,  // Empoleon (엠페르트 — 1.7 m final-stage starter)
  398: 0.98,  // Staraptor (찌르호크 — reduced 30% from 1.40)
  407: 1.04,  // Roserade (로즈레이드 — slightly enlarged)
  429: 1.06,  // Mismagius (무우마직 — slightly enlarged)
  430: 0.92,  // Honchkrow (돈크로우 — reduced 30% from 1.32)
  437: 1.16,  // Bronzong (동탁군 — trimmed wide bronze bell)
  215: 0.72,  // Sneasel (포푸니 0.9m — < 포푸니라)
  445: 1.45,  // Garchomp
  448: 0.94,  // Lucario (루카리오 1.2m — reduced ~30% with Weavile tier)
  452: 0.99,  // Drapion (드래피온 — reduced 20% from 1.24)
  460: 1.26,  // Abomasnow (눈설왕 — reduced ~20%)
  461: 0.84,  // Weavile (포푸니라 1.1m — reduced 30% from 1.19)
  462: 1.14,  // Magnezone (자포코일 — > enlarged Magneton)
  464: 1.85,  // Rhyperior (거대코뿌리)
  465: 1.40,  // Tangrowth (덩쿠림보)
  469: 1.04,  // Yanmega (메가자리 — reduced 30% from 1.49)
  472: 1.36,  // Gliscor (글라이온)
  473: 1.38,  // Mamoswine (맘모꾸리 — reduced ~20%)
  475: 1.34,  // Gallade (엘레이드)
  483: 1.60,  // Dialga
  484: 1.55,  // Palkia
  486: 1.60,  // Regigigas
  526: 1.52,  // Gigalith (기가이어스)
  530: 1.45,  // Excadrill (몰드류)
  534: 1.58,  // Conkeldurr (노보청)
  553: 1.46,  // Krookodile (악비아르)
  612: 1.52,  // Haxorus (액스라이즈)
  614: 1.34,  // Beartic (툰베어 — reduced ~20%)
  625: 1.40,  // Bisharp (절각참)
  628: 1.00,  // Braviary (워글 — 70% of prior size)
  646: 1.55,  // Kyurem
  699: 1.58,  // Aurorus (아마루르가 — tall without top-clipping)
  901: 1.44,  // Ursaluna (다투곰)
  911: 1.48,  // Skeledirge (라우드본)
  914: 1.44,  // Quaquaval (웨이니발)
};

/** Battle-only enlargement requested for Garchomp. Companion sizing continues
 * to use its Pokédex height and is intentionally unaffected. */
export const GARCHOMP_BATTLE_MULTIPLIER = 1.5;

/** Real-species height (decimetres), seeded offline and extended when PokéAPI
 *  species are fetched. This keeps official Pokémon at a recognisable relative
 *  scale even on the first frame of an offline/mobile session. */
// Seed physical sizes from the offline roster so an already-caught Pokémon is
// sized correctly before any asynchronous PokéAPI request runs. Online data can
// still extend/refresh this registry through registerSpeciesHeight().
const OFFLINE_HEIGHTS = (offlineBundleJson as unknown as {
  pokemon: Record<string, { id: number; heightDm?: number }>;
}).pokemon;
const SPECIES_HEIGHT_DM = new Map<number, number>(
  Object.values(OFFLINE_HEIGHTS)
    .filter(entry => Number.isFinite(entry.heightDm) && (entry.heightDm ?? 0) > 0)
    .map(entry => [entry.id, entry.heightDm!] as [number, number]),
);
export function registerSpeciesHeight(id: number, heightDm: number): void {
  if (id > 0 && heightDm > 0) SPECIES_HEIGHT_DM.set(id, heightDm);
}

/** Compress a real height (metres) into a battle-size multiplier. A ~1 m Pokémon
 *  sits near 1.15 (a small readability lift so API mons aren't dwarfed by the
 *  authored roster); giants and tiny bugs fan out around it on a gentle curve,
 *  clamped so a stray leviathan can't overflow the stage. Species with an explicit
 *  NUMERIC_SPECIES_SCALE entry keep that authored value instead. */
function heightScale(heightM: number): number {
  const base = Math.min(1.7, Math.max(0.78, 1.15 * Math.pow(heightM, 0.4)));
  // Pull the ~0.8m–1.25m Weavile stature band down ~28–30% so human-waist-sized
  // creatures don't tower like 1.8m apex beasts in battle.
  if (heightM >= 0.65 && heightM <= 1.45) {
    const t = 1 - Math.min(1, Math.abs(heightM - 1.05) / 0.45);
    return base * (1 - 0.28 * t);
  }
  return base;
}

/** Display-size multiplier for a battle sprite key (default 1). */
export function spriteScale(key: string | undefined): number {
  if (!key) return 1;
  const authored = SPRITE_SCALE[key];
  if (authored) return authored;
  const numeric = key.match(/(?:^|[-_])(\d+)$/)?.[1];
  if (!numeric) return 1;
  const id = Number(numeric);
  if (NUMERIC_SPECIES_SCALE[id]) return NUMERIC_SPECIES_SCALE[id];
  const dm = SPECIES_HEIGHT_DM.get(id);
  return dm ? heightScale(dm / 10) : 1;
}

/** Small readability lift for authored 2D Pokémon art in battle and hatch UI. */
export const BATTLE_2D_SPRITE_BOOST = 1.1;

// 2D-only sizing keeps small first forms compact and lets final/legendary
// silhouettes carry the same visual authority as real-species artwork. These
// values do not alter a shipped GLB's normalized 3D height.
const CUSTOM_STAGE_2D_SCALE: Readonly<Record<number, number>> = {
  1: 0.90,
  2: 1.08,
  3: 1.24,
  4: 1.38,
};

const BATTLE_2D_OVERRIDES: Readonly<Record<string, number>> = {
  // Preserve the requested 1.5× enlargement in the non-3D battle fallback.
  '445': NUMERIC_SPECIES_SCALE[445] * GARCHOMP_BATTLE_MULTIPLIER,
  // These official-model species were also reported as undersized/oversized. Keep
  // the emergency 2D path in step with their authored 3D stage presence.
  '10': 0.72,  // 캐터피 (0.3m)
  '13': 0.72,  // 뿔충이 (0.3m)
  '16': 0.74,  // 구구 (0.3m)
  '19': 0.74,  // 꼬렛 (0.3m)
  '21': 0.74,  // 깨비참 (0.3m)
  '25': 0.78,  // 피카츄 (0.4m)
  '67': 1.40,  // 근육몬
  '68': 1.58,  // 괴력몬
  '75': 1.06,  // 데구리 (< 딱구리 1.12)
  '76': 1.12,  // 딱구리
  '81': 0.74,  // 코일 (0.3m)
  '82': 1.06,  // 레어코일 (< 자포코일)
  '90': 0.74,  // 셀러 (0.3m)
  '128': 1.38, // 켄타로스
  '131': 1.18, // 라프라스
  '132': 0.74, // 메타몽 (0.3m)
  '147': 1.04, // 미뇽
  '148': 1.34, // 신뇽 (< 망나뇽 1.52)
  '208': 1.55, // 강철톤
  '217': 1.22, // 링곰
  '220': 0.76, // 꾸꾸리 (0.4m)
  '230': 1.44, // 킹드라
  '306': 1.87, // 보스로라 — reduce the reported 2.80 presentation by 1.5×
  '350': 1.56, // 밀로틱
  '373': 1.16, // 보만다
  '395': 1.50, // 엠페르트 — 1.7 m final-evolution starter
  '406': 0.70, // 꼬몽울 (0.2m)
  '407': 1.04, // 로즈레이드
  '429': 1.06, // 무우마직
  '430': 0.92, // 돈크로우 — reduced 30% from 1.32
  '437': 1.16, // 동탁군
  '452': 0.99, // 드래피온 — reduced 20% from 1.24
  '215': 0.70, // 포푸니 (0.9m < 포푸니라)
  '448': 0.94, // 루카리오 (1.2m — reduced ~30%)
  '460': 1.26, // 눈설왕
  '461': 0.84, // 포푸니라 (1.1m — reduced 30%)
  '462': 1.14, // 자포코일 (> 레어코일)
  '469': 1.04, // 메가자리 — reduced 30%
  '903': 0.67, // 포푸니크 (1.3m > 포푸니)
  '464': 1.85, // 거대코뿌리
  '473': 1.38, // 맘모꾸리
  '479': 0.76, // 로토무 (0.3m)
  '527': 0.76, // 또르박쥐 (0.4m)
  '530': 1.45, // 몰드류
  '534': 1.58, // 노보청
  '614': 1.34, // 툰베어
  '628': 1.00, // 워글
  '635': 1.80, // 삼삼드래
  '699': 1.58, // 아마루르가
  '730': 1.65, // 누리레느
  waterdeer: 0.82, // 고라니 — compact water deer despite stage-4 legendary flag
  munkain: 0.76,
  onnurian: 0.76,
  ivelon: 0.78,
  bookbug: 0.82,
  cerrapin: 0.84,
  // The high-resolution fallback has a tall, narrow silhouette and read too
  // small beside the final-stage starter models.
  banderado: 1.44,
  beardiedragon: 1.38,
  feldaconda: 1.40,
  thanatoat: 1.40,
  // Orchard matriarch: preserve her broad crown/robe at final-stage scale.
  secommamma: 1.30,
  // The broad turtle-ship art was being fitted as a normal stage-two creature,
  // leaving the emergency 2D presentation much smaller than its armoured body.
  turtleship: 1.46,
  // On mobile these two frequently fall back to 2D — nabihalmang is gated off the
  // mobile GLB allowlist entirely, and yeomtaeja's GLB often fails to decode — so
  // their flat art must read at roughly the same on-screen size as the 3D model
  // it stands in for, not the small stage-fit the raw sprite scale produced.
  yeomtaeja:  1.55,   // 염태자 — 3D scale is 0.78, but the 2D fit reads far smaller
  hwanwoong:  2.05,   // 환웅 — towering divine sovereign stature
  nabihalmang: 2.0,   // 나비할망 — legendary moth; the 1.45 fit looked tiny on phones
  // Final-stage designs whose 2D art was reading undersized in battle.
  pipetiger:  1.6,    // 염흥왕 — flame king; its GLB often falls back to 2D, which was small
  palossandx: 1.4,    // 사다이스 — stage-two fit (~1.19) was too small for its bulk
  dracoelido: 1.6,    // 방패공룡 — Rock/Dragon shield saurian; stage-three fit was too small
  dracopaia: 1.55,    // 창해미르 — broad final-stage sea dragon
  mperodactyl: 1.56,  // 해남익룡 — enlarged player/enemy battle presentation
  longroffe: 1.36,    // 길어프 — enlarged tall giraffe silhouette
};

function canonicalSpriteKey(key: string): string {
  return key.toLowerCase().replace(/^(?:(?:dex|wild|enemy|foe|ally|player|te|api|gym|owned)-)+/, '');
}

/**
 * Final 3D size policy shared by battle and overworld followers.
 *
 * 2D art used to be the only size reference, so a handful of deliberately
 * enlarged sprites could turn their newer volumetric models into screen-sized
 * creatures. Keep ordinary authored differences, trim only known exceptions,
 * and cap the remaining extremes without changing their 2D UI presentation.
 */
const BATTLE_3D_SIZE_OVERRIDES: Readonly<Record<string, number>> = {
  // Its GLB is 2.3× longer than it is tall, so at the old 0.72 it measured three
  // world units nose-to-tail; the later 0.18 shrank it to a 35px speck. 0.45
  // gives the body mass of an ordinary small first-form bird.
  disguijar: 0.45,
  // The long beak and swept-back wings occupy far more screen width than the
  // model's normalized height suggests. Keep this small first form compact.
  kingfisher: 0.68,
  // Borrowed official models normally receive a global 0.6 reduction in the
  // battle mirror, while Math.max(1, ...) previously clamped tiny 0.2–0.5 m
  // species up to 0.60 (1.15 m). Calibrate tiny base forms, mid evolutions,
  // wide-wingspan flyers, and towering bosses to canonical proportions.
  '10': 0.44,  // 캐터피 (0.3m)
  '13': 0.44,  // 뿔충이 (0.3m)
  '16': 0.46,  // 구구 (0.3m)
  '19': 0.46,  // 꼬렛 (0.3m)
  '21': 0.46,  // 깨비참 (0.3m)
  '25': 0.50,  // 피카츄 (0.4m)
  '35': 0.56,  // 삐삐 (0.6m)
  '41': 0.56,  // 주뱃 (< 골뱃)
  '42': 1.10,  // 골뱃 — counter 3.2× wide-wingspan MAX_SPAN shrink (normY=0.31)
  '43': 0.52,  // 뚜벅쵸 (0.5m)
  '55': 0.96,  // 골덕 (1.7m)
  '56': 0.46,  // 망키 (0.5m)
  '57': 0.61,  // 성원숭 (1.0m)
  '62': 0.68,  // 강챙이 — trimmed ~21% in battle (wide round torso)
  '66': 0.62,  // 알통몬 (< 근육몬)
  '67': 1.12,  // 근육몬 — counter 0.6 borrowed-model shrink
  '68': 1.26,  // 괴력몬 — imposing 4-armed champion brawler
  '73': 0.96,  // 독파리 (1.6m)
  '74': 0.43,  // 꼬마돌 (0.4m < 데구리 < 딱구리)
  '75': 0.58,  // 데구리 (1.0m)
  '76': 0.86,  // 딱구리 — compact heavy boulder (was oversized at 1.16)
  '80': 0.96,  // 야도란 (1.6m)
  '81': 0.40,  // 코일 (0.3m < 레어코일 < 자포코일)
  '82': 0.68,  // 레어코일 (1.0m — enlarged noticeably)
  '90': 0.46,  // 셀러 (0.3m < 파르셀)
  '91': 0.96,  // 파르셀 (1.5m)
  '93': 0.86,  // 고우스트 (1.6m)
  '94': 0.98,  // 팬텀 (1.5m)
  '98': 0.48,  // 크랩 (0.4m)
  '106': 0.96, // 시라소몬 (1.5m)
  '111': 0.76, // 뿔카노 (< 코뿌리 < 거대코뿌리)
  '112': 1.22, // 코뿌리
  '118': 0.46, // 콘치 (0.6m)
  '119': 0.64, // 왕콘치 (1.3m)
  '120': 0.60, // 별가사리 (0.8m — enlarged noticeably, < 아쿠스타)
  '121': 0.70, // 아쿠스타 (1.1m — enlarged slightly, > 별가사리)
  '126': 0.66, // 마그마 (1.3m)
  '128': 1.06, // 켄타로스 — full charging bull stature (was tiny at 0.69)
  '129': 0.56, // 잉어킹 (0.9m)
  '130': 1.16, // 갸라도스 — imposing without clipping top of mobile frame
  '131': 0.94, // 라프라스 — balanced plesiosaur bulk (was oversized at 1.26)
  '132': 0.46, // 메타몽 (0.3m)
  '143': 1.30, // 잠만보
  '147': 0.66, // 미뇽 (< 신뇽 < 망나뇽)
  '148': 0.96, // 신뇽
  '149': 1.24, // 망나뇽
  '163': 0.54, // 부우부 (0.7m < 야부엉)
  '164': 0.90, // 야부엉 (1.6m)
  '171': 0.61, // 랜턴 (1.2m)
  '179': 0.54, // 메리프 (0.6m)
  '184': 0.70, // 마릴리 (0.8m — enlarged noticeably)
  '185': 0.59, // 꼬지모 (1.2m)
  '195': 0.94, // 누오 (1.4m)
  '196': 0.54, // 에브이 (0.9m)
  '197': 0.56, // 블래키 (1.0m)
  '198': 0.52, // 니로우 (0.5m < 돈크로우)
  '200': 0.50, // 무우마 (0.7m < 무우마직)
  '207': 0.56, // 글라이거 (< 글라이온)
  '208': 1.16, // 강철톤 — imposing reared serpent with full head clearance on mobile
  '211': 0.52, // 침바루 (0.5m < 장침바루)
  '212': 1.12, // 핫삼
  '215': 0.48, // 포푸니 (< 포푸니라/포푸니크)
  '217': 0.98, // 링곰 — reduced 25% from 1.30
  '220': 0.46, // 꾸꾸리 (0.4m < 메꾸리 < 맘모꾸리)
  '221': 0.59, // 메꾸리 (1.1m)
  '224': 0.55, // 대포무노 (0.9m)
  '226': 1.02, // 만타인 — slightly reduced (> 타만타 0.62)
  '227': 0.98, // 무장조 (1.7m)
  '228': 0.56, // 델빌 (0.6m < 헬가)
  '229': 0.94, // 헬가 (1.4m)
  '230': 1.12, // 킹드라 — majestic sea dragon (was undersized at 0.76)
  '234': 0.94, // 노라키 (1.4m)
  '237': 0.88, // 카포에라 (1.4m)
  '241': 0.62, // 밀탱크 (1.2m)
  '246': 0.56, // 애버라스 (0.6m < 마기라스)
  '248': 1.28, // 마기라스
  '261': 0.52, // 포챠나 (0.5m)
  '264': 0.54, // 직구리 (0.5m)
  '272': 0.98, // 로파파 (1.5m)
  '278': 0.45, // 갈모매 (0.6m < 패리퍼)
  '279': 0.62, // 패리퍼 (1.2m)
  '282': 0.96, // 가디안 (1.6m)
  '297': 1.12, // 하리뭉 — slightly reduced from 1.30
  '302': 0.52, // 깜까미 (0.5m)
  '305': 0.74, // 갱도라 (< 보스로라)
  '306': 1.00, // 보스로라 — reduce the reported 1.50 presentation by 1.5×
  '308': 0.96, // 요가램 — counter wide-stance MAX_SPAN shrink
  '315': 0.42, // 로젤리아 (0.3m < 로즈레이드)
  '319': 1.04, // 샤크니아 (1.8m)
  '320': 1.08, // 고래왕자 (2.0m)
  '330': 1.08, // 플라이곤 (2.0m)
  '333': 0.43, // 파비코 (0.4m < 파비코리)
  '334': 0.63, // 파비코리 (1.1m)
  '340': 0.58, // 메깅 (0.9m)
  '350': 1.24, // 밀로틱 — graceful coiled sea serpent
  '354': 0.59, // 다크펫 (1.1m)
  '356': 0.96, // 미라몽 (1.6m)
  '359': 0.62, // 앱솔 (1.2m)
  '361': 0.46, // 눈꼬마 (< 얼음귀신/눈여아)
  '362': 0.96, // 얼음귀신 (1.5m)
  '373': 0.90, // 보만다 — balanced airborne dragon (was oversized at 1.24)
  '376': 0.93, // 메타그로스 — reduced 25% from 1.24
  '381': 1.08, // 라티오스 (2.0m)
  '384': 1.34, // 레쿠쟈 — thickened coiled sky-dragon stature
  '389': 1.18, // 토대부기 (2.2m)
  '395': 1.12, // 엠페르트 — counter 0.6 borrowed-model shrink so final starter stands at natural height
  '398': 0.80, // 찌르호크 — reduced 30% from 1.14
  '400': 0.55, // 비버통 (1.0m)
  '406': 0.42, // 꼬몽울 (0.2m)
  '407': 0.64, // 로즈레이드 (0.9m — slightly enlarged, > 로젤리아)
  '411': 0.94, // 바리톱스 (1.3m)
  '425': 0.43, // 흔들풍손 (0.4m < 둥실라이드)
  '426': 0.63, // 둥실라이드 (1.2m)
  '429': 0.66, // 무우마직 (0.9m — slightly enlarged, > 무우마)
  '430': 0.70, // 돈크로우 — reduced 30% from 1.00 (> 니로우 0.52)
  '435': 0.58, // 스컹탱크 (1.0m)
  '436': 0.52, // 동미러 (0.5m < 동탁군)
  '437': 0.92, // 동탁군 — balanced bronze bell (2.34× width was oversized at 1.38)
  '447': 0.45, // 리오르 (0.7m < 루카리오)
  '448': 0.67, // 루카리오 — counter 0.6 borrowed shrink
  '452': 0.87, // 드래피온 — reduced 20% from 1.09
  '454': 0.96, // 독개굴 (1.3m — counter wide stance shrink)
  '458': 0.62, // 타만타 (< 만타인)
  '459': 0.66, // 눈쓰개 (< 눈설왕)
  '460': 1.02, // 눈설왕 — reduced 20% from 1.28
  '461': 0.60, // 포푸니라 (1.1m > 포푸니)
  '462': 0.74, // 자포코일 (> 레어코일 0.68)
  '464': 1.32, // 거대코뿌리 — imposing stature (mobile top headroom clamped in BattleMirror)
  '465': 1.06, // 덩쿠림보 — counter 0.6 borrowed shrink
  '469': 0.76, // 메가자리 — reduced 30% from 1.08
  '471': 0.55, // 글레이시아 (0.8m)
  '472': 1.10, // 글라이온 — counter wide-wingspan MAX_SPAN shrink
  '473': 1.07, // 맘모꾸리 — reduced 20% from 1.34
  '475': 0.96, // 엘레이드 — counter arm-blade MAX_SPAN shrink
  '478': 0.64, // 눈여아 (1.3m)
  '479': 0.48, // 로토무 (0.3m)
  '508': 0.63, // 바랜드 (1.2m)
  '525': 0.78, // 암트르 (< 기가이어스)
  '526': 1.22, // 기가이어스
  '527': 0.48, // 또르박쥐 (0.4m)
  '529': 0.48, // 두더류 (0.3m < 몰드류)
  '530': 1.12, // 몰드류 — counter 0.7 m Pokédex + 0.6 borrowed shrink (was 0.60)
  '534': 1.26, // 노보청 — heavy twin-concrete-pillar brawler
  '553': 1.16, // 악비아르
  '560': 0.60, // 곤율거니 (1.1m)
  '584': 0.63, // 배바닐라 (1.3m)
  '586': 1.04, // 바라철록 (1.9m)
  '593': 1.10, // 탱탱겔 (2.2m)
  '612': 1.22, // 액스라이즈
  '613': 0.52, // 코고미 (0.5m < 툰베어)
  '614': 1.07, // 툰베어 — reduced 20% from 1.34
  '615': 0.62, // 프리지오 (1.1m)
  '625': 1.12, // 절각참
  '626': 1.00, // 버프론 (1.6m)
  '628': 0.80, // 워글 — 70% of former 1.14 size
  '630': 0.66, // 버랜지나 (1.2m — counter wide wingspan shrink)
  '635': 1.25, // 삼삼드래
  '699': 1.18, // 아마루르가 — tall tundra sauropod with mobile top clearance
  '701': 0.54, // 루차불 (0.8m)
  '706': 1.55, // 미끄래곤 (2.0m) — 1.10 read too small in battle (user report)
  '730': 1.18, // 누리레느
  '901': 1.08, // 다투곰
  '902': 0.66, // 대쓰여너 (1.2m)
  '903': 0.94, // 포푸니크 (1.3m > 포푸니)
  '904': 1.04, // 장침바루 (2.5m > 침바루)
  '905': 0.98, // 러브로스 (1.6m)
  '911': 1.18, // 라우드본
  '912': 0.45, // 꾸왁스 (0.5m < 아꾸왁 < 웨이니발)
  '913': 0.61, // 아꾸왁 (1.2m)
  '914': 1.14, // 웨이니발
  // Original species 2D-to-3D proportional & evolution-chain calibrations
  munklift: 1.00,
  scorpent: 1.00,
  onnujang: 1.00,
  banderado: 1.24,
  feldaconda: 1.20,
  arctorodon: 1.22,
  beardiedragon: 1.18,
  daejangseung: 1.32,
  liondance: 1.08,
  moransae: 1.08,
  noeryong: 1.01,
  palossandx: 1.26,
  snoqueen: 1.10,
  ssangdungori: 0.76,
  ampere: 1.04,
  gatnannu: 0.72,
  danachungi: 0.88,
  nabiguni: 1.08,
  ivelon: 1.12,
  bookbug: 1.02,
  cerrapin: 1.00,
  dracopaia: 1.30,
  hwanwoong: 1.44,   // 환웅 — noticeably taller divine stature above the generic 1.25 cap
  mperodactyl: 1.56, // 해남익룡 — commanding pterosaur stature on player and enemy sides
  longroffe: 1.24,   // 길어프 — enlarged tall giraffe stature (> ssaktrin)
  waterdeer: 0.68, // 고라니 — compact deer (tall ears previously inflated stage-4 height)
};
const COMPANION_3D_HEIGHT_OVERRIDES: Readonly<Record<string, number>> = {
  // 돌제비(기존 0.13 -> 2배 0.26) & 물총새(기존 0.52 -> 50% 축소 0.26): explicit world-unit follower heights.
  disguijar: 0.26,
  kingfisher: 0.26,
  // 수달무당's robes and tail made the generic middle-stage height read like
  // a small first form beside the trainer.
  ottermudang: 0.70,
  // Starter families live in StarterData rather than CustomBattle's stage
  // table, so state their follower ladder here explicitly.
  munkain: 0.44,
  munklift: 0.58,
  banderado: 1.24,
  vipour: 0.44,
  scorpent: 0.58,
  feldaconda: 0.78,
  onnurian: 0.44,
  onnujang: 0.58,
  thanatoat: 1.02,
  pipetiger: 1.66,
  // Official species 3D companion height calibrations (protagonist ≈ 1.10).
  '62': 0.52,
  '67': 0.96,
  '68': 1.08,
  '74': 0.17,
  '75': 0.50,
  '76': 0.88,
  '81': 0.34,
  '82': 0.90,
  '112': 1.06,
  '120': 0.60,
  '121': 0.66,
  '126': 0.78,
  '128': 0.98,
  '130': 1.48,
  '131': 0.74,
  '147': 0.56,
  '148': 0.76,
  '149': 1.14,
  '184': 0.64,
  '208': 1.24,
  '215': 0.40,
  '217': 0.88,
  '226': 0.34,
  '230': 0.84,
  '248': 1.08,
  '278': 0.12,
  '297': 0.68,
  '306': 1.12,
  '330': 1.32,
  '350': 1.34,
  '356': 0.94,
  '359': 0.86,
  '373': 0.72,
  '376': 0.78,
  '384': 2.50,
  '389': 1.04,
  '395': 1.26,
  '398': 0.46,
  '407': 0.60,
  '411': 1.40,
  '429': 0.62,
  '430': 0.28,
  '435': 0.58,
  '437': 0.86,
  '448': 0.50,
  '452': 0.58,
  '460': 1.06,
  '461': 0.46,
  '462': 0.96,
  '464': 1.12,
  '469': 0.54,
  '473': 1.08,
  '475': 0.96,
  '479': 1.16,
  '508': 0.88,
  '526': 1.04,
  '530': 0.78,
  '534': 0.86,
  '553': 1.04,
  '612': 1.28,
  '614': 0.78,
  '628': 0.29,
  '630': 0.62,
  '635': 1.28,
  '699': 1.38,
  '706': 1.32,
  '730': 1.08,
  '770': 1.28,
  '901': 1.32,
  '903': 0.52,
  '911': 1.26,
  '914': 1.28,
  // Custom species 3D companion height calibrations.
  aroryong: 1.26,
  beardiedragon: 0.96,
  dracoelido: 1.30,
  dracopaia: 1.55,
  liondance: 1.04,
  longroffe: 1.38,
  moransae: 1.08,
  mperodactyl: 1.42,
  mugunga: 0.72,
  noeryong: 1.10,
  palossandx: 1.32,
  rideer: 0.74,
  silicutis: 1.24,
  snoqueen: 1.28,
  supiryeong: 0.78,
  thunderon: 0.78,
  tokkigongju: 1.06,
  turtleship: 1.34,
  waterdeer: 0.68,
  arctorodon: 1.02,
  daejangseung: 1.30,
  hwanwoong: 2.16,
  nabihalmang: 1.08,
  poongbaek: 0.78,
  woosa: 0.92,
  woonsa: 0.92,
};

/** Complete baseline for original Pokémon, whose Pokédex entries do not have
 * canonical real-world heights. Every custom species has one of these stages. */
const COMPANION_CUSTOM_STAGE_HEIGHT: Readonly<Record<number, number>> = {
  1: 0.44,
  2: 0.58,
  3: 0.74,
  4: 0.92,
};
const COMPANION_3D_YAW_OVERRIDES_DEG: Readonly<Record<string, number>> = {
  // Readable three-quarter presentation instead of a flat side silhouette.
  kingfisher: 24,
  // This local GLB's authored head points down -Z. Match the +Z convention in
  // follower mode as well as the manifest-corrected battle presentation.
  doribi: 180,
};
export const MAX_BATTLE_3D_SIZE_SCALE = 1.25;
const DEFAULT_OFFICIAL_COMPANION_CAP = 1.08;
export const MAX_COMPANION_3D_HEIGHT = 2.60;

/** Official species have Pokédex heights. Compress those measurements so
 * Caterpie and Wailord remain recognisably different without either vanishing
 * or blocking a city street. */
function officialCompanionHeight(heightDm: number): number {
  const heightM = Math.max(0.1, heightDm / 10);
  let target = 0.38 + 0.26 * Math.sqrt(heightM);
  if (heightM >= 0.75 && heightM <= 1.35) {
    const t = 1 - Math.min(1, Math.abs(heightM - 1.05) / 0.35);
    target *= (1 - 0.26 * t);
  }
  return Math.max(0.36, Math.min(DEFAULT_OFFICIAL_COMPANION_CAP, target));
}

/** Posed bounding size of a height-normalized GLB (y ≈ 1). */
export interface ModelExtent { x: number; y: number; z: number }

// Every GLB is normalized to the same HEIGHT, which is only a fair size
// reference for upright, compact bodies. A long quadruped, a serpent or a bird
// with a trailing tail is 2–4× longer than it is tall, so at equal height it
// filled several times the screen area of its neighbours (a stage-one puppy
// measured 3.8 world units nose-to-tail beside a 1.8-unit legendary), while
// pencil-thin upright designs looked undersized. Compare silhouette area
// instead and pull each model toward the roster's typical footprint.
const TYPICAL_SILHOUETTE = 0.95;
const MIN_SHAPE_SCALE = 0.55;
const MAX_SHAPE_SCALE = 1.12;

/** Size correction for a normalized model's proportions (1 = typical body). */
export function silhouetteScale(extent: ModelExtent | undefined): number {
  if (!extent) return 1;
  const { x, y, z } = extent;
  if (![x, y, z].every(v => Number.isFinite(v) && v > 0)) return 1;
  const long = Math.max(x, z);
  const short = Math.min(x, z);
  const silhouette = Math.sqrt(y * (0.7 * long + 0.3 * short));
  if (!(silhouette > 0)) return 1;
  const scale = TYPICAL_SILHOUETTE / silhouette;
  return Math.max(MIN_SHAPE_SCALE, Math.min(MAX_SHAPE_SCALE, scale));
}

// Evolution stage → 3D battle size. Height normalization made a first-form
// hatchling exactly as tall as a final evolution; these restore the ladder
// (1 = base, 2 = middle, 3 = final, 4 = legendary).
const CUSTOM_STAGE_3D_SCALE: Readonly<Record<number, number>> = {
  1: 0.8,
  2: 0.93,
  3: 1.06,
  4: 1.18,
};

/** Stage-based 3D size for an original species with no hand-tuned size, or
 *  undefined when the species is unknown or already individually authored. */
export function customStage3DScale(key: string | undefined): number | undefined {
  const canonical = canonicalSpriteKey(key ?? '');
  if (!canonical || SPRITE_SCALE[canonical] || BATTLE_3D_SIZE_OVERRIDES[canonical] !== undefined) return undefined;
  const stage = customPokemonStage(canonical);
  return stage ? CUSTOM_STAGE_3D_SCALE[stage] : undefined;
}

/** Hand-tuned species keep their authored size; everything else is corrected
 *  for its proportions once the model's real extent is known. */
export function battle3DShapeScale(key: string | undefined, extent: ModelExtent | undefined): number {
  const canonical = canonicalSpriteKey(key ?? '');
  if (BATTLE_3D_SIZE_OVERRIDES[canonical] !== undefined) return 1;
  const scale = silhouetteScale(extent);
  // Species with an authored size multiplier are already as large as intended;
  // slim ones among them must not be enlarged a second time.
  return SPRITE_SCALE[canonical] ? Math.min(1, scale) : scale;
}

export function battle3DSizeScale(key: string | undefined, proposed: number): number {
  const canonical = canonicalSpriteKey(key ?? '');
  const override = BATTLE_3D_SIZE_OVERRIDES[canonical];
  if (override !== undefined) return override;
  const safe = Number.isFinite(proposed) ? proposed : 1;
  return Math.max(0.4, Math.min(MAX_BATTLE_3D_SIZE_SCALE, safe));
}

export function companion3DTargetHeight(key: string | undefined, proposed: number): number {
  const canonical = canonicalSpriteKey(key ?? '');
  const override = COMPANION_3D_HEIGHT_OVERRIDES[canonical];
  if (override !== undefined) return override;

  // All official species bundled for offline play carry a Pokédex height.
  // Numeric party keys therefore resolve to an explicit species-specific size.
  if (/^\d+$/.test(canonical)) {
    const heightDm = SPECIES_HEIGHT_DM.get(Number(canonical));
    if (heightDm !== undefined) return officialCompanionHeight(heightDm);
  }

  // Every original species carries an authored body/evolution tier. Unusual
  // legendary or elongated bodies are handled by the override/shape policies.
  const stage = customPokemonStage(canonical);
  if (stage !== undefined) return COMPANION_CUSTOM_STAGE_HEIGHT[stage] ?? 0.58;

  const safe = Number.isFinite(proposed) ? proposed : 0.68;
  return Math.max(0.4, Math.min(MAX_COMPANION_3D_HEIGHT, safe));
}

/** Production audit hook: registered Pokémon must never silently inherit the
 * generic fallback height. */
export function hasCompanionSizePolicy(key: string | undefined): boolean {
  const canonical = canonicalSpriteKey(key ?? '');
  if (COMPANION_3D_HEIGHT_OVERRIDES[canonical] !== undefined) return true;
  if (/^\d+$/.test(canonical) && SPECIES_HEIGHT_DM.has(Number(canonical))) return true;
  return customPokemonStage(canonical) !== undefined;
}

/** Follower counterpart of battle3DShapeScale: a long-bodied partner walking
 *  at "knee height" was otherwise longer than the trainer is tall. */
export function companion3DShapeScale(key: string | undefined, extent: ModelExtent | undefined): number {
  const canonical = canonicalSpriteKey(key ?? '');
  if (COMPANION_3D_HEIGHT_OVERRIDES[canonical] !== undefined) return 1;
  return silhouetteScale(extent);
}

export function companion3DYawOffset(key: string | undefined): number {
  const canonical = canonicalSpriteKey(key ?? '');
  return (COMPANION_3D_YAW_OVERRIDES_DEG[canonical] ?? 0) * Math.PI / 180;
}

/** Battle hover altitude (world units) for Pokémon sculpted mid-flight with
 *  wings spread (e.g. Staraptor 398) so they soar above the arena floor while
 *  standing/perched birds keep their feet planted on the ground. */
const BATTLE_3D_HOVER_ALTITUDE: Readonly<Record<string, number>> = {
  '41': 0.62,  // 주뱃
  '42': 0.54,  // 골뱃
  '226': 0.52, // 만타인
  '277': 0.68, // 스왈로
  '278': 0.66, // 갈모매
  '279': 0.60, // 패리퍼
  '333': 0.56, // 파비코
  '334': 0.66, // 파비코리
  '373': 0.46, // 보만다
  '381': 0.68, // 라티오스
  '384': 0.32, // 레쿠쟈
  '398': 0.68, // 찌르호크 (Staraptor — soaring predator altitude)
  '425': 0.62, // 흔들풍손
  '426': 0.64, // 둥실라이드
  '430': 0.48, // 돈크로우
  '462': 0.40, // 자포코일
  '469': 0.52, // 메가자리
  '472': 0.52, // 글라이온
  '479': 0.52, // 로토무
  '527': 0.62, // 또르박쥐
  '615': 0.50, // 프리지오
  '628': 0.60, // 워글
  '630': 0.64, // 버랜지나
  mperodactyl: 0.38,
  poongbaek: 0.56,
  woosa: 0.56,
  woonsa: 0.56,
};

export function battle3DHoverAltitude(key: string | undefined): number {
  const canonical = canonicalSpriteKey(key ?? '');
  return BATTLE_3D_HOVER_ALTITUDE[canonical] ?? 0;
}

export function companion3DHoverAltitude(key: string | undefined): number {
  const canonical = canonicalSpriteKey(key ?? '');
  const battleAlt = BATTLE_3D_HOVER_ALTITUDE[canonical];
  return battleAlt ? Math.min(0.64, battleAlt * 0.74) : 0;
}

export function battle2DSpriteScale(key: string | undefined): number {
  if (!key) return BATTLE_2D_SPRITE_BOOST;
  const canonical = canonicalSpriteKey(key);
  const override = BATTLE_2D_OVERRIDES[canonical];
  if (override) return override * BATTLE_2D_SPRITE_BOOST;
  // Existing hand-tuned exceptions (tiny spirits, leviathans, bosses, etc.)
  // take priority over the general evolution-stage curve.
  if (SPRITE_SCALE[canonical]) return SPRITE_SCALE[canonical] * BATTLE_2D_SPRITE_BOOST;
  const stage = customPokemonStage(canonical);
  const stageScale = stage ? CUSTOM_STAGE_2D_SCALE[stage] : undefined;
  return (stageScale ?? spriteScale(key)) * BATTLE_2D_SPRITE_BOOST;
}
