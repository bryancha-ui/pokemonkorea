import type Phaser from 'phaser';
import { dexEntry, dexKeyFor, POKEDEX } from '../data/Pokedex';
import { DexTracker } from './DexTracker';
import { Inventory, formatMoney } from './Items';
import { t, pokeName } from './i18n';
import { mobileSafeInsets } from './TouchControls';
import { sfxConfirm, sfxItemGet } from './UiSfx';

function fontScaleForScene(scene: Phaser.Scene): number {
  const w = scene?.scale?.width ?? 960;
  return w <= 720 ? 0.92 : w >= 1200 ? 1.08 : 1.0;
}

const RESEARCH_KEY = 'hisuiResearchV1';
const MATERIALS_KEY = 'hisuiMaterialsV1';
const SURVEY_RANK_KEY = 'hisuiSurveyRankAwardedV1';

export interface SpeciesResearchCounts {
  caught: number;
  backOrStealth: number;
  defeated: number;
  agileUsed: number;
  strongUsed: number;
  evolvedOrAlpha: number;
}

export type ResearchTaskId = keyof SpeciesResearchCounts;

export interface ResearchTaskRow {
  id: ResearchTaskId;
  label: string;
  doublePoints: boolean;
  count: number;
  tiers: readonly number[];
  completedTiers: number;
}

export interface SpeciesResearchSummary {
  dexKey: string;
  counts: SpeciesResearchCounts;
  level: number;
  complete: boolean;
  points: number;
  rows: ResearchTaskRow[];
}

export type HisuiMaterialKey =
  | 'apricorn'
  | 'tumblestone'
  | 'medicinal_leek'
  | 'iron_chunk'
  | 'smoke_herb'
  | 'smoke_bomb';

export interface HisuiMaterialDef {
  key: HisuiMaterialKey;
  icon: string;
  en: string;
  ko: string;
  ja: string;
  color: number;
}

export const HISUI_MATERIALS: readonly HisuiMaterialDef[] = [
  { key: 'apricorn',       icon: '🌰', en: 'Apricorn',       ko: '규토리',   ja: 'ぼんぐり',     color: 0xd96b2b },
  { key: 'tumblestone',    icon: '🔶', en: 'Tumblestone',    ko: '옥돌',     ja: '玉石',         color: 0xe68a2e },
  { key: 'medicinal_leek', icon: '🌿', en: 'Medicinal Leek', ko: '약초',     ja: '薬草',         color: 0x5ab868 },
  { key: 'iron_chunk',     icon: '⚙️', en: 'Iron Chunk',     ko: '철조각',   ja: '鉄のかけら',   color: 0x93a3b8 },
  { key: 'smoke_herb',     icon: '🍃', en: 'Caster Fern',    ko: '연막초',   ja: '煙草',         color: 0x72b095 },
  { key: 'smoke_bomb',     icon: '💨', en: 'Smoke Bomb',     ko: '연막탄',   ja: '煙幕弾',       color: 0xa799d6 },
] as const;

export interface HisuiCraftRecipe {
  id: string;
  icon: string;
  en: string;
  ko: string;
  ja: string;
  descEn: string;
  descKo: string;
  descJa: string;
  ingredients: Partial<Record<HisuiMaterialKey, number>>;
  outputItemKey?: string;
  outputMaterialKey?: HisuiMaterialKey;
  outputQty: number;
  minRank: number;
}

