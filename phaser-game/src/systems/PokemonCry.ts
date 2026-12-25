import Phaser from 'phaser';
import { dexEntry, dexKeyFor } from '../data/Pokedex';
import { companion3DTargetHeight } from '../data/SpriteScale';

// ── Bio-Acoustic Pokémon Cry Synthesizer (Pokémon Legends: Arceus Edition) ──
// Synthesises expressive, organic, species-unique vocalizations through Phaser's
// shared WebAudio context with zero audio downloads and zero frame-time stalls:
//
//   • Dual vocal-tract formant resonators (F1 + F2 vowel glides) over glottal /
//     syrinx / stridulation excitation so creatures sound like living animals
//     and spirits rather than flat 8-bit square beeps.
//   • 8 biological vocal archetypes (avian, beast, dragon, insect, aquatic,
//     spirit, golem, critter) scaled by each species' physical stature,
//     elemental typing, legendary aura, and Alpha (우두머리) status.
//   • 5 contextual moods: 'sendout', 'attack', 'faint', 'field_alert', 'pokedex'.

export type CryMood = 'sendout' | 'attack' | 'faint' | 'field_alert' | 'pokedex';

export interface CryOptions {
  isAlpha?: boolean;
  isFleeing?: boolean;
  volume?: number;
  delayMs?: number;
}

type VocalArchetype =
  | 'avian'
  | 'beast'
  | 'dragon'
  | 'insect'
  | 'aquatic'
  | 'spirit'
  | 'golem'
  | 'critter';

interface SyllableSpec {
  /** Start offset in seconds. */
  start: number;
  /** Duration in seconds. */
  dur: number;
  /** Pitch multipliers relative to species fundamental (start -> peak -> end). */
  p0: number;
  pMid: number;
  p1: number;
  /** Relative amplitude of this syllable (0..1.2). */
  amp: number;
  /** Formant vowel openness (0 = closed 'u/i', 1 = open 'a/o'). */
  vowel0: number;
  vowel1: number;
}

interface SpeciesCryProfile {
  key: string;
  archetype: VocalArchetype;
  baseFreq: number;
  vibratoHz: number;
  vibratoDepth: number;
  fmRatio: number;
  fmIndex: number;
  raspGain: number;
  f1Base: number;
  f2Base: number;
  legendary: boolean;
  syllables: SyllableSpec[];
}

const AVIAN_KEYS = new Set([
  'onnurian', 'onnujang', 'thanatoat', 'disguijar', 'gawlhawk', 'prowlrock', 'prowlnox',
  'kidstrel', 'falcrush', 'moranlovebird', 'moransae', 'hambillet', 'palmcockatoo',
  'peacockrose', 'samdumae', 'kingfisher', 'thunderon', 'ssangdungori', 'ampere',
  'jakdangsae', 'jakdangchi', 'kkaakdang', '16', '17', '18', '21', '22', '83', '163',
  '164', '198', '277', '398', '430',
]);

const DRAGON_SERPENT_KEYS = new Set([
  'vipour', 'scorpent', 'feldaconda', 'redheadagama', 'beardiedragon', 'aroryong',
  'dracopaia', 'maewoyong', 'seuphaisin', 'zoltile', 'turtleship', 'komodread',
  'noeryong', 'mperodactyl', 'dracoelido', 'arctorodon', '95', '130', '147', '148',
  '149', '208', '350', '384', '445', '635', '699',
]);

const BEAST_KEYS = new Set([
  'munklift', 'banderado', 'corrpanda', 'onnurigrowlithe', 'onnuriarcanine',
  'babymammoth', 'balchataek', 'dundunguri', 'neogulgamyeon', 'hwidoribi',
  'liondance', 'wildcat', 'sandfox', 'tigerbabe', 'yeomtaeja', 'pipetiger',
  'gorcobat', 'blazekunk', 'martbadger', 'waterdeer', 'rideer', 'longroffe',
  '59', '68', '197', '215', '217', '228', '229', '261', '262', '359', '448',
  '461', '475', '510',
]);

const INSECT_KEYS = new Set([
  'bookmoth', 'venombee', 'glacewing', 'volthopper', 'dynabeetle', 'nabicocoon',
  'nabihalmang', 'bookbug', 'crystbeetle', 'unsilgami', 'silicutis', 'gatnannu',
  'danachungi', 'nabiguni', 'hallowknight', '10', '11', '12', '13', '14', '15',
  '41', '42', '169', '212', '214',
]);

