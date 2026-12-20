import Phaser from 'phaser';
import { dexEntry, POKEDEX } from '../data/Pokedex';
import { KO_STRINGS, KO_TYPES, KO_SPEAKERS } from '../data/ko_strings';
import { KO_ABILITIES, KO_ABILITY_DESCRIPTIONS } from '../data/ko_abilities';
import { JA_STRINGS, JA_TYPES, JA_ABILITIES, JA_SPEAKERS, JA_POKEMON, JA_OFFICIAL_POKEMON } from '../data/ja_strings';
import { JA_ABILITY_DESCRIPTIONS } from '../data/ja_extra_strings';
import { cleanEnText, enSpeakerName, EN_ABILITY_DESCRIPTIONS } from '../data/en_strings';

// Korean names for the region's custom Pokémon, from public/assets/pokemon_dictionary.xlsx.
export const POKE_KR: Record<string, string> = {
  // Official Pokémon used by story trainers but not listed in the custom dex.
  // (Most borrowed official species are covered by OFFICIAL_POKE_KR below.)
  houndoom: '헬가',

  bosongnun: '보송눈', snoqueen: '스노퀸', kkaakdang: '까악단',
  onnurian: '학동자', onnujang: '화투루미', thanatoat: '두루광',
  vipour: '염혈목이', scorpent: '춤추사', feldaconda: '비얌마담',
  munkain: '다람톨', munklift: '훔치람쥐', banderado: '활빈다람',
  nabihalmang: '나비할망', daejangseung: '천하대장승', sottori: '솟오리',
  // Mythological pantheon (already Korean in the story text).
  hwanwoong: '환웅', poongbaek: '풍백', woosa: '우사', woonsa: '운사',

  // ── Auto-transliterated species (full dex KO coverage) ──
  disguijar: '돌제비',
  corrpanda: '그림삵',
  gawlhawk: '바위매',
  prowlrock: '벼랑매',
  prowlnox: '월식매',
  nosepassx: '코코파스',
  oribioass: '자침포',
  sandygastx: '모래꿍',
  palossandx: '사다이스',
  luninari: '달빙희',
  kidstrel: '발차매',
  falcrush: '격파매',
  ureunggul: '우렁꿀',
  metdoyaroe: '멧도야뢰',
  redheadagama: '홍염도마',
  beardiedragon: '염수룡',
  aroryong: '여울미르',
  dracopaia: '창해미르',
  maewoyong: '이내룡',
  seuphaisin: '장마룡',
  honupup: '촛불개',
  honutomb: '이끼묘견',
  arctorodon: '빙하거수',
  zoltile: '파치랩터',
  ssaktrin: '싹트린',
  longroffe: '길어프',
  onnurigrowlithe: '가디',
  onnuriarcanine: '윈디',
  onnurismoochum: '뽀뽀라',
  idolena: '불티돌',
  groundzoome: '흙무령',
  groundzomber: '흙강시',
  kelpoxin: '독미역',
  twinkluppy: '윤슬개',
  nootillunar: '달조수',
  babymammoth: '털매머',
  bookmoth: '책나방',
  venombee: '독침벌',
  glacewing: '서리나비',
  volthopper: '번개뚜기',
  dynabeetle: '화염장수',
  saekomaga: '새콤싹',
  saekomassi: '짜릿새콤',
  secommamma: '새콤마마',
  moktakgwi: '목탁귀',
  moranlovebird: '모란잉꼬',
  moransae: '모란새',
  squirrel1: '도토람',
  squirrel2: '하늘다람',
  nabicocoon: '천년고치',
  hambillet: '무쇠오리',
  ivelon: '잎멜레온',
  palmcockatoo: '북앵무',
  peacockrose: '장미공작',
  bookbug: '책벌레',
  camerghoost: '사진귀',
  burinao: '오뚝귀',
  chattyscream: '수다괴',
  balchataek: '발차택',
  crystbeetle: '수정풍뎅',
  unsilgami: '운실가미',
  kkorisagwi: '꼬리사귀',
  supiryeong: '수피령',
  bonejoillion: '보내조에일리언',
  samdumae: '삼두매',
  salmua: '살무아',
  doksalsa: '독살사',
  dundunguri: '든든구리',
  neogulgamyeon: '너굴가면',
  doribi: '도리비',
  hwidoribi: '휘도리비',
  paratoxin: '기생독',
  silicutis: '유리갑충',
  plumpypu: '포동두지',
  capaludar: '버섯동자',
  ottershaman: '수달제',
  ottermudang: '수달무당',
  liondance: '사자탈',
  turtleship: '거북선',
  kingfisher: '물총새',
  thunderon: '뇌백로',
  kudzu: '칡동이',
  wildcat: '들삵',
  foxgeist: '여우귀',
  cerrapin: '조약거북',
  booktoise: '서책거북',
  strawtle: '짚풀거북',
  roundtailor: '꼬리각시',
  sandfox: '모래여우',
  bookkuddoong: '부끄뚱',
  odamryul: '오담률',
  mushvenom: '독돌버섯',
  ghograss: '넋풀',
  trumpetcreeper: '능소풀',
  tokkigongju: '토끼공주',
  tigerbabe: '불범이',
  yeomtaeja: '염태자',
  pipetiger: '염흥왕',
  layone: '라온이',
  sotori: '솟대지기',
  gorcobat: '곡예산양',
  blazekunk: '불스컹',
  frysm: '몽개복치',
  martbadger: '무쇠오소리',
  waterdeer: '고라니',
  ssangdungori: '쌍둥오리',
  ampere: '뇌폭오리',
  rideer: '배달록',
  jakdangsae: '작당새',
  jakdangchi: '작당치',
  mugunga: '무궁아',
  norigung: '노리궁',
  mugungmama: '무궁마마',
  gatnannu: '갓난누',
  danachungi: '단아충이',
  nabiguni: '나비구니',
  komodread: '독왕도마',
  noeryong: '뇌룡',
  merrloween: '사탕령',
  hallowknight: '갑충기사',
  halubang: '하르방',
  ratouille: '요리쥐',
  mperodactyl: '해남익룡',
  dracoelido: '방패공룡',
  butlerawn: '집사새우',
  'api-10': '캐터피',
  'api-13': '뿔충이',
  'api-16': '구구',
  'api-19': '꼬렛',
  'api-21': '깨비참',
  'api-41': '주뱃',
  'api-66': '알통몬',
  'api-74': '꼬마돌',
  'api-95': '롱스톤',
  'api-161': '꼬리선',
  'api-163': '부우부',
  'api-198': '니로우',
  'api-197': '블래키',
  'api-246': '애버라스',
  'api-261': '포챠나',
  'api-228': '델빌',
  'api-215': '포푸니',
  'api-315': '로젤리아',
  'api-406': '꽃봉오',
  'api-147': '미뇽',
  'api-148': '신뇽',
  'api-149': '망나뇽',
  'api-132': '메타몽',
};

// ── Localization ─────────────────────────────────────────────────────────────
// The game supports English, Korean, and Japanese. The chosen language is a global preference
// (localStorage), independent of any save slot, and is also mirrored into the Phaser
// registry so scenes can react. Strings are localized at the call site with `t(en, ko)`
// — pass the English text plus its Korean translation; the current language decides.

export type Lang = 'en' | 'ko' | 'ja';

const LS_KEY = 'pk_lang';
let currentLang: Lang = 'en';
let gameRef: Phaser.Game | undefined;

/**
 * Fired whenever the active language is established or changed.
 *
 * Scenes re-read strings when they are created, so they need nothing. DOM UI that
 * lives OUTSIDE Phaser is the problem: the mobile shell is built before
 * `initI18n` has even read the saved preference, so any label it renders with
 * `t()` at construction time is frozen in whichever language happened to be
 * active at boot. Those listeners re-render on this event instead.
 */
export const LANG_EVENT = 'pokemonkorea:lang';

function announceLang(): void {
  if (typeof window === 'undefined') return;
  document.documentElement.lang = currentLang;
  window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: { lang: currentLang } }));
}

export function initI18n(game: Phaser.Game): void {
  gameRef = game;
  let saved: string | null = null;
  try { saved = localStorage.getItem(LS_KEY); } catch { /* private mode */ }
  currentLang = saved === 'ko' || saved === 'ja' ? saved : 'en';
  game.registry.set('lang', currentLang);
  announceLang();
}

export function getLang(): Lang { return currentLang; }

export function setLang(l: Lang, persist = true): void {
  currentLang = l;
  if (persist) {
    try { localStorage.setItem(LS_KEY, l); } catch { /* ignore */ }
  }
  gameRef?.registry.set('lang', l);
  announceLang();
}

export function toggleLang(): Lang {
  setLang(currentLang === 'en' ? 'ko' : currentLang === 'ko' ? 'ja' : 'en');
  return currentLang;
}