export const HISUI_RECIPES: readonly HisuiCraftRecipe[] = [
  {
    id: 'craft_pokeball',
    icon: '🔴',
    en: 'Onnuri Handcrafted Ball',
    ko: '온누리 수제 몬스터볼',
    ja: 'オンヌリ手作りボール',
    descEn: 'Handcrafted Apricorn & Jade-stone ball for field & battle catching.',
    descKo: '규토리와 옥돌을 깎아 만든 온누리 전통 수제 몬스터볼. 필드 직접 포획 가능.',
    descJa: 'ぼんぐりと玉石で作る伝統の手作りボール。フィールド捕獲に対応。',
    ingredients: { apricorn: 1, tumblestone: 1 },
    outputItemKey: 'pokeball',
    outputQty: 1,
    minRank: 0,
  },
  {
    id: 'craft_smokebomb',
    icon: '💨',
    en: 'Smoke Bomb ×2',
    ko: '연막탄 ×2',
    ja: '煙幕弾 ×2',
    descEn: 'Shrouds you in stealth smoke anywhere on the field to sneak up on Alphas.',
    descKo: '필드 어디서나 은신 연막을 펼쳐 야생·우두머리 포켓몬의 시야를 차단.',
    descJa: '周囲に煙幕を張り、野生やオヤブンの視界を遮って隠密行動できる。',
    ingredients: { smoke_herb: 1, tumblestone: 1 },
    outputMaterialKey: 'smoke_bomb',
    outputQty: 2,
    minRank: 0,
  },
  {
    id: 'craft_potion',
    icon: '🧪',
    en: 'Field Potion',
    ko: '수제 상처약',
    ja: '手作りキズぐすり',
    descEn: 'Restores 20 HP to a party Pokémon.',
    descKo: '야생 약초를 달여 포켓몬의 HP를 20 회복한다.',
    descJa: '薬草を煎じてポケモンのHPを20回復する。',
    ingredients: { medicinal_leek: 1, apricorn: 1 },
    outputItemKey: 'potion',
    outputQty: 1,
    minRank: 0,
  },
  {
    id: 'craft_greatball',
    icon: '🔵',
    en: 'Heavy / Great Ball',
    ko: '헤비·슈퍼볼',
    ja: 'ヘビー・スーパーボール',
    descEn: 'Iron-reinforced ball with 1.5× catch rate (+bonus on unaware targets).',
    descKo: '철조각으로 보강한 고성능 볼. 포획률 1.5배 및 은신 보너스 상승.',
    descJa: '鉄のかけらで補強した高性能ボール。捕獲率1.5倍。',
    ingredients: { apricorn: 2, tumblestone: 2, iron_chunk: 1 },
    outputItemKey: 'greatball',
    outputQty: 1,
    minRank: 1,
  },
  {
    id: 'craft_superpotion',
    icon: '🧴',
    en: 'Super Potion',
    ko: '좋은상처약',
    ja: 'いいキズぐすり',
    descEn: 'Concentrated herbal draught restoring 60 HP.',
    descKo: '고농축 약초 달임약. 포켓몬의 HP를 60 회복한다.',
    descJa: '濃縮された薬草エキス。ポケモンのHPを60回復する。',
    ingredients: { medicinal_leek: 2, apricorn: 1, iron_chunk: 1 },
    outputItemKey: 'superpotion',
    outputQty: 1,
    minRank: 1,
  },
  {
    id: 'craft_ultraball',
    icon: '🟡',
    en: 'Feather / Ultra Ball',
    ko: '페더·하이퍼볼',
    ja: 'フェザー・ハイパーボール',
    descEn: 'Long-range high-velocity ball with 2× catch rate.',
    descKo: '멀리 빠르게 날아가는 최상급 수제 볼. 포획률 2배.',
    descJa: '遠くまで素早く飛ぶ最上級ボール。捕獲率2倍。',
    ingredients: { apricorn: 2, tumblestone: 3, iron_chunk: 1 },
    outputItemKey: 'ultraball',
    outputQty: 1,
    minRank: 2,
  },
  {
    id: 'craft_revive',
    icon: '💎',
    en: 'Herbal Revive',
    ko: '기력의조각',
    ja: 'げんきのかけら',
    descEn: 'Revives a fainted Pokémon to half max HP.',
    descKo: '기절한 포켓몬의 기력을 되살려 HP를 절반 회복한다.',
    descJa: 'ひんしのポケモンを元気にしてHPを半分回復する。',
    ingredients: { medicinal_leek: 2, tumblestone: 2, smoke_herb: 1 },
    outputItemKey: 'revive',
    outputQty: 1,
    minRank: 2,
  },
] as const;

const TASK_DEFS: ReadonlyArray<{
  id: ResearchTaskId;
  doublePoints: boolean;
  tiers: readonly number[];
  en: string;
  ko: string;
  ja: string;
}> = [
  { id: 'caught',         doublePoints: true,  tiers: [1, 2, 4, 8, 15], en: 'Number caught',               ko: '포획한 횟수',            ja: '捕まえた数' },
  { id: 'backOrStealth',  doublePoints: true,  tiers: [1, 2, 4, 8],     en: 'Caught unaware / Back Strike', ko: '배후·은신 포획 횟수',     ja: '背面・隠密で捕まえた数' },
  { id: 'defeated',       doublePoints: false, tiers: [1, 3, 6, 12],    en: 'Number defeated',             ko: '쓰러뜨린 횟수',          ja: '倒した数' },
  { id: 'agileUsed',      doublePoints: false, tiers: [1, 3, 7, 15],    en: 'Physical moves witnessed',    ko: '물리 기술을 본 횟수',        ja: '物理技を見た数' },
  { id: 'strongUsed',     doublePoints: false, tiers: [1, 3, 7, 15],    en: 'Special / Status moves seen', ko: '특수·변화 기술을 본 횟수',   ja: '特殊・変化技を見た数' },
  { id: 'evolvedOrAlpha', doublePoints: true,  tiers: [1, 2, 4],        en: 'Evolved / Alpha investigated', ko: '진화·우두머리 조사 횟수', ja: '進化・オヤブン調査数' },
];