const AQUATIC_KEYS = new Set([
  'kelpoxin', 'twinkluppy', 'nootillunar', 'paratoxin', 'ottershaman', 'ottermudang',
  'cerrapin', 'booktoise', 'strawtle', 'roundtailor', 'odamryul', 'frysm', 'butlerawn',
  '55', '80', '131', '171', '184', '195', '226', '321', '340', '395', '423', '730',
]);

const SPIRIT_KEYS = new Set([
  'bosongnun', 'luninari', 'snoqueen', 'honupup', 'honutomb', 'onnurismoochum',
  'idolena', 'moktakgwi', 'camerghoost', 'burinao', 'kkorisagwi', 'supiryeong',
  'capaludar', 'foxgeist', 'bookkuddoong', 'ghograss', 'tokkigongju', 'hwanwoong',
  'poongbaek', 'woosa', 'woonsa', 'merrloween', '35', '36', '94', '282', '358',
  '429', '437', '478', '609',
]);

const GOLEM_KEYS = new Set([
  'nosepassx', 'oribioass', 'sandygastx', 'palossandx', 'groundzoome', 'groundzomber',
  'bonejoillion', 'mushvenom', 'sotori', 'daejangseung', 'halubang', '74', '75', '76',
  '246', '247', '248', '305', '306', '376', '464', '473', '615',
]);

const profileCache = new Map<string, SpeciesCryProfile>();
const lastCryAt = new Map<string, number>();
let lastFieldAlertGlobalAt = 0;

let cachedNoiseCtx: BaseAudioContext | null = null;
let cachedNoiseBuf: AudioBuffer | null = null;
let cachedDriveCurve: Float32Array<ArrayBuffer> | null = null;

function canonicalSpeciesKey(raw: string | number): string {
  if (typeof raw === 'number') return String(raw);
  return String(raw)
    .toLowerCase()
    .trim()
    .replace(/^(?:dex_|wild-|enemy-|foe-|ally-|player-|te-|api-|gym-|owned-)/, '');
}

function hashSpecies(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function hashUnit(h: number, shift: number): number {
  const mixed = Math.imul((h >>> shift) ^ (h << (32 - shift)), 0x27d4eb2d) >>> 0;
  return (mixed & 0xffff) / 0xffff;
}

function sharedNoiseBuffer(ac: BaseAudioContext): AudioBuffer {
  if (cachedNoiseCtx === ac && cachedNoiseBuf) return cachedNoiseBuf;
  const len = Math.floor(ac.sampleRate * 1.2);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    // Pinkish-warm noise for organic breath/roar texture
    last = last * 0.62 + white * 0.38;
    data[i] = last * 1.35;
  }
  cachedNoiseCtx = ac;
  cachedNoiseBuf = buf;
  return buf;
}

function sharedWarmDriveCurve(): Float32Array<ArrayBuffer> {
  if (cachedDriveCurve) return cachedDriveCurve;
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * 1.85);
  }
  cachedDriveCurve = curve;
  return curve;
}

function classifyArchetype(
  cleanKey: string,
  type1: string,
  type2: string | undefined,
  stature: number,
): VocalArchetype {
  if (AVIAN_KEYS.has(cleanKey)) return 'avian';
  if (DRAGON_SERPENT_KEYS.has(cleanKey)) return 'dragon';
  if (INSECT_KEYS.has(cleanKey)) return 'insect';
  if (GOLEM_KEYS.has(cleanKey)) return 'golem';
  if (SPIRIT_KEYS.has(cleanKey)) return 'spirit';
  if (AQUATIC_KEYS.has(cleanKey)) return 'aquatic';
  if (BEAST_KEYS.has(cleanKey)) return 'beast';

  const types = [type1, type2 ?? ''];
  if (types.includes('dragon')) return 'dragon';
  if (types.includes('bug')) return 'insect';
  if (types.includes('flying')) return 'avian';
  if (types.includes('rock') || types.includes('steel')) return stature >= 0.85 ? 'golem' : 'critter';
  if (types.includes('ghost') || types.includes('psychic') || types.includes('fairy')) {
    return stature >= 0.62 ? 'spirit' : 'critter';
  }
  if (types.includes('water')) return 'aquatic';
  if (stature >= 0.82 || types.includes('fighting') || types.includes('dark') || types.includes('fire')) {
    return stature >= 0.68 ? 'beast' : 'critter';
  }
  return 'critter';
}