// ── Korean particle (josa) resolution ───────────────────────────────────────
// Many dynamic Korean lines interpolate a name/word then a particle that depends
// on whether that word ends in a 받침 (final consonant): 은/는, 이/가, 을/를,
// 과/와, (으)로. Templates author these as placeholders like "(은)는" or "을(를)";
// this post-pass reads the character right before the placeholder and picks the
// correct particle, so the player never sees a raw "다람톨(으)로".
function lastHangulJong(word: string): number {
  const wordEnding = word.replace(/[\s"'”’」』〉》\]\)♂♀]+$/u, '').normalize('NFC').slice(-1);
  const digitEndings: Record<string, number> = { '0': 21, '1': 8, '3': 16, '6': 1, '7': 8, '8': 8 };
  if (/^[0-9]$/.test(wordEnding)) return digitEndings[wordEnding] ?? 0;
  const ch = wordEnding.charCodeAt(0);
  if (Number.isNaN(ch) || ch < 0xAC00 || ch > 0xD7A3) return -1;   // not a Hangul syllable
  return (ch - 0xAC00) % 28;                                        // 0 = no 받침, 8 = ㄹ
}
/** Resolve every josa placeholder in a finished Korean string. Non-Hangul words
 *  (e.g. an English name) fall back to the no-받침 form, which reads naturally. */
export function resolveJosa(s: string): string {
  if (typeof s !== 'string' || !/[(/]/.test(s)) return s;
  return s.replace(
    /([\p{L}\p{N}]+["'”’」』〉》\]\)♂♀]*?)(\(은\)는|은\(는\)|은\/는|\(이\)가|이\(가\)|이\/가|을\(를\)|\(을\)를|를\(을\)|\(를\)을|을\/를|\(과\)와|과\(와\)|\(와\)과|와\(과\)|과\/와|\(으\)로|으로\/로|\(도\))/gu,
    (_, ending: string, particle: string) => {
      const jong = lastHangulJong(ending);
      if (particle.includes('은')) return ending + (jong > 0 ? '은' : '는');
      if (particle.includes('이')) return ending + (jong > 0 ? '이' : '가');
      if (particle.includes('을')) return ending + (jong > 0 ? '을' : '를');
      if (particle.includes('과')) return ending + (jong > 0 ? '과' : '와');
      if (particle.includes('로')) return ending + (jong > 0 && jong !== 8 ? '으로' : '로');
      return ending + '도';
    },
  );
}

/** The player-chosen (or gender-default) name for the rival, read live from the
 *  game registry. Dialogue and nameplates address the rival by this name instead
 *  of the generic "Rival" / "라이벌" label. Returns undefined before the intro has
 *  set it, so callers keep the neutral label. */
function rivalDisplayName(): string | undefined {
  const reg = gameRef?.registry;
  const custom = reg?.get('rivalName');
  if (typeof custom !== 'string' || !custom.trim()) return undefined;
  // Self-heal saves where 'rivalName' was set to the rival's starter species key.
  const rivalKey = String(reg?.get('rivalKey') ?? '').toLowerCase();
  const name = custom.trim();
  return name.toLowerCase() === rivalKey ? undefined : name;
}

/** Replace a leading "Rival:" / "라이벌:" speaker nameplate with the rival's real
 *  name. Only the nameplate at the very start of a line is swapped — a mid-sentence
 *  common-noun "라이벌" (e.g. "네 라이벌이 될 거야") is deliberately left untouched. */
export function applyRivalName(s: string): string {
  if (typeof s !== 'string' || (s[0] !== 'R' && s[0] !== '라' && s[0] !== 'ラ')) return s;
  const name = rivalDisplayName();
  if (!name) return s;
  return s.replace(/^(?:Rival|라이벌|ライバル)(?=:\s)/, name);
}

/** Pick the localized string for the current language (falls back to English). */
export function t(en: string, ko?: string, ja?: string): string {
  const base = currentLang === 'ko'
    ? resolveJosa(ko ?? KO_STRINGS[en] ?? en)
    : currentLang === 'ja'
      ? ja ?? JA_STRINGS[en] ?? trJa(en)
      : trEn(en);
  return applyRivalName(base);
}

/** Look up an English string in the Korean dictionary. Unmapped strings (and English
 *  mode) return the original unchanged, so callers can wrap freely without risk. */
// Korean names for the OFFICIAL PokeAPI species the game fields (trainer teams and
// wild encounters). PokeAPI's battle `name` is a lower-hyphen slug (e.g. "graveler",
// "mr-mime", "farfetchd"), while these keys are the localized display names, so both
// sides are normalized (strip non-alphanumerics) before matching. This makes every
// borrowed official Pokémon read in Korean offline, without a per-species fetch.
const OFFICIAL_POKE_KR: Record<string, string> = {
  'Abomasnow': '눈설왕', 'Absol': '앱솔', 'Aggron': '보스로라', 'Altaria': '파비코리',
  'Aurorus': '아마루르가', 'Azumarill': '마릴리', 'Banette': '다크펫', 'Basculegion': '대쓰여너',
  'Bastiodon': '바리톱스', 'Beartic': '툰베어', 'Bellsprout': '모다피', 'Bibarel': '비버통',
  'Bisharp': '절각참', 'Boldore': '암트르', 'Bouffalant': '버프론', 'Braviary': '워글',
  'Bronzong': '동탁군', 'Bronzor': '동미러', 'Budew': '꼬몽울', 'Caterpie': '캐터피',
  'Chimecho': '치렁', 'Clefairy': '삐삐', 'Cloyster': '파르셀', 'Conkeldurr': '노보청',
  'Corsola': '코산호', 'Cryogonal': '프리지오', 'Cubchoo': '코고미', 'Delibird': '딜리버드',
  'Ditto': '메타몽', 'Dragonair': '신뇽', 'Dragonite': '망나뇽', 'Drapion': '드래피온',
  'Dratini': '미뇽', 'Drifblim': '둥실라이드', 'Drifloon': '흔들풍손', 'Drilbur': '두더류',
  'Dugtrio': '닥트리오', 'Dusclops': '미라몽', 'Duskull': '해골몽', 'Empoleon': '엠페르트',
  'Enamorus': '러브로스', 'Espeon': '에브이', 'Excadrill': '몰드류', 'Farfetch’d': '파오리',
  'Flygon': '플라이곤', 'Froslass': '눈여아', 'Gallade': '엘레이드', 'Garchomp': '한카리아스',
  'Gardevoir': '가디안', 'Gengar': '팬텀', 'Geodude': '꼬마돌', 'Gigalith': '기가이어스',
  'Glaceon': '글레이시아', 'Glalie': '얼음귀신', 'Gligar': '글라이거', 'Gliscor': '글라이온',
  'Golbat': '골뱃', 'Goldeen': '콘치', 'Golduck': '골덕', 'Golem': '딱구리',
  'Goodra': '미끄래곤', 'Graveler': '데구리', 'Gyarados': '갸라도스', 'Hariyama': '하리뭉',
  'Haunter': '고우스트', 'Hawlucha': '루차불', 'Haxorus': '액스라이즈', 'Hitmonlee': '시라소몬',
  'Hitmontop': '카포에라', 'Honchkrow': '돈크로우', 'Hoothoot': '부우부', 'Houndoom': '헬가',
  'Houndour': '델빌', 'Hydreigon': '삼삼드래', 'Jellicent': '탱탱겔', 'Kakuna': '딱충이',
  'Kingdra': '킹드라', 'Krabby': '크랩', 'Krookodile': '악비아르', 'Lairon': '갱도라',
  'Lanturn': '랜턴', 'Lapras': '라프라스', 'Larvitar': '애버라스', 'Latios': '라티오스',
  'Liepard': '레파르다스', 'Linoone': '직구리', 'Lucario': '루카리오', 'Ludicolo': '로파파',
  'Machamp': '괴력몬', 'Machoke': '근육몬', 'Machop': '알통몬', 'Magikarp': '잉어킹',
  'Magmar': '마그마', 'Magnemite': '코일', 'Magneton': '레어코일', 'Magnezone': '자포코일',
  'Mamoswine': '맘모꾸리', 'Mandibuzz': '버랜지나', 'Mankey': '망키', 'Mantine': '만타인',
  'Mantyke': '타만타', 'Mareep': '메리프', 'Medicham': '요가램', 'Metagross': '메타그로스',
  'Metapod': '단데기', 'Milotic': '밀로틱', 'Miltank': '밀탱크', 'Misdreavus': '무우마',
  'Mismagius': '무우마직', 'Murkrow': '니로우', 'Noctowl': '야부엉', 'Octillery': '대포무노',
  'Oddish': '뚜벅쵸', 'Onix': '롱스톤', 'Overqwil': '장침바루', 'Pelipper': '패리퍼',
  'Pichu': '피츄', 'Pidgey': '구구', 'Pikachu': '피카츄', 'Piloswine': '메꾸리', 'Poliwrath': '강챙이', 'Poochyena': '포챠나',
  'Primarina': '누리레느', 'Primeape': '성원숭', 'Quagsire': '누오', 'Quaquaval': '웨이니발',
  'Quaxly': '꾸왁스', 'Quaxwell': '아꾸왁', 'Qwilfish': '침바루', 'Rattata': '꼬렛',
  'Raichu': '라이츄', 'Rayquaza': '레쿠쟈', 'Rhydon': '코뿌리', 'Rhyhorn': '뿔카노', 'Rhyperior': '거대코뿌리',
  'Riolu': '리오르', 'Roselia': '로젤리아', 'Roserade': '로즈레이드', 'Rotom': '로토무',
  'Sableye': '깜까미', 'Salamence': '보만다', 'Sandshrew': '모래두지', 'Sandslash': '고지',
  'Sawsbuck': '바라철록', 'Scrafty': '곤율거니', 'Seaking': '왕콘치', 'Sentret': '꼬리선',
  'Sharpedo': '샤크니아', 'Shellder': '셀러', 'Shuppet': '어둠대신', 'Skarmory': '무장조',
  'Skeledirge': '라우드본', 'Skuntank': '스컹탱크', 'Slowbro': '야도란', 'Slugma': '마그마그', 'Smeargle': '루브도',
  'Sneasel': '포푸니', 'Sneasler': '포푸니크', 'Snorunt': '눈꼬마', 'Snover': '눈쓰개',
  'Spearow': '깨비참', 'Stantler': '노라키', 'Staraptor': '찌르호크', 'Starmie': '아쿠스타',
  'Staryu': '별가사리', 'Steelix': '강철톤', 'Stoutland': '바랜드', 'Sudowoodo': '꼬지모',
  'Sunflora': '해루미', 'Swablu': '파비코', 'Swellow': '스왈로', 'Swinub': '꾸꾸리',
  'Tangrowth': '덩쿠림보', 'Tauros': '켄타로스', 'Tentacool': '왕눈해', 'Tentacruel': '독파리',
  'Torterra': '토대부기', 'Toxicroak': '독개굴', 'Tyranitar': '마기라스', 'Umbreon': '블래키',
  'Ursaluna': '다투곰', 'Ursaring': '링곰', 'Vanilluxe': '배바닐라', 'Vibrava': '비브라바',
  'Wailmer': '고래왕자', 'Weavile': '포푸니라', 'Weedle': '뿔충이', 'Whiscash': '메깅',
  'Wingull': '갈모매', 'Woobat': '또르박쥐', 'Yanmega': '메가자리', 'Zubat': '주뱃',
};

/** Normalize a species name for matching: lower-case, drop spaces/punctuation so a
 *  PokeAPI slug ("mr-mime") and a display name ("Mr. Mime") collapse to one key. */
const normPoke = (s: string) => s.toLowerCase()
  .replace(/-(?:male|female|incarnate|therian|ordinary|standard|altered|land|aria|baile|midday|solo|disguised|ice|red-striped|white-striped|blue-striped)$/, '')
  .replace(/[^a-z0-9]/g, '');

// Reverse index: a Pokémon's English name (any case/format) → its Korean name.
// Battle UIs only have the English `data.name` (a slug, often upper-cased), so we
// match on the normalized form and fall back to the original for unmapped species.
const EN_TO_KR_POKE: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const e of POKEDEX) {
    const kr = POKE_KR[e.key];
    if (kr) map[normPoke(e.name)] = kr;
  }
  // Official PokeAPI-backed species (not in the custom regional dex).
  for (const [en, kr] of Object.entries(OFFICIAL_POKE_KR)) map[normPoke(en)] = kr;
  return map;
})();

const EN_TO_JA_POKE: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const e of POKEDEX) {
    const ja = JA_POKEMON[e.key];
    if (ja) map[normPoke(e.name)] = ja;
  }
  for (const [en, ja] of Object.entries(JA_OFFICIAL_POKEMON)) map[normPoke(en)] = ja;
  return map;
})();

/** Translate a Pokémon's English display name (any case/format) to Korean, else return it. */
export function pokeNameEn(name: string): string {
  if (typeof name !== 'string') return name;
  if (currentLang === 'ko') return EN_TO_KR_POKE[normPoke(name)] ?? name;
  if (currentLang === 'ja') return EN_TO_JA_POKE[normPoke(name)] ?? name;
  return name;
}

// Case-insensitive speaker lookup for trainer nameplates / battle intros.
const SPEAKER_LC: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const k of Object.keys(KO_SPEAKERS)) map[k.toLowerCase()] = KO_SPEAKERS[k];
  return map;
})();
const SPEAKER_JA_LC: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const k of Object.keys(JA_SPEAKERS)) map[k.toLowerCase()] = JA_SPEAKERS[k];
  return map;
})();

/** Japanese trainer classes are compositional (for example "Hiker Cheolho").
 * Translating the role prefix here gives every long-tail trainer a localized
 * nameplate without requiring hundreds of duplicated proper-name entries. */
const JA_SPEAKER_ROLE_PREFIXES: Array<[RegExp, string]> = [
  [/^Team Suri Grunts?\b/i, 'スリ団のしたっぱ'], [/^Team Suri Operative\b/i, 'スリ団員'],
  [/^Team Suri Admin\b/i, 'スリ団幹部'], [/^Team Suri\b/i, 'スリ団'],
  [/^노스단 Commander\b/i, 'ノス団司令官'], [/^노스단 Sovereign-Claimant\b/i, 'ノス団王位僭称者'],
  [/^노스단 Garrison Officer\b/i, 'ノス団守備隊士官'], [/^노스단 Operative\b/i, 'ノス団員'],
  [/^노스단 Admin\b/i, 'ノス団幹部'], [/^노스단 Soldier\b/i, 'ノス団兵士'],
  [/^노스단 Grunt\b/i, 'ノス団のしたっぱ'], [/^노스단 Lookout\b/i, 'ノス団見張り'],
  [/^노스단 Digger\b/i, 'ノス団発掘員'], [/^노스단\b/i, 'ノス団'],
  [/^어사대장 Supreme\b/i, '王室監察長'], [/^어사대장\b/i, '王室監察官'], [/^어사대 Inspector\b/i, '王室監察官'],
  [/^Gym Trainer\b/i, 'ジムトレーナー'], [/^Ace Trainer\b/i, 'エリートトレーナー'],
  [/^Northern Elite\b/i, '北部四天王'], [/^Elite Four\b/i, '四天王'], [/^Master\b/i, '四天王'],
  [/^Bug Catcher\b/i, 'むしとりしょうねん'], [/^Bird Keeper\b/i, 'とりつかい'],
  [/^Black Belt\b/i, 'からておう'], [/^Dragon Tamer\b/i, 'ドラゴンつかい'],
  [/^Hex Maniac\b/i, 'オカルトマニア'], [/^Aroma Lady\b/i, 'アロマなおねえさん'],
  [/^Rich Boy\b/i, 'おぼっちゃま'], [/^School Kid\b/i, 'スクールボーイ'],
  [/^Paddy Farmer\b/i, '田んぼ農家'], [/^Snow Worker\b/i, '除雪作業員'],
  [/^Quarry Worker\b/i, '採石場作業員'], [/^Steelworker\b/i, '製鉄工'],
  [/^Hiker\b/i, 'やまおとこ'], [/^Mountaineer\b/i, '登山家'], [/^Skier\b/i, 'スキーヤー'],
  [/^Swimmer\b/i, 'かいパンやろう'], [/^Sailor\b/i, 'ふなのり'], [/^Fisherman\b/i, 'つりびと'],
  [/^Fisher\b/i, 'つりびと'], [/^Angler\b/i, 'つりびと'], [/^Camper\b/i, 'キャンプボーイ'],
  [/^Picnicker\b/i, 'ピクニックガール'], [/^Psychic\b/i, 'サイキッカー'],
  [/^Veteran\b/i, 'ベテラントレーナー'], [/^Miner\b/i, 'こうふ'], [/^Digger\b/i, '発掘家'],
  [/^Prospector\b/i, '探鉱家'], [/^Herder\b/i, '牧童'], [/^Deckhand\b/i, '甲板員'],
  [/^Medium\b/i, 'きとうし'], [/^Scholar-Trainer\b/i, '学者トレーナー'], [/^Scholar\b/i, '学者'], [/^Ranger\b/i, 'レンジャー'],
  [/^Photographer\b/i, 'カメラマン'], [/^Shadow Trainer\b/i, 'シャドウトレーナー'], [/^Shade Trainer\b/i, 'シェイドトレーナー'], [/^Worker\b/i, '作業員'],
  [/^Disciple\b/i, '弟子'], [/^Dock ?worker\b/i, '港湾作業員'], [/^Reporter\b/i, '記者'],
  [/^Leader\b/i, 'ジムリーダー'], [/^Grand Champion\b/i, '北方チャンピオン'], [/^Northern Champion\b/i, '北方チャンピオン'], [/^Champion\b/i, 'チャンピオン'],
];

