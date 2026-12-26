import type Phaser from 'phaser';
import { TYPE_COLORS } from '../data/StarterData';
import { LINE } from './FieldGlyphs';
import { typeName } from './i18n';
import { isTouchDevice } from './TouchControls';
import { sfxCancel, sfxConfirm, sfxMove } from './UiSfx';

// ── Full-screen sheets ───────────────────────────────────────────────────────
// The menu and the shop are pages, not canvas drawings: real text at the
// screen's own resolution, native scrolling, and one set of rules for keyboard,
// mouse and touch. A Sheet owns the page and its focus; the scene owns the game.
//
// Lengths are written in `u`: 1u is one pixel of the 1280×720 frame, but never
// so small that a phone's text drops below a readable size.

const css = String.raw;
const STYLE = css`
.gu{position:fixed;z-index:20000;overflow:hidden;color:#f7efdc;font:500 17u/1.45 "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;
  --ink:#0d1522;--cream:#f5ead2;--gold:#e6bc56;--red:#cc4430;--jade:#6cc9b6;--soft:#c3cad6;--rule:rgba(245,234,210,.16);
  word-break:keep-all;overflow-wrap:anywhere;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.gu *{box-sizing:border-box}
:where(.gu) button{all:unset;box-sizing:border-box;cursor:pointer;touch-action:manipulation}
.gu-bg{position:absolute;inset:0;background:linear-gradient(105deg,rgba(8,14,26,.95),rgba(12,22,38,.90) 56%,rgba(16,32,50,.84));animation:gu-fade .2s both}
.gu.blur .gu-bg{background:linear-gradient(105deg,rgba(8,14,26,.96),rgba(12,23,39,.92) 56%,rgba(16,32,50,.86))}
.gu-page{position:absolute;inset:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:20u;
  padding:max(30u,env(safe-area-inset-top)) max(52u,env(safe-area-inset-right)) max(22u,env(safe-area-inset-bottom)) max(52u,env(safe-area-inset-left))}
.gu.low .gu-page{gap:12u;padding-top:max(16u,env(safe-area-inset-top));padding-bottom:max(12u,env(safe-area-inset-bottom));padding-left:max(30u,env(safe-area-inset-left));padding-right:max(30u,env(safe-area-inset-right))}
.gu.leave{pointer-events:none}.gu.leave .gu-bg,.gu.leave .gu-page,.gu.leave .gu-modal{transition:opacity .15s;opacity:0}
.gu h1,.gu h2{margin:0;font-family:"Nanum Myeongjo","AppleMyungjo","Noto Serif KR","Batang",serif;font-weight:800;line-height:1.2}
.gu h1{font-size:34u}.gu h2{font-size:28u}.gu p{margin:0}
.gu h2.num{font-family:inherit}
.gu.low h1{font-size:27u}.gu.low h2{font-size:24u}
.gu small,.gu .dim{color:var(--soft);font-size:14.5u}
.gu .num{font-variant-numeric:tabular-nums}
.gu-head{display:flex;align-items:center;gap:20u;min-height:44u}
.gu-head .grow{flex:1;min-width:0}
.gu-stat{text-align:right;line-height:1.25;white-space:nowrap}
.gu-stat b{display:block;font-size:22u;font-weight:700}.gu-stat small{font-size:13.5u}
.gu-back{display:grid!important;place-items:center;width:44u;height:44u;border-radius:50%;background:rgba(245,234,210,.12);color:var(--cream);flex:none}
.gu.touch .gu-back{min-width:44px;min-height:44px}
.gu-back svg{width:22u;height:22u}
.gu-foot{display:flex;align-items:center;gap:26u;min-height:26u;color:var(--soft);font-size:14.5u}
.gu-foot .grow{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gu-foot kbd{font:600 13u/1 system-ui,sans-serif;color:var(--ink);background:var(--soft);border-radius:5u;padding:4u 7u;margin-right:7u;display:inline-block}
.gu.touch .keys{display:none}
.gu .f{position:relative;transition:background .12s,color .12s,transform .16s cubic-bezier(.2,.9,.3,1)}
.gu .f.on{background:var(--cream);color:var(--ink)}
.gu .f.on small,.gu .f.on .dim{color:#5b5647}
.gu .f[aria-disabled=true]:not(.on){opacity:.5}
.gu-scroll{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:rgba(245,234,210,.32) transparent;min-height:0}
.gu-btn{display:flex!important;align-items:center;justify-content:center;gap:10u;min-height:50u;padding:8u 22u!important;border-radius:10u;font-weight:700;background:rgba(245,234,210,.13);text-align:center}
.gu.low .gu-btn{min-height:46u}
.gu.touch .gu-btn{min-height:max(46u,42px)}
.gu-btn.main{background:var(--red);color:#fff8ea}
.gu-btn.main.on{background:var(--cream);color:var(--ink)}
.gu-btn[aria-disabled=true]{background:rgba(245,234,210,.07)!important;color:var(--soft)!important}
.gu .chip{display:inline-block;min-width:54u;padding:1.5u 9u;border-radius:4u;font-size:13.5u;font-weight:700;text-align:center;color:var(--t,#fff);background:var(--c);margin-right:5u}
.gu .bar{display:block;height:7u;border-radius:4u;background:rgba(0,0,0,.42);overflow:hidden}
.gu .bar i{display:block;height:100%;border-radius:inherit;background:var(--c);transition:width .3s}
.gu .on .bar{background:rgba(13,21,34,.22)}
.gu .ia{display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 2u 3u rgba(0,0,0,.38))}
.gu .ia-e{display:grid;place-items:center;font-size:26u}
.gu-toast{position:absolute;left:50%;bottom:58u;transform:translate(-50%,0);max-width:80%;padding:12u 26u;border-radius:8u;background:var(--cream);color:var(--ink);font-weight:700;text-align:center;
  box-shadow:0 10u 34u rgba(0,0,0,.45);animation:gu-up .24s cubic-bezier(.2,.9,.3,1) both;z-index:9;pointer-events:none}
.gu-toast.bad{background:#5d211d;color:#ffe9df}
.gu-modal{position:absolute;inset:0;display:grid;place-items:center;background:rgba(6,10,18,.74);z-index:5;animation:gu-fade .14s both}
.gu-card{width:min(620u,90%);max-height:90%;display:flex;flex-direction:column;gap:14u;padding:26u 28u;border-radius:14u;background:#16243a;box-shadow:0 24u 70u rgba(0,0,0,.5);animation:gu-up .22s cubic-bezier(.2,.9,.3,1) both}
.gu.low .gu-card{padding:18u 22u;gap:10u;max-height:95%}
.gu .rowline{display:flex!important;align-items:center;gap:14u;width:100%;padding:7u 14u!important;border-radius:9u;min-height:58u}
.gu.low .rowline{min-height:50u;padding:4u 12u!important}
.gu.touch .rowline{min-height:max(50u,44px)}
.gu .rowline .grow{flex:1;min-width:0}.gu .rowline b{display:block;font-weight:700;line-height:1.3}.gu .rowline small{display:block;line-height:1.35}
.gu .pic{width:48u;height:48u;flex:none;object-fit:contain}
.gu .enter{animation:gu-in .34s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(var(--i,0)*24ms)}
@keyframes gu-fade{from{opacity:0}}
@keyframes gu-up{from{opacity:0;translate:0 16px}}
@keyframes gu-in{from{opacity:0;translate:22px 0}}
@media (prefers-reduced-motion:reduce){.gu *,.gu{animation-duration:.01ms!important;transition-duration:.01ms!important;animation-delay:0s!important}}

/* Item pages: categories, list, the chosen thing */
.gi{display:grid;grid-template-columns:168u minmax(0,1fr) 352u;gap:30u;min-height:0}
.gu.low .gi{grid-template-columns:136u minmax(0,1fr) 312u;gap:18u}
.gi-tabs{display:flex;flex-direction:column;gap:3u}
.gi-tabs button{padding:10u 14u;border-radius:8u;color:var(--soft);font-weight:600;white-space:nowrap}
.gu.low .gi-tabs button{padding:7u 12u}
.gu.touch .gi-tabs button{min-height:42px;display:flex!important;align-items:center}
.gi-tabs .cur{color:var(--cream);box-shadow:inset 3u 0 0 var(--red)}
.gi-list{display:flex;flex-direction:column;gap:2u;padding:0 8u 18u 0;-webkit-mask:linear-gradient(#000 calc(100% - 26u),transparent);mask:linear-gradient(#000 calc(100% - 26u),transparent)}
.gi-list .rowline{flex:none;min-height:56u;border-radius:9u}
.gi-list .art{width:42u;height:42u;flex:none}
.gi-list .end{text-align:right;white-space:nowrap;font-weight:700}
.gi-info{display:flex;flex-direction:column;gap:12u;min-height:0;padding-left:30u;border-left:1px solid var(--rule)}
.gu.low .gi-info{gap:8u;padding-left:18u}
.gi-info .hero{height:168u;display:grid;place-items:center;background:radial-gradient(closest-side,rgba(245,234,210,.24),transparent)}
.gi-info .hero>*{width:128u;height:128u}
.gu.low .gi-info .hero{height:92u}.gu.low .gi-info .hero>*{width:80u;height:80u}
.gi-info .rest{flex:1;min-height:0}
.gi-none{display:grid;place-items:center;height:100%;color:var(--soft);text-align:center}
`;