function resolveCryProfile(rawKey: string | number): SpeciesCryProfile {
  const cleanKey = canonicalSpeciesKey(rawKey);
  const hit = profileCache.get(cleanKey);
  if (hit) return hit;

  const dk = dexKeyFor(typeof rawKey === 'number' ? rawKey : (/^\d+$/.test(cleanKey) ? Number(cleanKey) : cleanKey));
  const entry = dexEntry(dk) ?? dexEntry(cleanKey);
  const type1 = (entry?.type1 ?? 'normal').toLowerCase();
  const type2 = entry?.type2?.toLowerCase();
  const legendary = Boolean(entry?.legendary || entry?.dist === 'Legendary');
  const stature = Phaser.Math.Clamp(companion3DTargetHeight(cleanKey, 0.72), 0.24, 2.2);

  const archetype = classifyArchetype(cleanKey, type1, type2, stature);
  const h = hashSpecies(cleanKey);
  const u0 = hashUnit(h, 0);
  const u1 = hashUnit(h, 5);
  const u2 = hashUnit(h, 11);
  const u3 = hashUnit(h, 17);
  const u4 = hashUnit(h, 23);

  // Larger creatures naturally have longer vocal tracts & deeper fundamentals
  const sizeFactor = Math.pow(0.72 / Math.max(0.28, stature), 0.52);

  let baseFreq = 320;
  let vibratoHz = 6.2;
  let vibratoDepth = 0.03;
  let fmRatio = 2.0;
  let fmIndex = 45;
  let raspGain = 0.08;
  let f1Base = 520;
  let f2Base = 1420;
  let syllables: SyllableSpec[] = [];

  switch (archetype) {
    case 'avian': {
      baseFreq = Phaser.Math.Clamp((620 + u0 * 460) * Math.min(1.32, Math.max(0.68, sizeFactor)), 340, 1380);
      vibratoHz = 14 + u1 * 12; // Fast bird syrinx trill
      vibratoDepth = 0.045 + u2 * 0.04;
      fmRatio = 1.5 + Math.floor(u3 * 3) * 0.5;
      fmIndex = 95 + u4 * 110;
      raspGain = 0.06;
      f1Base = 780 + u1 * 320;
      f2Base = 2150 + u2 * 850;
      const threeNote = u3 > 0.42;
      syllables = threeNote
        ? [
            { start: 0.00, dur: 0.12, p0: 0.92, pMid: 1.24 + u0 * 0.2, p1: 1.05, amp: 0.88, vowel0: 0.4, vowel1: 0.85 },
            { start: 0.14, dur: 0.11, p0: 1.06, pMid: 1.34 + u1 * 0.2, p1: 1.12, amp: 0.95, vowel0: 0.5, vowel1: 0.95 },
            { start: 0.27, dur: 0.25, p0: 1.18, pMid: 1.42 + u2 * 0.18, p1: 0.84, amp: 1.0, vowel0: 0.9, vowel1: 0.35 },
          ]
        : [
            { start: 0.00, dur: 0.16, p0: 0.88, pMid: 1.32 + u0 * 0.22, p1: 1.10, amp: 0.92, vowel0: 0.45, vowel1: 0.95 },
            { start: 0.19, dur: 0.30, p0: 1.22, pMid: 1.38 + u1 * 0.2, p1: 0.76, amp: 1.0, vowel0: 0.95, vowel1: 0.30 },
          ];
      break;
    }
    case 'dragon': {
      baseFreq = Phaser.Math.Clamp((125 + u0 * 85) * Math.min(1.22, Math.max(0.65, sizeFactor)), 82, 240);
      vibratoHz = 5.2 + u1 * 3.2;
      vibratoDepth = 0.035 + u2 * 0.025;
      fmRatio = 1.49 + u3 * 0.52;
      fmIndex = 80 + u4 * 90;
      raspGain = 0.22 + u2 * 0.08;
      f1Base = 360 + u1 * 180;
      f2Base = 980 + u2 * 480;
      syllables = [
        { start: 0.00, dur: 0.16, p0: 0.82, pMid: 1.08, p1: 0.96, amp: 0.82, vowel0: 0.35, vowel1: 0.75 },
        { start: 0.15, dur: 0.46 + u3 * 0.12, p0: 0.98, pMid: 1.26 + u0 * 0.18, p1: 0.68, amp: 1.08, vowel0: 0.95, vowel1: 0.25 },
      ];
      break;
    }
    case 'beast': {
      baseFreq = Phaser.Math.Clamp((165 + u0 * 135) * Math.min(1.28, Math.max(0.68, sizeFactor)), 105, 360);
      vibratoHz = 6.8 + u1 * 4.2;
      vibratoDepth = 0.032 + u2 * 0.026;
      fmRatio = 2.0;
      fmIndex = 58 + u3 * 65;
      raspGain = 0.17 + u4 * 0.07;
      f1Base = 430 + u1 * 210;
      f2Base = 1160 + u2 * 520;
      const doubleBark = u3 > 0.48;
      syllables = doubleBark
        ? [
            { start: 0.00, dur: 0.14, p0: 0.90, pMid: 1.22, p1: 0.95, amp: 0.90, vowel0: 0.5, vowel1: 0.9 },
            { start: 0.16, dur: 0.36, p0: 1.02, pMid: 1.30 + u0 * 0.16, p1: 0.72, amp: 1.05, vowel0: 0.95, vowel1: 0.28 },
          ]
        : [
            { start: 0.00, dur: 0.48, p0: 0.84, pMid: 1.28 + u0 * 0.18, p1: 0.70, amp: 1.05, vowel0: 0.85, vowel1: 0.24 },
          ];
      break;
    }
    case 'insect': {
      baseFreq = Phaser.Math.Clamp((540 + u0 * 440) * Math.min(1.3, Math.max(0.76, sizeFactor)), 360, 1240);
      vibratoHz = 28 + u1 * 22; // Stridulation / wing buzz cadence
      vibratoDepth = 0.075 + u2 * 0.045;
      fmRatio = 2.5 + Math.floor(u3 * 2) * 0.5;
      fmIndex = 135 + u4 * 115;
      raspGain = 0.09;
      f1Base = 860 + u1 * 340;
      f2Base = 2350 + u2 * 880;
      syllables = [
        { start: 0.00, dur: 0.11, p0: 0.95, pMid: 1.18, p1: 1.04, amp: 0.85, vowel0: 0.5, vowel1: 0.8 },
        { start: 0.13, dur: 0.11, p0: 1.04, pMid: 1.26, p1: 1.08, amp: 0.92, vowel0: 0.6, vowel1: 0.9 },
        { start: 0.26, dur: 0.22, p0: 1.12, pMid: 1.32 + u0 * 0.15, p1: 0.88, amp: 1.0, vowel0: 0.9, vowel1: 0.4 },
      ];
      break;
    }
    case 'aquatic': {
      baseFreq = Phaser.Math.Clamp((280 + u0 * 260) * Math.min(1.28, Math.max(0.7, sizeFactor)), 175, 680);
      vibratoHz = 7.6 + u1 * 5.2;
      vibratoDepth = 0.048 + u2 * 0.032;
      fmRatio = 2.0 + (u3 > 0.5 ? 1.0 : 0);
      fmIndex = 42 + u4 * 50;
      raspGain = 0.05;
      f1Base = 410 + u1 * 240;
      f2Base = 1320 + u2 * 680;
      syllables = [
        { start: 0.00, dur: 0.18, p0: 0.86, pMid: 1.18 + u0 * 0.16, p1: 1.02, amp: 0.90, vowel0: 0.25, vowel1: 0.85 },
        { start: 0.20, dur: 0.28, p0: 0.98, pMid: 1.28 + u1 * 0.18, p1: 0.82, amp: 1.0, vowel0: 0.85, vowel1: 0.30 },
      ];
      break;
    }
    case 'spirit': {
      baseFreq = Phaser.Math.Clamp((360 + u0 * 290) * Math.min(1.25, Math.max(0.74, sizeFactor)), 230, 820);
      vibratoHz = 5.4 + u1 * 2.8;
      vibratoDepth = 0.038 + u2 * 0.025;
      fmRatio = 2.0 + (u3 > 0.6 ? 1.5 : 0.5);
      fmIndex = 52 + u4 * 64;
      raspGain = 0.04;
      f1Base = 540 + u1 * 240;
      f2Base = 1680 + u2 * 650;
      syllables = [
        { start: 0.00, dur: 0.22, p0: 0.92, pMid: 1.16 + u0 * 0.14, p1: 1.06, amp: 0.88, vowel0: 0.4, vowel1: 0.85 },
        { start: 0.21, dur: 0.36, p0: 1.06, pMid: 1.26 + u1 * 0.16, p1: 0.86, amp: 1.0, vowel0: 0.9, vowel1: 0.45 },
      ];
      break;
    }
    case 'golem': {
      baseFreq = Phaser.Math.Clamp((118 + u0 * 92) * Math.min(1.2, Math.max(0.66, sizeFactor)), 76, 235);
      vibratoHz = 4.4 + u1 * 2.8;
      vibratoDepth = 0.024 + u2 * 0.02;
      fmRatio = 1.414 + u3 * 0.32; // Slightly inharmonic mineral/metal body resonance
      fmIndex = 92 + u4 * 85;
      raspGain = 0.15;
      f1Base = 310 + u1 * 160;
      f2Base = 890 + u2 * 440;
      syllables = [
        { start: 0.00, dur: 0.18, p0: 0.94, pMid: 1.08, p1: 0.92, amp: 0.92, vowel0: 0.4, vowel1: 0.7 },
        { start: 0.20, dur: 0.38, p0: 0.96, pMid: 1.14 + u0 * 0.12, p1: 0.72, amp: 1.05, vowel0: 0.75, vowel1: 0.25 },
      ];
      break;
    }
    case 'critter':
    default: {
      baseFreq = Phaser.Math.Clamp((470 + u0 * 360) * Math.min(1.34, Math.max(0.76, sizeFactor)), 310, 1080);
      vibratoHz = 7.5 + u1 * 5.0;
      vibratoDepth = 0.030 + u2 * 0.025;
      fmRatio = 2.0;
      fmIndex = 48 + u3 * 55;
      raspGain = 0.05;
      f1Base = 660 + u1 * 280;
      f2Base = 1820 + u2 * 720;
      const chirpThree = u4 > 0.52;
      syllables = chirpThree
        ? [
            { start: 0.00, dur: 0.11, p0: 0.92, pMid: 1.20, p1: 1.04, amp: 0.90, vowel0: 0.45, vowel1: 0.9 },
            { start: 0.13, dur: 0.10, p0: 1.02, pMid: 1.28, p1: 1.08, amp: 0.94, vowel0: 0.5, vowel1: 0.95 },
            { start: 0.25, dur: 0.21, p0: 1.08, pMid: 1.34 + u0 * 0.15, p1: 0.86, amp: 1.0, vowel0: 0.95, vowel1: 0.4 },
          ]
        : [
            { start: 0.00, dur: 0.14, p0: 0.90, pMid: 1.24 + u0 * 0.16, p1: 1.02, amp: 0.92, vowel0: 0.45, vowel1: 0.92 },
            { start: 0.16, dur: 0.24, p0: 1.05, pMid: 1.32 + u1 * 0.16, p1: 0.84, amp: 1.0, vowel0: 0.92, vowel1: 0.36 },
          ];
      break;
    }
  }

  const profile: SpeciesCryProfile = {
    key: cleanKey,
    archetype,
    baseFreq,
    vibratoHz,
    vibratoDepth,
    fmRatio,
    fmIndex,
    raspGain,
    f1Base,
    f2Base,
    legendary,
    syllables,
  };
  profileCache.set(cleanKey, profile);
  return profile;
}