const RANK_THRESHOLDS = [0, 30, 90, 180, 320, 520, 780, 1100, 1500, 2000, 2600] as const;

const RANK_TITLES: ReadonlyArray<{ en: string; ko: string; ja: string }> = [
  { en: 'Novice Trainer',    ko: '초심 연구가', ja: '新米研究家' },
  { en: '1-Star Researcher', ko: '일성 연구가', ja: '一ツ星研究家' },
  { en: '2-Star Researcher', ko: '이성 연구가', ja: '二ツ星研究家' },
  { en: '3-Star Researcher', ko: '삼성 연구가', ja: '三ツ星研究家' },
  { en: '4-Star Researcher', ko: '사성 연구가', ja: '四ツ星研究家' },
  { en: '5-Star Scholar',    ko: '오성 박물학자', ja: '五ツ星博物学者' },
  { en: '6-Star Scholar',    ko: '육성 박물학자', ja: '六ツ星博物学者' },
  { en: '7-Star Sage',       ko: '칠성 어사 학자', ja: '七ツ星御史学者' },
  { en: '8-Star Sage',       ko: '팔성 어사 학자', ja: '八ツ星御史学者' },
  { en: '9-Star Grand Sage', ko: '구성 대학자', ja: '九ツ星大学者' },
  { en: 'Onnuri Dex Master', ko: '만성 도감 명인', ja: '十ツ星図鑑名人' },
];

type ResearchStore = Record<string, Partial<SpeciesResearchCounts>>;
type MaterialStore = Record<HisuiMaterialKey, number>;

const DEFAULT_MATERIALS: MaterialStore = {
  apricorn: 6,
  tumblestone: 6,
  medicinal_leek: 4,
  iron_chunk: 2,
  smoke_herb: 4,
  smoke_bomb: 3,
};

function readResearchStore(registry: Phaser.Data.DataManager): ResearchStore {
  const raw = registry.get(RESEARCH_KEY);
  if (!raw) return {};
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === 'object' ? (parsed as ResearchStore) : {};
  } catch {
    return {};
  }
}

function writeResearchStore(registry: Phaser.Data.DataManager, store: ResearchStore): void {
  registry.set(RESEARCH_KEY, JSON.stringify(store));
}

function readMaterials(registry: Phaser.Data.DataManager): MaterialStore {
  const raw = registry.get(MATERIALS_KEY);
  if (!raw) {
    const seeded = { ...DEFAULT_MATERIALS };
    registry.set(MATERIALS_KEY, JSON.stringify(seeded));
    return seeded;
  }
  try {
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<MaterialStore>;
    const out: MaterialStore = { ...DEFAULT_MATERIALS };
    for (const def of HISUI_MATERIALS) {
      const v = Number(parsed?.[def.key]);
      out[def.key] = Number.isFinite(v) && v >= 0 ? Math.floor(v) : DEFAULT_MATERIALS[def.key];
    }
    return out;
  } catch {
    return { ...DEFAULT_MATERIALS };
  }
}

function writeMaterials(registry: Phaser.Data.DataManager, store: MaterialStore): void {
  registry.set(MATERIALS_KEY, JSON.stringify(store));
}

export function materialLabel(def: HisuiMaterialDef): string {
  return t(def.en, def.ko, def.ja);
}

export function recipeLabel(recipe: HisuiCraftRecipe): string {
  return t(recipe.en, recipe.ko, recipe.ja);
}

export function recipeDesc(recipe: HisuiCraftRecipe): string {
  return t(recipe.descEn, recipe.descKo, recipe.descJa);
}

export interface SurveyRankInfo {
  rank: number;
  starsText: string;
  title: string;
  totalPoints: number;
  nextThreshold: number | null;
  completedSpecies: number;
}