/** Add a stylesheet once. Bare lengths such as 12u or 1.5u become multiples of --u. */
export function addStyle(id: string, text: string): void {
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = text.replace(/(^|[\s:(,-])(\d*\.?\d+)u(?![\w-])/g, (_m, a: string, n: string) => a === '-' ? `calc(var(--u)*-${n})` : `${a}calc(var(--u)*${n})`);
  document.head.appendChild(style);
}

/** Where a page sits and how big one unit is. A phone gives it the whole screen;
 *  a desktop keeps it on the game picture. */
export function screenFrame(scene: Phaser.Scene): { left: number; top: number; width: number; height: number; u: number } {
  const r = isTouch() ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : scene.game.canvas.getBoundingClientRect();
  const u = Math.max(Math.min(r.width / 1280, r.height / 720), Math.min(r.height / 480, r.width / 940, 1));
  return { left: r.left, top: r.top, width: r.width, height: r.height, u };
}

/** A see-through layer over the game that lives as long as its scene and steps
 *  aside while the scene is paused. Only elements that ask for it take taps. */
export function overlay(scene: Phaser.Scene, cls: string, z: number): HTMLDivElement {
  const box = document.createElement('div');
  box.className = `${cls}${isTouch() ? ' touch' : ''}`;
  let away = false;
  const fit = () => { const f = screenFrame(scene); box.style.cssText = `position:fixed;pointer-events:none;overflow:hidden;z-index:${z};left:${f.left}px;top:${f.top}px;width:${f.width}px;height:${f.height}px;--u:${f.u.toFixed(4)}px;${away ? 'display:none' : ''}`; };
  const hide = () => { away = true; fit(); }, show = () => { away = false; fit(); };
  (document.fullscreenElement ?? document.body).appendChild(box);
  fit();
  window.addEventListener('resize', fit);
  scene.events.on('pause', hide).on('sleep', hide).on('resume', show).on('wake', show);
  scene.events.once('shutdown', () => { window.removeEventListener('resize', fit); scene.events.off('pause', hide).off('sleep', hide).off('resume', show).off('wake', show); box.remove(); });
  return box;
}

const isTouch = (): boolean => isTouchDevice();
export const esc = (s: string): string => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const typeHex = (type: string | undefined): string => `#${((TYPE_COLORS as Record<string, number>)[type ?? ''] ?? 0x6b7a90).toString(16).padStart(6, '0')}`;
const PALE = new Set(['electric', 'ice', 'fairy', 'ground', 'flying', 'normal', 'bug', 'steel']);
export const chipTone = (type: string | undefined): string => `--c:${typeHex(type)}${PALE.has(type ?? '') ? ';--t:#10151f' : ''}`;
export const chips = (types: Array<string | undefined>): string => types.filter((x): x is string => !!x).map(x => `<span class="chip" style="${chipTone(x)}">${esc(typeName(x))}</span>`).join('');
export const bar = (ratio: number, color?: string): string => {
  const r = Math.max(0, Math.min(1, ratio || 0));
  return `<span class="bar"><i style="width:${(r * 100).toFixed(1)}%;--c:${color ?? (r > 0.5 ? '#57c26c' : r > 0.25 ? '#e8b448' : '#dc5140')}"></i></span>`;
};
export const GLYPH = {
  back: LINE('<path d="M14.5 5 7.5 12l7 7"/>'),
  bag: LINE('<path d="M5 9h14l1 11H4zM8.5 9V7a3.5 3.5 0 0 1 7 0v2M9 13.5h6"/>'),
  map: LINE('<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>'),
  dex: LINE('<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-1h12M9 7.5h6M9 11h4"/>'),
  quest: LINE('<path d="M6 3h12v18l-6-3.5L6 21zM9.5 8h5M9.5 11.5h5"/>'),
  badge: LINE('<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7M12 6.5v5M9.5 9h5"/>'),
  mapae: LINE('<circle cx="12" cy="14" r="7"/><path d="M12 7V3M10 3h4M9 15c1-3 5-3 6 0M10 12h4"/>'),
  craft: LINE('<path d="m14 6 4 4M4 20l9.5-9.5M12 4l8 8-3 1-6-6z"/>'),
  save: LINE('<path d="M5 4h11l3 3v13H5zM8.5 4v5h6V4M8 20v-6h8v6"/>'),
  rank: LINE('<path d="M4 20v-7h5v7M9 20V7h6v13M15 20v-9h5v9"/>'),
  auto: LINE('<path d="M19 12a7 7 0 1 1-2.5-5.4M19 4v4h-4"/>'),
};

/** Hide or show the phone's on-screen controls as a whole. */
export function setDeckAway(away: boolean): void { const el = document.getElementById('deck'); if (el) el.style.visibility = away ? 'hidden' : ''; document.body.classList.toggle('deck-away', away); }

type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: Record<number, Dir> = { 38: 'up', 40: 'down', 37: 'left', 39: 'right', 87: 'up', 83: 'down', 65: 'left', 68: 'right' };
const OK = new Set([13, 32, 90]), BACK = new Set([27, 66, 88, 8]);

export interface SheetHooks {
  /** A button was chosen: `do` is its data-do, `arg` its data-arg. */
  act(what: string, arg: string): void;
  focus?(id: string, arg: string): void;
  back(): void;
  /** Return true to use a direction key yourself (a quantity stepper, say). */
  key?(dir: Dir, id: string): boolean;
  /** Any other key; return true if it was used. */
  other?(code: number): boolean;
}

export class Sheet {
  readonly root = document.createElement('div');
  private readonly page = document.createElement('div');
  private modal: HTMLDivElement | null = null;
  private under = '';
  private at = '';
  private hidden = false;
  private dead = false;
  private wasTouch = false;

  constructor(private readonly scene: Phaser.Scene, private readonly hooks: SheetHooks, label: string) {
    addStyle('gu-style', STYLE);
    this.root.className = `gu${isTouch() ? ' touch' : ' blur'}`;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', label);
    this.root.innerHTML = '<div class="gu-bg"></div>';
    this.page.className = 'gu-page';
    this.root.appendChild(this.page);
    (document.fullscreenElement ?? document.body).appendChild(this.root);
    this.deck(true);
    this.fit();
    window.addEventListener('resize', this.fit);
    window.addEventListener('keydown', this.onKey, true);
    this.root.addEventListener('pointerdown', e => { this.wasTouch = e.pointerType !== 'mouse'; });
    this.root.addEventListener('pointerover', this.onHover);
    this.root.addEventListener('click', this.onClick);
    scene.events.once('shutdown', () => this.drop());
  }

  /** The phone's stick and buttons belong to the world, so they step back with it. */
  private deck(away: boolean): void { setDeckAway(away); }

  private fit = (): void => {
    const r = screenFrame(this.scene), u = r.u;
    this.root.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;--u:${u.toFixed(4)}px;${this.hidden ? 'display:none' : ''}`;
    this.root.classList.toggle('low', r.height / u < 620);
  };

  /** Fill the page. Focus stays on the same item when it still exists. */
  show(html: string, focus?: string): void {
    const keep = this.scrollKeep();
    this.page.innerHTML = html;
    keep();
    this.restore(focus ?? this.at);
  }

  /** Replace one part of the page, leaving scroll and focus alone. */
  part(selector: string, html: string): void {
    const el = this.root.querySelector(selector);
    if (!el) return;
    el.innerHTML = html;
    this.mark();
  }

  open(html: string, focus?: string): void {
    if (!this.modal) this.under = this.at;
    this.modal?.remove();
    this.modal = document.createElement('div');
    this.modal.className = 'gu-modal';
    this.modal.innerHTML = `<div class="gu-card">${html}</div>`;
    this.modal.addEventListener('click', e => { if (e.target === this.modal) this.hooks.back(); });
    this.root.appendChild(this.modal);
    this.restore(focus ?? '');
  }

  /** @returns whether something was open. */
  shut(): boolean {
    if (!this.modal) return false;
    this.modal.remove();
    this.modal = null;
    this.restore(this.under);
    return true;
  }

  toast(text: string, bad = false): void {
    this.root.querySelectorAll('.gu-toast').forEach(el => el.remove());
    const el = document.createElement('div');
    el.className = `gu-toast${bad ? ' bad' : ''}`;
    el.setAttribute('role', 'status');
    el.textContent = text;
    this.root.appendChild(el);
    window.setTimeout(() => el.remove(), Math.min(4200, 1500 + text.length * 45));
  }

  /** Step aside for another screen, then come back exactly as it was. */
  hide(hidden: boolean): void {
    if (this.dead) return;
    this.hidden = hidden;
    this.root.style.display = hidden ? 'none' : '';
    this.deck(!hidden);
    if (!hidden) this.fit();
  }

  leave(done: () => void): void {
    this.root.classList.add('leave');
    window.removeEventListener('keydown', this.onKey, true);
    window.setTimeout(done, 150);
  }

  drop(): void {
    if (this.dead) return;
    this.dead = true;
    this.deck(false);
    window.removeEventListener('resize', this.fit);
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }

  get focused(): string { return this.at; }

  focus(id: string, quiet = true): void {
    const el = this.find(id);
    if (!el) return;
    const moved = this.at !== id;
    this.at = id;
    this.mark();
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (moved && !quiet) sfxMove(this.scene);
    this.hooks.focus?.(id, el.dataset.arg ?? '');
  }

  private scope(): HTMLElement { return this.modal ?? this.page; }
  private all(): HTMLElement[] { return [...this.scope().querySelectorAll<HTMLElement>('.f')]; }
  private find(id: string): HTMLElement | undefined { return this.all().find(el => el.dataset.id === id); }
  private mark(): void { for (const el of this.root.querySelectorAll<HTMLElement>('.f')) el.classList.toggle('on', el.dataset.id === this.at && this.scope().contains(el)); }

  private restore(id: string): void {
    const el = this.find(id) ?? this.scope().querySelector<HTMLElement>('.f[data-first]') ?? this.all()[0];
    this.at = '';
    if (el?.dataset.id) this.focus(el.dataset.id);
  }

  private scrollKeep(): () => void {
    const tops = [...this.page.querySelectorAll<HTMLElement>('[data-scroll]')].map(el => [el.dataset.scroll!, el.scrollTop] as const);
    return () => { for (const [key, top] of tops) { const el = this.page.querySelector<HTMLElement>(`[data-scroll="${key}"]`); if (el) el.scrollTop = top; } };
  }

  private onHover = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('.f');
    if (el?.dataset.id && el.dataset.id !== this.at && this.scope().contains(el)) this.focus(el.dataset.id, false);
  };

  private onClick = (e: MouseEvent): void => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
    if (!el || !this.scope().contains(el)) return;
    const id = el.dataset.id ?? '', fresh = id !== this.at;
    if (id) this.focus(id);
    // On a touch screen the first tap on a list row looks, the second one acts
    if (this.wasTouch && fresh && el.dataset.look !== undefined) { sfxMove(this.scene); return; }
    this.press(el);
  };

  private press(el: HTMLElement): void {
    if (el.getAttribute('aria-disabled') === 'true') { sfxCancel(this.scene); return; }
    if (el.dataset.do === 'back') sfxCancel(this.scene); else sfxConfirm(this.scene);
    if (el.dataset.do === 'back') this.hooks.back(); else this.hooks.act(el.dataset.do!, el.dataset.arg ?? '');
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.hidden || !this.scene.scene.isActive() || e.metaKey || e.ctrlKey || e.altKey) return;
    const code = e.keyCode || e.which, dir = DIRS[code];
    // The world underneath must not hear any of this
    e.stopImmediatePropagation();
    if (dir || OK.has(code) || BACK.has(code) || code === 9) e.preventDefault();
    if (dir) {
      if (this.hooks.key?.(dir, this.at)) { sfxMove(this.scene); return; }
      const next = this.toward(dir);
      if (next?.dataset.id) this.focus(next.dataset.id, false);
    } else if (e.repeat) return;
    else if (OK.has(code)) { const el = this.find(this.at); if (el) this.press(el); }
    else if (BACK.has(code)) { sfxCancel(this.scene); this.hooks.back(); }
    else this.hooks.other?.(code);
  };

  private toward(dir: Dir): HTMLElement | undefined {
    const from = this.find(this.at)?.getBoundingClientRect();
    if (!from) return this.all()[0];
    const across = dir === 'left' || dir === 'right', sign = dir === 'right' || dir === 'down' ? 1 : -1;
    let best: HTMLElement | undefined, least = Infinity;
    for (const el of this.all()) {
      if (el.dataset.id === this.at) continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const ahead = across ? (r.left + r.width / 2 - from.left - from.width / 2) * sign : (r.top + r.height / 2 - from.top - from.height / 2) * sign;
      const gap = across ? (sign > 0 ? r.left - from.right : from.left - r.right) : (sign > 0 ? r.top - from.bottom : from.top - r.bottom);
      if (ahead <= 1 || gap < -4) continue;
      // Up and down stay in their own column; only the top of a column leads out of it
      const beside = !across && (r.right < from.left + 2 || r.left > from.right - 2);
      if (beside && dir === 'down') continue;
      const off = across
        ? Math.max(0, r.top - from.bottom, from.top - r.bottom) * 3 + Math.abs(r.top + r.height / 2 - from.top - from.height / 2) * 0.4
        : Math.max(0, r.left - from.right, from.left - r.right) * 4 + Math.abs(r.left - from.left) * 0.2;
      // A remembered tab or row wins over its neighbours when coming from the side
      const score = Math.max(0, gap) + off - (across && el.classList.contains('cur') ? 400 : 0) + (beside ? 5000 : 0);
      if (score < least) { least = score; best = el; }
    }
    return best;
  }
}

/** Key hints for the bottom line; hidden on touch screens. */
export const keys = (...pairs: [string, string][]): string => pairs.map(([k, label]) => `<span class="keys"><kbd>${esc(k)}</kbd>${esc(label)}</span>`).join('');
export const backButton = (label: string): string => `<button class="f gu-back" data-id="back" data-do="back" aria-label="${esc(label)}">${GLYPH.back}</button>`;

export interface ItemRow { id: string; art: string; name: string; sub?: string; end?: string; off?: boolean }

/** Categories on the left, the list in the middle, the chosen thing on the right. */
export function itemPage(tabs: [string, string][], tab: string, rows: ItemRow[], none: string, info: string): string {
  return `<main class="gi"><nav class="gi-tabs">${tabs.map(([id, label]) => `<button class="f${id === tab ? ' cur' : ''}" data-id="tab:${id}" data-do="tab" data-arg="${id}">${esc(label)}</button>`).join('')}</nav>
    <div class="gi-list gu-scroll" data-scroll="list-${esc(tab)}">${rows.map((r, i) => `<button class="f rowline" ${i ? '' : 'data-first'} data-look data-id="row:${esc(r.id)}" data-do="row" data-arg="${esc(r.id)}"${r.off ? ' aria-disabled="true"' : ''}>
      <span class="art">${r.art}</span><span class="grow"><b>${esc(r.name)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>${r.end ? `<span class="end num">${r.end}</span>` : ''}</button>`).join('') || `<p class="gi-none">${esc(none)}</p>`}</div>
    <aside class="gi-info">${info}</aside></main>`;
}