function adaptSyllablesForMood(
  profile: SpeciesCryProfile,
  mood: CryMood,
  options: CryOptions,
): { syllables: SyllableSpec[]; pitchMult: number; timeScale: number; gainMult: number; echo: boolean } {
  const alphaMult = options.isAlpha ? 0.76 : 1.0;
  const echo = Boolean(options.isAlpha || profile.legendary || profile.archetype === 'dragon' || profile.archetype === 'spirit');

  if (mood === 'attack') {
    const last = profile.syllables[profile.syllables.length - 1];
    return {
      syllables: [{
        start: 0,
        dur: Math.min(0.24, Math.max(0.15, last.dur * 0.68)),
        p0: 0.94,
        pMid: Math.max(1.18, last.pMid * 1.04),
        p1: 0.86,
        amp: 1.0,
        vowel0: 0.55,
        vowel1: 0.95,
      }],
      pitchMult: alphaMult * 1.05,
      timeScale: 1.0,
      gainMult: 0.52,
      echo: Boolean(options.isAlpha),
    };
  }

  if (mood === 'faint') {
    return {
      syllables: [
        { start: 0.00, dur: 0.18, p0: 1.02, pMid: 0.92, p1: 0.78, amp: 0.88, vowel0: 0.75, vowel1: 0.45 },
        { start: 0.17, dur: 0.44, p0: 0.80, pMid: 0.66, p1: 0.46, amp: 0.78, vowel0: 0.45, vowel1: 0.15 },
      ],
      pitchMult: alphaMult * 0.88,
      timeScale: 1.08,
      gainMult: 0.76,
      echo,
    };
  }

  if (mood === 'field_alert') {
    if (options.isFleeing) {
      return {
        syllables: [
          { start: 0.00, dur: 0.10, p0: 1.02, pMid: 1.34, p1: 1.15, amp: 0.86, vowel0: 0.6, vowel1: 0.95 },
          { start: 0.11, dur: 0.14, p0: 1.14, pMid: 1.42, p1: 1.04, amp: 0.92, vowel0: 0.8, vowel1: 0.5 },
        ],
        pitchMult: alphaMult * 1.12,
        timeScale: 0.9,
        gainMult: 0.66,
        echo: false,
      };
    }
    return {
      syllables: profile.syllables.slice(0, 2),
      pitchMult: alphaMult * (options.isAlpha ? 0.94 : 1.03),
      timeScale: options.isAlpha ? 1.15 : 0.92,
      gainMult: options.isAlpha ? 0.88 : 0.68,
      echo: Boolean(options.isAlpha),
    };
  }

  // 'sendout' or 'pokedex'
  return {
    syllables: profile.syllables,
    pitchMult: alphaMult,
    timeScale: options.isAlpha ? 1.18 : (profile.legendary ? 1.10 : 1.0),
    gainMult: options.isAlpha ? 0.96 : 0.84,
    echo,
  };
}