export const HisuiSurveySystem = {
  /** Read current crafting materials & smoke bomb counts. */
  materials(registry: Phaser.Data.DataManager): MaterialStore {
    return readMaterials(registry);
  },

  materialCount(registry: Phaser.Data.DataManager, key: HisuiMaterialKey): number {
    return readMaterials(registry)[key] ?? 0;
  },

  addMaterial(registry: Phaser.Data.DataManager, key: HisuiMaterialKey, qty = 1): number {
    const store = readMaterials(registry);
    store[key] = Math.max(0, (store[key] ?? 0) + Math.floor(qty));
    writeMaterials(registry, store);
    return store[key];
  },

  consumeMaterial(registry: Phaser.Data.DataManager, key: HisuiMaterialKey, qty = 1): boolean {
    const store = readMaterials(registry);
    if ((store[key] ?? 0) < qty) return false;
    store[key] -= qty;
    writeMaterials(registry, store);
    return true;
  },

  canCraft(registry: Phaser.Data.DataManager, recipe: HisuiCraftRecipe): boolean {
    const rank = this.surveyRank(registry).rank;
    if (rank < recipe.minRank) return false;
    const mats = readMaterials(registry);
    for (const [k, need] of Object.entries(recipe.ingredients) as [HisuiMaterialKey, number][]) {
      if ((mats[k] ?? 0) < (need ?? 0)) return false;
    }
    return true;
  },

  craft(registry: Phaser.Data.DataManager, recipe: HisuiCraftRecipe): { ok: boolean; message: string } {
    const rank = this.surveyRank(registry).rank;
    if (rank < recipe.minRank) {
      return {
        ok: false,
        message: t(
          `Requires Dex Rank ${recipe.minRank}★!`,
          `도감 연구 등급 ${recipe.minRank}★ 이상이 필요합니다!`,
          `図鑑研究ランク ${recipe.minRank}★ 以上が必要です！`,
        ),
      };
    }
    const mats = readMaterials(registry);
    for (const [k, need] of Object.entries(recipe.ingredients) as [HisuiMaterialKey, number][]) {
      if ((mats[k] ?? 0) < (need ?? 0)) {
        const def = HISUI_MATERIALS.find(m => m.key === k);
        return {
          ok: false,
          message: t(
            `Not enough ${def?.en ?? k}!`,
            `${def ? def.ko : k} 재료가 부족합니다!`,
            `${def ? def.ja : k} が足りません！`,
          ),
        };
      }
    }
    for (const [k, need] of Object.entries(recipe.ingredients) as [HisuiMaterialKey, number][]) {
      mats[k] -= need ?? 0;
    }
    if (recipe.outputMaterialKey) {
      mats[recipe.outputMaterialKey] = (mats[recipe.outputMaterialKey] ?? 0) + recipe.outputQty;
    }
    writeMaterials(registry, mats);
    if (recipe.outputItemKey) {
      Inventory.ensureInit(registry);
      Inventory.add(registry, recipe.outputItemKey, recipe.outputQty);
    }
    return {
      ok: true,
      message: t(
        `Crafted ${recipe.en}!`,
        `${recipe.ko} 공작 완료!`,
        `${recipe.ja} をクラフトした！`,
      ),
    };
  },

  /** Get full Research Tasks summary & Research Level (0–10) for any species. */
  speciesSummary(registry: Phaser.Data.DataManager, idOrKey: string | number): SpeciesResearchSummary {
    const key = dexKeyFor(idOrKey);
    const store = readResearchStore(registry);
    const raw = store[key] ?? {};
    const alreadyCaught = DexTracker.isCaught(registry, key);
    const alreadySeen = DexTracker.isSeen(registry, key);
    const counts: SpeciesResearchCounts = {
      caught: Math.max(alreadyCaught ? 1 : 0, Math.floor(raw.caught ?? 0)),
      backOrStealth: Math.max(0, Math.floor(raw.backOrStealth ?? 0)),
      defeated: Math.max(0, Math.floor(raw.defeated ?? 0)),
      agileUsed: Math.max(0, Math.floor(raw.agileUsed ?? 0)),
      strongUsed: Math.max(0, Math.floor(raw.strongUsed ?? 0)),
      evolvedOrAlpha: Math.max(0, Math.floor(raw.evolvedOrAlpha ?? 0)),
    };

    let rawLevelPts = alreadySeen && !alreadyCaught && counts.defeated === 0 ? 1 : 0;
    const rows: ResearchTaskRow[] = TASK_DEFS.map(def => {
      const c = counts[def.id];
      let completedTiers = 0;
      for (const tier of def.tiers) {
        if (c >= tier) completedTiers++;
      }
      rawLevelPts += completedTiers * (def.doublePoints ? 2 : 1);
      return {
        id: def.id,
        label: t(def.en, def.ko, def.ja),
        doublePoints: def.doublePoints,
        count: c,
        tiers: def.tiers,
        completedTiers,
      };
    });

    const level = Math.min(10, rawLevelPts);
    const complete = level >= 10;
    const points = level * 10 + (complete ? 100 : 0);
    return { dexKey: key, counts, level, complete, points, rows };
  },

  /** Catch-rate multiplier from Research Level (Lv.10 gives +22% catch ease). */
  researchCatchBonus(registry: Phaser.Data.DataManager, idOrKey: string | number): number {
    const lv = this.speciesSummary(registry, idOrKey).level;
    return lv >= 10 ? 1.22 : 1 + lv * 0.015;
  },

  /** Compute overall Onnuri Pokédex Research Rank (0★..10★) across the regional Pokédex. */
  surveyRank(registry: Phaser.Data.DataManager): SurveyRankInfo {
    let totalPoints = 0;
    let completedSpecies = 0;
    for (const entry of POKEDEX) {
      const seen = DexTracker.isSeen(registry, entry.key);
      if (!seen) continue;
      const sum = this.speciesSummary(registry, entry.key);
      totalPoints += sum.points;
      if (sum.complete) completedSpecies++;
    }
    let rank = 0;
    for (let r = RANK_THRESHOLDS.length - 1; r >= 0; r--) {
      if (totalPoints >= RANK_THRESHOLDS[r]) {
        rank = r;
        break;
      }
    }
    const titleObj = RANK_TITLES[rank] ?? RANK_TITLES[0];
    const nextThreshold = rank + 1 < RANK_THRESHOLDS.length ? RANK_THRESHOLDS[rank + 1] : null;
    return {
      rank,
      starsText: `${rank}★`,
      title: t(titleObj.en, titleObj.ko, titleObj.ja),
      totalPoints,
      nextThreshold,
      completedSpecies,
    };
  },

  /** Record progress on an Onnuri Pokédex Research Task and surface a notification toast. */
  recordTask(
    registry: Phaser.Data.DataManager,
    idOrKey: string | number,
    task: ResearchTaskId,
    delta = 1,
    scene?: Phaser.Scene,
  ): void {
    if (registry.get('previewTour') || registry.get('sceneFlowTest') || registry.get('ryeoBattleTest')) return;
    const key = dexKeyFor(idOrKey);
    if (!dexEntry(key)) return;
    DexTracker.markSeen(registry, key);
    const before = this.speciesSummary(registry, key);
    const beforeRank = this.surveyRank(registry).rank;

    const store = readResearchStore(registry);
    const cur = store[key] ?? {};
    const baseVal = task === 'caught' ? Math.max(before.counts.caught, cur.caught ?? 0) : (cur[task] ?? 0);
    store[key] = { ...cur, [task]: baseVal + Math.max(1, Math.floor(delta)) };
    writeResearchStore(registry, store);

    const after = this.speciesSummary(registry, key);
    const afterRankInfo = this.surveyRank(registry);

    // Grant automatic Onnuri Dex Research Rank-Up supply rewards!
    const awardedRank = Math.max(0, Number(registry.get(SURVEY_RANK_KEY)) || 0);
    if (afterRankInfo.rank > Math.max(beforeRank, awardedRank)) {
      registry.set(SURVEY_RANK_KEY, afterRankInfo.rank);
      const rewardMoney = afterRankInfo.rank * 1200;
      Inventory.ensureInit(registry);
      Inventory.addMoney(registry, rewardMoney);
      Inventory.add(registry, afterRankInfo.rank >= 3 ? 'ultraball' : 'greatball', 3);
      this.addMaterial(registry, 'apricorn', 4);
      this.addMaterial(registry, 'tumblestone', 4);
      if (scene) {
        showHisuiToast(scene, {
          badge: `★ ${afterRankInfo.rank}★`,
          title: t(
            `Dex Rank Up: ${afterRankInfo.title}!`,
            `온누리 도감 등급 승급: ${afterRankInfo.title}!`,
            `図鑑ランク昇格：${afterRankInfo.title}！`,
          ),
          subtitle: t(
            `Reward: ${formatMoney(rewardMoney)} + Poké Balls & Crafting Materials`,
            `보상: ${formatMoney(rewardMoney)} + 연구 지원 볼·공작 재료 지급`,
            `報酬：${formatMoney(rewardMoney)} + ボール・クラフト素材支給`,
          ),
          accent: 0xe8bd52,
        });
      }
      return;
    }

    if (scene && after.level > before.level) {
      const entry = dexEntry(key);
      const pName = pokeName(key, entry?.name ?? key);
      showHisuiToast(scene, {
        badge: after.complete ? t('COMPLETE', '연구완료', '研究完了') : `Lv.${after.level}`,
        title: after.complete
          ? t(`${pName} — Research Lv.10 Complete!`, `${pName} — 도감 연구 레벨 10 달성!`, `${pName} ―― 図鑑研究レベル10達成！`)
          : t(`${pName} Research Lv.${after.level}`, `${pName} 도감 연구 Lv.${after.level} 달성`, `${pName} 図鑑研究 Lv.${after.level}`),
        subtitle: t(
          `Research Pts: ${afterRankInfo.totalPoints}${afterRankInfo.nextThreshold ? ` / ${afterRankInfo.nextThreshold}` : ''}`,
          `연구 포인트: ${afterRankInfo.totalPoints}${afterRankInfo.nextThreshold ? ` / ${afterRankInfo.nextThreshold}` : ''} (${afterRankInfo.title})`,
          `研究ポイント：${afterRankInfo.totalPoints}${afterRankInfo.nextThreshold ? ` / ${afterRankInfo.nextThreshold}` : ''}`,
        ),
        accent: after.complete ? 0xc83e2e : 0x62c2b2,
      });
    }
  },
};