const KO_SPEAKER_ROLE_PREFIXES: Array<[RegExp, string]> = [
  [/^Team Suri Grunts?\b/i, '수리단 조무래기'], [/^Team Suri Operative\b/i, '수리단 대원'],
  [/^Team Suri Admin\b/i, '수리단 간부'], [/^Team Suri\b/i, '수리단'],
  [/^노스단 Commander\b/i, '노스단 사령관'], [/^노스단 Sovereign-Claimant\b/i, '노스단 군주 참칭자'],
  [/^노스단 Garrison Officer\b/i, '노스단 수비대 장교'], [/^노스단 Operative\b/i, '노스단 대원'],
  [/^노스단 Admin\b/i, '노스단 간부'], [/^노스단 Soldier\b/i, '노스단 병사'],
  [/^노스단 Grunt\b/i, '노스단 조무래기'], [/^노스단 Lookout\b/i, '노스단 감시병'],
  [/^노스단 Digger\b/i, '노스단 발굴꾼'], [/^노스단 Scout\b/i, '노스단 정찰대'],
  [/^노스단 Courier\b/i, '노스단 전령'], [/^노스단 Sentry\b/i, '노스단 보초'],
  [/^어사대장 Supreme\b/i, '어사대장 총수'], [/^어사대장(?=\s)/i, '어사대장'], [/^어사대 Inspector\b/i, '어사대 조사관'],
  [/^사천왕(?=\s)/i, '사천왕'], [/^Northern Elite\b/i, '북부 사천왕'], [/^Elite Four\b/i, '사천왕'], [/^Master\b/i, '사천왕'],
  [/^Skating Coach\b/i, '스케이팅 코치'], [/^Speed Coach\b/i, '스피드 코치'],
  [/^Storm Engineer\b/i, '폭풍 기술자'], [/^Grid Engineer\b/i, '전력망 기술자'],
  [/^Gym Trainer\b/i, '체육관 트레이너'], [/^Ace Trainer\b/i, '엘리트 트레이너'],
  [/^Bug Catcher\b/i, '벌레잡이 소년'], [/^Bird Keeper\b/i, '새기르기'],
  [/^Black Belt\b/i, '검은띠'], [/^Dragon Tamer\b/i, '드래곤 조련사'],
  [/^Hex Maniac\b/i, '마녀'], [/^Aroma Lady\b/i, '아로마 아가씨'],
  [/^Rich Boy\b/i, '부잣집 도련님'], [/^School Kid\b/i, '학교 학생'],
  [/^Paddy Farmer\b/i, '논 농부'], [/^Snow Worker\b/i, '제설 작업자'],
  [/^Quarry Worker\b/i, '채석장 인부'], [/^Steelworker\b/i, '제철공'],
  [/^Hiker\b/i, '등산가'], [/^Mountaineer\b/i, '등반가'], [/^Skier\b/i, '스키어'],
  [/^Swimmer\b/i, '수영선수'], [/^Sailor\b/i, '선원'], [/^Fisherman\b/i, '낚시꾼'],
  [/^Fisher\b/i, '낚시꾼'], [/^Angler\b/i, '낚시꾼'], [/^Camper\b/i, '캠프소년'],
  [/^Picnicker\b/i, '피크닉소녀'], [/^Psychic\b/i, '초능력자'], [/^Beauty\b/i, '미녀'],
  [/^Veteran\b/i, '베테랑'], [/^Miner\b/i, '광부'], [/^Digger\b/i, '굴착꾼'],
  [/^Prospector\b/i, '탐광꾼'], [/^Herder\b/i, '목동'], [/^Deckhand\b/i, '갑판원'],
  [/^Boatswain\b/i, '갑판장'], [/^Engineer\b/i, '기관사'], [/^Medium\b/i, '영매'],
  [/^Scholar-Trainer\b/i, '선비 트레이너'], [/^Scholar\b/i, '학자'], [/^Ranger\b/i, '레인저'], [/^Disciple\b/i, '제자'],
  [/^Photographer\b/i, '사진사'], [/^Shadow Trainer\b/i, '그림자 트레이너'], [/^Shade Trainer\b/i, '장막 트레이너'], [/^Worker\b/i, '작업반원'],
  [/^Dock ?worker\b/i, '부두 인부'], [/^Reporter\b/i, '기자'],
  [/^Leader\b/i, '관장'], [/^Grand Champion\b/i, '북방 챔피언'], [/^Northern Champion\b/i, '북방 챔피언'], [/^Champion\b/i, '챔피언'],
];

function koreanSpeakerName(name: string): string {
  const exact = SPEAKER_LC[name.toLowerCase()];
  if (exact) return exact;
  for (const [pattern, role] of KO_SPEAKER_ROLE_PREFIXES) {
    if (pattern.test(name)) {
      const rest = name.replace(pattern, '').trim();
      if (!rest) return role;
      const koRest = SPEAKER_LC[rest.toLowerCase()] ?? KO_STRINGS[rest] ?? KO_STRING_LC.get(rest.toLowerCase()) ?? rest;
      return `${role} ${koRest}`;
    }
  }
  return name;
}

function japaneseSpeakerName(name: string): string {
  const exact = SPEAKER_JA_LC[name.toLowerCase()];
  if (exact) return exact;
  for (const [pattern, role] of JA_SPEAKER_ROLE_PREFIXES) {
    if (pattern.test(name)) {
      const rest = name.replace(pattern, '').trim();
      if (!rest) return role;
      const jaRest = SPEAKER_JA_LC[rest.toLowerCase()] ?? JA_STRINGS[rest] ?? JA_STRING_LC.get(rest.toLowerCase()) ?? rest;
      return `${role} ${jaRest}`;
    }
  }
  return name;
}

// Exact strings returned by speakerName() are nameplates when passed directly
// to Phaser Text. UiScale uses this to keep overworld labels compact without
// shrinking the same name when it appears inside a longer dialogue sentence.
const SPEAKER_LABEL_TEXTS = new Set<string>();

/** Translate a trainer/NPC name to Korean (from KO_SPEAKERS), else return it. */
export function speakerName(name: string): string {
  let result = typeof name !== 'string' ? name
    : currentLang === 'ko' ? koreanSpeakerName(name)
      : currentLang === 'ja' ? japaneseSpeakerName(name)
        : enSpeakerName(name);
  // The generic rival label — in either language — resolves to the player-chosen name.
  if (typeof name === 'string' && /^(?:rival|라이벌|ライバル)$/i.test(name.trim())) {
    result = rivalDisplayName() ?? result;
  }
  if (typeof result === 'string') SPEAKER_LABEL_TEXTS.add(result);
  return result;
}

export function isSpeakerLabelText(value: unknown): value is string {
  return typeof value === 'string' && SPEAKER_LABEL_TEXTS.has(value);
}

// Dynamic battle lines embed a Pokémon's (English) name; translate the template and
// localize the embedded name so every battle reads in Korean.
const P = (s: string) => pokeNameEn(s);
const S = (s: string) => speakerName(s);
const KO_STRING_LC = new Map(Object.entries(KO_STRINGS).map(([key, value]) => [key.toLowerCase(), value]));
const JA_STRING_LC = new Map(Object.entries(JA_STRINGS).map(([key, value]) => [key.toLowerCase(), value]));

/** Localize a move embedded in a generated sentence. Save data and API records
 * are not consistent about capitalization, so exact dictionary lookup alone
 * left values such as `venoshock` in English even in Korean mode. */
