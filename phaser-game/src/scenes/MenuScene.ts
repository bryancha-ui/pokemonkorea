import Phaser from 'phaser';
import { tr, typeName, abilityName, abilityDescription, t, pokeName, pokeNameEn, moveName } from '../systems/i18n';
import { STARTERS, findForm } from '../data/StarterData';
import { SaveManager } from '../utils/SaveManager';
import { PartySystem, PartyEntry } from '../systems/PartySystem';
import { buildFromEntry } from '../systems/PartyBattle';
import { TM_MOVE_DATA, TMS } from '../data/TMs';
import type { MoveData } from '../battle/Pokemon';
import { caughtOriginForDexKey, dexEntry, dexKeyFor } from '../data/Pokedex';
import { fetchPokemon, fetchPokemonSpeciesInfo, fetchPokemonAbilityInfo } from '../data/PokeAPI';
import { genderForPokemon, genderSymbol } from '../data/PokemonGender';
import { BreedingSystem } from '../systems/BreedingSystem';
import { DexTracker } from '../systems/DexTracker';
import { ITEMS, Inventory, itemDef, itemDescription, itemName, useItemOnSlot, takeHeldItemFromSlot, heldItemsInBag, teachHM, canLearnMove, formatMoney, type ItemDef } from '../systems/Items';
import { BADGES, reconcileBadgeProgress } from '../data/Badges';
import { MAPAE, hasMapae, mapaeCount } from '../data/Mapae';
import { rewardAssetPath } from '../systems/RewardCeremony';
import { sfxCancel } from '../systems/UiSfx';
import { caughtLocationName, localizedCaughtLocation } from '../data/PokemonOrigin';
import { completedQuestMilestones, currentQuest } from '../systems/QuestGuide';
import { hasPendingEvolution } from '../systems/EvolutionSystem';
import { HisuiSurveySystem, openHisuiCraftingModal } from '../systems/HisuiSurveySystem';
import { GLYPH, Sheet, addStyle, backButton, bar, chipTone, chips, esc, itemPage, keys, typeHex, type ItemRow } from '../systems/GameUi';
import { itemArt } from '../systems/ItemArt';

// Battle data for HM field moves, so teaching one on a full moveset can offer the
// same "which move to forget?" picker that TMs use.
const HM_MOVE_DATA: Record<string, MoveData> = {
  fly: { name: 'Fly', type: 'flying', category: 'physical', power: 90, accuracy: 95, pp: 15 },
};

type View = 'home' | 'bag' | 'mon' | 'quest' | 'badges' | 'mapae';

const STYLE = String.raw`
.mn{display:grid;grid-template-columns:300u minmax(0,1fr) 320u;gap:38u;min-height:0}
.gu.low .mn{grid-template-columns:200u minmax(0,1fr) 262u;gap:20u}
.mn-lead{display:flex!important;flex-direction:column;border-radius:14u;padding:6u 12u 14u!important;min-height:0;align-self:start;max-height:100%}
.mn-lead .face{position:relative;height:330u;flex:0 1 auto;min-height:90u;display:grid;place-items:center;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 62%,transparent),transparent)}
.gu.low .mn-lead .face{height:158u}
.mn-lead img{max-width:92%;max-height:100%;min-height:0;height:100%;object-fit:contain;filter:drop-shadow(0 10u 12u rgba(0,0,0,.45))}
.mn-lead .bar{margin:9u 0 5u}
.mn-team{display:flex;flex-direction:column;gap:5u}
.mn-team .rowline{min-height:88u}.gu.low .mn-team .rowline{min-height:56u;flex:0 1 auto}
.mn-team .pic{width:66u;height:66u}.gu.low .mn-team .pic{width:46u;height:46u}
.mn-team .hp{width:132u;flex:none}.gu.low .mn-team .hp{width:92u}
.mn-team .none{color:rgba(195,202,214,.45);pointer-events:none}
.mn-team .none i{display:block;width:26u;height:26u;margin:0 20u;border-radius:50%;border:1.5u dashed rgba(195,202,214,.35)}
.mn-go{display:flex;flex-direction:column;gap:2u;margin-top:-4u}
.mn-go button{display:flex!important;align-items:center;gap:14u;padding:9u 16u!important;border-radius:9u;font-size:19.5u;font-weight:700}
.gu.low .mn-go button{padding:4.5u 13u!important;font-size:16u}
.mn-go svg{width:24u;height:24u;flex:none;color:var(--gold)}.mn-go .on svg{color:var(--red)}
.mn-go .on{transform:translateX(-8u)}
.mn-go span{flex:1}.mn-go small{font-weight:600}
.mn-go hr{width:calc(100% - 32u);border:0;border-top:1px solid var(--rule);margin:7u 16u}.gu.low .mn-go hr{margin:2u 13u}
.mn-goal{color:var(--cream)}.mn-goal b{color:var(--gold);margin-right:10u}
.md{display:grid;grid-template-columns:330u minmax(0,1fr) 340u;gap:38u;min-height:0}
.gu.low .md{grid-template-columns:210u minmax(0,1fr) 268u;gap:20u}
.md-who{display:flex;flex-direction:column;gap:9u;min-height:0}
.md-who .face{flex:1 1 0;min-height:60u;display:grid;place-items:center;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 62%,transparent),transparent)}
.md-who .face img{max-width:100%;max-height:100%;height:100%;width:100%;object-fit:contain;filter:drop-shadow(0 12u 14u rgba(0,0,0,.45));animation:gu-in .3s cubic-bezier(.16,1,.3,1) both}
.md-moves{display:flex;flex-direction:column;gap:9u}
.md-move{padding:11u 16u;border-radius:9u;background:rgba(245,234,210,.07);display:grid;grid-template-columns:1fr auto;gap:1u 14u;align-items:baseline}
.gu.low .md-move{padding:6u 12u}.md-move b{font-size:18.5u}.md-move .pp{font-weight:700}
.md-side{display:flex;flex-direction:column;gap:12u}
.md-side svg.radar{width:100%;max-height:290u;flex:0 1 auto;min-height:0}.gu.low .md-side svg.radar{max-height:196u}
.md-side dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:5u 16u}.md-side dt{color:var(--soft)}.md-side dd{margin:0;font-weight:600}
.md-acts{display:grid;grid-template-columns:1fr 1fr;gap:8u}.md-acts .gu-btn{min-height:44u;padding:6u 8u!important}
.md-flip{display:flex;gap:6u;align-items:center}
.md-flip button{width:52u;height:44u;border-radius:9u;display:grid!important;place-items:center;overflow:hidden}
.md-flip button img{width:42u;height:42u;object-fit:contain}.md-flip .cur{box-shadow:inset 0 -3u 0 var(--red)}
.mc{display:grid;grid-template-columns:repeat(4,1fr);gap:16u 26u;align-content:center;min-height:0}
.mc figure{margin:0;text-align:center;padding:10u;border-radius:12u}
.mc img{height:min(150u,22vh);width:100%;object-fit:contain;filter:drop-shadow(0 8u 10u rgba(0,0,0,.5))}
.gu.low .mc{gap:4u 14u}.gu.low .mc figure{padding:3u}.gu.low .mc img{height:96u}
.mc .no img{filter:grayscale(1) brightness(.62) contrast(.7);opacity:.42}.mc .no{color:rgba(195,202,214,.55)}
.mc figcaption b{display:block}
.mq{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:56u;min-height:0}
.mq section{display:flex;flex-direction:column;gap:14u;min-height:0}
.mq .now p{font-size:20u;max-width:30em}.mq .to{color:var(--gold);font-weight:700;font-size:19u}
.mq ol{margin:0;padding:0;list-style:none}.mq li{padding:8u 0 8u 28u;position:relative;color:var(--soft)}
.mq li::before{content:"";position:absolute;left:4u;top:17u;width:9u;height:9u;border-radius:50%;background:var(--jade)}
.mq li+li::after{content:"";position:absolute;left:8u;top:-9u;height:24u;border-left:1.5u solid rgba(108,201,182,.45)}
`;

