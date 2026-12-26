import Phaser from 'phaser';
import { pushBgm, popBgm } from '../systems/Music';
import { ITEMS, ItemDef, Inventory, formatMoney, itemDef, itemDescription, itemName } from '../systems/Items';
import { t, tr } from '../systems/i18n';
import { SaveManager } from '../utils/SaveManager';
import { Sheet, backButton, esc, itemPage, keys } from '../systems/GameUi';
import { itemArt } from '../systems/ItemArt';
import { sfxItemGet } from '../systems/UiSfx';

/** Default stock sold in town marts. */
export const DEFAULT_MART_STOCK = [
  'potion', 'superpotion', 'hyperpotion', 'maxpotion',
  'antidote', 'paralyzeheal', 'fullheal', 'revive',
  'ether', 'elixir', 'pokeball', 'greatball', 'ultraball',
  'oranberry', 'sitrusberry', 'lumberry', 'leftovers',
  'focussash', 'shellbell', 'muscleband', 'wiseglasses', 'rockyhelmet', 'quickclaw',
];

const STYLE = String.raw`
.sh-qty{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;text-align:center}
.sh-qty button{width:2.9em!important;height:2.9em;border-radius:50%;display:grid!important;place-items:center;background:rgba(245,234,210,.13);font-weight:700}
.sh-qty b{font-size:1.75em;line-height:1.1}
.sh-sum{display:grid;grid-template-columns:1fr auto;gap:.15em 1em;color:var(--soft)}
.sh-sum b{color:var(--cream);text-align:right}.sh-sum .total{font-size:1.25em;color:var(--gold)}.sh-sum .short{color:#ff9a86}
.sh-more{display:flex;gap:8px}.sh-more button{flex:1;padding:.35em 0!important;border-radius:7px;text-align:center;background:rgba(245,234,210,.08);font-weight:600;font-size:.88em}
`;

export class ShopScene extends Phaser.Scene {
  private parentKey = 'CapitolCityScene';
  private stock: string[] = DEFAULT_MART_STOCK;
  private shopTitle = '🏪  POKÉ MART';
  private sheet!: Sheet;
  private goods: ItemDef[] = [];
  private tab = 'all';
  private chosen = '';
  private qty = 1;
  private closing = false;

  constructor() { super('ShopScene'); }

  init(data: { parentKey?: string; stock?: string[]; title?: string }) {
    this.parentKey = data.parentKey ?? 'CapitolCityScene';
    this.stock = (data.stock && data.stock.length) ? data.stock : DEFAULT_MART_STOCK;
    this.shopTitle = data.title ?? '🏪  POKÉ MART';
  }

