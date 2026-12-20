import { isLegendary } from './Legendaries';
import { POKEDEX, dexEntry, dexKeyFor, type DexEntry } from './Pokedex';

export type PokemonGender = 'male' | 'female' | 'genderless';

export interface PokemonIdentity {
  name: string;
  nameKo?: string;
  nameJa?: string;
  key?: string;
  spriteUrl?: string;
  id?: number;
  gender?: PokemonGender;
}

// Genderless official species that can appear in this game's PokéAPI-backed
// encounters. Legendary status is checked separately because some legendary
// species have a sex while still being unable to breed or hatch from Eggs.
const GENDERLESS_IDS = new Set([
  81, 82, 100, 101, 120, 121, 132, 137, 144, 145, 146, 150, 151, 201, 233,
  243, 244, 245, 249, 250, 251, 292, 337, 338, 343, 344, 374, 375, 376, 377,
  378, 379, 382, 383, 384, 385, 386, 436, 437, 462, 474, 479, 480, 481, 482,
  483, 484, 486, 487, 489, 490, 491, 492, 493, 494, 599, 600, 601, 615, 622,
  623, 638, 639, 640, 643, 644, 646, 647, 648, 649,
]);

// Localized / display-name aliases for Onnuri & official legendaries so saves
// storing localized or bare names are still recognized reliably.
const LEGENDARY_NAME_ALIASES = new Set<string>([
  'nabicocoon', 'nabihalmang', 'nabihalmang (cocoon)', '천년고치', '나비할망', 'チョンニョンゴチ', 'ナビハルマン',
  'hwanwoong', 'hwanung', '환웅', 'ファヌン',
  'poongbaek', 'pungbaek', '풍백', 'プンベク',
  'woosa', 'usa', '우사', 'ウサ',
  'woonsa', 'unsa', '운사', 'ウンサ',
  'noeryong', '뇌룡', 'ネリョン',
  'moktakgwi', '목탁귀', 'モクタクグィ',
  'articuno', '프리져', 'フリーザー',
  'zapdos', '썬더', 'サンダー',
  'moltres', '파이어', 'ファイヤー',
  'mewtwo', '뮤츠', 'ミュウツー',
  'mew', '뮤', 'ミュウ',
  'raikou', '라이코', 'ライコウ',
  'entei', '앤테이', 'エンテイ',
  'suicune', '스이쿤', 'スイクン',
  'lugia', '루기아', 'ルギア',
  'ho-oh', 'hooh', '칠색조', 'ホウオウ',
  'celebi', '세레비', 'セレビィ',
  'regirock', '레지락', 'レジロック',
  'regice', '레지아이스', 'レジアイス',
  'registeel', '레지스틸', 'レジスチル',
  'latias', '라티아스', 'ラティアス',
  'latios', '라티오스', 'ラティオス',
  'kyogre', '가이오가', 'カイオーガ',
  'groudon', '그란돈', 'グラードン',
  'rayquaza', '레쿠쟈', 'レックウザ',
  'jirachi', '지라치', 'ジラーチ',
  'deoxys', '테오키스', 'デオキシス',
  'uxie', '유크시', 'ユクシー',
  'mesprit', '엠라이트', 'エムリット',
  'azelf', '아그놈', 'アグノム',
  'dialga', '디아루가', 'ディアルガ',
  'palkia', '펄기아', 'パルキア',
  'heatran', '히드런', 'ヒードラン',
  'regigigas', '레지기가스', 'レジギガス',
  'giratina', '기라티나', 'ギラティナ',
  'cresselia', '크레세리아', 'クレセリア',
  'phione', '피오네', 'フィオネ',
  'manaphy', '마나피', 'マナフィ',
  'darkrai', '다크라이', 'ダークライ',
  'shaymin', '쉐이미', 'シェイミ',
  'arceus', '아르세우스', 'アルセウス',
  'victini', '비크티니', 'ビクティニ',
  'cobalion', '코바르온', 'コバルオン',
  'terrakion', '테라키온', 'テラキオン',
  'virizion', '비리디온', 'ビリジオン',
  'tornadus', '토네로스', 'トルネロス',
  'thundurus', '볼트로스', 'ボルトロス',
  'reshiram', '레시라무', 'レシラム',
  'zekrom', '제크로무', 'ゼクロム',
  'landorus', '랜드로스', 'ランドロス',
  'kyurem', '큐레무', 'キュレム',
  'keldeo', '케르디오', 'ケルディオ',
  'meloetta', '메로엣타', 'メロエッタ',
  'genesect', '게노세크트', 'ゲノセクト',
  'enamorus', '러브로스', 'ラブトロス',
]);

