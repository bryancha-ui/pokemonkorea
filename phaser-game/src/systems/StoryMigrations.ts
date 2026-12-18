import Phaser from 'phaser';
import { customForm } from '../data/CustomBattle';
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
        registry.set(key, JSON.stringify(values.filter(v => v !== retiredKey)));
      }
    } catch { /* leave malformed legacy data to the normal save recovery path */ }
  }

  if (registry.get('phase2Legendary') === retiredKey) {
    registry.remove('phase2Legendary');
    changed = true;
  }
  return changed;
}