  create() {
    // This scene instance is reused across every shop, so start clean each visit
    this.closing = false; this.tab = 'all'; this.qty = 1;
    pushBgm(this, 'mart');   // remember the city track so it resumes when the shop closes
    this.scene.bringToTop();
    Inventory.ensureInit(this.registry);
    this.goods = this.stock.map(key => ITEMS.find(it => it.key === key)).filter((d): d is ItemDef => !!d);
    this.chosen = this.goods[0]?.key ?? '';
    if (!document.getElementById('sh-style')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'sh-style', textContent: STYLE }));
    this.sheet = new Sheet(this, {
      act: (what, arg) => this.act(what, arg),
      focus: id => {
        if (!id.startsWith('row:') || id.slice(4) === this.chosen) return;
        this.chosen = id.slice(4); this.qty = 1;
        this.sheet.part('.gi-info', this.info());
      },
      back: () => this.close(),
      // Left and right on the counter change how many; up and down still move
      key: (dir, id) => {
        if (id !== 'buy' && id !== 'qty') return false;
        if (dir === 'left' && this.qty === 1) { this.sheet.focus(`row:${this.chosen}`); return true; }
        if (dir !== 'left' && dir !== 'right') return false;
        this.count(dir === 'right' ? 1 : -1);
        return true;
      },
      other: code => { if (code === 81) this.count(-10); else if (code === 69) this.count(10); return true; },
    }, this.title());
    this.draw(`row:${this.chosen}`);
  }

  private title(): string { return tr(this.shopTitle).replace(/^[^\p{L}\p{N}]+/u, ''); }

  private tabs(): [string, string][] {
    const groups: [string, string, string[]][] = [
      ['heal', t('Healing', '회복', 'かいふく'), ['heal', 'status', 'revive', 'ppheal']],
      ['ball', t('Balls', '볼', 'ボール'), ['ball']],
      ['held', t('Held items', '지닌 물건', 'もちもの'), ['held']],
      ['hm', t('Machines', '기술머신', 'わざマシン'), ['hm']],
      ['souvenir', t('Souvenirs', '기념품', 'おみやげ'), ['souvenir', 'evolution', 'key']],
    ];
    const used = groups.filter(([, , cats]) => this.goods.some(d => cats.includes(d.category)));
    return [['all', t('Everything', '전체', 'すべて')], ...(used.length > 1 ? used.map(([id, label]) => [id, label] as [string, string]) : [])];
  }

  private listed(): ItemDef[] {
    const cats: Record<string, string[]> = { heal: ['heal', 'status', 'revive', 'ppheal'], ball: ['ball'], held: ['held'], hm: ['hm'], souvenir: ['souvenir', 'evolution', 'key'] };
    return this.tab === 'all' ? this.goods : this.goods.filter(d => cats[this.tab]?.includes(d.category));
  }

  /** The most of this the player could take home now. Machines last forever, so one is enough. */
  private most(def: ItemDef): number {
    const have = Inventory.count(this.registry, def.key);
    if (def.category === 'hm') return have ? 0 : def.price <= Inventory.money(this.registry) ? 1 : 0;
    return Math.min(99, def.price > 0 ? Math.floor(Inventory.money(this.registry) / def.price) : 99);
  }

  private count(by: number): void {
    const def = itemDef(this.chosen);
    if (!def) return;
    const most = Math.max(1, this.most(def)), step = this.qty + by;
    // One past either end wraps round, so a single tap reaches the most you can afford
    this.qty = Math.abs(by) === 1 && step > most ? 1 : Math.abs(by) === 1 && step < 1 ? most : Phaser.Math.Clamp(step, 1, most);
    this.sheet.part('.gi-info', this.info());
  }

  private draw(focus?: string): void {
    const money = Inventory.money(this.registry), list = this.listed();
    const rows = list.map(def => {
      const have = Inventory.count(this.registry, def.key), owned = def.category === 'hm' && have > 0;
      return {
        id: def.key, art: itemArt(this, def), name: itemName(def), off: false,
        sub: have ? t(`In bag: ${have}`, `가방에 ${have}개`, `バッグに ${have}こ`) : '',
        end: owned ? esc(t('Owned', '보유 중', 'もっている')) : `<span style="${def.price > money ? 'color:#ff9a86' : ''}">${formatMoney(def.price)}</span>`,
      };
    });
    this.sheet.show(`
      <header class="gu-head">${backButton(t('Leave the shop', '가게 나가기', 'みせを でる'))}<h1 class="grow">${esc(this.title())}</h1>
        <div class="gu-stat"><small>${esc(t('Money', '소지금', 'おこづかい'))}</small><b class="num" data-money>${formatMoney(money)}</b></div></header>
      ${itemPage(this.tabs(), this.tab, rows, t('Nothing here.', '여기에는 물건이 없어요.', 'ここには なにも ありません。'), this.info())}
      <footer class="gu-foot"><span class="grow"></span>${keys(['Enter', t('Choose', '고르기', 'えらぶ')], ['← →', t('How many', '수량', 'こすう')], ['Q E', '±10'], ['Esc', t('Leave', '나가기', 'でる')])}</footer>`, focus);
  }

  private info(): string {
    const def = itemDef(this.chosen);
    if (!def) return '';
    const money = Inventory.money(this.registry), have = Inventory.count(this.registry, def.key), most = this.most(def), total = def.price * this.qty;
    const owned = def.category === 'hm' && have > 0, can = !owned && total <= money;
    const line = (label: string, value: string, cls = '') => `<span class="${cls}">${esc(label)}</span><b class="num ${cls}">${value}</b>`;
    return `<div class="hero">${itemArt(this, def)}</div><h2>${esc(itemName(def))}</h2><p class="rest gu-scroll">${esc(itemDescription(def))}</p>
      ${owned ? '' : `${def.category === 'hm' ? '' : `<div class="sh-qty"><button class="f" data-id="less" data-do="less" aria-label="${esc(t('One fewer', '하나 빼기', 'へらす'))}">−</button>
        <b class="num">${this.qty}</b><button class="f" data-id="more" data-do="more" aria-label="${esc(t('One more', '하나 더', 'ふやす'))}">＋</button></div>
      <div class="sh-more"><button class="f" data-id="ten" data-do="ten">＋10</button><button class="f" data-id="most" data-do="most">${esc(t(`Most (${most})`, `최대 ${most}개`, `さいだい ${most}`))}</button></div>`}
      <div class="sh-sum">${line(t('Total', '합계', 'ごうけい'), formatMoney(total), 'total')}${line(t('Left after', '사고 남는 돈', 'のこり'), can ? formatMoney(money - total) : esc(t(`${formatMoney(total - money)} short`, `${formatMoney(total - money)} 부족`, `${formatMoney(total - money)} たりない`)), can ? '' : 'short')}</div>`}
      <button class="f gu-btn main" data-id="buy" data-do="buy"${can ? '' : ' aria-disabled="true"'}>${esc(owned ? t('Already owned', '이미 가지고 있어요', 'もう もっています') : can ? t(`Buy ${this.qty}`, `${this.qty}개 사기`, `${this.qty}こ かう`) : t('Not enough money', '돈이 부족해요', 'おかねが たりない'))}</button>`;
  }

  private act(what: string, arg: string): void {
    const def = itemDef(this.chosen);
    if (what === 'tab') { this.tab = arg; this.chosen = this.listed()[0]?.key ?? ''; this.qty = 1; this.draw(`tab:${arg}`); }
    else if (what === 'row') { this.chosen = arg; this.sheet.focus('buy'); }
    else if (what === 'less') this.count(-1);
    else if (what === 'more') this.count(1);
    else if (what === 'ten') this.count(10);
    else if (what === 'most' && def) { this.qty = Math.max(1, this.most(def)); this.sheet.part('.gi-info', this.info()); }
    else if (what === 'buy' && def) this.buy(def, this.qty);
  }

  private buy(def: ItemDef, qty: number) {
    const total = def.price * qty, before = Inventory.money(this.registry);
    if (!Inventory.spend(this.registry, total)) {
      this.sheet.toast(t(`Not enough money for ${qty}× ${itemName(def)}.`, `${itemName(def)} ${qty}개를 살 돈이 부족해요.`, 'おかねが たりません。'), true);
      return;
    }
    Inventory.add(this.registry, def.key, qty);
    // Let the next Bag view reveal the latest purchase
    this.registry.set('bagFocusItem', def.key);
    // A shop transaction is durable game progress. Persist it immediately so
    // closing/reloading before the next map transition cannot lose the item.
    const scene = (this.registry.get('lastScene') as string | undefined) ?? this.parentKey;
    const px = (this.registry.get('lastX') as number | undefined) ?? 0;
    const py = (this.registry.get('lastY') as number | undefined) ?? 0;
    SaveManager.save(this.registry, px, py, scene);
    this.qty = 1;
    this.draw();
    this.sheet.focus(`row:${def.key}`);
    sfxItemGet(this);
    this.sheet.toast(t(`${itemName(def)} ×${qty} is in your Bag.`, `${itemName(def)} ${qty}개를 가방에 넣었어요!`, `${itemName(def)}を ${qty}こ バッグに いれた！`));
    this.tally(before, before - total);
  }

  /** The money counts down to its new value. */
  private tally(from: number, to: number): void {
    const el = this.sheet.root.querySelector('[data-money]');
    const tick = { n: from };
    this.tweens.add({ targets: tick, n: to, duration: 420, ease: 'Cubic.easeOut', onUpdate: () => { if (el) el.textContent = formatMoney(Math.round(tick.n)); }, onComplete: () => { if (el) el.textContent = formatMoney(to); } });
  }

  private close() {
    if (this.closing) return;
    this.closing = true;
    this.sheet.leave(() => {
      popBgm(this);   // restore the city's music (the resumed parent won't re-run create)
      this.scene.stop();
      this.scene.resume(this.parentKey);
    });
  }
}
