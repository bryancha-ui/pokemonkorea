/**
 * Choosing one of the party during a battle: a switch, a forced replacement after
 * a faint, the target of an item, or the slot a new catch takes over.
 */
import type Phaser from 'phaser';
import { PartySystem, type PartyEntry } from './PartySystem';
import { findForm } from '../data/StarterData';
import { dexKeyFor } from '../data/Pokedex';
import { t, tr, pokeNameEn } from './i18n';
import { Sheet, addStyle, backButton, bar, chips, esc, keys } from './GameUi';

// A duplicated faint callback must never stack two identical pickers.
const open = new WeakSet<Phaser.Scene>();

const STYLE = `
.gu.pick .gu-bg{background:linear-gradient(90deg,rgba(9,16,29,.93),rgba(11,20,35,.84) 60%,rgba(12,24,38,.72))}
.pk6{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:minmax(0,132u);gap:12u 18u;align-content:center;min-height:0}
.gu.low .pk6{grid-auto-rows:minmax(0,100u);gap:7u 12u}
.pk6 .rowline{min-height:0!important;height:100%;padding:8u 20u!important;border-radius:14u;background:rgba(245,234,210,.07)}
.gu.low .pk6 .rowline{padding:5u 14u!important}
.pk6 .pic{width:98u;height:98u;filter:drop-shadow(0 7u 8u rgba(0,0,0,.45))}.gu.low .pk6 .pic{width:76u;height:76u}
.pk6 .rowline b{font-size:21u;display:flex;align-items:baseline;gap:10u}.pk6 .rowline b small{font-size:15u}
.pk6 .line{display:flex;align-items:center;gap:12u;margin-top:7u}.pk6 .line .bar{flex:1}
.pk6 .tag{color:var(--gold);font-weight:700}.pk6 .on .tag{color:var(--red)}
.pk6 .down .pic{filter:grayscale(1) brightness(.7)}
.pk6 .none{border-radius:14u;border:1.5u dashed rgba(195,202,214,.2)}
.pk-yes{display:grid;grid-template-columns:1fr 1fr;gap:10u}`;

export function openSwitchPanel(
  scene:        Phaser.Scene,
  activeSlot:   number,
  onCancel:     () => void,
  onSelect:     (slotIdx: number) => void,
  allowCancel = true,    // false = forced switch (e.g. after a faint): no escape
  // Which rows are selectable. Default = switch rules (a healthy, benched Pokémon).
  // Item targeting passes its own (e.g. Revive → only fainted slots).
  canSelectFn?: (entry: PartyEntry, idx: number) => boolean,
  title = 'Choose a Pokémon',
) {
  if (open.has(scene)) return;
  open.add(scene);
  addStyle('pk6-style', STYLE);
  const party = PartySystem.get(scene.sys.game.registry).slice(0, 6);
  // Voluntary battle switches ask once more. Item targets, full-party capture
  // swaps and forced replacements keep their own flows.
  const confirm = allowCancel && activeSlot >= 0 && !canSelectFn && title === 'Choose a Pokémon';
  const usable = (e: PartyEntry, i: number) => canSelectFn ? canSelectFn(e, i) : i !== activeSlot && e.hp > 0;
  const named = (e: PartyEntry) => pokeNameEn(e.name);
  let closed = false, asking = -1;

  const close = (then: () => void) => {
    if (closed) return;
    closed = true;
    open.delete(scene);
    sheet.drop();
    then();
  };
  const row = (e: PartyEntry, i: number, first: number) => {
    const art = findForm(e.spriteKey)?.data.spriteUrl || e.spriteUrl || `assets/dex/${dexKeyFor(e.spriteKey)}.png`;
    const tag = i === activeSlot ? t('In battle', '출전 중', 'せんとうちゅう') : e.hp <= 0 ? t('Fainted', '기절', 'ひんし') : '';
    return `<button class="f rowline enter${e.hp <= 0 ? ' down' : ''}" style="--i:${i}"${i === first ? ' data-first' : ''} data-id="mon:${i}" data-do="mon" data-arg="${i}"${usable(e, i) ? '' : ' aria-disabled="true"'}>
      <img class="pic" alt="" draggable="false" src="${esc(art)}"><span class="grow"><b>${esc(named(e))}<small>Lv.${e.level}</small></b>
      <span>${chips([e.type1, e.type2])}${tag ? `<span class="tag">${esc(tag)}</span>` : ''}</span>
      <span class="line">${bar(e.hp / Math.max(1, e.maxHp))}<span class="num">${e.hp}/${e.maxHp}</span></span></span></button>`;
  };

  const sheet = new Sheet(scene, {
    act: (what, arg) => {
      if (what === 'no') { asking = -1; sheet.shut(); return; }
      if (what === 'yes') { const slot = asking; close(() => onSelect(slot)); return; }
      const slot = Number(arg), entry = party[slot];
      if (!entry || !usable(entry, slot)) return;
      if (!confirm) { close(() => onSelect(slot)); return; }
      asking = slot;
      const name = named(entry);
      sheet.open(`<h2>${esc(t(`Switch to ${name}?`, `${name}(으)로 교체하시겠습니까?`, `${name}に いれかえますか？`))}</h2><div class="pk-yes">
        <button class="f gu-btn main" data-first data-id="yes" data-do="yes">${esc(t('Yes', '예', 'はい'))}</button><button class="f gu-btn" data-id="no" data-do="no">${esc(t('No', '아니요', 'いいえ'))}</button></div>`);
    },
    back: () => {
      if (asking >= 0) { asking = -1; sheet.shut(); return; }
      if (allowCancel) close(onCancel);
    },
  }, tr(title));
  sheet.root.classList.add('pick');
  scene.events.once('shutdown', () => { closed = true; open.delete(scene); });

  const first = party.findIndex(usable);
  sheet.show(`<header class="gu-head">${allowCancel ? backButton(t('Back', '돌아가기', 'もどる')) : ''}<div class="grow"><h1>${esc(tr(title))}</h1></div></header>
    <main class="pk6">${party.map((e, i) => row(e, i, first)).join('')}${Array.from({ length: 6 - party.length }, () => '<span class="none"></span>').join('')}</main>
    <footer class="gu-foot"><span class="grow"></span>${keys(['↑ ↓ ← →', t('Move', '이동', 'いどう')], ['Enter', t('Choose', '선택', 'えらぶ')], ...(allowCancel ? [['Esc', t('Back', '돌아가기', 'もどる')] as [string, string]] : []))}</footer>`);
}
