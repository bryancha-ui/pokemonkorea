import Phaser from 'phaser';
import { customForm } from '../data/CustomBattle';
import { cachedPokemon } from '../data/PokeAPI';
import { genderForPokemon, isLegendaryPokemon } from '../data/PokemonGender';
import { findForm } from '../data/StarterData';
import { POKEDEX, dexEntry, dexKeyFor } from '../data/Pokedex';
import { DexTracker } from './DexTracker';
import { pokeName, pokeNameEn, resolveJosa, t } from './i18n';
import { PartySystem, type PartyEntry, baseStatsFromData } from './PartySystem';

const STATE_KEY = 'pokemonNursery';
const ID_KEY = 'breedingIdCounter';
const DEFAULT_HATCH_STEPS = 640;

export type BreedingGender = 'male' | 'female' | 'genderless';
export type StorageSource = 'party' | 'box';

export interface NurseryParent {
  mon: PartyEntry;
  depositedFrom: StorageSource;
}

export interface NurseryEgg {
  child: PartyEntry;
  stepsRemaining: number;
  totalSteps: number;
}

export interface NurseryState {
  parents: NurseryParent[];
  eggProgress: number;
  eggReady?: NurseryEgg;
  carriedEgg?: NurseryEgg;
  totalSteps: number;
}

export interface Compatibility {
  compatible: boolean;
  rating: 'none' | 'normal' | 'excellent';
  requiredSteps: number;
  reason: string;
}

export interface BreedingCandidate {
  source: StorageSource;
  index: number;
  mon: PartyEntry;
  gender: BreedingGender;
  legendary: boolean;
}

export interface BreedingAdvanceResult {
  eggBecameReady: boolean;
  hatched?: { child: PartyEntry; destination: 'party' | 'box' };
}

const BASE_SPECIES: Record<string, string> = {
  munklift: 'munkain', banderado: 'munkain',
  scorpent: 'vipour', feldaconda: 'vipour',
  onnujang: 'onnurian', thanatoat: 'onnurian',
  'wild-148': 'wild-147', 'wild-149': 'wild-147',
};

function blankState(): NurseryState {
  return { parents: [], eggProgress: 0, totalSteps: 0 };
}

