import Phaser from 'phaser';
import { autoTranslateDisplay, t, tr } from '../systems/i18n';
import { beginSpokenLine, endConversation, endTyping } from '../systems/DialogueEmotion';
import { addStyle, esc, overlay, setDeckAway } from '../systems/GameUi';
import { isTouchDevice } from '../systems/TouchControls';
import { sfxMove } from '../systems/UiSfx';

// ── Conversation ─────────────────────────────────────────────────────────────
// Someone speaks: their name on a slip of paper, their words large on dark glass,
// the world still visible all round. The words are laid out in full before the
// first letter appears, so a line never jumps while it is being written.

const css = String.raw;
const STYLE = css`
.dg{font:600 25u/1.5 "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:#fbf5e6;word-break:keep-all;overflow-wrap:anywhere;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.dg *{box-sizing:border-box}
.dg.touch{font-size:20u}
.dg-all{position:absolute;inset:0;display:none;pointer-events:auto;touch-action:none}
.dg.touch .open~.dg-all{display:block}
.dg-box{position:absolute;z-index:1;left:50%;bottom:28u;width:min(960u,94%);margin-left:calc(min(960u,94%)/-2);min-height:158u;padding:36u 60u 26u 44u;border-radius:20u;pointer-events:auto;cursor:pointer;visibility:hidden;opacity:0;
  background:linear-gradient(180deg,rgba(16,27,45,.94),rgba(9,15,27,.97));box-shadow:inset 0 0 0 1.5u rgba(245,234,210,.26),0 14u 44u rgba(0,0,0,.42);transform:translateY(16u) scale(.985);transition:opacity .16s,transform .22s cubic-bezier(.2,.9,.3,1),visibility 0s .16s}
.dg.touch .dg-box{bottom:max(14u,env(safe-area-inset-bottom));min-height:132u;padding:28u 48u 18u 32u}
.dg-box.open{visibility:visible;opacity:1;transform:none;transition:opacity .16s,transform .22s cubic-bezier(.2,.9,.3,1)}
.dg-box.plain{padding-top:26u}
.dg-name{position:absolute;left:34u;top:-19u;padding:5u 20u 6u;border-radius:7u;background:#f5ead2;color:#131c2b;font-weight:800;font-size:.86em;line-height:1.35;transform:rotate(-.9deg);transform-origin:0 100%;box-shadow:0 5u 14u rgba(0,0,0,.32);white-space:nowrap}
.dg-name:empty{display:none}
.dg-name.in{animation:dg-name .3s cubic-bezier(.2,.9,.3,1) both}
.dg-text{margin:0;white-space:pre-line;min-height:3em}
.dg-text u{text-decoration:none;visibility:hidden}
.dg-ruler{position:absolute;visibility:hidden;left:0;top:0;margin:0;white-space:pre-line;pointer-events:none}
.dg-next{position:absolute;right:26u;bottom:20u;width:19u;height:14u;background:#e8674f;clip-path:polygon(0 0,100% 0,50% 100%);opacity:0}
.dg-next.on{opacity:1;animation:dg-next .9s ease-in-out infinite alternate}
.dg-next.last{clip-path:none;border-radius:3u;width:14u;height:14u}
.dg-ask{position:absolute;z-index:2;right:calc(50% - min(960u,94%)/2 + 18u);bottom:206u;display:none;flex-direction:column;gap:9u;min-width:220u;pointer-events:auto}
.dg.touch .dg-ask{bottom:calc(162u + env(safe-area-inset-bottom));gap:10u;min-width:236u}
.dg-ask.open{display:flex}
.dg-ask button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;min-height:44px;padding:12u 28u;border-radius:12u;background:rgba(11,18,32,.94);box-shadow:inset 0 0 0 1.5u rgba(245,234,210,.28),0 7u 22u rgba(0,0,0,.34);color:#e4e8ee;font-weight:700;text-align:center;transition:background .1s,color .1s,transform .16s cubic-bezier(.2,.9,.3,1);animation:dg-ask .24s cubic-bezier(.2,.9,.3,1) both}
.dg-ask button+button{animation-delay:45ms}
.dg-ask button.on{background:#f5ead2;color:#131c2b;transform:translateX(-10u)}
@keyframes dg-name{from{opacity:0;transform:translateY(12px) rotate(-4deg)}}
@keyframes dg-next{to{transform:translateY(6px)}}
@keyframes dg-ask{from{opacity:0;translate:26px 0}}
@media (prefers-reduced-motion:reduce){.dg *{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

const LINES = 3;
interface Page { name: string; text: string; spoken: string }

export class DialogBox {
  private root!: HTMLDivElement;
  private box!: HTMLElement;
  private nameEl!: HTMLElement;
  private textEl!: HTMLElement;
  private ruler!: HTMLElement;
  private nextEl!: HTMLElement;
  private ask!: HTMLElement;

  private queue: Page[] = [];
  private page: Page = { name: '', text: '', spoken: '' };
  private firstLine = true;
  private onDone?: () => void;
  private open = false;
  private typing = false;
  private charIdx = 0;
  private typeTimer?: Phaser.Time.TimerEvent;

  private inChoice = false;
  private choiceIdx = 0;
  private onYes?: () => void;
  private onNo?: () => void;

  constructor(private scene: Phaser.Scene, _W?: number, _H?: number) {
    addStyle('dg-style', STYLE);
    this.root = overlay(scene, 'dg', 60);
    this.root.innerHTML = '<div class="dg-box" role="dialog" aria-live="polite"><div class="dg-name"></div><p class="dg-text"></p><p class="dg-ruler"></p><i class="dg-next"></i></div><div class="dg-ask"></div><div class="dg-all"></div>';
    const get = (q: string) => this.root.querySelector<HTMLElement>(q)!;
    this.box = get('.dg-box'); this.nameEl = get('.dg-name'); this.textEl = get('.dg-text'); this.ruler = get('.dg-ruler'); this.nextEl = get('.dg-next'); this.ask = get('.dg-ask');
    // On a phone any tap turns the page; with a mouse, a click on the box does
    for (const el of [this.box, get('.dg-all')]) el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.inChoice) this.advance(); });
    this.bindEnter();
  }

  /** Most scenes only forward SPACE to advance(), so the box answers ENTER itself,
   *  unless the scene wires its own ENTER key, which would then turn two pages. */
  private bindEnter(): void {
    const scene = this.scene as Phaser.Scene & { enterKey?: Phaser.Input.Keyboard.Key };
    const onEnter = () => {
      if (scene.enterKey || !this.isOpen()) return;
      if (this.inChoice) this.confirmChoice();
      else this.advance();
    };
    scene.input.keyboard?.on('keydown-ENTER', onEnter);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      endConversation();
      if (this.open) setDeckAway(false);
      this.open = false;
      scene.input.keyboard?.off('keydown-ENTER', onEnter);
    });
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  show(lines: string[], onDone?: () => void) {
    this.queue = lines.map(line => autoTranslateDisplay(tr(line))).flatMap(line => this.paginate(line));
    this.onDone = onDone;
    this.firstLine = true;
    this.closeChoice();
    this.reveal();
    this.typeNext();
  }

  showChoice(onYes: () => void, onNo: () => void) {
    this.onYes = onYes;
    this.onNo  = onNo;
    this.inChoice = true;
    this.choiceIdx = 0;
    this.reveal();
    this.nextEl.className = 'dg-next';
    this.ask.innerHTML = [tr('YES'), tr('NO')].map(label => `<button type="button">${esc(label)}</button>`).join('');
    [...this.ask.children].forEach((el, i) => {
      el.addEventListener('pointerenter', () => { if (this.choiceIdx !== i) { this.choiceIdx = i; this.refreshChoice(); } });
      el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.inChoice) return; this.choiceIdx = i; this.confirmChoice(); });
    });
    this.ask.classList.add('open');
    this.refreshChoice();
  }

  // Call this on SPACE / ENTER keydown
  advance() {
    if (!this.isOpen() || this.inChoice) return;
    if (this.typing) { this.finishPage(); return; }
    this.typeNext();
  }

  // Call this on UP / DOWN keydown when choice is open
  navigateChoice(dir: 1 | -1) {
    if (!this.inChoice) return;
    this.choiceIdx = (this.choiceIdx + dir + 2) % 2;
    sfxMove(this.scene);
    this.refreshChoice();
  }

  // Call this on SPACE / ENTER when choice is open
  confirmChoice() {
    if (!this.inChoice) return;
    const yes = this.choiceIdx === 0;
    this.closeChoice();
    this.hide();
    if (yes) this.onYes?.();
    else     this.onNo?.();
  }

  isOpen()     { return this.open || this.inChoice; }
  isInChoice() { return this.inChoice; }

  hide() {
    endConversation();
    this.typeTimer?.destroy();
    this.closeChoice();
    this.typing = false;
    if (this.open) setDeckAway(false);
    this.open = false;
    this.box.classList.remove('open');
  }

  // ── Private ────────────────────────────────────────────────────────────────

  private reveal(): void {
    this.open = true;
    // The stick and buttons would sit on top of the words; a tap anywhere does their job
    if (isTouchDevice()) setDeckAway(true);
    this.box.classList.add('open');
  }

  private closeChoice(): void {
    this.inChoice = false;
    this.ask.classList.remove('open');
  }

  /** Split off the speaker's name, then break the words where the box really wraps. */
  private paginate(line: string): Page[] {
    const said = /^\s*([^:：\n]{1,30})\s*[:：]\s*(\S[\s\S]*)$/.exec(line);
    // "3:00" and "Lv: 5" are not people speaking
    const name = said && !/^\d+$/.test(said[1]) ? said[1].trim() : '';
    const words = name ? said![2] : line;
    this.box.classList.toggle('plain', !name);
    const style = getComputedStyle(this.box), inner = this.box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    this.ruler.style.width = `${Math.max(120, inner)}px`;
    const tall = (text: string): boolean => { this.ruler.textContent = text; return this.ruler.offsetHeight > limit; };
    this.ruler.textContent = Array(LINES).fill('가').join('\n');
    const limit = this.ruler.offsetHeight + 1, pages: string[] = [];
    let now = '';
    for (const part of words.split(/(\s+)/)) {
      if (!now || !tall(now + part.trimEnd())) { now += part; continue; }
      pages.push(now.trim());
      now = part.trimStart();
    }
    if (now.trim()) pages.push(now.trim());
    this.ruler.textContent = '';
    // The first page keeps its "Name:" so the 3D characters know who is talking
    return (pages.length ? pages : [words]).map((text, i) => ({ name, text, spoken: i === 0 && name ? `${name}: ${text}` : text }));
  }

  private typeNext() {
    this.nextEl.className = 'dg-next';
    if (this.queue.length === 0) {
      this.hide();
      this.onDone?.();
      return;
    }
    const last = this.page.name;
    this.page = this.queue.shift()!;
    this.charIdx = 0;
    this.typing = true;
    beginSpokenLine(this.page.spoken, this.firstLine);
    this.box.classList.toggle('plain', !this.page.name);
    this.nameEl.textContent = this.page.name;
    if (this.firstLine || last !== this.page.name) { this.nameEl.classList.remove('in'); void this.nameEl.offsetWidth; this.nameEl.classList.add('in'); }
    this.firstLine = false;
    this.write();

    this.typeTimer?.destroy();
    this.typeTimer = this.scene.time.addEvent({
      delay: 28,
      repeat: this.page.text.length - 1,
      callback: () => {
        if (!this.typing) return;
        // Never reveal half of a surrogate pair (emoji flashed as "�").
        const c = this.page.text.charCodeAt(this.charIdx);
        this.charIdx += (c >= 0xd800 && c <= 0xdbff) ? 2 : 1;
        if (this.charIdx >= this.page.text.length) this.finishPage();
        else this.write();
      },
    });
  }

  private write(): void {
    this.textEl.innerHTML = `${esc(this.page.text.slice(0, this.charIdx))}<u>${esc(this.page.text.slice(this.charIdx))}</u>`;
  }

  private finishPage(): void {
    this.typeTimer?.destroy();
    this.typing = false;
    this.charIdx = this.page.text.length;
    this.textEl.textContent = this.page.text;
    endTyping();
    this.nextEl.className = `dg-next on${this.queue.length ? '' : ' last'}`;
    this.nextEl.title = t('Continue (SPACE)', '계속 (SPACE)', 'つづける (SPACE)');
  }

  private refreshChoice(): void {
    [...this.ask.children].forEach((el, i) => el.classList.toggle('on', i === this.choiceIdx));
  }
}