export interface HisuiToastOptions {
  badge: string;
  title: string;
  subtitle?: string;
  accent?: number;
  holdMs?: number;
}

/**
 * Non-intrusive Onnuri ink-and-hanji scroll toast notification that safely cancels
 * camera zoom and marks children `no3d` so OverworldMirror never kidnaps UI banners.
 */
export function showHisuiToast(scene: Phaser.Scene, opts: HisuiToastOptions): void {
  if (!scene || !scene.sys || !scene.scene.isActive()) return;
  const prev = (scene as unknown as { __hisuiToast?: Phaser.GameObjects.Container }).__hisuiToast;
  if (prev && prev.active) prev.destroy(true);

  const designW = scene.scale.width;
  const designH = scene.scale.height;
  const safe = mobileSafeInsets(designW, designH);
  const uiScale = Math.min(1.25, fontScaleForScene(scene));
  const camera = scene.cameras?.main;
  if (!camera) return;
  const zoom = Math.max(0.01, camera.zoom || 1);
  const camCx = camera.x + camera.width / 2;
  const camCy = camera.y + camera.height / 2;
  const toCamX = (x: number) => camCx + (x - camCx) / zoom;
  const toCamY = (y: number) => camCy + (y - camCy) / zoom;

  const width = Math.min(400 * uiScale, Math.max(260, safe.right - safe.left - 32));
  const height = (opts.subtitle ? 58 : 44) * uiScale;
  const screenX = safe.right - width / 2 - 16;
  const screenY = safe.top + height / 2 + 54;
  const accent = opts.accent ?? 0xe6bc56;

  const container = scene.add.container(toCamX(screenX + 24), toCamY(screenY))
    .setScrollFactor(0)
    .setDepth(620)
    .setAlpha(0)
    .setScale(1 / zoom)
    .setData('no3d', true);
  (scene as unknown as { __hisuiToast?: Phaser.GameObjects.Container }).__hisuiToast = container;

  const bg = scene.add.rectangle(0, 0, width, height, 0x101a2d, 0.94)
    .setScrollFactor(0)
    .setStrokeStyle(1.8, accent, 0.95)
    .setData('no3d', true);
  const seal = scene.add.rectangle(-width / 2 + 34 * uiScale, 0, 56 * uiScale, height - 12 * uiScale, accent, 0.22)
    .setScrollFactor(0)
    .setStrokeStyle(1.2, accent, 0.9)
    .setData('no3d', true);
  const badgeTxt = scene.add.text(-width / 2 + 34 * uiScale, 0, opts.badge, {
    fontSize: `${Math.round(11 * uiScale)}px`,
    color: '#fff4cf',
    fontStyle: 'bold',
  }).setOrigin(0.5).setScrollFactor(0).setData('no3d', true);

  const textX = -width / 2 + 70 * uiScale;
  const titleTxt = scene.add.text(textX, opts.subtitle ? -9 * uiScale : 0, opts.title, {
    fontSize: `${Math.round(13 * uiScale)}px`,
    color: '#fbf5e6',
    fontStyle: 'bold',
    fixedWidth: width - 82 * uiScale,
  }).setOrigin(0, 0.5).setScrollFactor(0).setData('no3d', true);

  container.add([bg, seal, badgeTxt, titleTxt]);

  if (opts.subtitle) {
    const subTxt = scene.add.text(textX, 11 * uiScale, opts.subtitle, {
      fontSize: `${Math.round(10.5 * uiScale)}px`,
      color: '#dfd2b5',
      fixedWidth: width - 82 * uiScale,
    }).setOrigin(0, 0.5).setScrollFactor(0).setData('no3d', true);
    container.add(subTxt);
  }

  sfxItemGet(scene);
  scene.tweens.add({
    targets: container,
    alpha: 1,
    x: toCamX(screenX),
    duration: 210,
    ease: 'Cubic.Out',
    onComplete: () => {
      scene.time.delayedCall(opts.holdMs ?? 2300, () => {
        if (!container.active) return;
        scene.tweens.add({
          targets: container,
          alpha: 0,
          y: toCamY(screenY - 12),
          duration: 220,
          onComplete: () => container.destroy(true),
        });
      });
    },
  });
}

