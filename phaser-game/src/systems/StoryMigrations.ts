import Phaser from 'phaser';
import { customForm } from '../data/CustomBattle';
import { DexTracker } from './DexTracker';
import { baseStatsFromData, PartyEntry, PartySystem, recomputeMaxHp } from './PartySystem';

/**
 * Sanitize legacy saves created before the retired crater-lake side-quest was
 * removed: convert any saved legacy species entry to Noeryong while preserving
 * level, EXP and HP ratio, and purge its retired key from Pokédex arrays.
 */
export function purgeLegacyRemovedSpecies(registry: Phaser.Data.DataManager): boolean {
  const retiredKey = ['cheon', 'jisin'].join('');
  let changed = false;

  const fallback = customForm('noeryong');
  const convert = (entry: PartyEntry): PartyEntry => {
    if (entry.spriteKey !== retiredKey || !fallback) return entry;
    changed = true;
    const hpRatio = entry.maxHp > 0 ? entry.hp / entry.maxHp : 1;
    const converted: PartyEntry = {
      ...entry,
      name: fallback.data.name,
      nameKo: '뇌룡',
      type1: fallback.data.type1,
      type2: fallback.data.type2,
      spriteKey: 'noeryong',
      spriteUrl: fallback.data.spriteUrl,
      moves: fallback.moves.map(move => move.name),
      battleMoves: undefined,
      movePP: undefined,
      ability: fallback.data.ability,
      baseStats: baseStatsFromData(fallback.data),
      gender: 'genderless',
      caughtAt: 'Onseong Ancient Altar',
    };
    converted.maxHp = recomputeMaxHp(converted);
    converted.hp = entry.hp <= 0 ? 0 : Math.max(1, Math.round(converted.maxHp * hpRatio));
    return converted;
  };

  const party = PartySystem.get(registry);
  if (party.some(e => e?.spriteKey === retiredKey)) {
    PartySystem.set(registry, party.map(convert));
  }
  const box = PartySystem.getBox(registry);
  if (box.some(e => e?.spriteKey === retiredKey)) {
    PartySystem.setBox(registry, box.map(convert));
  }

  for (const key of ['dexCaught', 'dexSeen']) {
    try {
      const raw = (registry.get(key) as string | undefined) ?? '[]';
      const values = JSON.parse(raw) as string[];
      if (values.includes(retiredKey)) {
        changed = true;
        const kept = values.filter(v => v !== retiredKey);
        // The entry became Noeryong, so its Pokédex record moves there too.
        if (!kept.includes('noeryong')) kept.push('noeryong');
        registry.set(key, JSON.stringify(kept));
      }
    } catch { /* leave malformed legacy data to the normal save recovery path */ }
  }

  if (registry.get('phase2Legendary') === retiredKey) {
    registry.remove('phase2Legendary');
    changed = true;
  }
  changed = recordOwnedNoeryong(registry) || changed;
  changed = recoverMissingNabihalmang(registry) || changed;
  return changed;
}

/** Saves converted by an earlier version own Noeryong but lost its Pokédex record. */
function recordOwnedNoeryong(registry: Phaser.Data.DataManager): boolean {
  const owned = [...PartySystem.get(registry), ...PartySystem.getBox(registry)]
    .some(entry => entry?.spriteKey === 'noeryong');
  if (!owned || DexTracker.isCaught(registry, 'noeryong')) return false;
  DexTracker.markCaught(registry, 'noeryong');
  return true;
}

/**
 * Recover 나비할망 (nabihalmang) if a save records that the player already
 * caught or completed her Chapter 9 encounter, but she is missing from both
 * the active party and PC box (e.g. wiped by the old Forest Elder replay bug).
 */
export function recoverMissingNabihalmang(registry: Phaser.Data.DataManager): boolean {
  let dexCaught = false;
  try {
    const raw = (registry.get('dexCaught') as string | undefined) ?? '[]';
    const values = JSON.parse(raw) as unknown;
    dexCaught = Array.isArray(values) && values.includes('nabihalmang');
  } catch { /* ignore malformed dex data */ }

  const obtained = dexCaught
    || !!registry.get('nabiCaughtBeat')
    || registry.get('phase1Legendary') === 'nabihalmang';
  if (!obtained) return false;

  const isNabi = (entry: PartyEntry | null | undefined) =>
    entry?.spriteKey === 'nabihalmang' || entry?.spriteKey === 'nabicocoon';
  const inParty = PartySystem.get(registry).some(isNabi);
  const inBox = PartySystem.getBox(registry).some(isNabi);
  if (inParty || inBox) return false;

  const cf = customForm('nabihalmang');
  const entry: PartyEntry = {
    name: cf?.data.name ?? 'Nabihalmang',
    nameKo: '나비할망',
    level: 55,
    hp: 1,
    maxHp: 1,
    type1: cf?.data.type1 ?? 'steel',
    type2: cf?.data.type2 ?? 'fairy',
    spriteKey: 'nabihalmang',
    spriteUrl: cf?.data.spriteUrl ?? 'assets/dex/nabihalmang.png',
    isCustom: true,
    moves: (cf?.moves ?? []).map(m => m.name).slice(0, 4),
    ability: cf?.data.ability ?? 'Shed Skin',
    caughtAt: 'Jeju Volcanic Vent',
    baseStats: cf
      ? baseStatsFromData(cf.data)
      : { hp: 106, atk: 106, def: 106, spAtk: 110, spDef: 106, spd: 100 },
    gender: 'female',
    exp: 0,
  };
  entry.maxHp = recomputeMaxHp(entry);
  entry.hp = entry.maxHp;
  PartySystem.add(registry, entry);

  if (!dexCaught) {
    try {
      const raw = (registry.get('dexCaught') as string | undefined) ?? '[]';
      const values = JSON.parse(raw) as string[];
      if (Array.isArray(values) && !values.includes('nabihalmang')) {
        values.push('nabihalmang');
        registry.set('dexCaught', JSON.stringify(values));
      }
    } catch { /* ignore malformed dex data */ }
  }
  return true;
}
