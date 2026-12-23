import type { Move, Pokemon } from './Pokemon';

export type HisuiMoveStyle = 'normal' | 'agile' | 'strong';

export interface CombatantGaugeState {
  activeStyle: HisuiMoveStyle;
  /** Carry-over speed modifier from previous Strong/Agile action (1 = neutral). */
  recoverySpeedMult: number;
  /** Species dex/custom key for Research Task recording when available. */
  speciesId?: string | number;
  /** Partner Bond level (0..100) earned via real-time overworld interaction & battles. */
  partnerBond?: number;
  /** Ensures Partner Bond miracle endure triggers at most once per battle. */
  bondEndureUsed?: boolean;
}

const gaugeMap = new WeakMap<Pokemon, CombatantGaugeState>();

export function hisuiGaugeStateFor(mon: Pokemon): CombatantGaugeState {
  let st = gaugeMap.get(mon);
  if (!st) {
    st = { activeStyle: 'normal', recoverySpeedMult: 1 };
    gaugeMap.set(mon, st);
  }
  return st;
}

export function tagBattleSpecies(mon: Pokemon | undefined, idOrKey: string | number | undefined): void {
  if (!mon || idOrKey === undefined || idOrKey === '') return;
  hisuiGaugeStateFor(mon).speciesId = idOrKey;
}

export function setBattlePartnerBond(mon: Pokemon | undefined, bond: number): void {
  if (!mon) return;
  hisuiGaugeStateFor(mon).partnerBond = Math.max(0, Math.min(100, Math.round(bond)));
}

export function getBattlePartnerBond(mon: Pokemon | undefined): number {
  if (!mon) return 0;
  return hisuiGaugeStateFor(mon).partnerBond ?? 0;
}

export function tryConsumeBondEndure(mon: Pokemon): boolean {
  const st = hisuiGaugeStateFor(mon);
  const bond = st.partnerBond ?? 0;
  if (bond < 75 || st.bondEndureUsed || mon.hp <= 1) return false;
  const chance = bond >= 95 ? 0.22 : 0.14;
  if (Math.random() < chance) {
    st.bondEndureUsed = true;
    return true;
  }
  return false;
}

export function getActiveMoveStyle(mon: Pokemon): HisuiMoveStyle {
  return hisuiGaugeStateFor(mon).activeStyle;
}

export function setActiveMoveStyle(mon: Pokemon, style: HisuiMoveStyle): void {
  hisuiGaugeStateFor(mon).activeStyle = style;
}

export function canMasterStyle(mon: Pokemon, move: Move): boolean {
  if (move.data.name.toLowerCase() === 'struggle') return false;
  return mon.level >= 5 && move.pp >= 2;
}

export function styleModifiers(style: HisuiMoveStyle): {
  powerMult: number;
  accuracyMult: number;
  critBonus: number;
  effectChanceBonus: number;
  speedMult: number;
  nextRecoveryMult: number;
  extraPp: number;
} {
  if (style === 'agile') {
    return {
      powerMult: 0.78,
      accuracyMult: 1.05,
      critBonus: 0,
      effectChanceBonus: 0,
      speedMult: 1.68,
      nextRecoveryMult: 1.24,
      extraPp: 1,
    };
  }
  if (style === 'strong') {
    return {
      powerMult: 1.28,
      accuracyMult: 1.20,
      critBonus: 0.125,
      effectChanceBonus: 22,
      speedMult: 0.84,
      nextRecoveryMult: 0.72,
      extraPp: 1,
    };
  }
  return {
    powerMult: 1,
    accuracyMult: 1,
    critBonus: 0,
    effectChanceBonus: 0,
    speedMult: 1,
    nextRecoveryMult: 1,
    extraPp: 0,
  };
}
