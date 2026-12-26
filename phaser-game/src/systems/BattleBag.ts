import type Phaser from 'phaser';
import { t, tr } from './i18n';
import { ITEMS, Inventory, itemDef, itemDescription, itemName, type ItemDef } from './Items';
import { Sheet, addStyle, backButton, esc, itemPage, keys } from './GameUi';
import { itemArt } from './ItemArt';
import { sortBattleBagItems } from './ProductionUi';

// The bag as it opens in battle: only what can be used this turn, with the same
// shelves and pictures as the bag in the menu.
const MEDICINE = ['heal', 'status', 'ppheal', 'revive'];
let lastTab = 'all';

export function openBattleBag(scene: Phaser.Scene, opts: { balls: boolean; pick(key: string): void; back(): void }): void {
  addStyle('bb-style', '.gu.battle .gu-bg{background:linear-gradient(90deg,rgba(9,16,29,.93),rgba(11,20,35,.84) 60%,rgba(12,24,38,.72))}');
  let tab = opts.balls ? lastTab : 'heal', chosen = '';
  const reg = scene.registry;
  const stock = (which = tab): ItemDef[] => {
    const inv = Inventory.all(reg);
    return sortBattleBagItems(ITEMS.filter(d => (inv[d.key] ?? 0) > 0 && ((which !== 'heal' && opts.balls && d.category === 'ball') || (which !== 'ball' && MEDICINE.includes(d.category)))));
  };
  const info = () => {
    const def = itemDef(chosen);
    if (!def) return '';
    return `<div class="hero">${itemArt(scene, def)}</div><h2>${esc(itemName(def))}</h2><div class="rest gu-scroll"><p>${esc(itemDescription(def))}</p></div>
      <button class="f gu-btn main" data-id="use" data-do="row" data-arg="${esc(def.key)}">${esc(def.category === 'ball' ? t('Throw', '던지기', 'なげる') : t('Choose a Pokémon', '포켓몬 고르기', 'ポケモンを えらぶ'))}</button>`;
  };
  const draw = (focus?: string) => {
    const inv = Inventory.all(reg), items = stock();
    if (!items.some(d => d.key === chosen)) chosen = items[0]?.key ?? '';
    const tabs: [string, string][] = opts.balls
      ? [['all', t('Everything', '전체', 'すべて')], ['ball', t('Balls', '볼', 'ボール')], ['heal', t('Healing', '회복', 'かいふく')]]
      : [['heal', t('Healing', '회복', 'かいふく')]];
    sheet.show(`<header class="gu-head">${backButton(t('Back', '돌아가기', 'もどる'))}<div class="grow"><h1>${esc(t('Bag', '가방', 'バッグ'))}</h1></div></header>
      ${itemPage(tabs, tab, items.map(d => ({ id: d.key, art: itemArt(scene, d), name: itemName(d), end: `×${inv[d.key]}` })), tr('No usable items in the bag.'), info())}
      <footer class="gu-foot"><span class="grow"></span>${keys(['↑ ↓', t('Move', '이동', 'いどう')], ['Enter', t('Use', '사용', 'つかう')], ['Esc', t('Back', '돌아가기', 'もどる')])}</footer>`, focus);
  };
  let closed = false;
  const close = (then: () => void) => { if (closed) return; closed = true; sheet.drop(); then(); };
  const sheet = new Sheet(scene, {
    act: (what, arg) => {
      if (what === 'tab') { tab = lastTab = arg; chosen = ''; draw(`tab:${arg}`); }
      else if (what === 'row') close(() => opts.pick(arg));
    },
    focus: id => { if (!id.startsWith('row:') || id.slice(4) === chosen) return; chosen = id.slice(4); sheet.part('.gi-info', info()); },
    back: () => close(opts.back),
  }, t('Bag', '가방', 'バッグ'));
  sheet.root.classList.add('battle');
  draw();
}

/** A question that must be answered before the battle goes on. */
export function askInBattle(scene: Phaser.Scene, title: string, body: string, answers: [string, () => void][]): void {
  addStyle('bb-ask', '.gu.ask .gu-bg{background:none;backdrop-filter:none;-webkit-backdrop-filter:none}.bb-ask{display:grid;grid-template-columns:1fr 1fr;gap:10u;margin-top:6u}');
  let done = false;
  const sheet = new Sheet(scene, {
    act: (_what, arg) => { if (done) return; done = true; sheet.drop(); answers[Number(arg)][1](); },
    back: () => { /* it has to be answered */ },
  }, title);
  sheet.root.classList.add('ask');
  sheet.show('');
  sheet.open(`<h2>${esc(title)}</h2><p>${esc(body)}</p><div class="bb-ask">${answers.map(([label], i) => `<button class="f gu-btn${i ? '' : ' main'}"${i ? '' : ' data-first'} data-id="a${i}" data-do="answer" data-arg="${i}">${esc(label)}</button>`).join('')}</div>`);
}