function synthCry(
  ac: AudioContext,
  profile: SpeciesCryProfile,
  mood: CryMood,
  options: CryOptions,
): void {
  const plan = adaptSyllablesForMood(profile, mood, options);
  const delaySec = Math.max(0, (options.delayMs ?? 0) / 1000);
  const tBase = ac.currentTime + 0.02 + delaySec;
  const userVol = Phaser.Math.Clamp(options.volume ?? 1, 0.05, 1.5);
  const masterLevel = 0.24 * plan.gainMult * userVol;

  const master = ac.createGain();
  master.gain.value = masterLevel;
  master.connect(ac.destination);

  // Subtle Hisui canyon/valley slapback reflection for Alphas, Legendaries, Dragons & Spirits
  let busOut: AudioNode = master;
  let totalEnd = tBase + 0.2;
  for (const s of plan.syllables) {
    totalEnd = Math.max(totalEnd, tBase + (s.start + s.dur) * plan.timeScale + 0.12);
  }

  if (plan.echo) {
    const dry = ac.createGain();
    dry.gain.value = 1.0;
    dry.connect(master);

    const delay = ac.createDelay(0.4);
    delay.delayTime.value = options.isAlpha ? 0.145 : 0.115;
    const echoLp = ac.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 1900;
    const echoGain = ac.createGain();
    echoGain.gain.value = options.isAlpha ? 0.30 : 0.20;

    dry.connect(delay);
    delay.connect(echoLp);
    echoLp.connect(echoGain);
    echoGain.connect(master);
    busOut = dry;
    totalEnd += 0.24;
  }

  // Soft warm saturation shapes digital oscillators into organic vocal cords
  const shaper = ac.createWaveShaper();
  shaper.curve = sharedWarmDriveCurve();
  shaper.oversample = 'none';

  // Dual parallel vocal-tract formant filters (F1 body + F2 presence)
  const f1 = ac.createBiquadFilter();
  f1.type = 'bandpass';
  f1.Q.value = profile.archetype === 'golem' ? 4.2 : 2.8;

  const f2 = ac.createBiquadFilter();
  f2.type = 'bandpass';
  f2.Q.value = profile.archetype === 'spirit' || profile.archetype === 'avian' ? 3.8 : 2.6;

  const f1Gain = ac.createGain();
  f1Gain.gain.value = 0.78;
  const f2Gain = ac.createGain();
  f2Gain.gain.value = 0.62;
  const directWarmth = ac.createBiquadFilter();
  directWarmth.type = 'lowpass';
  directWarmth.frequency.value = Math.min(3400, profile.baseFreq * 4.5);
  const directGain = ac.createGain();
  directGain.gain.value = 0.34;

  shaper.connect(f1);
  shaper.connect(f2);
  shaper.connect(directWarmth);
  f1.connect(f1Gain);
  f2.connect(f2Gain);
  directWarmth.connect(directGain);
  f1Gain.connect(busOut);
  f2Gain.connect(busOut);
  directGain.connect(busOut);

  const carrierType: OscillatorType =
    profile.archetype === 'beast' || profile.archetype === 'dragon'
      ? 'sawtooth'
      : profile.archetype === 'insect' || profile.archetype === 'golem'
        ? 'triangle'
        : profile.archetype === 'avian' || profile.archetype === 'critter'
          ? 'triangle'
          : 'sine';

  for (const syl of plan.syllables) {
    const t0 = tBase + syl.start * plan.timeScale;
    const dur = Math.max(0.07, syl.dur * plan.timeScale);
    const tMid = t0 + dur * 0.38;
    const t1 = t0 + dur;

    const fStart = Math.max(45, profile.baseFreq * plan.pitchMult * syl.p0);
    const fPeak = Math.max(45, profile.baseFreq * plan.pitchMult * syl.pMid);
    const fEnd = Math.max(38, profile.baseFreq * plan.pitchMult * syl.p1);

    // Schedule vowel formant glide (F1 & F2)
    const f1Start = profile.f1Base * (0.72 + syl.vowel0 * 0.56);
    const f1End = profile.f1Base * (0.72 + syl.vowel1 * 0.56);
    const f2Start = profile.f2Base * (0.78 + syl.vowel0 * 0.44);
    const f2End = profile.f2Base * (0.78 + syl.vowel1 * 0.44);
    f1.frequency.setValueAtTime(Math.max(120, f1Start), t0);
    f1.frequency.exponentialRampToValueAtTime(Math.max(120, f1End), t1);
    f2.frequency.setValueAtTime(Math.max(260, f2Start), t0);
    f2.frequency.exponentialRampToValueAtTime(Math.max(260, f2End), t1);

    // Primary vocal-cord carrier
    const carrier = ac.createOscillator();
    carrier.type = carrierType;
    carrier.frequency.setValueAtTime(fStart, t0);
    carrier.frequency.exponentialRampToValueAtTime(fPeak, tMid);
    carrier.frequency.exponentialRampToValueAtTime(fEnd, t1);

    // FM syrinx / throat harmonic modulator
    const mod = ac.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(fStart * profile.fmRatio, t0);
    mod.frequency.exponentialRampToValueAtTime(fPeak * profile.fmRatio, tMid);
    mod.frequency.exponentialRampToValueAtTime(fEnd * profile.fmRatio, t1);

    const modGain = ac.createGain();
    const fmDepth = profile.fmIndex * (options.isAlpha ? 1.25 : 1.0);
    modGain.gain.setValueAtTime(fmDepth * 0.6, t0);
    modGain.gain.exponentialRampToValueAtTime(Math.max(4, fmDepth), tMid);
    modGain.gain.exponentialRampToValueAtTime(Math.max(2, fmDepth * 0.35), t1);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    // Natural vibrato / trill LFO
    const vib = ac.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(
      mood === 'faint' ? Math.max(3.2, profile.vibratoHz * 0.65) : profile.vibratoHz,
      t0,
    );
    const vibGain = ac.createGain();
    vibGain.gain.setValueAtTime(fPeak * profile.vibratoDepth, t0);
    vib.connect(vibGain);
    vibGain.connect(carrier.frequency);

    // Syllable amplitude envelope
    const env = ac.createGain();
    const attackTime = Math.min(0.032, dur * 0.22);
    const peakAmp = Math.max(0.05, syl.amp);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peakAmp, t0 + attackTime);
    env.gain.setValueAtTime(peakAmp * 0.92, Math.max(t0 + attackTime + 0.005, t1 - dur * 0.35));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    carrier.connect(env);
    env.connect(shaper);

    // Sub-chest resonance for beasts, dragons, golems, and Alpha Pokémon
    if (options.isAlpha || profile.archetype === 'dragon' || profile.archetype === 'beast' || profile.archetype === 'golem') {
      const sub = ac.createOscillator();
      sub.type = options.isAlpha || profile.archetype === 'dragon' ? 'sawtooth' : 'triangle';
      sub.frequency.setValueAtTime(fStart * 0.5, t0);
      sub.frequency.exponentialRampToValueAtTime(fPeak * 0.5, tMid);
      sub.frequency.exponentialRampToValueAtTime(fEnd * 0.5, t1);
      const subGain = ac.createGain();
      subGain.gain.value = options.isAlpha ? 0.55 : 0.36;
      sub.connect(subGain);
      subGain.connect(env);
      sub.start(t0);
      sub.stop(t1 + 0.02);
    }

    // Aspirated breath / roar rasp layer
    const raspLevel = profile.raspGain * (options.isAlpha ? 1.45 : 1.0);
    if (raspLevel > 0.02) {
      const noiseSrc = ac.createBufferSource();
      noiseSrc.buffer = sharedNoiseBuffer(ac);
      const raspEnv = ac.createGain();
      raspEnv.gain.setValueAtTime(0.0001, t0);
      raspEnv.gain.exponentialRampToValueAtTime(raspLevel * peakAmp, t0 + attackTime);
      raspEnv.gain.exponentialRampToValueAtTime(0.0001, t1);
      noiseSrc.connect(raspEnv);
      raspEnv.connect(shaper);
      noiseSrc.start(t0);
      noiseSrc.stop(t1 + 0.02);
    }

    carrier.start(t0);
    mod.start(t0);
    vib.start(t0);
    carrier.stop(t1 + 0.02);
    mod.stop(t1 + 0.02);
    vib.stop(t1 + 0.02);
  }

  // Disconnect master node cleanly once playback finishes to avoid graph accumulation
  const cleanupMs = Math.max(400, Math.ceil((totalEnd - ac.currentTime + 0.15) * 1000));
  globalThis.setTimeout(() => {
    try { master.disconnect(); } catch { /* ignore */ }
  }, cleanupMs);
}

