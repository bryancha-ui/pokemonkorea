import { MoveData } from '../battle/Pokemon';
import { PokemonType } from '../battle/TypeChart';

// ── Gym-leader & Department Store TMs ────────────────────────────────────────
// TMs are reusable (like HMs) and fold into the Pokémon's battle moveset via
// `buildFromEntry` (see PartyBattle). Each TM enforces species/type/anatomy
// compatibility so only suitable Pokémon can learn a given move.

const M = (
  name: string, type: string, category: 'physical' | 'special' | 'status',
  power: number, accuracy = 100, pp = 10,
): MoveData => ({ name, type: type as PokemonType, category, power, accuracy, pp });

export interface TmDef {
  key: string;        // bag item key
  move: string;       // move taught
  badgeFlag: string;  // registry flag set when its gym is beaten (for the reward + retro grant)
  data: MoveData;     // battle data for the move
  price?: number;     // if set, purchasable at the Dept. Store 3F TM corner
}

export const TMS: TmDef[] = [
  { key: 'tm_darkpulse',     move: 'Dark Pulse',     badgeFlag: 'gymLeaderDefeated',   data: M('Dark Pulse',     'dark',     'special',  80,  100) }, // Capitol · Leader Jin (first gym)
  { key: 'tm_closecombat',   move: 'Close Combat',   badgeFlag: 'baekduGymDefeated',   data: M('Close Combat',   'fighting', 'physical', 120, 100) },
  { key: 'tm_stoneedge',     move: 'Stone Edge',     badgeFlag: 'dolmoeGymDefeated',   data: M('Stone Edge',     'rock',     'physical', 100, 80)  },
  { key: 'tm_woodhammer',    move: 'Wood Hammer',    badgeFlag: 'forestGymDefeated',   data: M('Wood Hammer',    'grass',    'physical', 120, 100) },
  { key: 'tm_dazzlinggleam', move: 'Dazzling Gleam', badgeFlag: 'geumgangGymDefeated', data: M('Dazzling Gleam', 'fairy',    'special',  80,  100) },
  { key: 'tm_surf',          move: 'Surf',           badgeFlag: 'haeanGymDefeated',    data: M('Surf',           'water',    'special',  90,  100) },
  { key: 'tm_auroraveil',    move: 'Aurora Veil',    badgeFlag: 'seoraeGymDefeated',   data: M('Aurora Veil',    'ice',      'status',   0,   100) },
  { key: 'tm_thunderbolt',   move: 'Thunderbolt',    badgeFlag: 'sunriseGymDefeated',  data: M('Thunderbolt',    'electric', 'special',  90,  100) },
  { key: 'tm_calmmind',      move: 'Calm Mind',      badgeFlag: 'smeargleQuestDone',   data: M('Calm Mind',      'psychic',  'status',   0,   100) }, // Artist Sora (Pine Needle studio)
  // ── Purchasable TMs — Capitol Dept. Store, 3F (never auto-granted; badgeFlag unused) ──
  { key: 'tm_bodyslam',     move: 'Body Slam',     badgeFlag: '__shopTM__', price: 3000, data: M('Body Slam',     'normal',   'physical', 85, 100) },
  { key: 'tm_brickbreak',   move: 'Brick Break',   badgeFlag: '__shopTM__', price: 3000, data: M('Brick Break',   'fighting', 'physical', 75, 100) },
  { key: 'tm_shadowclaw',   move: 'Shadow Claw',   badgeFlag: '__shopTM__', price: 4000, data: M('Shadow Claw',   'ghost',    'physical', 70, 100) },
  { key: 'tm_icebeam',      move: 'Ice Beam',      badgeFlag: '__shopTM__', price: 5000, data: M('Ice Beam',      'ice',      'special',  90, 100) },
  { key: 'tm_flamethrower', move: 'Flamethrower',  badgeFlag: '__shopTM__', price: 5000, data: M('Flamethrower',  'fire',     'special',  90, 100) },
];

/** Move name (lowercased) → battle data, for the moves TMs teach. */
export const TM_MOVE_DATA: Record<string, MoveData> =
  Object.fromEntries(TMS.map(t => [t.move.toLowerCase(), t.data]));

export function tmForMove(move: string): TmDef | undefined {
  return TMS.find(t => t.move.toLowerCase() === move.toLowerCase());
}

/** Normalize a party spriteKey ('wild-208', 'api-208', 'te-208', 'munklift') to a canonical species id. */
export function normalizeTmSpeciesKey(rawKey: string): string {
  const clean = (rawKey ?? '').trim().toLowerCase();
  const m = clean.match(/^(?:wild-|api-|te-|poke[_-])(\d+)$/);
  return m ? m[1] : clean;
}

interface TmCompatRule {
  types: readonly string[];
  extraSpecies: ReadonlySet<string>;
  forbiddenTypes?: readonly string[];
  excludedSpecies?: ReadonlySet<string>;
}

const S = (...keys: string[]): ReadonlySet<string> => new Set(keys);