export class MenuScene extends Phaser.Scene {
  private tab: 'pokemon' | 'bag' = 'pokemon';
  private view: View = 'home';
  private sheet!: Sheet;
  private slot = 0;               // the Pokémon on the status page
  private bagTab = 'all';
  private chosen = '';            // the bag row on show
  private pending: { kind: 'use' | 'teach' | 'give' | 'forget'; item: string; slot: number } | null = null;
  private entered = false;
  private closing = false;

  constructor() { super({ key: 'MenuScene' }); }

  create() {
    this.scene.bringToTop();   // stay above the field scene that launched it
    this.tab = 'pokemon'; this.view = 'home'; this.slot = 0; this.bagTab = 'all'; this.chosen = '';
    this.pending = null; this.entered = false; this.closing = false;

    // Retroactive: any trainer who already has a starter owns a Pokédex
    if (this.registry.get('starterChosen') && !this.registry.get('hasPokedex')) {
      DexTracker.grantPokedex(this.registry);
    }
    DexTracker.syncCaughtFromParty(this.registry);

    // Retroactive: champions who earned Fly before it was a Bag item get the HM now.
    if (this.registry.get('hasFlyHM') && Inventory.count(this.registry, 'hm_fly') === 0) {
      Inventory.add(this.registry, 'hm_fly', 1);
    }
    // Retroactive: any gym already beaten grants its TM (they weren't Bag items before).
    for (const tm of TMS) {
      if (this.registry.get(tm.badgeFlag) && Inventory.count(this.registry, tm.key) === 0) {
        Inventory.add(this.registry, tm.key, 1);
      }
    }
    Inventory.ensureInit(this.registry);

    addStyle('mn-style', STYLE);
    this.sheet = new Sheet(this, {
      act: (what, arg) => this.act(what, arg),
      back: () => this.back(),
      focus: id => {
        if (this.view !== 'bag' || this.pending || !id.startsWith('row:') || id.slice(4) === this.chosen) return;
        this.chosen = id.slice(4);
        this.sheet.part('.gi-info', this.bagInfo());
      },
      key: dir => {
        if (this.view === 'quest' && (dir === 'up' || dir === 'down')) { this.sheet.root.querySelector('ol')?.scrollBy({ top: dir === 'down' ? 90 : -90, behavior: 'smooth' }); return true; }
        // The status page turns like a book: left and right are the neighbours
        if (this.view !== 'mon' || this.pending || (dir !== 'left' && dir !== 'right') || this.sheet.focused.startsWith('act:')) return false;
        const n = PartySystem.get(this.registry).length;
        this.slot = (this.slot + (dir === 'right' ? 1 : n - 1)) % n;
        this.draw(`flip:${this.slot}`);
        return true;
      },
      other: code => { if (code === 77) this.closeMenu(); return true; },
    }, t('Main menu', '메인 메뉴', 'メニュー'));

    // Other screens (map, Pokédex, evolution) open over this one and hand back to it
    const away = () => this.sheet.hide(true), home = () => { this.sheet.hide(false); this.draw(); };
    this.events.on('pause', away).on('resume', home);
    this.events.once('shutdown', () => { this.events.off('pause', away).off('resume', home); });
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.sheet.part('[data-clock]', this.playTime()) });

    this.draw();
    void this.hydratePartyMetadata();
  }

  /** Open the menu at the party or at the bag. */
  private switchTab(tab: 'pokemon' | 'bag') {
    this.tab = tab;
    this.view = tab === 'bag' ? 'bag' : 'home';
    this.draw();
  }

  // ── Pages ─────────────────────────────────────────────────────────────────

  private draw(focus?: string): void {
    const pages: Record<View, () => string> = { home: () => this.home(), bag: () => this.bag(), mon: () => this.status(), quest: () => this.quest(), badges: () => this.badges(), mapae: () => this.mapae() };
    this.sheet.show(pages[this.view](), focus);
    this.entered = true;
  }

  private go(view: View, focus?: string): void {
    this.view = view;
    this.tab = view === 'bag' ? 'bag' : 'pokemon';
    this.draw(focus);
  }

  private back(): void {
    if (this.pending) { this.pending = null; this.sheet.shut(); return; }
    if (this.view === 'home') { this.closeMenu(false); return; }
    const from = this.view;
    this.go('home', from === 'mon' ? `mon:${this.slot}` : `go:${from}`);
  }

  private playTime(): string {
    const s = Math.max(0, Math.floor(SaveManager.playTimeMs(this.registry) / 1000));
    return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  private place(): string {
    const key = this.field()?.scene.key ?? (this.registry.get('lastScene') as string | undefined);
    return key ? localizedCaughtLocation(caughtLocationName(key)) : t('Main menu', '메인 메뉴', 'メニュー');
  }

  private dayPart(): string {
    const engine = (window as unknown as { __pk3d?: { stage?: { getTimeOfDayState?(): { hour: number } } } }).__pk3d;
    const h = engine?.stage?.getTimeOfDayState?.().hour;
    if (h === undefined) return '';
    return h < 5 || h >= 20 ? t('Night', '밤', 'よる') : h < 10 ? t('Morning', '아침', 'あさ') : h < 17 ? t('Daytime', '낮', 'ひる') : t('Evening', '저녁', 'ゆうがた');
  }

  private head(title: string, sub = ''): string {
    return `<header class="gu-head">${backButton(t('Back', '돌아가기', 'もどる'))}<div class="grow"><h1>${esc(title)}</h1>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
      <div class="gu-stat"><small>${esc(t('Play time', '플레이 시간', 'プレイ時間'))}</small><b class="num" data-clock>${this.playTime()}</b></div>
      <div class="gu-stat"><small>${esc(t('Money', '소지금', 'おこづかい'))}</small><b class="num">${formatMoney(Inventory.money(this.registry))}</b></div></header>`;
  }

  private foot(left: string, ...pairs: [string, string][]): string {
    return `<footer class="gu-foot"><span class="grow">${left}</span>${keys(...pairs)}</footer>`;
  }

  private sprite(e: PartyEntry, cls = 'pic'): string {
    const url = findForm(e.spriteKey)?.data.spriteUrl || e.spriteUrl || `assets/dex/${dexKeyFor(e.spriteKey)}.png`;
    return `<img class="${cls}" alt="" draggable="false" src="${esc(url)}" onerror="this.style.visibility='hidden'">`;
  }

  private condition(e: PartyEntry): string {
    if (e.hp <= 0) return t('Fainted', '기절', 'ひんし');
    return ({
      psn: t('Poisoned', '독', 'どく'), tox: t('Badly poisoned', '맹독', 'もうどく'), par: t('Paralyzed', '마비', 'まひ'),
      brn: t('Burned', '화상', 'やけど'), frz: t('Frozen', '얼음', 'こおり'), slp: t('Asleep', '잠듦', 'ねむり'),
    } as Record<string, string>)[e.status ?? 'none'] ?? '';
  }

  private home(): string {
    const party = PartySystem.get(this.registry), egg = BreedingSystem.getState(this.registry).carriedEgg;
    const quest = currentQuest(this.registry), lead = party[0], on = SaveManager.isAutoSaveEnabled();
    const enter = this.entered ? '' : ' enter';
    const team: string[] = party.slice(1).map((e, k) => {
      const i = k + 1, held = e.heldItem ? itemDef(e.heldItem) : undefined, cond = this.condition(e);
      return `<button class="f rowline${enter}" style="--i:${i}" data-id="mon:${i}" data-do="mon" data-arg="${i}">${this.sprite(e)}
        <span class="grow"><b>${esc(this.partyName(e))}</b><small>Lv.${e.level}${cond ? ` · ${esc(cond)}` : ''}${held ? ` · ${esc(itemName(held))}` : ''}</small></span>
        <span class="hp">${bar(e.hp / e.maxHp)}<small class="num">${e.hp} / ${e.maxHp}</small></span></button>`;
    });
    if (egg) {
      const total = Math.max(1, egg.totalSteps), left = Phaser.Math.Clamp(egg.stepsRemaining, 0, total);
      team.push(`<div class="rowline${enter}" style="--i:${team.length + 1}"><span class="pic" style="font-size:2em;display:grid;place-items:center">🥚</span><span class="grow"><b>${esc(t('Pokémon Egg', '포켓몬의 알', 'ポケモンの タマゴ'))}</b>
        <small>${esc(t(`${left} steps until hatching`, `부화까지 ${left}걸음`, `あと ${left}ぽ`))}</small></span><span class="hp">${bar((total - left) / total, '#e6bc56')}</span></div>`);
    }
    while (party.length && team.length < 5) team.push(`<div class="rowline none"><i></i><small>${esc(t('Empty', '빈 자리', 'あき'))}</small></div>`);
    const cmds: ([string, string, string, string] | null)[] = [
      ['bag', GLYPH.bag, t('Bag', '가방', 'バッグ'), ''],
      ['map', GLYPH.map, t('Town Map', '마을 지도', 'タウンマップ'), ''],
      ...(this.registry.get('hasPokedex') ? [['dex', GLYPH.dex, t('Pokédex', '포켓몬 도감', 'ポケモンずかん'), String(DexTracker.caughtCount(this.registry))] as [string, string, string, string]] : []),
      ['quest', GLYPH.quest, t('Quest Log', '모험 기록', 'ぼうけんの きろく'), ''],
      ['badges', GLYPH.badge, t('Gym Badges', '체육관 배지', 'ジムバッジ'), `${reconcileBadgeProgress(this.registry)}/${BADGES.length}`],
      ['mapae', GLYPH.mapae, t('Mapae Pouch', '마패 파우치', 'マペ ポーチ'), `${mapaeCount(this.registry)}/${MAPAE.length}`],
      ['craft', GLYPH.craft, t('Field Crafting', '휴대 공작', 'クラフト'), ''],
      null,
      ['save', GLYPH.save, t('Save', '저장', 'レポート'), ''],
      ['auto', GLYPH.auto, t('Auto-save', '자동 저장', 'オートセーブ'), on ? t('On', '켜짐', 'オン') : t('Off', '꺼짐', 'オフ')],
      ['rank', GLYPH.rank, t('Ranking', '순위', 'ランキング'), ''],
    ];
    const cond = lead ? this.condition(lead) : '';
    const leadCard = lead ? `<button class="f mn-lead${enter}" style="--c:${typeHex(lead.type1)}" data-id="mon:0" data-do="mon" data-arg="0"><span class="face">${this.sprite(lead, '')}</span>
        <h2>${esc(this.partyName(lead))}</h2><span class="dim">Lv.${lead.level} · ${esc(cond || t('Leads the team', '선두 포켓몬', 'せんとう'))}</span>${bar(lead.hp / lead.maxHp)}<small class="num">HP ${lead.hp} / ${lead.maxHp}</small></button>`
      : `<p class="gi-none">${esc(tr("You have no Pokémon yet.\nVisit Prof. Song's Lab to choose your starter!"))}</p>`;
    return `${this.head(this.place(), this.dayPart())}<main class="mn">${leadCard}<div class="mn-team gu-scroll" data-scroll="team">${team.join('')}</div>
      <nav class="mn-go gu-scroll" data-scroll="go">${cmds.map((c, i) => c ? `<button class="f${enter}" style="--i:${i}" ${i ? '' : 'data-first'} data-id="go:${c[0]}" data-do="go" data-arg="${c[0]}">${c[1]}<span>${esc(c[2])}</span><small class="num">${esc(c[3])}</small></button>` : '<hr>').join('')}</nav></main>
      ${this.foot(`<span class="mn-goal"><b>${esc(t('Next', '지금 할 일', 'つぎの もくひょう'))}</b>${esc(quest.title)} — ${esc(quest.destination)}</span>`, ['↑ ↓ ← →', t('Move', '이동', 'いどう')], ['Enter', t('Choose', '선택', 'けってい')], ['Esc', t('Close', '닫기', 'とじる')])}`;
  }

  /** One Pokémon, in full. */
  private status(): string {
    const party = PartySystem.get(this.registry), entry = party[this.slot];
    if (!entry) { this.view = 'home'; return this.home(); }
    const mon = buildFromEntry(entry), key = dexKeyFor(entry.spriteKey), dex = dexEntry(key);
    const gender = genderForPokemon({
      name: entry.name, key: entry.spriteKey, gender: entry.gender,
      id: Number(key.match(/^api-(\d+)$/)?.[1]) || undefined,
    }, entry.breedingId ?? `party-${this.slot}`);
    const ability = entry.ability ?? findForm(entry.spriteKey)?.ability ?? dex?.ability ?? t('Unknown', '알 수 없음', 'ふめい');
    const stored = entry.caughtAt && !/^Evolve\b/i.test(entry.caughtAt) ? entry.caughtAt : undefined;
    const origin = stored ?? caughtOriginForDexKey(key) ?? (STARTERS.some(s => s.spriteKey === entry.spriteKey) ? "Prof. Song's Lab" : 'Unknown location');
    const held = entry.heldItem ? itemDef(entry.heldItem) : undefined;
    const kinds: Record<string, string> = { physical: t('Physical', '물리', 'ぶつり'), special: t('Special', '특수', 'とくしゅ'), status: t('Status', '변화', 'へんか') };
    const stats: [string, number][] = [
      [t('HP', '체력', 'HP'), mon.maxHp], [t('Attack', '공격', 'こうげき'), mon.atk], [t('Defense', '방어', 'ぼうぎょ'), mon.def],
      [t('Speed', '스피드', 'すばやさ'), mon.spd], [t('Sp. Def', '특수방어', 'とくぼう'), mon.spDef], [t('Sp. Atk', '특수공격', 'とくこう'), mon.spAtk],
    ];
    const top = Math.max(80, ...stats.map(s => s[1]));
    const pt = (r: number, i: number) => `${(150 + Math.sin(i * Math.PI / 3) * r).toFixed(1)},${(118 - Math.cos(i * Math.PI / 3) * r).toFixed(1)}`;
    const ring = (r: number) => stats.map((_s, i) => pt(r, i)).join(' ');
    const c = typeHex(entry.type1);
    const radar = `<svg class="radar" viewBox="0 0 300 236" role="img" aria-label="${esc(stats.map(s => s.join(' ')).join(', '))}"><polygon points="${ring(76)}" fill="rgba(245,234,210,.07)" stroke="rgba(245,234,210,.4)"/><polygon points="${ring(38)}" fill="none" stroke="rgba(245,234,210,.2)"/>
      ${stats.map((_s, i) => `<line x1="150" y1="118" x2="${pt(76, i).replace(',', '" y2="')}" stroke="rgba(245,234,210,.16)"/>`).join('')}
      <polygon points="${stats.map((s, i) => pt(76 * Phaser.Math.Clamp(s[1] / top, 0.12, 1), i)).join(' ')}" fill="${c}" fill-opacity=".62" stroke="#fff6e0" stroke-width="2" stroke-linejoin="round"/>
      ${stats.map((s, i) => { const [x, y] = pt(i % 3 ? 90 : 88, i).split(',').map(Number); const a = i % 3 === 0 ? 'middle' : i < 3 ? 'start' : 'end'; return `<text x="${x}" y="${i === 0 ? y - 7 : i === 3 ? y + 5 : y - 2}" text-anchor="${a}" font-size="12.5" fill="#c3cad6">${esc(s[0])} <tspan ${i % 3 ? `x="${x}" dy="16"` : 'dx="3"'} font-size="15" font-weight="700" fill="#f7efdc">${s[1]}</tspan></text>`; }).join('')}</svg>`;
    const cond = this.condition(entry), need = mon.expToNextLevel();
    return `<header class="gu-head">${backButton(t('Back', '돌아가기', 'もどる'))}<div class="grow"><h1>${esc(this.partyName(entry))} <span style="font:700 .7em system-ui;color:${gender === 'male' ? '#7fbcff' : gender === 'female' ? '#ff9cc9' : 'var(--soft)'}">${genderSymbol(gender)}</span></h1></div>
        <div class="md-flip">${party.map((e, i) => `<button class="f${i === this.slot ? ' cur' : ''}" ${i === this.slot ? 'data-first' : ''} data-id="flip:${i}" data-do="flip" data-arg="${i}" aria-label="${esc(this.partyName(e))}">${this.sprite(e)}</button>`).join('')}</div></header>
      <main class="md"><section class="md-who" style="--c:${c}"><div class="face">${this.sprite(entry, '')}</div>
        <div>${chips([entry.type1, entry.type2])}</div><h2 class="num">Lv.${entry.level}</h2>
        <div>${bar(entry.hp / entry.maxHp)}<small class="num">HP ${entry.hp} / ${entry.maxHp}${cond ? ` · ${esc(cond)}` : ''}</small></div>
        ${need > 0 ? `<div>${bar((entry.exp ?? mon.exp ?? 0) / need, '#6aa8e8')}<small class="num">${esc(t('To next level', '다음 레벨까지', 'つぎの レベルまで'))} ${Math.max(0, Math.round(need - (entry.exp ?? mon.exp ?? 0)))}</small></div>` : ''}</section>
      <section class="md-moves gu-scroll" data-scroll="moves">${mon.moves.map(({ data: m, pp }) => `<div class="md-move"><b>${esc(tr(m.name))}</b><span class="pp num">PP ${pp}/${m.pp}</span>
        <small><span class="chip" style="${chipTone(m.type)}">${esc(typeName(m.type))}</span> ${esc(kinds[m.category] ?? '')} · ${esc(t('Power', '위력', 'いりょく'))} ${m.power || '–'} · ${esc(t('Accuracy', '명중', 'めいちゅう'))} ${m.accuracy || '–'}</small></div>`).join('')}</section>
      <aside class="md-side gu-scroll" data-scroll="side">${radar}<div><b>${esc(abilityName(ability, entry.abilityKo, entry.abilityJa))}</b><p class="dim">${esc(abilityDescription(ability))}</p></div>
        <dl><dt>${esc(t('Holding', '지닌 물건', 'もちもの'))}</dt><dd>${esc(held ? itemName(held) : entry.heldItem ?? t('Nothing', '없음', 'なし'))}</dd><dt>${esc(t('Met at', '만난 곳', 'であった場所'))}</dt><dd>${esc(localizedCaughtLocation(origin))}</dd></dl>
        <div class="md-acts"><button class="f gu-btn" data-id="act:lead" data-do="lead"${this.slot ? '' : ' aria-disabled="true"'}>${esc(this.slot ? t('Put in front', '선두로', 'せんとうに') : t('In front', '지금 선두', 'せんとう'))}</button>
          <button class="f gu-btn" data-id="act:give" data-do="give">${esc(entry.heldItem ? t('Swap item', '물건 바꾸기', 'もちかえる') : t('Give item', '물건 주기', 'もたせる'))}</button>
          ${entry.heldItem ? `<button class="f gu-btn" data-id="act:take" data-do="take" style="grid-column:1/-1">${esc(t('Take item back', '지닌 물건 돌려받기', 'あずかる'))}</button>` : ''}</div></aside></main>
      ${this.foot('', ['← →', t('Next Pokémon', '다른 포켓몬', 'ほかの ポケモン')], ['↓', t('Actions', '할 일 고르기', 'こうどう')], ['Esc', t('Back', '돌아가기', 'もどる')])}`;
  }

  // ── Bag ───────────────────────────────────────────────────────────────────

  private static readonly GROUPS: Record<string, string[]> = { heal: ['heal', 'status', 'revive', 'ppheal'], ball: ['ball'], held: ['held'], hm: ['hm'], other: ['evolution', 'souvenir', 'key'] };

  private bagItems(tab = this.bagTab): ItemDef[] {
    const inv = Inventory.all(this.registry), cats = MenuScene.GROUPS[tab];
    const owned = ITEMS.filter(d => (inv[d.key] ?? 0) > 0 && (!cats || cats.includes(d.category)));
    // Machines are for keeps; what gets used up comes first
    return cats ? owned : [...owned.filter(d => d.category !== 'hm'), ...owned.filter(d => d.category === 'hm')];
  }

  private bag(): string {
    const fresh = this.registry.get('bagFocusItem') as string | undefined;
    if (fresh) { this.registry.remove('bagFocusItem'); if (this.bagItems('all').some(d => d.key === fresh)) { this.bagTab = 'all'; this.chosen = fresh; } }
    const names: [string, string][] = ([
      ['all', t('Everything', '전체', 'すべて')], ['heal', t('Healing', '회복', 'かいふく')], ['ball', t('Balls', '볼', 'ボール')],
      ['held', t('Held items', '지닌 물건', 'もちもの')], ['hm', t('Machines', '기술머신', 'わざマシン')], ['other', t('Treasures', '귀중품', 'たいせつなもの')],
    ] as [string, string][]);
    const inv = Inventory.all(this.registry), items = this.bagItems();
    const rows: ItemRow[] = items.map(def => ({
      id: def.key, art: itemArt(this, def), name: itemName(def),
      end: def.key === 'expshare' ? esc(this.registry.get('expShareOff') ? t('Off', '꺼짐', 'オフ') : t('On', '켜짐', 'オン')) : def.category === 'hm' ? '' : `×${inv[def.key]}`,
    }));
    if (this.registry.get('hasRunningShoes') && (this.bagTab === 'all' || this.bagTab === 'other')) rows.push({ id: 'shoes', art: '<span class="ia ia-e">👟</span>', name: tr('Running Shoes') });
    if (!rows.some(r => r.id === this.chosen)) this.chosen = rows[0]?.id ?? '';
    return `${this.head(t('Bag', '가방', 'バッグ'))}${itemPage(names, this.bagTab, rows, t('This pocket is empty.', '이 주머니는 비어 있어요.', 'この ポケットは からっぽ。'), this.bagInfo())}
      ${this.foot('', ['↑ ↓', t('Move', '이동', 'いどう')], ['Enter', t('Use', '사용', 'つかう')], ['Esc', t('Back', '돌아가기', 'もどる')])}`;
  }

  /** What choosing the item does, or nothing for things that are only carried. */
  private verb(def: ItemDef): string {
    if (def.key === 'expshare') return this.registry.get('expShareOff') ? t('Turn on', '켜기', 'オンに する') : t('Turn off', '끄기', 'オフに する');
    if (def.category === 'hm') return t('Teach a Pokémon', '포켓몬에게 가르치기', 'ポケモンに おしえる');
    if (def.category === 'held') return t('Give to a Pokémon', '포켓몬에게 주기', 'ポケモンに もたせる');
    return ['ball', 'souvenir', 'key'].includes(def.category) ? '' : t('Use on a Pokémon', '포켓몬에게 사용하기', 'ポケモンに つかう');
  }

  private bagInfo(): string {
    if (this.chosen === 'shoes') return `<div class="hero"><span class="ia ia-e" style="font-size:5em">👟</span></div><h2>${esc(tr('Running Shoes'))}</h2><p class="rest">${esc(tr('Hold SHIFT to run fast.'))}</p>`;
    const def = itemDef(this.chosen);
    if (!def) return '';
    const verb = this.verb(def), users = def.category === 'held' ? PartySystem.get(this.registry).filter(e => e.heldItem === def.key).map(e => this.partyName(e)) : [];
    return `<div class="hero">${itemArt(this, def)}</div><h2>${esc(itemName(def))}</h2><div class="rest gu-scroll"><p>${esc(itemDescription(def))}</p>
      ${users.length ? `<p class="dim" style="margin-top:.6em">${esc(t(`${users.join(', ')} is holding one.`, `${users.join(', ')}이(가) 지니고 있어요.`, `${users.join('、')}が もっている。`))}</p>` : ''}</div>
      ${verb ? `<button class="f gu-btn main" data-id="use" data-do="use">${esc(verb)}</button>` : ''}`;
  }

  // ── Records ───────────────────────────────────────────────────────────────

  private quest(): string {
    const q = currentQuest(this.registry), done = completedQuestMilestones(this.registry).slice().reverse();
    return `${this.head(t('Quest Log', '모험 기록', 'ぼうけんの きろく'))}<main class="mq"><section class="now"><h2>${esc(q.title)}</h2><p>${esc(q.detail)}</p><p class="to">${esc(q.destination)}</p>${q.progress ? `<p class="dim">${esc(q.progress)}</p>` : ''}</section>
      <section><b>${esc(t('So far', '지나온 길', 'これまでの みち'))}</b><ol class="gu-scroll" data-scroll="history">${done.map(x => `<li>${esc(x)}</li>`).join('') || `<li>${esc(t('Your journey has only just begun.', '이제 막 여정이 시작되었습니다.', '冒険は 始まったばかり。'))}</li>`}</ol></section></main>
      ${this.foot('', ['Esc', t('Back', '돌아가기', 'もどる')])}`;
  }

  private collection(title: string, count: string, cells: { img: string; has: boolean; name: string; sub: string }[]): string {
    return `${this.head(title, count)}<main class="mc">${cells.map(x => `<figure class="${x.has ? '' : 'no'}"><img alt="" draggable="false" src="${esc(x.img)}"><figcaption><b>${esc(x.has ? x.name : t('Not yet', '아직', 'まだ'))}</b><small>${esc(x.sub)}</small></figcaption></figure>`).join('')}</main>
      ${this.foot('', ['Esc', t('Back', '돌아가기', 'もどる')])}`;
  }

  /** The eight Gym Badges in story order; unearned ones are only an outline. */
  private badges(): string {
    const n = reconcileBadgeProgress(this.registry);
    return this.collection(t('Gym Badges', '체육관 배지', 'ジムバッジ'), t(`${n} of ${BADGES.length}`, `${BADGES.length}개 중 ${n}개`, `${n} / ${BADGES.length}`),
      BADGES.map(b => { const has = !!this.registry.get(b.flag); return { img: rewardAssetPath('badge', b.flag), has, name: tr(b.name), sub: has ? `${tr(b.leader)} · ${tr(b.city)}` : tr(b.city) }; }));
  }

  /** The eight northern Inspectorate tablets in circuit order. */
  private mapae(): string {
    const n = mapaeCount(this.registry);
    return this.collection(t('Mapae Pouch', '마패 파우치', 'マペ ポーチ'), t(`${n} of ${MAPAE.length}`, `${MAPAE.length}개 중 ${n}개`, `${n} / ${MAPAE.length}`),
      MAPAE.map(m => { const has = hasMapae(this.registry, m.key); return { img: rewardAssetPath('mapae', m.key), has, name: t(`${m.city} Mapae`, `${m.cityKo} 마패`), sub: has ? t(m.chief, m.chiefKo) : t(m.city, m.cityKo) }; }));
  }

  // ── Choices ───────────────────────────────────────────────────────────────

  private act(what: string, arg: string): void {
    const n = Number(arg);
    switch (what) {
      case 'go': this.command(arg); break;
      case 'mon': this.slot = n; this.go('mon', `flip:${n}`); break;
      case 'flip': this.slot = n; this.draw(`flip:${n}`); break;
      case 'lead': this.setPartyLead(this.slot); break;
      case 'give': this.openHeldItemPicker(this.slot); break;
      case 'take': this.takeItem(); break;
      case 'tab': this.bagTab = arg; this.chosen = ''; this.draw(`tab:${arg}`); break;
      case 'row': case 'use': this.useChosen(); break;
      case 'pick': this.picked(arg); break;
    }
  }

  private command(id: string): void {
    const over = (scene: string, data: object) => { this.scene.launch(scene, data); this.scene.pause(); };
    if (id === 'bag' || id === 'quest' || id === 'badges' || id === 'mapae') this.go(id);
    else if (id === 'map') over('RegionMapScene', { parentKey: 'MenuScene' });
    else if (id === 'dex') over('PokedexScene', { parentKey: 'MenuScene' });
    else if (id === 'rank') over('LeaderboardScene', { returnTo: 'MenuScene' });
    else if (id === 'craft') this.craft();
    else if (id === 'save') this.save();
    else if (id === 'auto') {
      const on = SaveManager.toggleAutoSave();
      this.draw();
      this.showToast(on ? t('Auto-save is on.', '자동 저장을 켰어요.', 'オートセーブを オンに した。') : t('Auto-save is off. Remember to save!', '자동 저장을 껐어요. 직접 저장하는 걸 잊지 마세요!', 'オートセーブを オフに した。'));
    }
  }

  private craft(): void {
    this.sheet.hide(true);
    const done = () => { esc27?.destroy(); if (this.scene.isActive()) { this.sheet.hide(false); this.draw(); } };
    const esc27 = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ESC).on('down', () => openHisuiCraftingModal(this, { onClose: done }));
    openHisuiCraftingModal(this, { allowCampRest: !this.isBattleActive(), onClose: done });
  }

  private field(): (Phaser.Scene & { px?: number; py?: number }) | undefined {
    return this.game.scene.getScenes(true).find(s => s.scene.key !== 'MenuScene' && typeof (s as unknown as { px?: number }).px === 'number') as (Phaser.Scene & { px?: number; py?: number }) | undefined;
  }

  private save(): void {
    if (this.isBattleActive()) {
      this.showToast(t('Cannot save in the middle of a battle!', '배틀 중에는 리포트를 저장할 수 없습니다!'), true);
      return;
    }
    // Save into the scene the player is ACTUALLY in right now, read live from the
    // running gameplay scene (it has px/py). lastScene/lastX/lastY go stale for any
    // scene that doesn't autosave, which warped resumes back to Waterfall City.
    const active = this.field();
    const scene = active?.scene.key ?? (this.registry.get('lastScene') as string) ?? 'WorldMapScene';
    const px = active?.px ?? (this.registry.get('lastX') as number) ?? (this.registry.get('returnX') as number) ?? 22 * 32 + 16;
    const py = active?.py ?? (this.registry.get('lastY') as number) ?? (this.registry.get('returnY') as number) ?? 24 * 32 + 16;
    const ok = SaveManager.save(this.registry, px, py, scene, 'manual');
    this.showToast(ok ? t('Your journey has been saved.', '지금까지의 모험을 저장했어요.', 'レポートに かきこんだ！') : t('Could not save. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.', 'セーブに しっぱいした。'), !ok);
  }

  /** The Pokémon that walks beside you and battles first. */
  private setPartyLead(index: number): void {
    if (this.isBattleActive()) {
      this.showToast(t('Use POKÉMON in the battle menu to switch!', '배틀 중에는 배틀 메뉴의 [포켓몬]으로 교체해 주세요!'), true);
      return;
    }
    const entry = PartySystem.get(this.registry)[index];
    if (!entry || index === 0) return;
    const name = this.partyName(entry);
    PartySystem.setLead(this.registry, index);
    this.slot = 0;
    this.draw('flip:0');
    this.showToast(t(`${name} is now your lead!`, `${name}을(를) 선두로 지정했습니다!`));
  }

  private takeItem(): void {
    if (this.isBattleActive()) {
      this.showToast(t('Cannot change held items during battle!', '배틀 중에는 지닌 물건을 회수할 수 없습니다!', 'バトル中は もちものを 変更できません！'), true);
      return;
    }
    const res = takeHeldItemFromSlot(this.registry, this.slot);
    this.draw('act:give');
    this.showToast(res.message, !res.ok);
  }

  private useChosen(): void {
    const def = itemDef(this.chosen);
    if (!def || !this.verb(def)) return;
    if (def.key === 'expshare') { this.registry.set('expShareOff', !this.registry.get('expShareOff')); this.draw(); }
    else if (def.category === 'hm') this.beginTeachHM(def.key);
    else this.beginUseItem(def.key);
  }

  private ask(kind: 'use' | 'teach' | 'give' | 'forget', item: string, slot: number, title: string, rows: string, note = ''): void {
    this.pending = { kind, item, slot };
    this.sheet.open(`<h2>${esc(title)}</h2>${note ? `<p class="dim">${esc(note)}</p>` : ''}<div class="gu-scroll">${rows}</div><button class="f gu-btn" data-id="no" data-do="back">${esc(kind === 'forget' ? t("Don't learn it", '배우지 않기', 'おぼえない') : t('Cancel', '취소', 'やめる'))}</button>`);
  }

  private picked(arg: string): void {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    this.sheet.shut();
    if (p.kind === 'use') this.useOn(p.item, Number(arg));
    else if (p.kind === 'teach') this.teachToSlot(p.item, Number(arg));
    else if (p.kind === 'give') { const res = useItemOnSlot(this.registry, arg, p.slot); this.draw('act:give'); this.showToast(res.message, !res.ok); }
    else this.forget(p.item, p.slot, Number(arg));
  }

  /** Give or swap a held item from the status page. */
  private openHeldItemPicker(slot: number): void {
    if (this.isBattleActive()) {
      this.showToast(t('Cannot change held items during battle!', '배틀 중에는 지닌 물건을 변경할 수 없습니다!', 'バトル中は もちものを 変更できません！'), true);
      return;
    }
    const entry = PartySystem.get(this.registry)[slot];
    if (!entry) return;
    const owned = heldItemsInBag(this.registry);
    if (!owned.length) {
      this.showToast(t(
        'No held items in your Bag. Visit a Poké Mart or Capitol Dept. Store 4F!',
        '가방에 지니게 할 도구가 없습니다. 프렌들리숍이나 수도 백화점 4층을 방문해 보세요!',
        'バッグに もたせられる どうぐが ありません。フレンドリィショップへ 行こう！',
      ), true);
      return;
    }
    this.ask('give', '', slot, t(`What should ${this.partyName(entry)} hold?`, `${this.partyName(entry)}에게 줄 물건`, `${this.partyName(entry)}に もたせる どうぐ`),
      owned.map(({ def, count }) => `<button class="f rowline" data-id="pick:${def.key}" data-do="pick" data-arg="${def.key}"${entry.heldItem === def.key ? ' aria-disabled="true"' : ''}><span class="pic">${itemArt(this, def)}</span>
        <span class="grow"><b>${esc(itemName(def))}</b><small>${esc(itemDescription(def))}</small></span><span class="num">${entry.heldItem === def.key ? esc(t('Holding', '지님', 'もっている')) : `×${count}`}</span></button>`).join(''));
  }

  private partyRows(note: (e: PartyEntry) => { text: string; off?: boolean }): string {
    return PartySystem.get(this.registry).map((e, i) => { const x = note(e); return `<button class="f rowline" data-id="pick:${i}" data-do="pick" data-arg="${i}"${x.off ? ' aria-disabled="true"' : ''}>${this.sprite(e)}<span class="grow"><b>${esc(this.partyName(e))} <span class="dim">Lv.${e.level}</span></b><small>${esc(x.text)}</small></span><span style="width:7em">${bar(e.hp / e.maxHp)}</span></button>`; }).join('');
  }

  /** Pick which party Pokémon to use a consumable or held item on. */
  private beginUseItem(itemKey: string) {
    if (this.isBattleActive()) {
      this.showToast(t('Use BAG in the battle menu during battle!', '배틀 중에는 배틀 화면의 [가방] 메뉴를 이용해 주세요!'), true);
      return;
    }
    const def = itemDef(itemKey), name = def ? itemName(def) : itemKey, held = def?.category === 'held';
    this.ask('use', itemKey, -1, held ? t(`Give ${name} to…`, `${name}을(를) 줄 포켓몬`, `${name}を もたせる ポケモン`) : t(`Use ${name} on…`, `${name}을(를) 사용할 포켓몬`, `${name}を 使う ポケモン`),
      this.partyRows(e => {
        if (!held) return { text: [`HP ${e.hp}/${e.maxHp}`, this.condition(e)].filter(Boolean).join(' · ') };
        const now = e.heldItem ? itemDef(e.heldItem) : undefined;
        return { text: `${t('Holding', '지닌 물건', 'もちもの')}: ${now ? itemName(now) : t('nothing', '없음', 'なし')}` };
      }));
  }

  private useOn(itemKey: string, slot: number): void {
    const res = useItemOnSlot(this.registry, itemKey, slot);
    this.draw();
    this.showToast(res.message, !res.ok);
    // Launch here only when THIS item queued a stone evolution. Previously
    // any successful item (including a Potion) launched an unrelated pending
    // level evolution elsewhere in the party — most visibly Gawlhawk at
    // Lv.14 inside the Shadow Gym.
    if (res.ok && res.evolutionQueued && hasPendingEvolution(this.registry)) {
      this.time.delayedCall(280, () => {
        this.scene.launch('EvolutionScene', { parentKey: 'MenuScene' });
        this.scene.pause();
      });
    }
  }

  /** Pick which party Pokémon learns an HM's move (reusable — the HM is not consumed). */
  private beginTeachHM(itemKey: string) {
    if (this.isBattleActive()) {
      this.showToast(t('Cannot teach moves during battle!', '배틀 중에는 기술머신을 사용할 수 없습니다!'), true);
      return;
    }
    const def = itemDef(itemKey), move = def?.move ?? '', localizedMove = moveName(move);
    this.ask('teach', itemKey, -1, tr(`Teach ${move} to…`), this.partyRows(e => {
      const types = [e.type1, e.type2].filter((type): type is string => !!type).map(typeName).join(' / ');
      const knows = e.moves.some(m => m.toLowerCase() === move.toLowerCase()), can = def ? canLearnMove(e, def) : false;
      const note = knows
        ? t(`already knows ${move}`, `이미 ${localizedMove}을(를) 알고 있음`, `${localizedMove}を おぼえている`)
        : can
          ? t(`can learn ${move}`, `${localizedMove} 습득 가능`, `${localizedMove}を おぼえられる`)
          : t(`can't learn ${move}`, `${localizedMove} 습득 불가`, `${localizedMove}を おぼえられない`);
      return { text: `${types} · ${note}`, off: knows || !can };
    }));
  }

  /** Teach the item's move to a slot. For damaging TMs on a full moveset, ask
   *  which move to forget; otherwise fall back to the simple teach. */
  private teachToSlot(itemKey: string, slot: number) {
    const move = itemDef(itemKey)?.move ?? '';
    // Battle data for the taught move — a gym TM or an HM (Fly). Status/unknown moves
    // have none, so they keep the simple append/replace teach.
    const newData = this.taught(itemKey), entry = PartySystem.get(this.registry)[slot];
    if (!entry) return;
    const current = buildFromEntry(entry).moves.map(m => m.data);
    if (newData && newData.power > 0 && current.some(m => m.name.toLowerCase() === move.toLowerCase())) {
      this.showToast(t(`${this.partyName(entry)} already knows ${move}.`, `${this.partyName(entry)}은(는) 이미 ${moveName(move)}을(를) 알고 있어요.`, `${this.partyName(entry)}は もう ${moveName(move)}を おぼえている。`), true);
      return;
    }
    if (!newData || newData.power <= 0 || current.length < 4) {
      const res = teachHM(this.registry, itemKey, slot);
      this.draw();
      this.showToast(res.message, !res.ok);
      return;
    }
    // Full moveset — let the player choose which move to forget.
    this.ask('forget', itemKey, slot, tr(`${this.partyName(entry)} wants to learn ${move}.`), current.map((m, i) => `<button class="f rowline" data-id="pick:${i}" data-do="pick" data-arg="${i}"><span class="chip" style="${chipTone(m.type)}">${esc(typeName(m.type))}</span>
      <span class="grow"><b>${esc(tr(m.name))}</b></span><small>${esc(m.category === 'status' ? t('Status', '변화', 'へんか') : `${t('Power', '위력', 'いりょく')} ${m.power}`)}</small></button>`).join(''), tr('Which move should it forget?'));
  }

  private taught(itemKey: string): MoveData | undefined {
    const move = (itemDef(itemKey)?.move ?? '').toLowerCase();
    return TM_MOVE_DATA[move] ?? HM_MOVE_DATA[move];
  }

  /** Store the chosen moveset on the party entry (overrides the auto-derived set). */
  private forget(itemKey: string, slot: number, index: number): void {
    const party = PartySystem.get(this.registry), e = party[slot], data = this.taught(itemKey);
    if (!e || !data) return;
    const next = buildFromEntry(e).moves.map(m => m.data), lost = next[index]?.name ?? '', move = itemDef(itemKey)?.move ?? '';
    next[index] = data;
    e.battleMoves = next.slice(0, 4);
    e.moves = e.battleMoves.map(m => m.name);   // keep the display list in sync
    PartySystem.set(this.registry, party);
    this.draw();
    this.showToast(t(`${this.partyName(e)} forgot ${lost} and learned ${move}!`, `${this.partyName(e)}은(는) ${moveName(lost)}을(를) 잊고 ${moveName(move)}을(를) 배웠다!`, `${this.partyName(e)}は ${moveName(lost)}を わすれて ${moveName(move)}を おぼえた！`));
  }

  private partyName(entry: PartyEntry): string {
    const key = dexKeyFor(entry.spriteKey);
    const korean = entry.nameKo ?? pokeName(key, pokeNameEn(entry.name));
    const japanese = entry.nameJa ?? pokeName(key, pokeNameEn(entry.name));
    const english = entry.name.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    return t(english, korean, japanese);
  }

  private isBattleActive(): boolean {
    return this.game.scene.getScenes(false).some(s =>
      (s.scene.isActive() || s.scene.isPaused()) && s.scene.key.endsWith('BattleScene'),
    );
  }

  /** Enrich old saves without requiring the player to recapture anything. The
   * official Korean name lives on PokeAPI's species record, while battle data
   * supplies the primary ability. Failures are harmless when playing offline. */
  private async hydratePartyMetadata(): Promise<void> {
    const party = PartySystem.get(this.registry);
    let changed = false;
    await Promise.all(party.map(async entry => {
      const key = dexKeyFor(entry.spriteKey);
      const local = dexEntry(key);
      if (!entry.ability) {
        const ability = findForm(entry.spriteKey)?.ability ?? local?.ability;
        if (ability) { entry.ability = ability; changed = true; }
      }
      if (!entry.caughtAt || /^Evolve\b/i.test(entry.caughtAt)) {
        const inferredOrigin = caughtOriginForDexKey(key);
        if (inferredOrigin) { entry.caughtAt = inferredOrigin; changed = true; }
      }

      const officialId = key.match(/^api-(\d+)$/)?.[1];
      if (!officialId) return;
      if (!entry.ability) try {
        const battle = await fetchPokemon(Number(officialId));
        if (battle.ability) { entry.ability = battle.ability; changed = true; }
      } catch { /* offline: retain the local dictionary / English fallback */ }
      if (!entry.nameKo || !entry.nameJa) try {
        const species = await fetchPokemonSpeciesInfo(Number(officialId));
        if (species.nameKo) { entry.nameKo = species.nameKo; changed = true; }
        if (species.nameJa) { entry.nameJa = species.nameJa; changed = true; }
      } catch { /* offline: retain the local dictionary / English fallback */ }

      if (entry.ability && (!entry.abilityKo || !entry.abilityJa)) {
        try {
          const localized = await fetchPokemonAbilityInfo(entry.ability);
          if (localized.nameKo) { entry.abilityKo = localized.nameKo; changed = true; }
          if (localized.nameJa) { entry.abilityJa = localized.nameJa; changed = true; }
        } catch { /* local ability dictionary remains available offline */ }
      }
    }));

    if (!changed) return;
    PartySystem.set(this.registry, party);
    if (this.scene.isActive() && !this.pending && !this.closing) this.draw();
  }


  private showToast(msg: string, bad = false) {
    msg = tr(msg);
    this.sheet.toast(msg, bad);
  }

  private closeMenu(playSound = true) {
    if (this.closing) return;
    this.closing = true;
    if (playSound) sfxCancel(this);
    this.sheet.leave(() => this.scene.stop('MenuScene'));
  }
}