function normalizeName(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/-(?:male|female|incarnate|therian|ordinary|standard|altered|origin|land|sky|aria|pirouette)$/i, '');
}

function speciesId(identity: PokemonIdentity): number | undefined {
  if (identity.id && identity.id > 0 && identity.id < 10000) return identity.id;
  const keyMatch = identity.key?.trim().match(/^(?:wild-|api-|te-|gym-)?(\d+)$/i);
  if (keyMatch) return Number(keyMatch[1]);
  const urlMatch = identity.spriteUrl?.match(/\/(\d+)\.(?:png|webp|gif)(?:[?#].*)?$/i);
  if (urlMatch) return Number(urlMatch[1]);
  return undefined;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function customDexEntry(identity: PokemonIdentity): DexEntry | undefined {
  if (identity.key) {
    const rawKey = identity.key.trim().toLowerCase();
    const canonical = dexKeyFor(rawKey);
    const direct = dexEntry(canonical) ?? dexEntry(rawKey) ?? dexEntry(identity.key);
    if (direct) return direct;
  }
  if (identity.spriteUrl) {
    const dexSprite = identity.spriteUrl.match(/(?:assets\/(?:dex|remaster)\/|assets\/)([a-z0-9_-]+?)(?:-hq)?\.(?:png|webp)$/i)?.[1];
    if (dexSprite) {
      const bySprite = dexEntry(dexSprite.toLowerCase());
      if (bySprite) return bySprite;
    }
  }
  const candidates = [identity.name, identity.nameKo, identity.nameJa]
    .map(normalizeName)
    .filter(Boolean);
  if (!candidates.length) return undefined;
  return POKEDEX.find(e => {
    const entryName = e.name.toLowerCase();
    const entryKey = e.key.toLowerCase();
    return candidates.some(c => c === entryName || c === entryKey);
  });
}

function isLegendaryDexFamily(entry: DexEntry): boolean {
  if (entry.legendary || entry.dist === 'Legendary') return true;
  // Walk forward through evolutions (e.g. any pre-evolution of a legendary)
  let cur: DexEntry | undefined = entry;
  const seen = new Set<string>([entry.key]);
  while (cur?.evolvesTo && !seen.has(cur.evolvesTo)) {
    seen.add(cur.evolvesTo);
    cur = dexEntry(cur.evolvesTo);
    if (cur?.legendary || cur?.dist === 'Legendary') return true;
  }
  // Walk backward through pre-evolutions
  let parent = POKEDEX.find(e => e.evolvesTo === entry.key);
  while (parent && !seen.has(parent.key)) {
    seen.add(parent.key);
    if (parent.legendary || parent.dist === 'Legendary') return true;
    const prevKey = parent.key;
    parent = POKEDEX.find(e => e.evolvesTo === prevKey);
  }
  return false;
}

/** True for official legendary/mythical/UB/Paradox species and every custom
 * Pokédex entry (or evolution family) marked as Legendary. Independent of gender. */
export function isLegendaryPokemon(identity: PokemonIdentity): boolean {
  const entry = customDexEntry(identity);
  if (entry && isLegendaryDexFamily(entry)) return true;
  const id = speciesId(identity);
  if (id !== undefined && isLegendary(id)) return true;
  for (const raw of [identity.key, identity.name, identity.nameKo, identity.nameJa]) {
    const norm = normalizeName(raw);
    if (norm && LEGENDARY_NAME_ALIASES.has(norm)) return true;
  }
  return false;
}

/** Stable gender for old saves and opponents that predate stored sex data. */
export function genderForPokemon(identity: PokemonIdentity, salt = ''): PokemonGender {
  if (identity.gender) return identity.gender;
  const id = speciesId(identity);
  if (id !== undefined && GENDERLESS_IDS.has(id)) return 'genderless';
  const entry = customDexEntry(identity);
  if (entry?.legendary || entry?.dist === 'Legendary') return 'genderless';
  const seed = `${identity.key ?? id ?? identity.name}:${identity.name}:${salt}`;
  return hash(seed) % 2 === 0 ? 'male' : 'female';
}

export function genderSymbol(gender: PokemonGender): string {
  return gender === 'male' ? '♂' : gender === 'female' ? '♀' : '–';
}

export function genderedName(label: string, identity: PokemonIdentity, salt = ''): string {
  return `${label} ${genderSymbol(genderForPokemon(identity, salt))}`;
}