function numericSpeciesId(entry: PartyEntry): number | undefined {
  const match = entry.spriteKey?.match(/^(?:wild-|api-|te-|gym-)?(\d+)$/i);
  if (match) return Number(match[1]);
  const urlMatch = entry.spriteUrl?.match(/\/(\d+)\.(?:png|webp|gif)(?:[?#].*)?$/i);
  return urlMatch ? Number(urlMatch[1]) : undefined;
}

function isLegendaryEntry(entry?: PartyEntry | null): boolean {
  if (!entry) return false;
  return isLegendaryPokemon({
    name: entry.name,
    nameKo: entry.nameKo,
    nameJa: entry.nameJa,
    key: entry.spriteKey,
    spriteUrl: entry.spriteUrl,
    id: numericSpeciesId(entry),
    gender: entry.gender,
  });
}

function localizedMonName(entry: PartyEntry): string {
  const key = dexKeyFor(entry.spriteKey);
  const ko = entry.nameKo ?? pokeName(key, pokeNameEn(entry.name));
  const ja = entry.nameJa ?? pokeName(key, pokeNameEn(entry.name));
  const en = entry.name.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return t(en, ko, ja);
}

function readState(registry: Phaser.Data.DataManager): NurseryState {
  const raw = registry.get(STATE_KEY) as string | NurseryState | undefined;
  if (!raw) return blankState();
  try {
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<NurseryState>;
    const state: NurseryState = {
      parents: Array.isArray(parsed.parents) ? parsed.parents.slice(0, 2) : [],
      eggProgress: Math.max(0, Number(parsed.eggProgress) || 0),
      eggReady: parsed.eggReady,
      carriedEgg: parsed.carriedEgg,
      totalSteps: Math.max(0, Number(parsed.totalSteps) || 0),
    };
    let sanitized = false;
    // Never allow a Legendary Pokémon Egg to persist or hatch, even from legacy saves.
    if (state.eggReady && isLegendaryEntry(state.eggReady.child)) {
      delete state.eggReady;
      state.eggProgress = 0;
      sanitized = true;
    }
    if (state.carriedEgg && isLegendaryEntry(state.carriedEgg.child)) {
      delete state.carriedEgg;
      sanitized = true;
    }
    if (state.parents.some(p => isLegendaryEntry(p.mon)) && state.eggProgress > 0) {
      state.eggProgress = 0;
      sanitized = true;
    }
    if (sanitized) writeState(registry, state);

    // Repair saves made before Eggs occupied a party slot. Preserve every
    // Pokémon by moving overflow from slot six into the PC Box.
    if (state.carriedEgg) {
      const party = PartySystem.get(registry);
      if (party.length >= 6) {
        const overflow = party.splice(5);
        PartySystem.set(registry, party);
        overflow.forEach(mon => PartySystem.boxAdd(registry, mon));
      }
    }
    return state;
  } catch {
    return blankState();
  }
}

function writeState(registry: Phaser.Data.DataManager, state: NurseryState): void {
  registry.set(STATE_KEY, JSON.stringify(state));
}

function isDitto(entry: PartyEntry): boolean {
  const n = entry.name?.trim().toLowerCase();
  return n === 'ditto' || n === '메타몽' || n === 'メタモン' || numericSpeciesId(entry) === 132;
}

function nextIdentity(registry: Phaser.Data.DataManager, prefix = 'pkm'): string {
  const next = Math.max(1, Number(registry.get(ID_KEY)) || 1);
  registry.set(ID_KEY, next + 1);
  return `${prefix}-${next}`;
}

function inferredGender(entry: PartyEntry): BreedingGender {
  return genderForPokemon({
    name: entry.name,
    nameKo: entry.nameKo,
    nameJa: entry.nameJa,
    key: entry.spriteKey,
    spriteUrl: entry.spriteUrl,
    id: numericSpeciesId(entry),
    gender: entry.gender,
  }, entry.breedingId ?? entry.spriteUrl ?? entry.spriteKey) as BreedingGender;
}

function ensureEntryIdentity(registry: Phaser.Data.DataManager, entry: PartyEntry): boolean {
  let changed = false;
  if (!entry.gender) { entry.gender = inferredGender(entry); changed = true; }
  if (!entry.breedingId) { entry.breedingId = nextIdentity(registry); changed = true; }
  return changed;
}

function ensureStorageIdentities(registry: Phaser.Data.DataManager): void {
  const party = PartySystem.get(registry);
  const box = PartySystem.getBox(registry);
  let partyChanged = false, boxChanged = false;
  for (const mon of party) partyChanged = ensureEntryIdentity(registry, mon) || partyChanged;
  for (const mon of box) boxChanged = ensureEntryIdentity(registry, mon) || boxChanged;
  if (partyChanged) PartySystem.set(registry, party);
  if (boxChanged) PartySystem.setBox(registry, box);
}

function sharesType(a: PartyEntry, b: PartyEntry): boolean {
  const at = new Set([a.type1, a.type2].filter(Boolean));
  return [b.type1, b.type2].some(tName => !!tName && at.has(tName));
}

function resolveBaseDexKey(spriteKey: string): string {
  if (BASE_SPECIES[spriteKey]) return BASE_SPECIES[spriteKey];
  const canonical = dexKeyFor(spriteKey);
  const first = dexEntry(canonical);
  if (!first) return spriteKey;
  let cur = first;
  const seen = new Set<string>([cur.key]);
  let parent = POKEDEX.find(e => e.evolvesTo === cur.key);
  while (parent && !seen.has(parent.key)) {
    seen.add(parent.key);
    cur = parent;
    const prevKey = cur.key;
    parent = POKEDEX.find(e => e.evolvesTo === prevKey);
  }
  if (cur.key === canonical) return spriteKey;
  return cur.key.startsWith('api-') ? `wild-${cur.key.slice(4)}` : cur.key;
}

function baseKey(entry: PartyEntry): string {
  return resolveBaseDexKey(entry.spriteKey);
}

function speciesMatches(a: PartyEntry, b: PartyEntry): boolean {
  return baseKey(a) === baseKey(b);
}

function dataForKey(key: string) {
  const local = findForm(key)?.data ?? customForm(key)?.data;
  if (local) return local;
  const id = key.match(/^(?:wild-|api-|te-|gym-)?(\d+)$/i)?.[1];
  return id ? cachedPokemon(id) : undefined;
}

function childParent(a: PartyEntry, b: PartyEntry): PartyEntry {
  if (isDitto(a)) return b;
  if (isDitto(b)) return a;
  return a.gender === 'female' ? a : b;
}

function makeChild(registry: Phaser.Data.DataManager, a: PartyEntry, b: PartyEntry): PartyEntry | null {
  if (isLegendaryEntry(a) || isLegendaryEntry(b)) return null;
  const source = childParent(a, b);
  if (isLegendaryEntry(source)) return null;
  const key = baseKey(source);
  const dex = dexEntry(dexKeyFor(key));
  if (dex?.legendary || dex?.dist === 'Legendary') return null;
  const data = dataForKey(key);
  const inheritedMoves = [...new Set([
    ...(findForm(key)?.startingMoves.map(m => m.name) ?? customForm(key)?.moves.map(m => m.name) ?? []),
    ...(a.moves ?? []), ...(b.moves ?? []),
  ])].slice(0, 4);
  const stats = data ? baseStatsFromData(data) : source.baseStats;
  const baseHp = stats?.hp ?? 45;
  const maxHp = Math.floor(baseHp / 25) + 11;
  const breedingId = nextIdentity(registry, 'hatched');
  const sameKey = key === source.spriteKey;
  const child: PartyEntry = {
    name: data?.name ?? dex?.name ?? source.name,
    level: 1,
    hp: maxHp,
    maxHp,
    type1: data?.type1 ?? dex?.type1 ?? source.type1,
    type2: data?.type2 ?? dex?.type2 ?? (sameKey ? source.type2 : undefined),
    spriteKey: key,
    spriteUrl: data?.spriteUrl ?? dex?.spriteUrl ?? source.spriteUrl,
    isCustom: !!findForm(key) || !!customForm(key) || source.isCustom,
    moves: inheritedMoves.length ? inheritedMoves : ['Tackle'],
    ability: data?.ability ?? findForm(key)?.ability ?? dex?.ability ?? source.ability,
    abilityKo: sameKey ? source.abilityKo : undefined,
    abilityJa: sameKey ? source.abilityJa : undefined,
    nameKo: sameKey ? source.nameKo : undefined,
    nameJa: sameKey ? source.nameJa : undefined,
    caughtAt: 'Pine Needle Pokémon Nursery',
    baseStats: stats ? { ...stats } : undefined,
    exp: 0,
    status: 'none',
    breedingId,
  };
  child.gender = inferredGender(child);
  if (isLegendaryEntry(child)) return null;
  return child;
}

function makeEgg(registry: Phaser.Data.DataManager, a: PartyEntry, b: PartyEntry): NurseryEgg | null {
  const child = makeChild(registry, a, b);
  if (!child) return null;
  return { child, stepsRemaining: DEFAULT_HATCH_STEPS, totalSteps: DEFAULT_HATCH_STEPS };
}

let lastStepWorkRaw: unknown = undefined;
let lastStepWorkResult = false;

export const BreedingSystem = {
  getState(registry: Phaser.Data.DataManager): NurseryState {
    return readState(registry);
  },

  isLegendary(entry?: PartyEntry | null): boolean {
    return isLegendaryEntry(entry);
  },

  genderOf(entry: PartyEntry): BreedingGender {
    return entry.gender ?? inferredGender(entry);
  },

  compatibility(a?: PartyEntry, b?: PartyEntry): Compatibility {
    if (!a || !b) {
      return {
        compatible: false,
        rating: 'none',
        requiredSteps: 256,
        reason: t(
          'Leave two Pokémon in care to produce an Egg.',
          '두 마리의 포켓몬을 맡겨야 합니다.',
          '2匹のポケモンを預ける必要があります。',
        ),
      };
    }
    if (isLegendaryEntry(a) || isLegendaryEntry(b)) {
      return {
        compatible: false,
        rating: 'none',
        requiredSteps: 256,
        reason: t(
          'Legendary Pokémon cannot produce or hatch from Eggs.',
          '전설의 포켓몬은 알을 낳거나 알에서 부화할 수 없습니다.',
          '伝説のポケモンはタマゴを作ったり孵化したりできません。',
        ),
      };
    }
    const aDitto = isDitto(a), bDitto = isDitto(b);
    if (aDitto && bDitto) {
      return {
        compatible: false,
        rating: 'none',
        requiredSteps: 256,
        reason: t(
          'Two Ditto cannot produce an Egg together.',
          '메타몽끼리는 알을 만들 수 없습니다.',
          'メタモン同士ではタマゴは見つかりません。',
        ),
      };
    }
    if (aDitto || bDitto) {
      return {
        compatible: true,
        rating: 'normal',
        requiredSteps: 224,
        reason: t(
          'The two seem to get along.',
          '서로 사이가 좋아 보입니다.',
          '2匹の仲はまずまずのようです。',
        ),
      };
    }
    const ag = this.genderOf(a), bg = this.genderOf(b);
    if (ag === 'genderless' || bg === 'genderless') {
      return {
        compatible: false,
        rating: 'none',
        requiredSteps: 256,
        reason: t(
          'No Egg can be found from this pair.',
          '이 조합에서는 알이 발견되지 않습니다.',
          'この組み合わせではタマゴが見つかりません。',
        ),
      };
    }
    if (ag === bg) {
      return {
        compatible: false,
        rating: 'none',
        requiredSteps: 256,
        reason: t(
          'They have the same gender, so no Egg can be made.',
          '서로 같은 성별이라 알을 만들 수 없습니다.',
          '同じ性別なのでタマゴは見つかりません。',
        ),
      };
    }
    if (!sharesType(a, b)) {
      return {
        compatible: false,
        rating: 'none',
        requiredSteps: 256,
        reason: t(
          'They appear to belong to different Egg Groups.',
          '서로의 알 그룹이 달라 보입니다.',
          'タマゴグループが違うようです。',
        ),
      };
    }
    if (speciesMatches(a, b)) {
      return {
        compatible: true,
        rating: 'excellent',
        requiredSteps: 160,
        reason: t(
          'The two seem to get along very well!',
          '둘은 아주 사이가 좋습니다!',
          '2匹の仲はとても良いようです！',
        ),
      };
    }
    return {
      compatible: true,
      rating: 'normal',
      requiredSteps: 256,
      reason: t(
        'The two get along fairly well.',
        '둘은 제법 사이가 좋습니다.',
        '2匹の仲はなかなか良いようです。',
      ),
    };
  },

  candidates(registry: Phaser.Data.DataManager): BreedingCandidate[] {
    ensureStorageIdentities(registry);
    const party = PartySystem.get(registry);
    const box = PartySystem.getBox(registry);
    return [
      ...party.map((mon, index) => ({
        source: 'party' as const,
        index,
        mon,
        gender: this.genderOf(mon),
        legendary: isLegendaryEntry(mon),
      })),
      ...box.map((mon, index) => ({
        source: 'box' as const,
        index,
        mon,
        gender: this.genderOf(mon),
        legendary: isLegendaryEntry(mon),
      })),
    ];
  },

  deposit(registry: Phaser.Data.DataManager, source: StorageSource, index: number): { ok: boolean; message: string } {
    const state = readState(registry);
    if (state.parents.length >= 2) {
      return {
        ok: false,
        message: t(
          'The Nursery can care for at most two Pokémon.',
          '키우미집에는 두 마리까지만 맡길 수 있습니다.',
          '育て屋には2匹までしか預けられません。',
        ),
      };
    }
    ensureStorageIdentities(registry);
    const list = source === 'party' ? PartySystem.get(registry) : PartySystem.getBox(registry);
    const target = list[index];
    if (!target) {
      return {
        ok: false,
        message: t(
          'Could not find the selected Pokémon.',
          '선택한 포켓몬을 찾을 수 없습니다.',
          '選択したポケモンが見つかりません。',
        ),
      };
    }
    if (isLegendaryEntry(target)) {
      return {
        ok: false,
        message: t(
          'Legendary Pokémon cannot breed or hatch from Eggs.',
          '전설의 포켓몬은 알을 낳거나 알로 부화할 수 없습니다.',
          '伝説のポケモンはタマゴを作ったり孵化させたりできません。',
        ),
      };
    }
    if (source === 'party' && list.length <= 1) {
      return {
        ok: false,
        message: t(
          'You must keep at least one Pokémon in your party.',
          '동료 포켓몬은 최소 한 마리 남겨야 합니다.',
          '手持ちポケモンは最低1匹残す必要があります。',
        ),
      };
    }
    const mon = list.splice(index, 1)[0];
    if (!mon) {
      return {
        ok: false,
        message: t(
          'Could not find the selected Pokémon.',
          '선택한 포켓몬을 찾을 수 없습니다.',
          '選択したポケモンが見つかりません。',
        ),
      };
    }
    if (source === 'party') {
      PartySystem.set(registry, list);
      PartySystem.syncStarterFromLead(registry);
    } else {
      PartySystem.setBox(registry, list);
    }
    state.parents.push({ mon, depositedFrom: source });
    state.eggProgress = 0;
    writeState(registry, state);
    const displayName = localizedMonName(mon);
    return {
      ok: true,
      message: t(
        `Left ${displayName} at the Nursery.`,
        resolveJosa(`${displayName}을(를) 키우미집에 맡겼습니다.`),
        `${displayName}を育て屋に預けました。`,
      ),
    };
  },

  withdraw(registry: Phaser.Data.DataManager, parentIndex: number): { ok: boolean; message: string } {
    const state = readState(registry);
    const parent = state.parents.splice(parentIndex, 1)[0];
    if (!parent) {
      return {
        ok: false,
        message: t(
          'There is no Pokémon in that slot.',
          '맡겨진 포켓몬이 없습니다.',
          '預けられているポケモンがいません。',
        ),
      };
    }
    const inParty = PartySystem.add(registry, parent.mon);
    state.eggProgress = 0;
    writeState(registry, state);
    const displayName = localizedMonName(parent.mon);
    return {
      ok: true,
      message: t(
        `Took ${displayName} back to your ${inParty ? 'party' : 'PC Box'}.`,
        resolveJosa(`${displayName}을(를) ${inParty ? '동료로' : '보관함으로'} 데려왔습니다.`),
        `${displayName}を${inParty ? '手持ち' : 'ボックス'}に引き取りました。`,
      ),
    };
  },

  claimEgg(registry: Phaser.Data.DataManager): { ok: boolean; message: string } {
    const state = readState(registry);
    if (!state.eggReady) {
      return {
        ok: false,
        message: t(
          'No Egg has been found yet.',
          '아직 발견된 알이 없습니다.',
          'まだタマゴは見つかっていません。',
        ),
      };
    }
    if (isLegendaryEntry(state.eggReady.child)) {
      delete state.eggReady;
      state.eggProgress = 0;
      writeState(registry, state);
      return {
        ok: false,
        message: t(
          'Legendary Pokémon cannot hatch from Eggs.',
          '전설의 포켓몬은 알로 부화할 수 없습니다.',
          '伝説のポケモンはタマゴから孵化できません。',
        ),
      };
    }
    if (state.carriedEgg) {
      return {
        ok: false,
        message: t(
          'You are already incubating an Egg.',
          '이미 부화 중인 알을 가지고 있습니다.',
          'すでに孵化中のタマゴを持っています。',
        ),
      };
    }
    if (!PartySystem.hasOpenSlot(registry)) {
      return {
        ok: false,
        message: t(
          'Your party is full (6). Deposit one Pokémon in the PC first.',
          '동료가 6마리라 알을 받을 수 없습니다. PC에 한 마리를 맡겨 빈자리를 만들어 주세요.',
          '手持ちが6匹のためタマゴを受け取れません。パソコンに1匹預けて空きを作ってください。',
        ),
      };
    }
    state.carriedEgg = state.eggReady;
    delete state.eggReady;
    state.eggProgress = 0;
    writeState(registry, state);
    return {
      ok: true,
      message: t(
        'Received the Pokémon Egg! Walk around to hatch it.',
        '포켓몬의 알을 받았습니다! 걸으면서 알을 부화시켜 보세요.',
        'ポケモンのタマゴを受け取りました！ 歩いて孵化させましょう。',
      ),
    };
  },

  hasStepWork(registry: Phaser.Data.DataManager): boolean {
    const raw = registry.get(STATE_KEY);
    if (!raw) return false;
    if (typeof raw === 'string' && raw === lastStepWorkRaw) return lastStepWorkResult;
    const state = readState(registry);
    let result = false;
    if (state.carriedEgg && !isLegendaryEntry(state.carriedEgg.child)) result = true;
    else if (state.parents.length === 2 && !state.eggReady) {
      const [a, b] = state.parents.map(p => p.mon);
      result = !isLegendaryEntry(a) && !isLegendaryEntry(b);
    }
    const freshRaw = registry.get(STATE_KEY);
    if (typeof freshRaw === 'string') {
      lastStepWorkRaw = freshRaw;
      lastStepWorkResult = result;
    }
    return result;
  },

  advanceSteps(registry: Phaser.Data.DataManager, steps: number): BreedingAdvanceResult {
    const state = readState(registry);
    const amount = Math.max(0, Math.floor(steps));
    const result: BreedingAdvanceResult = { eggBecameReady: false };
    if (!amount) return result;
    state.totalSteps += amount;

    if (state.carriedEgg) {
      if (isLegendaryEntry(state.carriedEgg.child)) {
        delete state.carriedEgg;
        writeState(registry, state);
      } else {
        state.carriedEgg.stepsRemaining = Math.max(0, state.carriedEgg.stepsRemaining - amount);
        if (state.carriedEgg.stepsRemaining === 0) {
          const child = state.carriedEgg.child;
          // Release the Egg's reserved party slot before adding the hatchling.
          // Otherwise PartySystem correctly sees six occupied slots and sends the
          // newborn to the PC instead of replacing the Egg in-place.
          delete state.carriedEgg;
          writeState(registry, state);
          if (!isLegendaryEntry(child)) {
            const inParty = PartySystem.add(registry, child);
            DexTracker.markCaught(registry, child.spriteKey);
            result.hatched = { child, destination: inParty ? 'party' : 'box' };
          }
        }
      }
    }

    if (state.parents.length === 2 && !state.eggReady) {
      const [a, b] = state.parents.map(p => p.mon);
      const match = this.compatibility(a, b);
      if (match.compatible && !isLegendaryEntry(a) && !isLegendaryEntry(b)) {
        state.eggProgress += amount;
        if (state.eggProgress >= match.requiredSteps) {
          const nextEgg = makeEgg(registry, a, b);
          state.eggProgress = 0;
          if (nextEgg && !isLegendaryEntry(nextEgg.child)) {
            state.eggReady = nextEgg;
            result.eggBecameReady = true;
          }
        }
      }
    }

    writeState(registry, state);
    return result;
  },
};