// Species that never learn TMs (Transform / Sketch specialists).
const NO_TM_SPECIES = S('132', '235');

const TM_COMPATIBILITY: Record<string, TmCompatRule> = {
  'surf': {
    types: ['water'],
    forbiddenTypes: ['fire'],
    extraSpecies: S(
      '25', '26', '111', '112', '128', '130', '143', '147', '148', '149',
      '162', '241', '248', '263', '264', '297', '306', '381', '384', '464',
      '508', '612', '614', '635', '706',
      'aroryong', 'dracopaia', 'maewoyong', 'seuphaisin', 'noeryong',
      'turtleship', 'cerrapin', 'booktoise', 'ottershaman', 'ottermudang',
      'waterdeer', 'rideer', 'mperodactyl', 'sottori', 'sotori',
      'woosa', 'hwanwoong', 'cheonjisin',
    ),
  },
  'auroraveil': {
    types: ['ice'],
    forbiddenTypes: ['fire'],
    extraSpecies: S(
      '35', '36', '350',
      'luninari', 'onnujang', 'thanatoat', 'nabihalmang', 'glacewing',
      'woosa', 'woonsa', 'hwanwoong', 'cheonjisin',
    ),
  },
  'woodhammer': {
    types: ['grass'],
    forbiddenTypes: ['fire', 'flying'],
    extraSpecies: S(
      '185', 'daejangseung', 'sotori', 'sottori', 'moktakgwi',
      'halubang', 'booktoise', 'strawtle',
    ),
  },
  'flamethrower': {
    types: ['fire', 'dragon'],
    forbiddenTypes: ['water', 'ice', 'grass'],
    extraSpecies: S(
      '35', '36', '66', '67', '68', '74', '75', '76', '80', '111', '112',
      '126', '128', '130', '143', '217', '224', '228', '229', '241', '248',
      '306', '330', '334', '359', '373', '381', '384', '435', '464', '635',
      '706', '901',
      'dynabeetle', 'blazekunk', 'redheadagama', 'beardiedragon', 'komodread',
      'pipetiger', 'yeomtaeja', 'tigerbabe', 'liondance', 'turtleship',
      'hwanwoong', 'cheonjisin',
    ),
  },
  'icebeam': {
    types: ['ice', 'water'],
    forbiddenTypes: ['fire'],
    extraSpecies: S(
      '35', '36', '111', '112', '128', '143', '147', '148', '149', '161',
      '162', '241', '248', '264', '282', '306', '334', '359', '373', '381',
      '384', '426', '464', '706', '901',
      'luninari', 'arctorodon', 'babymammoth', 'glacewing', 'aroryong',
      'dracopaia', 'maewoyong', 'seuphaisin', 'foxgeist', 'nootillunar',
      'woosa', 'woonsa', 'hwanwoong', 'cheonjisin',
    ),
  },
  'thunderbolt': {
    types: ['electric', 'psychic'],
    forbiddenTypes: ['ground'],
    extraSpecies: S(
      '19', '20', '25', '26', '35', '36', '81', '82', '93', '94', '111',
      '112', '121', '128', '130', '131', '143', '147', '148', '149', '161',
      '162', '171', '200', '241', '248', '264', '282', '306', '354', '359',
      '381', '384', '425', '426', '429', '462', '464', '475', '479', '706',
      'nosepassx', 'oribioass', 'foxgeist', 'camerghoost', 'moktakgwi',
      'noeryong', 'poongbaek', 'woosa', 'woonsa', 'hwanwoong', 'cheonjisin',
    ),
  },
  'darkpulse': {
    types: ['dark', 'ghost', 'poison'],
    extraSpecies: S(
      '130', '197', '198', '208', '215', '228', '229', '248', '359', '373',
      '384', '430', '448', '452', '454', '461', '553', '560', '625', '630',
      '635',
      'corrpanda', 'munklift', 'banderado', 'scorpent', 'feldaconda',
      'onnujang', 'thanatoat', 'prowlnox', 'komodread', 'foxgeist',
      'nabihalmang', 'groundzoome', 'groundzomber',
    ),
  },
  'dazzlinggleam': {
    types: ['fairy', 'psychic'],
    extraSpecies: S(
      '35', '36', '81', '82', '93', '94', '121', '171', '179', '180', '181',
      '196', '200', '282', '315', '333', '334', '350', '358', '406', '407',
      '429', '462', '475', '478', '730',
      'onnurian', 'onnujang', 'thanatoat', 'scorpent', 'feldaconda',
      'nabihalmang', 'glacewing', 'luninari', 'twinkluppy', 'nootillunar',
      'foxgeist', 'moranlovebird', 'moransae', 'peacockrose', 'tokkigongju',
      'layone', 'mugunga', 'norigung', 'mugungmama', 'hwanwoong',
      'cheonjisin', 'woonsa',
    ),
  },
  'calmmind': {
    types: ['psychic', 'fairy', 'ghost'],
    extraSpecies: S(
      '35', '36', '55', '80', '131', '196', '197', '234', '282', '308',
      '334', '350', '358', '359', '381', '448', '475', '478', '586', '730',
      'onnurian', 'onnujang', 'thanatoat', 'feldaconda', 'nabihalmang',
      'luninari', 'bookmoth', 'booktoise', 'moktakgwi', 'ottershaman',
      'ottermudang', 'sandfox', 'foxgeist', 'odamryul', 'sotori', 'sottori',
      'rideer', 'poongbaek', 'woosa', 'woonsa', 'hwanwoong', 'cheonjisin',
    ),
  },
  'closecombat': {
    types: ['fighting'],
    extraSpecies: S(
      '217', '359', '398', '508', '553', '612', '614', '625', '626', '628',
      '901',
      'munkain', 'munklift', 'banderado', 'corrpanda', 'kidstrel',
      'falcrush', 'balchataek', 'onnuriarcanine', 'tigerbabe', 'yeomtaeja',
      'pipetiger', 'liondance', 'martbadger', 'hallowknight', 'daejangseung',
      'poongbaek',
    ),
  },
  'brickbreak': {
    types: ['fighting'],
    extraSpecies: S(
      '27', '28', '74', '75', '76', '94', '98', '112', '126', '143', '149',
      '185', '212', '215', '217', '248', '306', '356', '376', '445', '452',
      '461', '464', '529', '530', '553', '612', '614', '625', '901',
      'munkain', 'munklift', 'banderado', 'corrpanda', 'kidstrel',
      'falcrush', 'balchataek', 'tigerbabe', 'yeomtaeja', 'pipetiger',
      'martbadger', 'zoltile', 'hallowknight', 'daejangseung', 'halubang',
      'groundzomber', 'butlerawn',
    ),
  },
  'shadowclaw': {
    types: ['ghost'],
    excludedSpecies: S('200', '425', '426', '429', '479', 'camerghoost', 'moktakgwi', 'ghograss'),
    extraSpecies: S(
      '27', '28', '161', '162', '215', '217', '248', '261', '263', '264',
      '305', '306', '330', '359', '373', '381', '384', '395', '430', '435',
      '445', '448', '452', '461', '472', '510', '529', '530', '553', '560',
      '612', '614', '625', '628', '635', '701', '901', '903', '911',
      'munkain', 'munklift', 'banderado', 'corrpanda', 'onnujang',
      'thanatoat', 'gawlhawk', 'prowlrock', 'prowlnox', 'kidstrel',
      'falcrush', 'zoltile', 'wildcat', 'tigerbabe', 'yeomtaeja',
      'pipetiger', 'martbadger', 'komodread', 'hallowknight', 'aroryong',
      'dracopaia',
    ),
  },
  'stoneedge': {
    types: ['rock', 'ground', 'fighting'],
    extraSpecies: S(
      '128', '130', '143', '149', '208', '217', '305', '306', '359', '373',
      '376', '384', '395', '452', '612', '614', '625', '626', '635',
      'disguijar', 'munklift', 'banderado', 'scorpent', 'feldaconda',
      'corrpanda', 'gawlhawk', 'prowlrock', 'prowlnox', 'nosepassx',
      'oribioass', 'arctorodon', 'metdoyaroe', 'turtleship', 'daejangseung',
      'halubang', 'dracoelido', 'mperodactyl', 'hwanwoong', 'cheonjisin',
    ),
  },
  'bodyslam': {
    types: [
      'normal', 'fighting', 'ground', 'rock', 'steel', 'dragon',
      'water', 'fire', 'grass', 'ice', 'electric', 'dark', 'poison', 'fairy',
    ],
    forbiddenTypes: ['ghost'],
    excludedSpecies: S(
      '10', '11', '13', '14', '16', '21', '41', '81', '82', '120', '200',
      '278', '315', '333', '358', '406', '425', '426', '479', '527',
      'bookbug', 'gatnannu', 'danachungi', 'nabicocoon', 'frysm', 'saekomaga',
    ),
    extraSpecies: S(
      '593', '902', '911', 'palossandx', 'honutomb', 'groundzomber', 'hallowknight',
    ),
  },
};

/** Check whether a species (by spriteKey and primary/secondary types) is compatible with a TM move. */
export function canSpeciesLearnTm(
  spriteKey: string,
  type1: string,
  type2: string | undefined,
  moveName: string,
): boolean {
  const species = normalizeTmSpeciesKey(spriteKey);
  if (NO_TM_SPECIES.has(species)) return false;

  const moveId = moveName.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const rule = TM_COMPATIBILITY[moveId];
  if (!rule) return true;

  // Explicit species inclusion always wins (e.g. Gyarados Flamethrower, Rhydon Surf, Skeledirge Body Slam).
  if (rule.extraSpecies.has(species)) return true;
  if (rule.excludedSpecies?.has(species)) return false;

  const myTypes = [type1, type2].filter(Boolean).map(tp => (tp as string).toLowerCase());
  if (rule.forbiddenTypes?.some(ft => myTypes.includes(ft))) return false;
  return rule.types.some(lt => myTypes.includes(lt));
}