/**
 * Interactive Onnuri Field Crafting & Campfire Rest Modal (`온누리 휴대 공작 & 야영 휴식`).
 * Can be opened anywhere on outdoor maps (`G` key / HUD Craft pill) or from MenuScene!
 */
export function openHisuiCraftingModal(
  scene: Phaser.Scene,
  options: { allowCampRest?: boolean; onClose?: () => void } = {},
): Phaser.GameObjects.Container | null {
  const existing = (scene as unknown as { __hisuiCraftModal?: Phaser.GameObjects.Container }).__hisuiCraftModal;
  if (existing && existing.active) {
    existing.destroy(true);
    (scene as unknown as { __hisuiCraftModal?: Phaser.GameObjects.Container }).__hisuiCraftModal = undefined;
    options.onClose?.();
    return null;
  }

  const camera = scene.cameras?.main;
  const zoom = Math.max(0.01, camera?.zoom || 1);
  const designW = scene.scale.width;
  const designH = scene.scale.height;
  const cx = camera ? camera.x + camera.width / 2 : designW / 2;
  const cy = camera ? camera.y + camera.height / 2 : designH / 2;

  const root = scene.add.container(cx, cy)
    .setScrollFactor(0)
    .setDepth(700)
    .setScale(1 / zoom)
    .setData('no3d', true);
  (scene as unknown as { __hisuiCraftModal?: Phaser.GameObjects.Container }).__hisuiCraftModal = root;

  const close = () => {
    if (!root.active) return;
    root.destroy(true);
    (scene as unknown as { __hisuiCraftModal?: Phaser.GameObjects.Container }).__hisuiCraftModal = undefined;
    options.onClose?.();
  };

  const render = (feedback = '') => {
    root.removeAll(true);
    const addUi = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      (obj as unknown as { setScrollFactor?(n: number): void }).setScrollFactor?.(0);
      obj.setData('no3d', true);
      root.add(obj);
      return obj;
    };

    const scrim = addUi(scene.add.rectangle(0, 0, designW, designH, 0x050a14, 0.72).setInteractive());
    scrim.on('pointerdown', close);

    const pw = Math.min(760, designW - 36);
    const ph = Math.min(520, designH - 36);
    const panel = addUi(scene.add.rectangle(0, 0, pw, ph, 0xf4ebd6, 0.99)
      .setStrokeStyle(3, 0x1a2a47)
      .setInteractive());
    panel.on('pointerdown', (_p: unknown, _lx: unknown, _ly: unknown, ev: Phaser.Types.Input.EventData) => ev.stopPropagation());

    addUi(scene.add.rectangle(0, 0, pw - 12, ph - 12, 0x000000, 0).setStrokeStyle(1.4, 0xd4a647, 0.88));
    addUi(scene.add.rectangle(0, -ph / 2 + 28, pw - 16, 44, 0x15243d, 0.98));

    const rankInfo = HisuiSurveySystem.surveyRank(scene.registry);
    addUi(scene.add.text(-pw / 2 + 20, -ph / 2 + 28,
      t('⚒  ONNURI FIELD CRAFTING & CAMP', '⚒  온누리 휴대 공작 키트 · 야영 휴식', '⚒  オンヌリ携帯クラフト・野営'),
      { fontSize: '17px', color: '#ffe89c', fontStyle: 'bold' }).setOrigin(0, 0.5));

    addUi(scene.add.text(pw / 2 - 88, -ph / 2 + 28,
      `${rankInfo.starsText} ${rankInfo.title}`,
      { fontSize: '12px', color: '#8fe3d1', fontStyle: 'bold' }).setOrigin(1, 0.5));

    const closeBtn = addUi(scene.add.text(pw / 2 - 18, -ph / 2 + 28, t('✕ Close', '✕ 닫기', '✕ 閉じる'), {
      fontSize: '12px', color: '#fbf5e6', backgroundColor: '#8c2f25', padding: { x: 8, y: 4 }, fontStyle: 'bold',
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true }));
    closeBtn.on('pointerdown', close);

    // Satchel materials strip
    const mats = HisuiSurveySystem.materials(scene.registry);
    addUi(scene.add.rectangle(0, -ph / 2 + 72, pw - 28, 34, 0xe7dcc2, 1).setStrokeStyle(1, 0xc3b18e));
    const matSummary = HISUI_MATERIALS.map(m => `${m.icon} ${materialLabel(m)} ×${mats[m.key] ?? 0}`).join('   ');
    addUi(scene.add.text(0, -ph / 2 + 72, matSummary, {
      fontSize: '12px', color: '#1d293d', fontStyle: 'bold',
    }).setOrigin(0.5));

    // Recipe cards (2 columns)
    const cols = 2;
    const cardW = (pw - 44) / 2;
    const cardH = 82;
    const startX = -pw / 2 + 18 + cardW / 2;
    const startY = -ph / 2 + 140;

    HISUI_RECIPES.forEach((rec, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (cardW + 8);
      const y = startY + row * (cardH + 8);
      const craftable = HisuiSurveySystem.canCraft(scene.registry, rec);
      const locked = rankInfo.rank < rec.minRank;

      const cardBg = addUi(scene.add.rectangle(x, y, cardW, cardH,
        craftable ? 0xfffaf0 : 0xe5dbc4, 1)
        .setStrokeStyle(craftable ? 1.8 : 1.1, craftable ? 0x233c67 : 0xb3a384));

      const ownedQty = rec.outputItemKey
        ? Inventory.count(scene.registry, rec.outputItemKey)
        : rec.outputMaterialKey ? (mats[rec.outputMaterialKey] ?? 0) : 0;

      addUi(scene.add.text(x - cardW / 2 + 12, y - 24,
        `${rec.icon} ${recipeLabel(rec)}`,
        { fontSize: '14px', color: locked ? '#7c7362' : '#172338', fontStyle: 'bold' }).setOrigin(0, 0.5));

      addUi(scene.add.text(x + cardW / 2 - 12, y - 24,
        locked ? `${rec.minRank}★` : t(`Owned ×${ownedQty}`, `보유 ×${ownedQty}`, `所持 ×${ownedQty}`),
        { fontSize: '11px', color: locked ? '#b03a2e' : '#3a547c', fontStyle: 'bold' }).setOrigin(1, 0.5));

      const ingText = (Object.entries(rec.ingredients) as [HisuiMaterialKey, number][])
        .map(([k, q]) => {
          const d = HISUI_MATERIALS.find(m => m.key === k)!;
          return `${d.icon}${materialLabel(d)} ${mats[k] ?? 0}/${q}`;
        }).join('  ·  ');

      addUi(scene.add.text(x - cardW / 2 + 12, y + 1, ingText, {
        fontSize: '11px', color: craftable ? '#285e46' : '#7b4338', fontStyle: 'bold',
      }).setOrigin(0, 0.5));

      addUi(scene.add.text(x - cardW / 2 + 12, y + 23, recipeDesc(rec), {
        fontSize: '10px', color: '#4d586b', fixedWidth: cardW - 90,
      }).setOrigin(0, 0.5));

      const btn = addUi(scene.add.text(x + cardW / 2 - 10, y + 20,
        locked ? t('Locked', '잠김', '未開放') : t('Craft', '공작', '作成'),
        {
          fontSize: '12px',
          color: craftable ? '#fff8e2' : '#8d8473',
          backgroundColor: craftable ? '#1e3a66' : '#cfc4ac',
          padding: { x: 10, y: 5 },
          fontStyle: 'bold',
        }).setOrigin(1, 0.5));

      if (craftable) {
        cardBg.setInteractive({ useHandCursor: true })
          .on('pointerover', () => cardBg.setFillStyle(0xffffff).setStrokeStyle(2.2, 0xd8a642))
          .on('pointerout', () => cardBg.setFillStyle(0xfffaf0).setStrokeStyle(1.8, 0x233c67))
          .on('pointerdown', () => {
            sfxConfirm(scene);
            const res = HisuiSurveySystem.craft(scene.registry, rec);
            render(res.message);
          });
        btn.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
          sfxConfirm(scene);
          const res = HisuiSurveySystem.craft(scene.registry, rec);
          render(res.message);
        });
      }
    });

    // Bottom Campfire Rest button + Feedback status line
    if (options.allowCampRest) {
      const restBtn = addUi(scene.add.text(-pw / 2 + 20, ph / 2 - 26,
        t('⛺  Rest by Campfire (Heal All Party HP & PP)', '⛺  모닥불 야영 휴식 (파티 전원 HP·PP 회복)', '⛺  野営で休む（全員HP・PP全回復）'),
        {
          fontSize: '12.5px',
          color: '#fff9e6',
          backgroundColor: '#255c49',
          padding: { x: 12, y: 7 },
          fontStyle: 'bold',
        }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true }));
      restBtn.on('pointerdown', async () => {
        const { PartySystem } = await import('./PartySystem');
        PartySystem.healAll(scene.registry);
        sfxItemGet(scene);
        render(t('Your party rested by the campfire and recovered completely!', '모닥불 곁에서 쉬며 파티 전원이 건강을 회복했다!', '焚き火のそばで休み、手持ち全員が元気になった！'));
      });
    }

    addUi(scene.add.text(pw / 2 - 20, ph / 2 - 26,
      feedback || t('Harvest Apricorns & Tumblestones on wild routes! [ESC / G to close]', '야생 도로의 규토리 나무와 옥돌 광맥을 채집해 언제든 공작하세요! [ESC / G 닫기]', '野生ルートのぼんぐりや玉石を採集してクラフトしよう！ [ESC / G 閉じる]'),
      { fontSize: '11.5px', color: feedback ? '#9e3224' : '#4a5568', fontStyle: 'bold' }).setOrigin(1, 0.5));
  };

  render();

  const onEsc = () => close();
  scene.input.keyboard?.once('keydown-ESC', onEsc);
  scene.events.once('shutdown', () => {
    scene.input.keyboard?.off('keydown-ESC', onEsc);
  });
  return root;
}