export function moveName(name: string): string {
  if (typeof name !== 'string') return name;
  const clean = name.trim();
  if (currentLang === 'ko') return KO_STRINGS[clean] ?? KO_STRING_LC.get(clean.toLowerCase()) ?? clean;
  if (currentLang === 'ja') return JA_STRINGS[clean] ?? JA_STRING_LC.get(clean.toLowerCase()) ?? clean;
  return clean;
}
const KMOVE = (name: string) => KO_STRINGS[name.trim()] ?? KO_STRING_LC.get(name.trim().toLowerCase()) ?? name;
// Battle-message helpers: localize an embedded stat name, ability name or type.
const STAT_KR: Record<string, string> = {
  'Attack': '공격', 'Defense': '방어', 'Sp. Atk': '특수공격', 'Sp. Def': '특수방어',
  'Speed': '스피드', 'Accuracy': '명중률', 'Evasion': '회피율',
};
const HURT_SOURCE_KR: Record<string, string> = {
  poison: '독',
  'badly poisoned': '맹독',
  burn: '화상',
  frostbite: '동상',
  curse: '저주',
  'rocky helmet': '울퉁불퉁멧',
  'rough skin': '까칠한피부',
  'iron barbs': '철가시',
  'life orb': '생명의구슬',
  'black sludge': '검은진흙',
  'sticky barb': '끈적끈적바늘',
};
const ST = (s: string) => STAT_KR[s] ?? s;
const AB = (s: string) => KO_ABILITIES[s.trim().replace(/[-_]+/g, ' ').toLowerCase()] ?? s;
const TY = (s: string) => KO_TYPES[s.toLowerCase()] ?? s;
const BATTLE_PATTERNS: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^(.+) wants to learn (.+), but it already knows 4 moves\.$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 배우고 싶어 하지만, 이미 기술을 4개 알고 있다.`],
  [/^Forget a move to learn (.+)\?$/, m => `${KMOVE(m[1])}(을)를 배우기 위해 기술을 잊게 할까?`],
  [/^✕ Don't learn (.+)$/, m => `✕ ${KMOVE(m[1])}(을)를 배우지 않는다`],
  [/^(.+) did not learn (.+)\.$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 배우지 않았다.`],
  [/^Evolve (.+?) \(Lv\.(\d+)\)$/, m => `${P(m[1])}에서 진화 (Lv.${m[2]})`],
  [/^Evolve (.+)$/, m => `${P(m[1])}에서 진화`],
  [/^(.+)'s (.+) restored (\d+) HP!$/, m => `${P(m[1])}(은)는 ${abilityName(m[2])}(으)로 HP를 ${m[3]} 회복했다!`],
  [/^(.+) restored (\d+) HP with Leftovers!$/, m => `${P(m[1])}(은)는 먹다남은음식으로 HP를 ${m[2]} 회복했다!`],
  [/^(.+) restored (\d+) HP with Shell Bell!$/, m => `${P(m[1])}(은)는 조개껍질방울로 HP를 ${m[2]} 회복했다!`],
  [/^(.+) restored (\d+) HP with its (.+)!$/, m => `${P(m[1])}(은)는 ${KMOVE(m[3])}(으)로 HP를 ${m[2]} 회복했다!`],
  [/^(.+) hung on using its Focus Sash!$/, m => `${P(m[1])}(은)는 기합의띠로 버텨냈다!`],
  [/^(.+) hurt itself in confusion for (\d+) HP!$/, m => `${P(m[1])}(은)는 혼란에 빠져 자신을 공격했다! (HP ${m[2]})`],
  [/^(.+) was hurt by (burn|poison)!$/i, m => `${P(m[1])}(은)는 ${m[2].toLowerCase() === 'burn' ? '화상' : '독'}의 피해를 입었다!`],
  [/^(.+) was hurt by (.+)'s Rocky Helmet!$/i, m => `${P(m[1])}(은)는 ${P(m[2])}의 울퉁불퉁멧에 의해 데미지를 입었다!`],
  [/^(.+) was hurt by (.+)!$/, m => {
    const src = HURT_SOURCE_KR[m[2].trim().toLowerCase()] ?? KMOVE(m[2]);
    return `${P(m[1])}(은)는 ${src}에 의해 데미지를 입었다!`;
  }],
  [/^(.+) has fainted — use a Revive first\.$/, m => `${P(m[1])}(은)는 기절했다 — 먼저 기력의조각을 사용하자.`],
  [/^(.+)'s HP is already full\.$/, m => `${P(m[1])}의 HP는 이미 가득 차 있다.`],
  [/^(.+) isn't fainted\.$/, m => `${P(m[1])}(은)는 기절하지 않았다.`],
  [/^(.+) was revived!$/, m => `${P(m[1])}(이)가 기운을 되찾았다!`],
  [/^(.+)'s PP is already full\.$/, m => `${P(m[1])}의 PP는 이미 가득 차 있다.`],
  [/^(.+)'s PP was fully restored!$/, m => `${P(m[1])}의 PP가 모두 회복되었다!`],
  [/^(.+)'s PP was restored!$/, m => `${P(m[1])}의 PP가 회복되었다!`],
  [/^It won't have any effect on (.+)\.$/, m => `${P(m[1])}에게는 효과가 없을 것 같다.`],
  [/^(.+) was cured!$/, m => `${P(m[1])}의 상태 이상이 나았다!`],
  [/^(.+) recovered (\d+) HP!$/, m => `${P(m[1])}(은)는 HP를 ${m[2]} 회복했다!`],
  [/^Teaches (.+)\. Reusable — (?:any|compatible) Pokémon can learn it\.$/, m => `${KMOVE(m[1])}(을)를 가르친다. 재사용 가능 — 호환되는 포켓몬이 배울 수 있다.`],
  [/^✈ You received HM01 FLY!  (.+) learned Fly!$/, m => `✈ 비전머신01 공중날기를 받았다!  ${P(m[1])}(은)는 공중날기를 배웠다!`],
  [/^(\d+) other party Pokémon$/, m => `다른 파티 포켓몬 ${m[1]}마리`],
  [/^(.+)  \((\d+) to next level\)$/, m => `${m[1]}  (다음 레벨까지 ${m[2]})`],
  [/^Badge Judge: Let me see your case\.\.\. (\d+) of (\d+)\. Every badge in the region\.$/, m => `배지 심사관: 배지 케이스를 보자... ${m[2]}개 중 ${m[1]}개. 지방의 모든 배지가 다 있군.`],
  [/^Badge Judge: Badge check, challenger\. Open your case\.\.\. (\d+) of (\d+)\.$/, m => `배지 심사관: 배지 확인이다, 도전자. 케이스를 열어 봐... ${m[2]}개 중 ${m[1]}개.`],
  [/^Badge Judge: You are still (\d+) short\. Nearest one missing is the (.+) — (.+), at the (.+) Gym\.$/, m => `배지 심사관: 아직 ${m[1]}개가 모자라. 가장 가까운 건 ${tr(m[2])} — ${tr(m[3])}, ${gymPlaceKo(m[4])}에 있어.`],
  [/^어사대장 Hyeon: (\d+) of (\d+)\. A clear and ordered mind\. The academy is satisfied\.$/, m => `어사대장 현: ${m[2]}문제 중 ${m[1]}문제. 맑고 정연한 생각이로군. 서원이 만족했다.`],
  [/^어사대장 Hyeon: (\d+) of (\d+)\. Not yet — a scholar who guesses is no scholar\.$/, m => `어사대장 현: ${m[2]}문제 중 ${m[1]}문제. 아직이다 — 짐작으로 답하는 자는 선비가 아니다.`],
  [/^Royal Warden: You bear (\d+) of the (\d+) regional tablets\. Complete the circuit and return( through this checkpoint)?\.$/, m => `왕실 관리인: 지방 마패 ${m[2]}개 중 ${m[1]}개를 지니고 있군. 순례를 마치고${m[3] ? ' 이 검문소로' : ''} 돌아오너라.`],
  [/^Badge Scanner: Scanning trainer credentials\.\.\. (.+) \/ (\d+) badges detected\.$/, m => `배지 스캐너: 트레이너 정보를 확인하는 중... ${m[1]} / 배지 ${m[2]}개 확인.`],
  [/^사장님: A bowl of our famous 강철도냉면 — chewy sweet-potato noodles in a fiery cold broth\. (.+) a bowl\. Care for one\?$/, m => `사장님: 우리 집 명물 강철도냉면이야 — 쫄깃한 고구마 면에 얼얼하게 차가운 육수. 한 그릇에 ${m[1]}. 한 그릇 할 텐가?`],
  [/^사장님: Ah — a little short, are we\? A bowl is (.+)\. Come back soon, friend!$/, m => `사장님: 아이고 — 돈이 좀 모자라나 보네? 한 그릇에 ${m[1]}이야. 또 와, 친구!`],
  [/^(.+)'s (.+) won't go any (higher|lower)!$/, m => `${P(m[1])}의 ${tr(m[2])}(은)는 더 이상 ${m[3] === 'higher' ? '올라가지' : '내려가지'} 않는다!`],
  [/^What will (.+) do\?  🔴×(\d+)$/, m => `${P(m[1])}(은)는 무엇을 할까?  🔴×${m[2]}`],
  [/^What will (.+) do\?$/, m => `${P(m[1])}(은)는 무엇을 할까?`],
  [/^(.+) fainted!$/,       m => `${P(m[1])}(은)는 쓰러졌다!`],
  [/^Go, (.+)!$/,           m => `가랏, ${P(m[1])}!`],
  [/^Go (.+)!$/,            m => `가랏, ${P(m[1])}!`],
  [/^A wild (.+) appeared!$/, m => `앗! 야생 ${P(m[1])}(이)가 나타났다!`],
  [/^Wild (.+) used (.+)!$/, m => `야생 ${P(m[1])}의 ${KMOVE(m[2])}!`],
  [/^(.+) used (Potion|Super Potion|Hyper Potion|Max Potion|Full Restore) on (.+)!$/,
    m => `${S(m[1])}(은)는 ${P(m[3])}에게 ${KMOVE(m[2])}을(를) 사용했다!`],
  [/^You caught (.+)!$/,    m => `${P(m[1])}(을)를 잡았다!`],
  [/^(.+) threw a Pokéball!$/, m => `${S(m[1])}(이)가 몬스터볼을 던졌다!`],
  [/^(.+) used (.+)!$/,     m => `${P(m[1])}의 ${KMOVE(m[2])}!`],
  [/^(.+) is already in battle!$/, m => `${P(m[1])}(은)는 이미 배틀에 나와 있어!`],
  [/^Go! (.+)!$/,           m => `가랏! ${P(m[1])}!`],
  [/^(.+) sent out (.+)!$/, m => `${S(m[1])}(이)가 ${P(m[2])}(을)를 내보냈다!`],
  [/^✨ (.+) grew to Lv\. (\d+)!$/, m => `✨ ${P(m[1])}(은)는 Lv. ${m[2]}로 성장했다!`],
  [/^(.+) gained (\d+) EXP!$/, m => `${P(m[1])}(은)는 ${m[2]} 경험치를 얻었다!`],
  [/^(.+) also gained (\d+) EXP!$/, m => `${P(m[1])}(도) ${m[2]} 경험치를 얻었다!`],
  // ── Battle results, capture, party/PC and trainer lines ──
  [/^(.+) fainted! You win!$/,  m => `${P(m[1])}(은)는 쓰러졌다! 승리했다!`],
  [/^(.+) fainted! You lose!$/, m => `${P(m[1])}(은)는 쓰러졌다! 패배했다...`],
  [/^You got (.+) for winning!$/, m => `이겨서 ${m[1]}을(를) 얻었다!`],
  [/^(.+) wants to battle!$/,   m => `${S(m[1])}(이)가 승부를 걸어왔다!`],
  [/^(.+) sent out (.+)\.$/,    m => `${S(m[1])}(이)가 ${P(m[2])}을(를) 내보냈다.`],
  [/^Will you switch your Pokémon\?$/, () => `포켓몬을 교체할까요?`],
  [/^(.+): You're out of Pokémon! Better luck next time\.$/, m => `${S(m[1])}: 네 포켓몬이 다 쓰러졌군! 다음 기회를 노려봐.`],
  [/^Leader Jin: (.+), step forward!$/, m => `관장 진: ${P(m[1])}, 나서라!`],
  [/^(.+) threw a (.+)!$/,      m => `${P(m[1])}(은)는 ${KMOVE(m[2])}을(를) 던졌다!`],
  [/^✨ Gotcha! (.+) was caught!$/, m => `✨ 좋았어! ${P(m[1])}(을)를 잡았다!`],
  [/^Added to your party!$/,    () => `파티에 추가되었다!`],
  [/^But your party is full\.$/, () => `하지만 파티가 가득 찼다.`],
  [/^Oh no! (.+) broke free!$/, m => `안 돼! ${P(m[1])}(이)가 튀어나왔다!`],
  [/^(.+) joined the party!$/,  m => `${P(m[1])}(이)가 파티에 합류했다!`],
  [/^(.+) was sent to the PC\.$/, m => `${P(m[1])}(은)는 PC로 보내졌다.`],
  [/^Max HP: (\d+)$/,           m => `최대 HP: ${m[1]}`],
  [/^(.+)'s (.+) prevents escape!$/, m => `${P(m[1])}의 ${AB(m[2])}(으)로 도망칠 수 없다!`],
  // ── Status conditions (inflicted / persistent turn effects) ──
  [/^(.+) was paralyzed!$/,   m => `${P(m[1])}(은)는 마비되어 버렸다!`],
  [/^(.+) was burned!$/,      m => `${P(m[1])}(은)는 화상을 입었다!`],
  [/^(.+) was poisoned!$/,    m => `${P(m[1])}(은)는 독에 걸렸다!`],
  [/^(.+) was badly poisoned!$/, m => `${P(m[1])}(은)는 맹독에 걸렸다!`],
  [/^(.+) fell asleep!$/,     m => `${P(m[1])}(은)는 잠들어 버렸다!`],
  [/^(.+) was frozen!$/,      m => `${P(m[1])}(은)는 얼어붙었다!`],
  [/^(.+) was afflicted!$/,   m => `${P(m[1])}(은)는 상태이상에 걸렸다!`],
  [/^(.+) is paralyzed! It can't move!$/, m => `${P(m[1])}(은)는 몸이 저려서 움직일 수 없다!`],
  [/^(.+) is fast asleep\.$/, m => `${P(m[1])}(은)는 새근새근 잠들어 있다.`],
  [/^(.+) is frozen solid!$/, m => `${P(m[1])}(은)는 꽁꽁 얼어붙었다!`],
  [/^(.+) woke up!$/,         m => `${P(m[1])}(은)는 잠에서 깨어났다!`],
  [/^(.+) thawed out!$/,      m => `${P(m[1])}의 얼음이 녹았다!`],
  [/^(.+)'s Insomnia woke it up!$/, m => `${P(m[1])}의 불면 특성으로 잠에서 깨어났다!`],
  [/^(.+)'s Limber cured its paralysis!$/, m => `${P(m[1])}의 유연 특성으로 마비가 나았다!`],
  [/^(.+)'s Hydration cured its status condition!$/, m => `${P(m[1])}의 촉촉바디 특성으로 상태이상이 나았다!`],
  [/^(.+)'s Shed Skin cured its status condition!$/, m => `${P(m[1])}의 탈피 특성으로 상태이상이 나았다!`],
  [/^(.+)'s Natural Cure healed its status condition!$/, m => `${P(m[1])}의 자연회복 특성으로 상태이상이 나았다!`],
  // ── Stat-stage changes ──
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) rose drastically!$/, m => `${P(m[1])}의 ${ST(m[2])}(이)가 매우 크게 올랐다!`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) rose sharply!$/, m => `${P(m[1])}의 ${ST(m[2])}(이)가 크게 올랐다!`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) rose!$/, m => `${P(m[1])}의 ${ST(m[2])}(이)가 올랐다!`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) harshly fell!$/, m => `${P(m[1])}의 ${ST(m[2])}(이)가 크게 떨어졌다!`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) fell!$/, m => `${P(m[1])}의 ${ST(m[2])}(이)가 떨어졌다!`],
  [/^(.+)'s (.+) won't go any higher!$/, m => `${P(m[1])}의 ${ST(m[2])}(은)는 더 이상 오르지 않는다!`],
  [/^(.+)'s (.+) won't go any lower!$/, m => `${P(m[1])}의 ${ST(m[2])}(은)는 더 이상 내려가지 않는다!`],
  [/^(.+)'s lowered stats returned to normal!$/, m => `${P(m[1])}의 떨어진 능력이 원래대로 돌아왔다!`],
  // ── Ability-inflicted status ──
  [/^(.+) was paralyzed by (.+)!$/, m => `${P(m[1])}(은)는 ${AB(m[2])}(으)로 마비되었다!`],
  [/^(.+) was burned by (.+)!$/, m => `${P(m[1])}(은)는 ${AB(m[2])}(으)로 화상을 입었다!`],
  [/^(.+) was poisoned by (.+)!$/, m => `${P(m[1])}(은)는 ${AB(m[2])}(으)로 독에 걸렸다!`],
  [/^(.+) was afflicted by (.+)!$/, m => `${P(m[1])}(은)는 ${AB(m[2])}(으)로 상태이상에 걸렸다!`],
  [/^(.+) was captivated by (.+)!$/, m => `${P(m[1])}(은)는 ${AB(m[2])}(으)로 헤롱헤롱해졌다!`],
  [/^(.+) fell in love through Cute Charm!$/, m => `${P(m[1])}(은)는 헤롱헤롱바디로 헤롱헤롱해졌다!`],
  // ── Weather / entry / stat abilities ──
  [/^(.+)'s Drizzle made it rain!$/, m => `${P(m[1])}의 잔비 특성으로 비가 내리기 시작했다!`],
  [/^(.+)'s Drought intensified the sunlight!$/, m => `${P(m[1])}의 가뭄 특성으로 햇살이 강해졌다!`],
  [/^(.+)'s Sand Stream whipped up a sandstorm!$/, m => `${P(m[1])}의 모래날림 특성으로 모래바람이 일었다!`],
  [/^(.+)'s Snow Warning summoned snow!$/, m => `${P(m[1])}의 눈퍼뜨리기 특성으로 눈이 내리기 시작했다!`],
  [/^(.+)'s Inner Focus prevented Intimidate!$/, m => `${P(m[1])}의 정신력 특성으로 위협을 막았다!`],
  [/^(.+)'s Ancient Activation boosted its strongest stat!$/, m => `${P(m[1])}의 고대의 태동으로 가장 높은 능력이 강해졌다!`],
  [/^(.+)'s Stonegaze lowered (.+)'s Speed!$/, m => `${P(m[1])}의 돌응시로 ${P(m[2])}의 스피드가 떨어졌다!`],
  [/^(.+)'s (.+) lowered (.+)'s Attack!$/, m => `${P(m[1])}의 ${AB(m[2])} 특성으로 ${P(m[3])}의 공격이 떨어졌다!`],
  // ── Move / ability effects ──
  [/^(.+)'s attack missed!$/, m => `${P(m[1])}의 공격은 빗나갔다!`],
  [/^(.+) began charging power!$/, m => `${P(m[1])}(은)는 힘을 모으기 시작했다!`],
  [/^(.+) flew up high!$/, m => `${P(m[1])}(은)는 하늘 높이 날아올랐다!`],
  [/^(.+) vanished from sight!$/, m => `${P(m[1])}(은)는 모습을 감췄다!`],
  [/^(.+) restored (\d+) HP!$/, m => `${P(m[1])}(은)는 HP를 ${m[2]} 회복했다!`],
  [/^(.+)'s HP is already full!$/, m => `${P(m[1])}의 HP는 이미 가득 찼다!`],
  [/^(.+) absorbed (\d+) HP!$/, m => `${P(m[1])}(은)는 HP를 ${m[2]} 흡수했다!`],
  [/^(.+) was damaged by recoil!$/, m => `${P(m[1])}(은)는 반동으로 데미지를 입었다!`],
  [/^(.+) flinched and couldn't move!$/, m => `${P(m[1])}(은)는 풀이 죽어 움직일 수 없다!`],
  [/^(.+) is in love!$/, m => `${P(m[1])}(은)는 헤롱헤롱 상태다!`],
  [/^(.+) is immobilized by love!$/, m => `${P(m[1])}(은)는 헤롱헤롱해서 움직일 수 없다!`],
  [/^(.+) became confused!$/, m => `${P(m[1])}(은)는 혼란에 빠졌다!`],
  [/^(.+) is already confused!$/, m => `${P(m[1])}(은)는 이미 혼란 상태다!`],
  [/^(.+) is confused!$/, m => `${P(m[1])}(은)는 혼란 상태다!`],
  [/^(.+) snapped out of confusion!$/, m => `${P(m[1])}의 혼란이 풀렸다!`],
  [/^(.+) hurt itself in confusion for (\d+) HP!$/, m => `${P(m[1])}(은)는 영문도 모른 채 자신을 공격해 HP ${m[2]}의 피해를 입었다!`],
  [/^(.+)'s (.+) is disabled!$/, m => `${P(m[1])}의 ${KMOVE(m[2])} 기술은 봉인되어 있다!`],
  [/^(.+) was seeded!$/, m => `${P(m[1])}에게 씨가 심어졌다!`],
  [/^Leech Seed could not affect (.+)!$/, m => `${P(m[1])}에게는 씨뿌리기가 통하지 않았다!`],
  [/^(.+)'s Lum Berry cured its status condition!$/, m => `${P(m[1])}의 리샘열매가 상태이상을 치료했다!`],
  [/^(.+) was hurt by (burn|poison)!$/, m => `${P(m[1])}(은)는 ${m[2] === 'burn' ? '화상' : '독'}의 피해를 입었다!`],
  [/^(.+) was buffeted by the sandstorm!$/, m => `${P(m[1])}(은)는 모래바람에 휩쓸렸다!`],
  [/^(.+)'s health was sapped by Leech Seed!$/, m => `${P(m[1])}의 체력을 씨뿌리기가 빼앗았다!`],
  [/^(.+) restored (\d+) HP with Leftovers!$/, m => `${P(m[1])}(은)는 먹다남은음식으로 HP를 ${m[2]} 회복했다!`],
  [/^(.+) restored (\d+) HP with its (Oran Berry|Sitrus Berry)!$/, m => `${P(m[1])}(은)는 ${KMOVE(m[3])}(으)로 HP를 ${m[2]} 회복했다!`],
  [/^(.+)'s Cheek Pouch restored (\d+) more HP!$/, m => `${P(m[1])}의 볼주머니로 HP를 ${m[2]} 더 회복했다!`],
  [/^The weather returned to normal\.$/, () => '날씨가 원래대로 돌아왔다.'],
  [/^(.+) flinched from Stench!$/, m => `${P(m[1])}(은)는 악취 특성에 풀이 죽었다!`],
  [/^(.+) endured the hit with Sturdy!$/, m => `${P(m[1])}(은)는 옹골참 특성으로 공격을 버텨냈다!`],
  [/^(.+) is immune through Levitate!$/, m => `${P(m[1])}(은)는 부유 특성으로 공격을 받지 않았다!`],
  [/^(.+)'s Flash Fire absorbed the flames!$/, m => `${P(m[1])}의 타오르는불꽃 특성이 불꽃을 흡수했다!`],
  [/^(.+)'s Lightning Rod nullified the attack and raised Sp\. Atk!$/, m => `${P(m[1])}의 피뢰침 특성이 공격을 무효화하고 특수공격을 올렸다!`],
  [/^(.+)'s Volt Absorb restored (\d+) HP!$/, m => `${P(m[1])}의 축전 특성으로 HP를 ${m[2]} 회복했다!`],
  [/^(.+)'s Water Absorb restored (\d+) HP!$/, m => `${P(m[1])}의 저수 특성으로 HP를 ${m[2]} 회복했다!`],
  [/^(.+)'s Water Compaction sharply raised Defense!$/, m => `${P(m[1])}의 꾸덕꾸덕굳기 특성으로 방어가 크게 올랐다!`],
  [/^(.+)'s (.+) raised Attack!$/, m => `${P(m[1])}의 ${AB(m[2])} 특성으로 공격이 올랐다!`],
  [/^(.+)'s (.+) powered up the move!$/, m => `${P(m[1])}의 ${AB(m[2])} 특성으로 기술이 강해졌다!`],
  [/^(.+)'s Pixilate turned the move into Fairy type!$/, m => `${P(m[1])}의 페어리스킨 특성으로 기술이 페어리타입이 되었다!`],
  [/^(.+)'s Protean changed it to (.+) type!$/, m => `${P(m[1])}의 변환자재 특성으로 ${TY(m[2])}타입이 되었다!`],
  [/^(.+) changed to (.+) type!$/, m => `${P(m[1])}(은)는 ${TY(m[2])}타입이 되었다!`],
  [/^(.+)'s Cursed Body disabled (.+)!$/, m => `${P(m[1])}의 저주받은바디 특성이 ${KMOVE(m[2])}(을)를 사슬묶기했다!`],
  [/^(.+)'s Dancer copied (.+)!$/, m => `${P(m[1])}의 발놀림 특성이 ${KMOVE(m[2])}(을)를 따라했다!`],
  [/^(.+)'s Overcoat blocked the powder!$/, m => `${P(m[1])}의 폭풍대비 특성으로 가루를 막았다!`],
  // Evolution
  [/^What\? (.+) is evolving!$/,                       m => `어라? ${P(m[1])}의 모습이...!`],
  [/^Congratulations! Your ([\s\S]+?)\nevolved into (.+)!$/, m => `축하해! ${P(m[1])}(이)가\n${P(m[2])}(으)로 진화했다!`],
  [/^(.+) stopped evolving!$/,                         m => `${P(m[1])}의 진화가 멈췄다!`],
  // Trainer battle flow
  [/^(.+) wants to battle!$/,   m => `${S(m[1])}(이)가 승부를 걸어왔다!`],
  [/^You got (.+) for winning!$/, m => `이겨서 ${m[1]}을 얻었다!`],
  // New-game name prompts (embed the chosen names)
  [/^Prof\. Song: This spirited young trainer will be your rival, (.+)\. What is their name\?$/,
    m => `송 박사: 이 활기찬 젊은 트레이너가 네 라이벌이 될 거야, ${m[1]}. 그 아이의 이름은?`],
  [/^Prof\. Song: Now you're all set, (.+)! (.+) is waiting to see how far you'll go\. I hope you enjoy your adventure!$/,
    m => `송 박사: 이제 다 됐구나, ${m[1]}! ${m[2]}이와 네가 얼마나 멀리 갈지 지켜보고 있어. 즐거운 모험이 되길 바란다!`],
  // Waterfall City — rival departure cutscene (speaker is the rival's chosen name)
  [/^(.+): Hey, (.+)! Stop right there\.$/,        m => `${S(m[1])}: 야, ${m[2]}! 거기 서.`],
  [/^(.+): You think you can just leave town with (.+)\?$/, m => `${S(m[1])}: 그 ${P(m[2])} 데리고 그냥 마을을 뜰 수 있을 것 같아?`],
  [/^(.+): I chose (.+)\.\nWe have both been waiting for this\.$/, m => `${S(m[1])}: 난 ${P(m[2])}(으)로 정했어.\n우리 둘 다 이 순간을 기다려왔잖아.`],
  // Waterfall City — Mom (home) and Prof. Song (lab), embedding the starter's name
  [/^Mom: So you chose (.+)! I'm so proud of you\.$/, m => `엄마: ${P(m[1])}(으)로 정했구나! 정말 자랑스러워.`],
  [/^Prof\. Song: How is (.+) settling in\? A fine choice — I can tell you two already trust each other\.$/,
    m => `송 박사: ${P(m[1])}(은)는 잘 적응하고 있니? 훌륭한 선택이야 — 너희 둘은 벌써 서로를 믿고 있는 게 보이는구나.`],
  // ── Battle results / wild capture / EXP / TM ──
  [/^(.+) fainted! You win!$/,  m => `${P(m[1])}(은)는 쓰러졌다! 승리!`],
  [/^(.+) fainted! You lose!$/, m => `${P(m[1])}(은)는 쓰러졌다! 패배...`],
  [/^(.+) fainted\.\.\.$/,      m => `${P(m[1])}(은)는 쓰러졌다...`],
  [/^Leader Jin: (.+), step forward!$/,          m => `관장 진: ${P(m[1])}, 나서라!`],
  [/^Leader Jin: You are strong\. (.+), come!$/, m => `관장 진: 강하구나. ${P(m[1])}, 나와라!`],
  [/^Oh no! (.+) broke free!$/, m => `이런! ${P(m[1])}(이)가 튀어나왔다!`],
  [/^(.+) joined the party!\n(.+) was sent to the PC\.$/, m => `${P(m[1])}(이)가 동료에 합류했다!\n${P(m[2])}(은)는 PC로 보내졌다.`],
  [/^(.+) was sent to the PC\.$/, m => `${P(m[1])}(은)는 PC로 보내졌다.`],
  [/^Swap a Pokémon for (.+), or send it to the PC\?$/, m => `${P(m[1])}(을)를 위해 포켓몬을 교체할까, 아니면 PC로 보낼까?`],
  [/^✨ Gotcha! (.+) was caught!\nAdded to your party!$/, m => `✨ 좋았어! ${P(m[1])}(을)를 잡았다!\n동료에 추가됐다!`],
  [/^✨ Gotcha! (.+) was caught!\nBut your party is full\.$/, m => `✨ 좋았어! ${P(m[1])}(을)를 잡았다!\n하지만 동료가 가득 찼다.`],
  [/^✨ (.+) grew to Lv\. (\d+)!\nMax HP: (\d+)$/, m => `✨ ${P(m[1])}(은)는 Lv. ${m[2]}로 성장했다!\n최대 HP: ${m[3]}`],
  [/^\n✨ (.+) grew to Lv\. (\d+)!$/, m => `\n✨ ${P(m[1])}(은)는 Lv. ${m[2]}로 성장했다!`],
  [/^Received: TM — (.+)!  \(Check your Bag to teach it\.\)$/, m => `받았다: 기술머신 — ${KMOVE(m[1])}!  (가방에서 가르칠 수 있어.)`],
  // ── Trainer battle flow ──
  [/^(.+) sent out (.+)\.\nWill you switch your Pokémon\?$/, m => `${S(m[1])}(이)가 ${P(m[2])}(을)를 내보냈다.\n포켓몬을 교체할까?`],
  [/^([\s\S]+)\nYou got (.+) for winning!$/, m => `${tr(m[1])}\n승리 보상으로 ${m[2]}을(를) 얻었다!`],
  // ── Rival battle ──
  [/^(.+): Tch\. You got me this time\.\n(.+) gained (\d+) EXP!$/, m => `${S(m[1])}: 쳇. 이번엔 네가 이겼군.\n${P(m[2])}(은)는 ${m[3]} 경험치를 얻었다!`],
  [/^You lost\.\.\.\n(.+): Don't give up\. Come back stronger!\nMom healed your Pokémon at home\.$/, m => `졌다...\n${S(m[1])}: 포기하지 마. 더 강해져서 돌아와!\n엄마가 집에서 네 포켓몬을 회복시켜줬다.`],
  // ── Menu — moves / lead / badges ──
  [/^(.+) forgot (.+) and learned (.+)!$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 잊고 ${KMOVE(m[3])}(을)를 배웠다!`],
  [/^(.+) already knows (.+)\.$/, m => `${P(m[1])}(은)는 이미 ${KMOVE(m[2])}(을)를 알고 있어.`],
  [/^(.+) can't learn (.+)\.$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 배울 수 없다.`],
  [/^(.+) did not learn (.+)\.$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 배우지 않았다.`],
  [/^(.+) wants to learn (.+), but it already knows 4 moves\.$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 배우고 싶어하지만, 이미 기술을 4개 배웠어.`],
  [/^(.+) wants to learn (.+)\.$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 배우고 싶어해.`],
  [/^(.+) learned (.+)!$/, m => `${P(m[1])}(은)는 ${KMOVE(m[2])}(을)를 배웠다!`],
  [/^(.+) is now your lead!$/, m => `${P(m[1])}(을)를 선두로 지정했다!`],
  [/^(\d+) of (\d+) badges collected\. Tap to view your case\.$/, m => `배지 ${m[2]}개 중 ${m[1]}개 획득. 탭하면 배지 케이스를 봐.`],
  [/^Teach (.+) to…$/, m => `${KMOVE(m[1])}(을)를 누구에게 가르칠까…`],
  [/^Use (.+) on…$/, m => `${KMOVE(m[1])}(을)를 누구에게 쓸까…`],
  [/^(.+) is already holding (.+)\.$/, m => `${P(m[1])}(은)는 이미 ${m[2]}을(를) 지니고 있어.`],
  [/^(.+) won't react to (.+)\.$/, m => `${P(m[1])}(은)는 ${m[2]}에 반응하지 않는다.`],
  [/^(.+) is reacting to (.+)!$/, m => `${P(m[1])}(이)가 ${m[2]}에 반응하고 있다!`],
  [/^(.+) swapped its held item for (.+)\.$/, m => `${P(m[1])}(은)는 지닌물건을 ${m[2]}(으)로 바꿨다.`],
  [/^(.+) is now holding (.+)\.$/, m => `${P(m[1])}(은)는 ${m[2]}을(를) 지니게 되었다.`],
  [/^You don't have that item\.$/, () => '그 도구를 가지고 있지 않다.'],
  // ── Quiz / checkpoints ──
  [/^Question (\d+) of (\d+)\.$/, m => `${m[2]}문제 중 ${m[1]}번.`],
  [/^어사대장 Hyeon: (\d+) of (\d+)\. A clear and ordered mind\. The academy is satisfied\.$/, m => `어사대장 현: ${m[2]}문제 중 ${m[1]}개 정답. 맑고 정연한 정신이군. 학원은 만족한다.`],
  [/^어사대장 Hyeon: (\d+) of (\d+)\. Not yet — a scholar who guesses is no scholar\.$/, m => `어사대장 현: ${m[2]}문제 중 ${m[1]}개 정답. 아직이다 — 찍는 자는 학자가 아니다.`],
  [/^Receptionist: (\d+) of the Elite Four down already — the whole region is talking about you\.$/, m => `안내원: 벌써 사천왕 중 ${m[1]}명 격파 — 온 지역이 네 이야기로 떠들썩해.`],
  [/^League Warden: You hold (\d+) of 8 마패\. Complete the inspectorate circuit, defeat Supreme Gwang in Gwanmunseong, and return\.$/, m => `리그 문지기: 현재 마패 8개 중 ${m[1]}개를 지니고 있군. 어사대 순회를 마치고, 관문성에서 총수 광을 이기고 돌아와라.`],
  [/^Royal Warden: You bear (\d+) of the (\d+) regional tablets\. Complete the circuit and return\.$/, m => `왕실 관리인: 현재 지방 석판 ${m[2]}개 중 ${m[1]}개를 지니고 있군. 순회를 마치고 돌아오라.`],
  [/^Royal Warden: You bear (\d+) of the (\d+) regional tablets\. Complete the circuit and return through this checkpoint\.$/, m => `왕실 관리인: 현재 지방 마패 ${m[2]}개 중 ${m[1]}개를 지니고 있군. 순회를 마치고 이 검문소로 돌아오라.`],
  [/^Supreme Gwang: You have (\d+) of the 7 regional 마패\. Return when you have mastered all seven regional trials\.$/, m => `총수 광: 현재 지방 마패 7개 중 ${m[1]}개를 지니고 있군. 일곱 지방 시험을 모두 통달한 뒤에 돌아오라.`],
  // ── Starter select / badge scanner ──
  [/^Choose (.+)\?$/, m => `${P(m[1])}(으)로 정할까?`],
  [/^Badge Scanner: Scanning trainer credentials\.\.\. (\d+) \/ (\d+) badges detected\.$/, m => `배지 스캐너: 트레이너 자격 확인 중... ${m[2]}개 중 ${m[1]}개 배지 감지됨.`],
  [/^Badge Scanner: Scanning trainer credentials\.\.\. all (\d+) region badges verified\.$/, m => `배지 스캐너: 트레이너 자격 확인 중... ${m[1]}개 지역 배지 전부 확인됨.`],
  [/^Badge Scanner: The gate is sealed\. Still missing: (.+)\.$/, m => `배지 스캐너: 관문이 봉인돼 있다. 아직 부족: ${m[1]}.`],
  // ── Starter select — Prof. Song hands over the Pokédex ──
  [/^Prof\. Song: Excellent choice! (.+) is happy to travel with you\.\nAnd take this — your very own Pokédex! Press M, open your BAG,\nand select the Pokémon Encyclopedia to study every Pokémon you meet\.$/,
    m => `송 박사: 훌륭한 선택이야! ${P(m[1])}(도) 함께 여행하게 되어 기뻐하고 있어.\n그리고 이걸 받으렴 — 전용 포켓몬 도감이야! M을 눌러 가방을 열고,\n포켓몬 도감을 선택해 만나는 모든 포켓몬을 조사해 보렴.`],
  [/^Prof\. Song: One more thing — take this Exp\. Share\.\nWhile it's ON, every Pokémon in your party gains EXP from battle,\neven benched ones\. Open your BAG anytime to switch it on or off\.$/,
    () => `송 박사: 하나 더 — 이 학습장치를 받아.\n켜져 있는 동안엔 배틀에서 얻은 경험치를 파티의 모든 포켓몬이 나눠 받아,\n벤치에 있는 포켓몬도 말이야. 가방에서 언제든 켜고 끌 수 있어.`],
  // ── EXP-to-next-level suffix + map / city signposts ──
  [/^([\s\S]+)  \((\d+) to next level\)$/, m => `${tr(m[1])}  (다음 레벨까지 ${m[2]})`],
  [/^📍 You are here — (.+) \((.+)\)$/, m => `📍 현재 위치 — ${m[2]}`],
  [/^🏙 Capitol City( — .+)?$/, m => `🏙 소올 시티${m[1] ? tr(m[1]) : ''}`],
  [/^Teach (.+) to a Pokémon to fly between cities\.   ·   ESC\/M: close$/, m => `${KMOVE(m[1])}을(를) 포켓몬에게 가르치면 도시 사이를 즉시 비행할 수 있어.   ·   ESC/M: 닫기`],
  // Move-learning menu prompts + stage signs
  [/^Forget a move to learn (.+)\?$/, m => `${KMOVE(m[1])}(을)를 배우려면 기술 하나를 잊어야 할까?`],
  [/^✕ Don't learn (.+)$/, m => `✕ ${KMOVE(m[1])} 안 배우기`],
  [/^STAGE (\d+)$/, m => `스테이지 ${m[1]}`],
];

const JMOVE = (name: string) => JA_STRINGS[name.trim()] ?? JA_STRING_LC.get(name.trim().toLowerCase()) ?? name;
const JABILITY = (name: string) => JA_ABILITIES[name.trim().replace(/[-_]+/g, ' ').toLowerCase()] ?? name;
const JSTAT: Record<string, string> = {
  Attack: 'こうげき', Defense: 'ぼうぎょ', 'Sp. Atk': 'とくこう',
  'Sp. Def': 'とくぼう', Speed: 'すばやさ', Accuracy: '命中率', Evasion: '回避率',
};
const JTYPE = (t: string) => JA_TYPES[t?.toLowerCase?.()] ?? t;

/** High-frequency dynamic battle copy. Long-form story dialogue that has not yet
 * been authored in Japanese deliberately remains English instead of showing an
 * empty string or a machine-translated proper noun. */
const BATTLE_PATTERNS_JA: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^(.+) wants to learn (.+), but it already knows 4 moves\.$/, m =>
    `${P(m[1])}は ${JMOVE(m[2])}を おぼえたいが、わざを 4つ おぼえている。`],
  [/^What will (.+) do\?  🔴×(\d+)$/, m => `${P(m[1])}は どうする？  🔴×${m[2]}`],
  [/^What will (.+) do\?$/, m => `${P(m[1])}は どうする？`],
  [/^A wild (.+) appeared!$/, m => `野生の ${P(m[1])}が 飛び出してきた！`],
  [/^(.+) wants to battle!$/, m => `${S(m[1])}が 勝負をしかけてきた！`],
  [/^Go,? (.+)!$/, m => `ゆけっ！ ${P(m[1])}！`],
  [/^(.+) sent out (.+)!$/, m => `${S(m[1])}は ${P(m[2])}を くりだした！`],
  [/^(.+) sent out (.+)\.\nWill you switch your Pokémon\?$/, m =>
    `${S(m[1])}は ${P(m[2])}を くりだした。\nポケモンを 入れ替えますか？`],
  [/^(.+) used (Potion|Super Potion|Hyper Potion|Max Potion|Full Restore) on (.+)!$/, m =>
    `${S(m[1])}は ${P(m[3])}に ${JMOVE(m[2])}を 使った！`],
  [/^(.+) recovered (\d+) HP!$/, m => `${P(m[1])}は HPを ${m[2]} 回復した！`],
  [/^(.+) has fainted — use a Revive first\.$/, m => `${P(m[1])}は ひんし状態だ――先に げんきのかけらを 使おう。`],
  [/^(.+)'s HP is already full\.$/, m => `${P(m[1])}の HPは すでに 満タンだ。`],
  [/^(.+) isn't fainted\.$/, m => `${P(m[1])}は ひんしではない。`],
  [/^(.+) was revived!$/, m => `${P(m[1])}は 元気を とりもどした！`],
  [/^(.+)'s PP is already full\.$/, m => `${P(m[1])}の PPは すでに 満タンだ。`],
  [/^(.+)'s PP was fully restored!$/, m => `${P(m[1])}の PPが すべて 回復した！`],
  [/^(.+)'s PP was restored!$/, m => `${P(m[1])}の PPが 回復した！`],
  [/^It won't have any effect on (.+)\.$/, m => `${P(m[1])}には 効果が ないようだ。`],
  [/^(.+) was cured!$/, m => `${P(m[1])}の 状態異常が 治った！`],
  [/^Teaches (.+)\. Reusable — (?:any|compatible) Pokémon can learn it\.$/, m => `${JMOVE(m[1])}を おぼえさせる。 何度でも使え、相性の合うポケモンが おぼえられる。`],
  [/^Wild (.+) used (.+)!$/, m => `野生の ${P(m[1])}の ${JMOVE(m[2])}！`],
  [/^(.+) used (.+)!$/, m => `${P(m[1])}の ${JMOVE(m[2])}！`],
  [/^(.+) fainted!$/, m => `${P(m[1])}は たおれた！`],
  [/^(.+) fainted! You win!$/, m => `${P(m[1])}は たおれた！ 勝利！`],
  [/^(.+) fainted! You lose!$/, m => `${P(m[1])}は たおれた！ 敗北……`],
  [/^(.+) gained (\d+) EXP!$/, m => `${P(m[1])}は ${m[2]} 経験値を もらった！`],
  [/^✨ (.+) grew to Lv\. (\d+)!$/, m => `✨ ${P(m[1])}は Lv.${m[2]}に あがった！`],
  [/^✨ (.+) grew to Lv\. (\d+)!\nMax HP: (\d+)$/, m =>
    `✨ ${P(m[1])}は Lv.${m[2]}に あがった！\n最大HP：${m[3]}`],
  [/^(.+) is now your lead!$/, m => `${P(m[1])}を 先頭にした！`],
  [/^(.+) learned (.+)!$/, m => `${P(m[1])}は ${JMOVE(m[2])}を おぼえた！`],
  [/^(.+) forgot (.+) and learned (.+)!$/, m => `${P(m[1])}は ${JMOVE(m[2])}を わすれて ${JMOVE(m[3])}を おぼえた！`],
  [/^(.+) already knows (.+)\.$/, m => `${P(m[1])}は すでに ${JMOVE(m[2])}を おぼえている。`],
  [/^(.+) can't learn (.+)\.$/, m => `${P(m[1])}は ${JMOVE(m[2])}を おぼえられない。`],
  [/^(.+) did not learn (.+)\.$/, m => `${P(m[1])}は ${JMOVE(m[2])}を おぼえなかった。`],
  [/^(.+) wants to learn (.+), but it already knows 4 moves\.$/, m =>
    `${P(m[1])}は ${JMOVE(m[2])}を おぼえたい……しかし わざを4つ おぼえている。`],
  [/^(.+) wants to learn (.+)\.$/, m => `${P(m[1])}は ${JMOVE(m[2])}を おぼえたがっている。`],
  [/^(.+)'s attack missed!$/, m => `${P(m[1])}の 攻撃は はずれた！`],
  [/^(.+) restored (\d+) HP!$/, m => `${P(m[1])}は HPを ${m[2]} 回復した！`],
  [/^(.+)'s HP is already full!$/, m => `${P(m[1])}の HPは 満タンだ！`],
  [/^(.+) absorbed (\d+) HP!$/, m => `${P(m[1])}は HPを ${m[2]} 吸い取った！`],
  [/^(.+) was damaged by recoil!$/, m => `${P(m[1])}は 反動で ダメージを受けた！`],
  [/^(.+) flinched and couldn't move!$/, m => `${P(m[1])}は ひるんで 動けない！`],
  [/^(.+) is in love!$/, m => `${P(m[1])}は メロメロだ！`],
  [/^(.+) is immobilized by love!$/, m => `${P(m[1])}は メロメロで 技が出せない！`],
  [/^(.+) fell in love through Cute Charm!$/, m => `${P(m[1])}は メロメロボディで メロメロになった！`],
  [/^(.+) became confused!$/, m => `${P(m[1])}は 混乱した！`],
  [/^(.+) is already confused!$/, m => `${P(m[1])}は すでに混乱している！`],
  [/^(.+) is confused!$/, m => `${P(m[1])}は 混乱している！`],
  [/^(.+) snapped out of confusion!$/, m => `${P(m[1])}の 混乱がとけた！`],
  [/^(.+) hurt itself in confusion for (\d+) HP!$/, m => `${P(m[1])}は わけも分からず自分を攻撃して HP ${m[2]}のダメージ！`],
  [/^(.+)'s (.+) is disabled!$/, m => `${P(m[1])}の ${JMOVE(m[2])}は かなしばりで出せない！`],
  [/^(.+) was seeded!$/, m => `${P(m[1])}に やどりぎのタネを植えつけた！`],
  [/^Leech Seed could not affect (.+)!$/, m => `${P(m[1])}には やどりぎのタネが効かなかった！`],
  [/^(.+)'s Lum Berry cured its status condition!$/, m => `${P(m[1])}の ラムのみが 状態異常を治した！`],
  [/^(.+) was hurt by (burn|poison)!$/i, m => `${P(m[1])}は ${m[2].toLowerCase() === 'burn' ? 'やけど' : '毒'}のダメージを受けた！`],
  [/^(.+) was hurt by (.+)'s Rocky Helmet!$/i, m => `${P(m[1])}は ${P(m[2])}の ゴツゴツメットで ダメージを受けた！`],
  [/^(.+) restored (\d+) HP with Shell Bell!$/, m => `${P(m[1])}は かいがらのすずで HPを ${m[2]} 回復した！`],
  [/^(.+) hung on using its Focus Sash!$/, m => `${P(m[1])}は きあいのタスキで もちこたえた！`],
  [/^(.+) was buffeted by the sandstorm!$/, m => `${P(m[1])}は 砂あらしに巻き込まれた！`],
  [/^(.+)'s health was sapped by Leech Seed!$/, m => `${P(m[1])}は やどりぎのタネに HPを吸い取られた！`],
  [/^(.+) restored (\d+) HP with Leftovers!$/, m => `${P(m[1])}は たべのこしで HPを ${m[2]} 回復した！`],
  [/^(.+) restored (\d+) HP with its (Oran Berry|Sitrus Berry)!$/, m => `${P(m[1])}は きのみで HPを ${m[2]} 回復した！`],
  [/^(.+)'s Cheek Pouch restored (\d+) more HP!$/, m => `${P(m[1])}の ほおぶくろで HPを ${m[2]} さらに回復した！`],
  [/^The weather returned to normal\.$/, () => '天気が元に戻った。'],
  [/^(.+) was paralyzed!$/, m => `${P(m[1])}は まひして 技が出にくくなった！`],
  [/^(.+) was burned!$/, m => `${P(m[1])}は やけどを負った！`],
  [/^(.+) was poisoned!$/, m => `${P(m[1])}は 毒をあびた！`],
  [/^(.+) was badly poisoned!$/, m => `${P(m[1])}は もうどくをあびた！`],
  [/^(.+) fell asleep!$/, m => `${P(m[1])}は 眠ってしまった！`],
  [/^(.+) was frozen!$/, m => `${P(m[1])}は 凍ってしまった！`],
  [/^(.+) woke up!$/, m => `${P(m[1])}は 目を覚ました！`],
  [/^(.+) thawed out!$/, m => `${P(m[1])}の 氷がとけた！`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) rose!$/, m => `${P(m[1])}の ${JSTAT[m[2]]}が 上がった！`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) rose sharply!$/, m => `${P(m[1])}の ${JSTAT[m[2]]}が ぐーんと上がった！`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) fell!$/, m => `${P(m[1])}の ${JSTAT[m[2]]}が 下がった！`],
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) harshly fell!$/, m => `${P(m[1])}の ${JSTAT[m[2]]}が がくっと下がった！`],
  [/^(.+)'s Drizzle made it rain!$/, m => `${P(m[1])}の あめふらしで 雨が降り始めた！`],
  [/^(.+)'s Drought intensified the sunlight!$/, m => `${P(m[1])}の ひでりで 日差しが強くなった！`],
  [/^(.+)'s Sand Stream whipped up a sandstorm!$/, m => `${P(m[1])}の すなおこしで 砂あらしになった！`],
  [/^(.+)'s Snow Warning summoned snow!$/, m => `${P(m[1])}の ゆきふらしで 雪が降り始めた！`],
  [/^(.+)'s (.+) prevents escape!$/, m => `${P(m[1])}の ${JABILITY(m[2])}で 逃げられない！`],
  [/^(.+) flew up high!$/, m => `${P(m[1])}は 空高く 飛び上がった！`],
  [/^(.+) began charging power!$/, m => `${P(m[1])}は 力をため始めた！`],
  [/^✨ Gotcha! (.+) was caught!$/, m => `✨ やったー！ ${P(m[1])}を 捕まえた！`],
  [/^✨ Gotcha! (.+) was caught!\nAdded to your party!$/, m =>
    `✨ やったー！ ${P(m[1])}を 捕まえた！\nてもちに 加わった！`],
  [/^✨ Gotcha! (.+) was caught!\nBut your party is full\.$/, m =>
    `✨ やったー！ ${P(m[1])}を 捕まえた！\nしかし てもちが いっぱいだ。`],
  [/^(.+) joined the party!$/, m => `${P(m[1])}を てもちに加えた！`],
  [/^(.+) was sent to the PC\.$/, m => `${P(m[1])}を ボックスへ送った。`],
  [/^You got (.+) for winning!$/, m => `賞金として ${m[1]}を 手に入れた！`],
  [/^Received: TM — (.+)!  \(Check your Bag to teach it\.\)$/, m =>
    `わざマシン「${JMOVE(m[1])}」を 手に入れた！ （バッグから おぼえさせられます）`],
  [/^Congratulations! (.+) Badge obtained! 🏅$/, m => `おめでとう！ ${m[1]}バッジを 手に入れた！ 🏅`],
  [/^Choose (.+)\?$/, m => `${P(m[1])}に しますか？`],
  [/^What\? (.+) is evolving!$/, m => `おや……？ ${P(m[1])}の ようすが……！`],
  [/^Congratulations! Your ([\s\S]+?)\nevolved into (.+)!$/, m =>
    `おめでとう！ ${P(m[1])}は\n${P(m[2])}に 進化した！`],
  [/^(.+) stopped evolving!$/, m => `${P(m[1])}の 進化は 止まった！`],
  [/^(.+) is already holding (.+)\.$/, m => `${P(m[1])}は すでに ${m[2]}を 持っている。`],
  [/^(.+) won't react to (.+)\.$/, m => `${P(m[1])}は ${m[2]}に 反応しない。`],
  [/^(.+) is reacting to (.+)!$/, m => `${P(m[1])}が ${m[2]}に 反応している！`],
  [/^(.+) swapped its held item for (.+)\.$/, m => `${P(m[1])}の 持ち物を ${m[2]}に 取り替えた。`],
  [/^(.+) is now holding (.+)\.$/, m => `${P(m[1])}に ${m[2]}を 持たせた。`],
  [/^You don't have that item\.$/, () => 'その道具を 持っていない。'],
  [/^Prof\. Song: Excellent choice! (.+) is happy to travel with you\.\nAnd take this — your very own Pokédex! Press M, open your BAG,\nand select the Pokémon Encyclopedia to study every Pokémon you meet\.$/, m =>
    `ソン博士: すばらしい選択だ！ ${P(m[1])}も きみと旅ができて うれしそうだ。\nそして これを――きみだけのポケモン図鑑だ！ Mでバッグを開き、\nポケモン図鑑を選んで 出会ったポケモンを調べてみよう。`],
  // ── Parity pass: dynamic lines that previously fell back to English in JA ──
  [/^Go! (.+)!$/, m => `ゆけっ！ ${P(m[1])}！`],
  [/^You caught (.+)!$/, m => `${P(m[1])}を 捕まえた！`],
  [/^(.+) threw a Pokéball!$/, m => `${S(m[1])}は モンスターボールを 投げた！`],
  [/^(.+) threw a (.+)!$/, m => `${S(m[1])}は ${JMOVE(m[2])}を 投げた！`],
  [/^(.+) is already in battle!$/, m => `${P(m[1])}は すでに 場に出ている！`],
  [/^(.+) also gained (\d+) EXP!$/, m => `${P(m[1])}も ${m[2]} 経験値を もらった！`],
  [/^(.+) sent out (.+)\.$/, m => `${S(m[1])}は ${P(m[2])}を くりだした。`],
  [/^Will you switch your Pokémon\?$/, () => `ポケモンを 入れ替えますか？`],
  [/^(.+): You're out of Pokémon! Better luck next time\.$/, m => `${S(m[1])}: きみは 手持ちが 全滅した！ 次の機会を ねらえ。`],
  [/^Added to your party!$/, () => `てもちに 加わった！`],
  [/^But your party is full\.$/, () => `しかし てもちが いっぱいだ。`],
  [/^Max HP: (\d+)$/, m => `最大HP：${m[1]}`],
  // Status conditions
  [/^(.+) was afflicted!$/, m => `${P(m[1])}は 状態異常に なった！`],
  [/^(.+) is paralyzed! It can't move!$/, m => `${P(m[1])}は からだが しびれて 動けない！`],
  [/^(.+) is fast asleep\.$/, m => `${P(m[1])}は ぐうぐう 眠っている。`],
  [/^(.+) is frozen solid!$/, m => `${P(m[1])}は 完全に 凍りついている！`],
  [/^(.+)'s Insomnia woke it up!$/, m => `${P(m[1])}は ふみんで 目を覚ました！`],
  [/^(.+)'s Limber cured its paralysis!$/, m => `${P(m[1])}は じゅうなんで まひが 治った！`],
  [/^(.+)'s Hydration cured its status condition!$/, m => `${P(m[1])}は うるおいボディで 状態異常が 治った！`],
  [/^(.+)'s Shed Skin cured its status condition!$/, m => `${P(m[1])}は だっぴで 状態異常が 治った！`],
  [/^(.+)'s Natural Cure healed its status condition!$/, m => `${P(m[1])}は しぜんかいふくで 状態異常が 治った！`],
  // Stat stages
  [/^(.+)'s (Attack|Defense|Sp\. Atk|Sp\. Def|Speed|Accuracy|Evasion) rose drastically!$/, m => `${P(m[1])}の ${JSTAT[m[2]]}が ぐぐーんと上がった！`],
  [/^(.+)'s (.+) won't go any higher!$/, m => `${P(m[1])}の ${JSTAT[m[2]] ?? m[2]}は これ以上 上がらない！`],
  [/^(.+)'s (.+) won't go any lower!$/, m => `${P(m[1])}の ${JSTAT[m[2]] ?? m[2]}は これ以上 下がらない！`],
  [/^(.+)'s lowered stats returned to normal!$/, m => `${P(m[1])}の 下がった能力が 元に戻った！`],
  // Ability-inflicted status
  [/^(.+) was paralyzed by (.+)!$/, m => `${P(m[1])}は ${JABILITY(m[2])}で まひした！`],
  [/^(.+) was burned by (.+)!$/, m => `${P(m[1])}は ${JABILITY(m[2])}で やけどを負った！`],
  [/^(.+) was poisoned by (.+)!$/, m => `${P(m[1])}は ${JABILITY(m[2])}で 毒をあびた！`],
  [/^(.+) was afflicted by (.+)!$/, m => `${P(m[1])}は ${JABILITY(m[2])}で 状態異常になった！`],
  [/^(.+) was captivated by (.+)!$/, m => `${P(m[1])}は ${JABILITY(m[2])}で メロメロになった！`],
  // Ability effects
  [/^(.+)'s Inner Focus prevented Intimidate!$/, m => `${P(m[1])}の せいしんりょくで いかくを 防いだ！`],
  [/^(.+)'s Ancient Activation boosted its strongest stat!$/, m => `${P(m[1])}の こだいのどうこうで もっとも高い能力が 上がった！`],
  [/^(.+)'s Stonegaze lowered (.+)'s Speed!$/, m => `${P(m[1])}の いしのまなざしで ${P(m[2])}の すばやさが 下がった！`],
  [/^(.+)'s (.+) lowered (.+)'s Attack!$/, m => `${P(m[1])}の ${JABILITY(m[2])}で ${P(m[3])}の こうげきが 下がった！`],
  [/^(.+) vanished from sight!$/, m => `${P(m[1])}は すがたを 消した！`],
  [/^(.+) flinched from Stench!$/, m => `${P(m[1])}は あくしゅうで ひるんだ！`],
  [/^(.+) endured the hit with Sturdy!$/, m => `${P(m[1])}は がんじょうで もちこたえた！`],
  [/^(.+) is immune through Levitate!$/, m => `${P(m[1])}は ふゆうで こうげきを 受けない！`],
  [/^(.+)'s Flash Fire absorbed the flames!$/, m => `${P(m[1])}の もらいびが 炎を 吸収した！`],
  [/^(.+)'s Lightning Rod nullified the attack and raised Sp\. Atk!$/, m => `${P(m[1])}の ひらいしんが 攻撃を無効化し とくこうが 上がった！`],
  [/^(.+)'s Volt Absorb restored (\d+) HP!$/, m => `${P(m[1])}の ちくでんで HPを ${m[2]} 回復した！`],
  [/^(.+)'s Water Absorb restored (\d+) HP!$/, m => `${P(m[1])}の ちょすいで HPを ${m[2]} 回復した！`],
  [/^(.+)'s Water Compaction sharply raised Defense!$/, m => `${P(m[1])}の みずがためで ぼうぎょが ぐーんと上がった！`],
  [/^(.+)'s (.+) raised Attack!$/, m => `${P(m[1])}の ${JABILITY(m[2])}で こうげきが 上がった！`],
  [/^(.+)'s (.+) powered up the move!$/, m => `${P(m[1])}の ${JABILITY(m[2])}で わざの いりょくが 上がった！`],
  [/^(.+)'s Pixilate turned the move into Fairy type!$/, m => `${P(m[1])}の フェアリースキンで わざが フェアリータイプに なった！`],
  [/^(.+)'s Protean changed it to (.+) type!$/, m => `${P(m[1])}の へんげんじざいで ${JTYPE(m[2])}タイプに なった！`],
  [/^(.+) changed to (.+) type!$/, m => `${P(m[1])}は ${JTYPE(m[2])}タイプに なった！`],
  [/^(.+)'s Cursed Body disabled (.+)!$/, m => `${P(m[1])}の のろわれボディが ${JMOVE(m[2])}を かなしばりにした！`],
  [/^(.+)'s Dancer copied (.+)!$/, m => `${P(m[1])}の おどりこが ${JMOVE(m[2])}を まねした！`],
  [/^(.+)'s Overcoat blocked the powder!$/, m => `${P(m[1])}の ぼうじんで 粉を 防いだ！`],
  // Story / new-game / menu
  [/^Prof\. Song: This spirited young trainer will be your rival, (.+)\. What is their name\?$/, m => `ソン博士: この元気な若きトレーナーが きみのライバル、${m[1]}だ。 その子の名前は？`],
  [/^Prof\. Song: Now you're all set, (.+)! (.+) is waiting to see how far you'll go\. I hope you enjoy your adventure!$/, m => `ソン博士: これで 準備万端だ、${m[1]}！ ${m[2]}も きみが どこまで行けるか 見守っているよ。 すてきな冒険を！`],
  [/^(.+): Hey, (.+)! Stop right there\.$/, m => `${S(m[1])}: おい、${m[2]}！ そこで 止まれ。`],
  [/^(.+): You think you can just leave town with (.+)\?$/, m => `${S(m[1])}: その ${P(m[2])}を 連れて 町を出られると 思ってるのか？`],
  [/^(.+): I chose (.+)\.\nWe have both been waiting for this\.$/, m => `${S(m[1])}: ぼくは ${P(m[2])}を 選んだ。\nぼくたちは 二人とも この時を 待っていた。`],
  [/^Mom: So you chose (.+)! I'm so proud of you\.$/, m => `ママ: ${P(m[1])}を 選んだのね！ とても 誇らしいわ。`],
  [/^Prof\. Song: How is (.+) settling in\? A fine choice — I can tell you two already trust each other\.$/, m => `ソン博士: ${P(m[1])}とは うまくやっているかい？ いい選択だ――きみたち二人は もう 互いを信頼しているのが 分かるよ。`],
  [/^(.+) fainted\.\.\.$/, m => `${P(m[1])}は たおれた……`],
  [/^Leader Jin: (.+), step forward!$/, m => `${S('Leader Jin')}: ${P(m[1])}、 前へ！`],
  [/^Leader Jin: You are strong\. (.+), come!$/, m => `${S('Leader Jin')}: きみは 強い。 ${P(m[1])}、 来い！`],
  [/^Oh no! (.+) broke free!$/, m => `しまった！ ${P(m[1])}が 出てきてしまった！`],
  [/^(.+) joined the party!\n(.+) was sent to the PC\.$/, m => `${P(m[1])}を てもちに加えた！\n${P(m[2])}を ボックスへ送った。`],
  [/^Swap a Pokémon for (.+), or send it to the PC\?$/, m => `${P(m[1])}の ために ポケモンを 入れ替える？ それとも ボックスへ 送る？`],
  [/^\n✨ (.+) grew to Lv\. (\d+)!$/, m => `\n✨ ${P(m[1])}は Lv.${m[2]}に あがった！`],
  [/^([\s\S]+)\nYou got (.+) for winning!$/, m => `${trJa(m[1])}\n賞金として ${m[2]}を 手に入れた！`],
  [/^(.+): Tch\. You got me this time\.\n(.+) gained (\d+) EXP!$/, m => `${S(m[1])}: ちっ。 今回は きみの勝ちだ。\n${P(m[2])}は ${m[3]} 経験値を もらった！`],
  [/^You lost\.\.\.\n(.+): Don't give up\. Come back stronger!\nMom healed your Pokémon at home\.$/, m => `負けてしまった……\n${S(m[1])}: あきらめるな。 もっと強くなって 戻ってこい！\nママが 家で ポケモンを 回復してくれた。`],
  [/^(\d+) of (\d+) badges collected\. Tap to view your case\.$/, m => `バッジ ${m[2]}個中 ${m[1]}個 獲得。 タップで バッジケースを 確認。`],
  [/^Teach (.+) to…$/, m => `${JMOVE(m[1])}を だれに 教える…`],
  [/^Use (.+) on…$/, m => `${JMOVE(m[1])}を だれに 使う…`],
  [/^Question (\d+) of (\d+)\.$/, m => `${m[2]}問中 ${m[1]}問目。`],
  [/^어사대장 Hyeon: (\d+) of (\d+)\. A clear and ordered mind\. The academy is satisfied\.$/, m => `${S('어사대장 Hyeon')}: ${m[2]}問中 ${m[1]}問 正解。 澄んで整った心だ。 学院は満足している。`],
  [/^어사대장 Hyeon: (\d+) of (\d+)\. Not yet — a scholar who guesses is no scholar\.$/, m => `${S('어사대장 Hyeon')}: ${m[2]}問中 ${m[1]}問 正解。 まだだ――当て推量する者は 学者ではない。`],
  [/^Receptionist: (\d+) of the Elite Four down already — the whole region is talking about you\.$/, m => `受付: もう四天王を ${m[1]}人 撃破――地方じゅうが きみの話題で もちきりだ。`],
  [/^League Warden: You hold (\d+) of 8 마패\. Complete the inspectorate circuit, defeat Supreme Gwang in Gwanmunseong, and return\.$/, m => `${S('League Warden')}: きみは 8つのうち ${m[1]}つの馬牌を 持っている。 監察隊の巡回を終え、クァンムンソンで 総帥グァンを倒して 戻ってこい。`],
  [/^Royal Warden: You bear (\d+) of the (\d+) regional tablets\. Complete the circuit and return\.$/, m => `${S('Royal Warden')}: きみは ${m[2]}つのうち ${m[1]}つの地方札を 帯びている。 巡回を終えて 戻ってこい。`],
  [/^Royal Warden: You bear (\d+) of the (\d+) regional tablets\. Complete the circuit and return through this checkpoint\.$/, m => `${S('Royal Warden')}: きみは ${m[2]}つのうち ${m[1]}つの地方札を 帯びている。 巡回を終え、この検問所へ 戻ってこい。`],
  [/^Supreme Gwang: You have (\d+) of the 7 regional 마패\. Return when you have mastered all seven regional trials\.$/, m => `${S('Supreme Gwang')}: きみは 7つのうち ${m[1]}つの地方馬牌を 持っている。 七つの地方試練を すべて極めてから 戻ってこい。`],
  [/^Badge Scanner: Scanning trainer credentials\.\.\. (\d+) \/ (\d+) badges detected\.$/, m => `${S('Badge Scanner')}: トレーナー資格を スキャン中…… ${m[2]}個中 ${m[1]}個の バッジを 検出。`],
  [/^Badge Scanner: Scanning trainer credentials\.\.\. all (\d+) region badges verified\.$/, m => `${S('Badge Scanner')}: トレーナー資格を スキャン中…… ${m[1]}個の 地方バッジ すべてを 確認。`],
  [/^Badge Scanner: The gate is sealed\. Still missing: (.+)\.$/, m => `${S('Badge Scanner')}: ゲートは 封鎖されている。 まだ不足: ${m[1]}。`],
  [/^Prof\. Song: One more thing — take this Exp\. Share\.\nWhile it's ON, every Pokémon in your party gains EXP from battle,\neven benched ones\. Open your BAG anytime to switch it on or off\.$/, () => `ソン博士: もう一つ――この がくしゅうそうちを 受け取って。\nONの間は バトルで得た経験値を パーティ全員が 分け合う、\nベンチのポケモンもね。 いつでも バッグから 切り替えられるよ。`],
  [/^([\s\S]+)  \((\d+) to next level\)$/, m => `${trJa(m[1])}  (次のレベルまで ${m[2]})`],
  [/^📍 You are here — (.+) \((.+)\)$/, m => `📍 現在地 — ${m[2]}`],
  [/^🏙 Capitol City( — .+)?$/, m => `🏙 ソウルシティ${m[1] ? trJa(m[1]) : ''}`],
  [/^Teach (.+) to a Pokémon to fly between cities\.   ·   ESC\/M: close$/, m => `${JMOVE(m[1])}を ポケモンに 教えると 街の間を 飛べる。   ·   ESC/M: 閉じる`],
  [/^Forget a move to learn (.+)\?$/, m => `${JMOVE(m[1])}を おぼえるために わざを 1つ 忘れる？`],
  [/^✕ Don't learn (.+)$/, m => `✕ ${JMOVE(m[1])}を おぼえない`],
  [/^STAGE (\d+)$/, m => `ステージ ${m[1]}`],
];

export function tr(en: string): string {
  if (typeof en !== 'string') return en;
  if (currentLang === 'ko') return applyRivalName(resolveJosa(trKo(en)));
  if (currentLang === 'ja') return applyRivalName(trJa(en));
  return applyRivalName(trEn(en));
}

/** "Dolmoe" → "돌뫼 체육관", using the gym's own dictionary name when present. */
const GYM_CITY_KO: Record<string, string> = {
  'Capitol City': '소올', Baekdu: '백두', Geumgang: '금강', Haean: '해안', Forest: '숲',
  Dolmoe: '돌뫼', Seorae: '서래', Sunrise: '해돋이',
};
function gymPlaceKo(place: string): string {
  if (GYM_CITY_KO[place]) return `${GYM_CITY_KO[place]} 체육관`;
  const gym = KO_STRINGS[`${place} Gym`];
  if (gym) return gym;
  const city = KO_STRINGS[`${place} City`] ?? KO_STRINGS[place];
  return `${city ? city.replace(/\s*시티$/, '') : place} 체육관`;
}

const KO_STAGE_DIRECTIONS: Record<string, string> = {
  'comms': '통신', 'over comms': '통신', 'over the Pokédex': '도감 통신',
  'joining the Pokédex call': '도감 통화에 합류', 'comms, quiet with relief': '통신, 안도하며',
};

/** Korean label for a speaker, including "Name (stage direction)" forms. */
function koSpeakerLabel(speaker: string): string | undefined {
  const direct = KO_SPEAKERS[speaker] ?? KO_STRINGS[speaker] ?? SPEAKER_LC[speaker.toLowerCase()];
  if (direct) return direct;
  const m = speaker.match(/^(.+?) \((.+)\)$/);
  if (m) {
    const base = KO_SPEAKERS[m[1]] ?? KO_STRINGS[m[1]] ?? SPEAKER_LC[m[1].toLowerCase()];
    const composedBase = !base ? koreanSpeakerName(m[1]) : undefined;
    const name = base ?? (composedBase !== m[1] ? composedBase : undefined);
    if (!name) return undefined;
    const note = KO_STAGE_DIRECTIONS[m[2]] ?? KO_STRINGS[m[2]];
    return note ? `${name} (${note})` : name;
  }
  const composed = koreanSpeakerName(speaker);
  return composed !== speaker ? composed : undefined;
}

/** A single battle/system pattern applied to the spoken part of a line. */
function translatePatternLine(line: string): string | undefined {
  for (const [re, fn] of BATTLE_PATTERNS) {
    const m = line.match(re);
    if (m) return fn(m);
  }
  return undefined;
}

function trKo(en: string): string {
  const exact = KO_STRINGS[en] ?? KO_STRINGS[en.trim()];
  if (exact) return exact;
  // Exact trainer names ("Dragon Tamer Yunho") live in the speaker table.
  const trimmed = en.trim();
  const speaker = SPEAKER_LC[trimmed.toLowerCase()];
  if (speaker) return speaker;
  for (const [re, fn] of BATTLE_PATTERNS) {
    const m = en.match(re);
    if (m) return fn(m);
  }
  // "Speaker: spoken line" — translate the speaker and the line independently, so a
  // line only needs its spoken text in the dictionary to localize (and vice-versa).
  // Speaker labels may carry a stage direction ("Prof. Song (over the Pokédex)"),
  // which pushed them past the old 24-character limit so the whole line stayed
  // English unless the exact sentence had its own dictionary entry.
  const idx = en.indexOf(': ');
  if (idx > 0 && idx <= 48) {
    const speaker = en.slice(0, idx);
    const rest = en.slice(idx + 2);
    const koRest = KO_STRINGS[rest] ?? KO_STRINGS[rest.trim()] ?? translatePatternLine(rest);
    const koSpeaker = koSpeakerLabel(speaker);
    if (koRest || koSpeaker) return `${koSpeaker ?? speaker}: ${koRest ?? rest}`;
  }
  // Composed standalone trainer nameplates ("Elite Four Seorak", "사천왕 Seorak", "Hiker ...")
  // that are not full battle/dialogue sentences.
  if (!/[.!?\n]/.test(trimmed)) {
    const composedSpeaker = koreanSpeakerName(trimmed);
    if (composedSpeaker !== trimmed) return composedSpeaker;
  }
  // Battle sequences show several messages as one string joined by newlines
  // (e.g. "Super effective!\nX's Defense fell!"). The per-line battle patterns
  // are anchored, so they never match the combined string — translate each line
  // on its own as a last resort (after the whole-string lookups above, which keep
  // any genuinely multi-line dictionary entry intact).
  if (en.includes('\n')) {
    const lines = en.split('\n');
    const translated = lines.map(line => tr(line));
    if (translated.some((line, i) => line !== lines[i])) return translated.join('\n');
  }
  return en;
}

const JA_STAGE_DIRECTIONS: Record<string, string> = {
  'comms': '通信', 'over comms': '通信', 'over the Pokédex': '図鑑通信',
  'joining the Pokédex call': '図鑑通話に合流', 'comms, quiet with relief': '通信・安堵して',
};

function jaSpeakerLabel(speaker: string): string {
  const direct = JA_SPEAKERS[speaker] ?? JA_STRINGS[speaker] ?? SPEAKER_JA_LC[speaker.toLowerCase()];
  if (direct) return direct;
  const m = speaker.match(/^(.+?) \((.+)\)$/);
  if (m) {
    const base = JA_SPEAKERS[m[1]] ?? JA_STRINGS[m[1]] ?? SPEAKER_JA_LC[m[1].toLowerCase()] ?? japaneseSpeakerName(m[1]);
    const note = JA_STAGE_DIRECTIONS[m[2]] ?? JA_STRINGS[m[2]];
    return note ? `${base}（${note}）` : `${base} (${m[2]})`;
  }
  return japaneseSpeakerName(speaker);
}

function translatePatternLineJa(line: string): string | undefined {
  for (const [re, fn] of BATTLE_PATTERNS_JA) {
    const m = line.match(re);
    if (m) return fn(m);
  }
  return undefined;
}

const KO_TO_EN: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [en, ko] of Object.entries(KO_STRINGS)) {
    if (ko && !map[ko]) map[ko] = cleanEnText(en);
  }
  for (const [en, ko] of Object.entries(KO_SPEAKERS)) {
    if (ko && !map[ko]) map[ko] = enSpeakerName(en);
  }
  return map;
})();

function trEn(en: string): string {
  if (!/[가-힣]/.test(en)) return en;
  const fromKo = KO_TO_EN[en] ?? KO_TO_EN[en.trim()];
  if (fromKo) return fromKo;
  const idx = en.indexOf(': ');
  if (idx > 0 && idx <= 48) {
    const spk = enSpeakerName(en.slice(0, idx));
    const rest = cleanEnText(en.slice(idx + 2));
    return `${spk}: ${rest}`;
  }
  return cleanEnText(en);
}

function trJa(en: string): string {
  const exact = JA_STRINGS[en] ?? JA_STRINGS[en.trim()];
  if (exact) return exact;
  const spkExact = SPEAKER_JA_LC[en.trim().toLowerCase()];
  if (spkExact) return spkExact;
  for (const [re, fn] of BATTLE_PATTERNS_JA) {
    const match = en.match(re);
    if (match) return fn(match);
  }
  const idx = en.indexOf(': ');
  if (idx > 0 && idx <= 48) {
    const speaker = en.slice(0, idx);
    const rest = en.slice(idx + 2);
    const translatedRest = JA_STRINGS[rest] ?? JA_STRINGS[rest.trim()] ?? translatePatternLineJa(rest);
    const translatedSpeaker = jaSpeakerLabel(speaker);
    if (translatedRest || translatedSpeaker !== speaker) {
      return `${translatedSpeaker}: ${translatedRest ?? rest}`;
    }
  }
  if (en.includes('\n')) {
    const lines = en.split('\n');
    const translated = lines.map(line => trJa(line));
    if (translated.some((line, i) => line !== lines[i])) return translated.join('\n');
  }
  if (/[가-힣]/.test(en)) {
    const enSource = KO_TO_EN[en] ?? KO_TO_EN[en.trim()];
    if (enSource && JA_STRINGS[enSource]) return JA_STRINGS[enSource];
  }
  return en;
}

const autoCache = new Map<string, string>();
let autoCacheLang: Lang | null = null;

/**
 * Safety net for display text that never went through tr(): a Pokédex entry,
 * a toast built from a template, a trainer name label. Applied by the Text
 * factory/setText hook in UiScale.
 */
export function autoTranslateDisplay(value: string): string {
  if (typeof value !== 'string' || value.length < 2) return value;
  if (currentLang === 'en') {
    if (!/[가-힣]/.test(value)) return value;
    if (autoCacheLang !== currentLang) { autoCache.clear(); autoCacheLang = currentLang; }
    const hit = autoCache.get(value);
    if (hit !== undefined) return hit;
    const out = tr(value);
    if (autoCache.size > 4000) autoCache.clear();
    autoCache.set(value, out);
    return out;
  }
  if (!/[A-Za-z]{2}/.test(value) && !/[가-힣]/.test(value)) return value;
  if (currentLang === 'ko' && !/[A-Za-z]{2}/.test(value)) return resolveJosa(value);
  if (autoCacheLang !== currentLang) { autoCache.clear(); autoCacheLang = currentLang; }
  const hit = autoCache.get(value);
  if (hit !== undefined) return hit;
  let out = value;
  try { out = tr(value); } catch { out = value; }
  if (autoCache.size > 4000) autoCache.clear();
  autoCache.set(value, out);
  return out;
}

/** A type's display name in the current language. */
export function typeName(type: string): string {
  if (currentLang === 'ko') return KO_TYPES[type?.toLowerCase?.()] ?? type;
  if (currentLang === 'ja') return JA_TYPES[type?.toLowerCase?.()] ?? type;
  return type ? type.charAt(0).toUpperCase() + type.slice(1) : type;
}

/** Localize both official and Onnuri-original ability names. `localizedKo` is
 * supplied for official abilities hydrated from PokeAPI; the local dictionary
 * keeps custom abilities and offline play fully translated. */
export function abilityName(ability: string, localizedKo?: string, localizedJa?: string): string {
  if (!ability) return currentLang === 'ko' ? '알 수 없음' : currentLang === 'ja' ? '不明' : 'Unknown';
  const humanize = (value: string) => value.trim().replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
  if (currentLang === 'en') return ability.split('/').map(humanize).join(' / ');
  if (currentLang === 'ko') {
    if (localizedKo) return localizedKo;
    return ability.split('/').map(part => {
      const normalized = part.trim().replace(/[-_]+/g, ' ').toLowerCase();
      return KO_ABILITIES[normalized] ?? humanize(part);
    }).join(' / ');
  }
  if (localizedJa) return localizedJa;
  return ability.split('/').map(part => {
    const normalized = part.trim().replace(/[-_]+/g, ' ').toLowerCase();
    return JA_ABILITIES[normalized] ?? humanize(part);
  }).join(' / ');
}

/** Localized battle/status description for an ability (or compound 'A / B'). */
export function abilityDescription(ability?: string): string {
  if (!ability) return '';
  const table = currentLang === 'ko'
    ? KO_ABILITY_DESCRIPTIONS
    : currentLang === 'ja'
      ? JA_ABILITY_DESCRIPTIONS
      : EN_ABILITY_DESCRIPTIONS;
  return ability.split('/').map(part => {
    const normalized = part.trim().replace(/[-_]+/g, ' ').toLowerCase();
    return table[normalized] ?? '';
  }).filter(Boolean).join(' / ');
}

/** A Pokémon's display name in the current language (Korean from the dictionary). */
export function pokeName(key: string, fallback?: string): string {
  if (currentLang === 'ko' && POKE_KR[key]) return POKE_KR[key];
  if (currentLang === 'ja' && JA_POKEMON[key]) return JA_POKEMON[key];
  return dexEntry(key)?.name ?? fallback ?? key;
}