/**
 * Play an expressive, species-authentic Pokémon cry.
 * Automatically deduplicates rapid overlapping calls for the same species & mood
 * and respects the global `bgmMuted` setting.
 */
export function playPokemonCry(
  scene: Phaser.Scene,
  speciesKey: string | number | undefined | null,
  mood: CryMood = 'sendout',
  options: CryOptions = {},
): void {
  if (speciesKey === undefined || speciesKey === null || speciesKey === '') return;
  if (scene.game?.registry?.get('bgmMuted')) return;

  const cleanKey = canonicalSpeciesKey(speciesKey);
  if (!cleanKey || cleanKey === '__white' || cleanKey === '__pk-battle-transparent') return;

  const nowMs = performance.now();
  if (mood === 'field_alert') {
    if (nowMs - lastFieldAlertGlobalAt < 850) return;
    lastFieldAlertGlobalAt = nowMs;
  }

  const dedupeKey = `${cleanKey}:${mood}`;
  const prevAt = lastCryAt.get(dedupeKey) ?? -Infinity;
  const minGapMs = mood === 'attack' ? 240 : 380;
  if (nowMs - prevAt < minGapMs) return;
  lastCryAt.set(dedupeKey, nowMs);

  const mgr = scene.sound as Phaser.Sound.WebAudioSoundManager | undefined;
  const ac = mgr?.context;
  if (!ac) return;

  const profile = resolveCryProfile(cleanKey);
  const run = () => {
    try {
      synthCry(ac, profile, mood, options);
    } catch {
      /* ignore transient WebAudio scheduling edge cases */
    }
  };

  if (ac.state === 'suspended') {
    ac.resume().then(run).catch(() => { /* gesture-locked */ });
  } else {
    run();
  }
}
