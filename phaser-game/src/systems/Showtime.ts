import Phaser from 'phaser';
import { BATTLE_TEAMS } from './BattleTeamBalls';
import { duckBgm, setBgmTempo } from './Music';
import { t } from './i18n';
import { withContext } from './UiSfx';

// ── Showtime ─────────────────────────────────────────────────────────────────
// The handful of beats a player remembers: arriving somewhere new, a battle
// opening, a trainer down to one Pokémon, a critical hit, the final blow.
//
// Everything here is presentation. It is drawn in a layer above the canvas, never
// takes input, never holds game state, and every piece removes itself.

const css = String.raw;
const STYLE = css`
.pk-show{position:fixed;overflow:hidden;pointer-events:none;z-index:40;color:#fff8e4;
  font-family:"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;word-break:keep-all}
.pk-show *{position:absolute;box-sizing:border-box}
.pk-serif{font-family:"Nanum Myeongjo","AppleMyungjo","Noto Serif KR","Batang",serif}
.pk-bar{left:0;width:100%;height:9%;background:#05070d}
.pk-bar.a{top:0}.pk-bar.b{bottom:0}
.pk-show .ch{position:relative;display:inline-block;white-space:pre}
`;

const calm = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const px = (n: number): string => `calc(var(--u) * ${n})`;
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** A layer that covers the game canvas exactly, whatever the shell does around it. */
export function layer(scene: Phaser.Scene, lifeMs: number): HTMLDivElement {
  if (!document.getElementById('pk-show-style')) {
    const style = document.createElement('style');
    style.id = 'pk-show-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  const canvas = scene.game.canvas, box = document.createElement('div');
  box.className = 'pk-show';
  box.setAttribute('aria-hidden', 'true');
  const fit = () => {
    const r = canvas.getBoundingClientRect();
    box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;--u:${r.width / 1280}px`;
    // The phone shell positions its children against itself, not the viewport
    const at = box.getBoundingClientRect();
    box.style.left = `${2 * r.left - at.left}px`;
    box.style.top = `${2 * r.top - at.top}px`;
  };
  (canvas.parentElement ?? document.body).appendChild(box);
  fit();
  window.addEventListener('resize', fit);
  let gone = false;
  const drop = () => {
    if (gone) return;
    gone = true;
    window.removeEventListener('resize', fit);
    scene.events.off('shutdown', drop);
    box.remove();
  };
  scene.events.once('shutdown', drop);
  if (Number.isFinite(lifeMs)) window.setTimeout(drop, lifeMs);
  return box;
}

function add(parent: HTMLElement, style: string, html = '', cls = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = cls;
  el.style.cssText = style;
  el.innerHTML = html;
  parent.appendChild(el);
  return el;
}

const esc = (s: string): string => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const letters = (s: string): string => [...s].map(c => `<span class="ch">${esc(c)}</span>`).join('');
const OUT = 'cubic-bezier(.16,1,.3,1)', IN = 'cubic-bezier(.7,0,.84,0)', BOTH = 'both' as const;

// ── Sound ────────────────────────────────────────────────────────────────────

/** Air rushing past: filtered noise that sweeps up or down. */
function whoosh(ac: AudioContext, at: number, dur: number, from: number, to: number, gain: number): void {
  const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 1.5;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.Q.value = 0.8; g.gain.value = gain;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(at);
}

function tone(ac: AudioContext, at: number, f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine'): void {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.6);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(ac.destination);
  o.start(at); o.stop(at + dur + 0.02);
}

/** Struck bronze: a low bell with the uneven partials of a temple gong. */
const gong = (ac: AudioContext, at: number, gain: number): void =>
  [[1, 1, 3.2], [2.02, 0.5, 2.3], [2.74, 0.34, 1.7], [4.1, 0.16, 1.1]].forEach(([k, a, d]) => tone(ac, at, 98 * k, 97.4 * k, d, gain * a));
const thud = (ac: AudioContext, at: number, gain: number): void => tone(ac, at, 150, 42, 0.42, gain);

// ── Arrival ──────────────────────────────────────────────────────────────────

export interface Arrival { title: string; hanja: string; epithet: string; accent: number }

/** The world opens out, and the place introduces itself. */
export function showArrival(scene: Phaser.Scene, a: Arrival): void {
  const box = layer(scene, 4800), accent = hex(a.accent), still = calm();
  withContext(scene, (ac, at) => { whoosh(ac, at, 1.1, 260, 900, 0.05); gong(ac, at + 0.45, 0.075); });

  for (const side of ['a', 'b']) {
    const bar = add(box, '', '', `pk-bar ${side}`), off = side === 'a' ? '-100%' : '100%';
    bar.animate([{ easing: OUT, transform: `translateY(${off})` }, { transform: 'none', offset: 0.16, easing: 'linear' }, { transform: 'none', offset: 0.84 }, { transform: `translateY(${off})` }],
      { duration: 4300, fill: BOTH });
  }
  // On a phone the thumb-stick owns the lower left
  const touch = matchMedia('(pointer: coarse)').matches;
  const shade = add(box, `left:0;bottom:0;width:100%;height:${touch ? 90 : 62}%;background:linear-gradient(to top,rgba(4,7,14,.72),rgba(4,7,14,0))`);
  const block = add(box, `left:${px(84)};bottom:${touch ? 50 : 17}%;width:80%;height:${px(150)}`);
  const seal = add(block, `left:0;top:0;font-size:${px(17)};letter-spacing:.42em;color:${accent};font-weight:700;white-space:nowrap;text-shadow:0 1px 6px #000`, esc(a.hanja), 'pk-serif');
  const title = add(block, `left:0;top:${px(28)};font-size:${px(66)};line-height:1.1;font-weight:800;letter-spacing:.02em;white-space:nowrap;text-shadow:0 ${px(3)} ${px(22)} rgba(0,0,0,.65)`, letters(a.title), 'pk-serif');
  const rule = add(block, `left:0;top:${px(110)};width:${px(430)};height:${px(2.5)};transform-origin:left;background:linear-gradient(to right,${accent},${accent} 45%,transparent)`);
  const line = add(block, `left:0;top:${px(122)};font-size:${px(20)};color:#f1e7cf;white-space:nowrap;text-shadow:0 1px 8px #000`, esc(a.epithet));

  shade.animate([{ opacity: 0 }, { opacity: 1, offset: 0.17 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 4200, fill: BOTH });
  block.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 650, delay: 3550, fill: BOTH });
  title.querySelectorAll<HTMLElement>('.ch').forEach((ch, i) => ch.animate(
    still ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, filter: `blur(${14}px)`, transform: `translateY(${22}px) scale(1.15)` }, { opacity: 1, filter: 'blur(0)', transform: 'none' }],
    { duration: 900, delay: 420 + i * 70, easing: OUT, fill: BOTH }));
  rule.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1100, delay: 620, easing: OUT, fill: BOTH });
  for (const [el, delay] of [[seal, 300], [line, 980]] as const) {
    el.animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 800, delay, easing: OUT, fill: BOTH });
  }
}

// ── Battle opening ───────────────────────────────────────────────────────────

export interface Versus {
  /** Image URL or a texture already in the scene. */
  foe: string;
  foeName: string;
  foeTitle?: string;
  me: string;
  meName: string;
}

export interface Curtain {
  /** Trainer face-off on the closed curtain; resolves when it has been seen. */
  versus(v: Versus): Promise<void>;
  /** Part the curtain on the arena. Safe to call more than once. */
  open(): void;
}

export type CurtainMood = 'wild' | 'trainer' | 'boss';
const MOODS: Record<CurtainMood, [string, string, string]> = {
  wild: ['#0d2b26', '#134238', '#e9c766'],
  trainer: ['#14213f', '#1c2f58', '#e9c766'],
  boss: ['#2b0b14', '#4a101c', '#ff5b45'],
};

/** Slanted bands slam shut over the loading battle and part when it is ready. */
export function battleCurtain(scene: Phaser.Scene, mood: CurtainMood): Curtain {
  const box = layer(scene, 14000), [dark, mid, edge] = MOODS[mood], still = calm();
  const bands = Array.from({ length: 8 }, (_, i) => {
    const band = add(box, `left:${-16 + i * 16}%;top:-4%;width:17%;height:108%;transform:skewX(-14deg);background:linear-gradient(to bottom,${i % 2 ? mid : dark},${i % 2 ? dark : mid});border-left:${px(2)} solid ${edge}66`);
    const from = i % 2 ? '112%' : '-112%';
    band.animate(still ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `skewX(-14deg) translateY(${from})` }, { transform: 'skewX(-14deg)' }],
      { duration: 300, delay: i * 32, easing: OUT, fill: BOTH });
    return band;
  });
  withContext(scene, (ac, at) => { whoosh(ac, at, 0.42, 500, 3200, 0.1); thud(ac, at + 0.3, 0.2); });

  const born = performance.now();
  let opened = false, stage: HTMLDivElement | null = null;
  const part = () => {
    stage?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: BOTH });
    withContext(scene, (ac, at) => whoosh(ac, at, 0.5, 2600, 420, 0.075));
    bands.forEach((band, i) => band.animate(
      still ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'skewX(-14deg)' }, { transform: `skewX(-14deg) translateY(${i % 2 ? '-112%' : '112%'})` }],
      { duration: 460, delay: Math.abs(i - 3.5) * 32, easing: IN, fill: BOTH }));
    window.setTimeout(() => box.remove(), 700);
  };
  const open = () => {
    if (opened) return;
    opened = true;
    window.setTimeout(part, Math.max(0, 520 - (performance.now() - born)));
  };
  // A slow or failed load must never leave the player staring at a curtain
  const failsafe = window.setTimeout(open, 9000);
  scene.events.once('shutdown', () => window.clearTimeout(failsafe));

  return {
    open,
    versus(v) {
      return new Promise((resolve) => {
        if (opened) { resolve(); return; }
        stage = add(box, 'inset:0');
        const s = stage;
        const half = (left: boolean, tint: string) => add(s, `inset:0;clip-path:${left ? 'polygon(0 0,56% 0,44% 100%,0 100%)' : 'polygon(56% 0,100% 0,100% 100%,44% 100%)'};background:radial-gradient(circle at ${left ? '24% 62%' : '76% 38%'},${tint},transparent 62%)`);
        const L = half(true, 'rgba(70,138,230,.75)'), R = half(false, mood === 'boss' ? 'rgba(255,70,50,.75)' : 'rgba(224,92,62,.72)');
        const speed = (host: HTMLElement) => {
          for (let i = 0; i < 9; i++) {
            const line = add(host, `left:0;top:${6 + i * 11}%;width:46%;height:${px(1 + (i % 3))};background:linear-gradient(to right,transparent,rgba(255,255,255,.32),transparent)`);
            if (!still) line.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(260%)' }], { duration: 520 + (i * 137) % 400, delay: (i * 83) % 300, iterations: 4 });
          }
        };
        speed(L); speed(R);
        const face = (host: HTMLElement, src: string, left: boolean) => {
          const img = document.createElement('img');
          img.src = src; img.alt = '';
          img.style.cssText = `${left ? 'left:4%' : 'right:4%'};top:9%;height:112%;width:40%;object-fit:contain;object-position:center top;filter:drop-shadow(0 ${px(8)} ${px(20)} rgba(0,0,0,.6));${left ? 'transform:scaleX(-1)' : ''}`;
          // Vintage sprite portraits stay crisp instead of turning to mush
          img.onload = () => { if (img.naturalHeight <= 200) { img.style.imageRendering = 'pixelated'; img.style.height = '84%'; } };
          host.appendChild(img);
          const flip = left ? ' scaleX(-1)' : '', from = left ? '-70%' : '70%';
          img.animate([{ easing: OUT, transform: `translateX(${from})${flip}`, opacity: 0 }, { transform: `translateX(0)${flip}`, opacity: 1, offset: 0.3, easing: 'linear' }, { transform: `translateX(${left ? 3 : -3}%)${flip}`, opacity: 1 }],
            { duration: 1700, fill: BOTH });
        };
        face(L, v.me, true); face(R, v.foe, false);
        const name = (text: string, sub: string, left: boolean) => {
          const tag = add(s, `${left ? 'left:0' : 'right:0'};bottom:9%;min-width:39%;padding:${px(10)} ${px(46)};background:linear-gradient(to ${left ? 'right' : 'left'},rgba(5,8,16,.94) 55%,rgba(5,8,16,0));text-align:${left ? 'left' : 'right'};white-space:nowrap`);
          tag.innerHTML = `${sub ? `<div style="position:relative;font-size:${px(17)};color:${edge};font-weight:700;letter-spacing:.12em">${esc(sub)}</div>` : ''}<div style="position:relative;font-size:${px(38)};font-weight:900;letter-spacing:-.01em">${esc(text)}</div>`;
          tag.animate([{ transform: `translateX(${left ? -100 : 100}%)` }, { transform: 'none' }], { duration: 420, delay: 220, easing: OUT, fill: BOTH });
        };
        name(v.meName, '', true); name(v.foeName, v.foeTitle ?? '', false);
        const slash = add(s, `left:49.6%;top:-10%;width:${px(6)};height:120%;background:${edge};transform:rotate(12.1deg);box-shadow:0 0 ${px(26)} ${edge}`);
        slash.animate([{ transform: 'rotate(12.1deg) scaleY(0)' }, { transform: 'rotate(12.1deg) scaleY(1)' }], { duration: 260, easing: OUT, fill: BOTH });
        const vs = add(s, `left:50%;top:50%;font-size:${px(168)};line-height:1;font-weight:900;font-style:italic;letter-spacing:-.07em;color:#fff6da;-webkit-text-stroke:${px(3)} #15110a;text-shadow:0 ${px(6)} 0 ${edge},0 0 ${px(46)} ${edge}`, 'VS');
        vs.animate([{ transform: 'translate(-54%,-50%) scale(3.2)', opacity: 0 }, { transform: 'translate(-54%,-50%) scale(.94)', opacity: 1, offset: 0.7 }, { transform: 'translate(-54%,-50%) scale(1)', opacity: 1 }],
          { duration: 380, delay: 300, easing: IN, fill: BOTH });
        withContext(scene, (ac, at) => { whoosh(ac, at, 0.35, 700, 2600, 0.09); thud(ac, at + 0.56, 0.3); tone(ac, at + 0.56, 1900, 1200, 0.5, 0.03, 'triangle'); });
        window.setTimeout(resolve, 1650);
      });
    },
  };
}

/** Something an <img> can show for a texture, including ones drawn at run time. */
export function pictureOf(scene: Phaser.Scene, key: string, url = ''): string {
  if (url) return url;
  const src = scene.textures.exists(key) ? scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement : null;
  try { return src instanceof HTMLCanvasElement ? src.toDataURL() : src?.src ?? ''; } catch { return ''; }
}

// ── During the fight ─────────────────────────────────────────────────────────

type Side = 'player' | 'enemy';

function callout(scene: Phaser.Scene, text: string, side: Side, color: string, size: number, delay = 0): void {
  const box = layer(scene, 1700 + delay);
  const el = add(box, `left:${side === 'enemy' ? 61 : 27}%;top:${side === 'enemy' ? 22 : 41}%;font-size:${px(size)};font-weight:900;font-style:italic;letter-spacing:-.02em;white-space:nowrap;color:#fffdf2;-webkit-text-stroke:${px(1.6)} rgba(20,10,6,.85);text-shadow:0 ${px(4)} 0 ${color},0 0 ${px(26)} ${color}`, letters(text));
  const cut = add(box, `left:${side === 'enemy' ? 57 : 23}%;top:${side === 'enemy' ? 34 : 53}%;width:34%;height:${px(4)};transform-origin:left;background:linear-gradient(to right,transparent,${color} 20%,#fff 50%,transparent)`);
  el.animate([{ easing: OUT, transform: 'translate(-50%,0) rotate(-5deg) scale(2.1)', opacity: 0 }, { transform: 'translate(-50%,0) rotate(-5deg) scale(1)', opacity: 1, offset: 0.16, easing: 'linear' },
    { transform: 'translate(-50%,-6%) rotate(-5deg) scale(1.03)', opacity: 1, offset: 0.76 }, { transform: 'translate(-50%,-34%) rotate(-5deg) scale(1.03)', opacity: 0 }], { duration: 1250, delay, fill: BOTH });
  el.style.left = `${side === 'enemy' ? 68 : 32}%`;
  cut.animate([{ easing: OUT, transform: 'rotate(-5deg) scaleX(0)', opacity: 1 }, { transform: 'rotate(-5deg) scaleX(1)', opacity: 1, offset: 0.3 }, { transform: 'rotate(-5deg) scaleX(1)', opacity: 0 }], { duration: 620, delay, fill: BOTH });
}

export interface HitBeat { side: Side; critical: boolean; effectiveness: number; ko: boolean }

/** The instant a hit connects. Ordinary hits stay ordinary, so the others count. */
export function showHit(scene: Phaser.Scene, hit: HitBeat): void {
  if (hit.effectiveness === 0) return;
  // The last Pokémon on a trainer's side goes down: let the moment breathe
  if (hit.ko && hit.side === 'enemy' && BATTLE_TEAMS.get(scene)?.enemy?.().every(Boolean)) {
    scene.events.emit('pk3d-finale');
    duckBgm(2300, 0.22);
    const box = layer(scene, 2700);
    // The edges fall into shadow; the HP bar stays readable as it empties
    add(box, 'inset:0;background:radial-gradient(ellipse at 56% 46%,rgba(5,6,14,0) 34%,rgba(5,6,14,.78) 100%)')
      .animate([{ opacity: 0, easing: OUT }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 2500, fill: BOTH });
    if (!calm()) add(box, 'inset:0;background:radial-gradient(circle at 60% 42%,rgba(255,250,232,.7),rgba(255,236,190,0) 60%)').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'ease-out', fill: BOTH });
    withContext(scene, (ac, at) => { thud(ac, at, 0.42); thud(ac, at + 0.05, 0.25); gong(ac, at + 0.04, 0.07); });
    callout(scene, t('FINISHING BLOW!', '결정타!', '決着の一撃！'), 'enemy', '#ff9d2e', 88, 60);
    return;
  }
  if (hit.critical) {
    withContext(scene, (ac, at) => { tone(ac, at, 2400, 1500, 0.22, 0.05, 'triangle'); thud(ac, at, 0.28); });
    callout(scene, t('CRITICAL!', '급소!', '急所！'), hit.side, '#ff4a34', 74);
  } else if (hit.effectiveness > 1) {
    callout(scene, t('SUPER EFFECTIVE!', '효과 굉장!', '効果ばつぐん！'), hit.side, '#ffb02e', 54);
  }
}

/** A trainer reaches for their final Ball. Resolves when the field should resume. */
export function showLastStand(scene: Phaser.Scene, picture: string, name: string): Promise<void> {
  setBgmTempo(1.06);
  const box = layer(scene, 2100);
  const veil = add(box, 'inset:0;background:rgba(4,6,12,.5)');
  const band = add(box, 'left:-5%;top:31%;width:110%;height:38%;transform:rotate(-3deg);overflow:hidden;background:linear-gradient(to right,#1a0a10,#5d1420 48%,#c23a26);border-top:2px solid #ffce6b;border-bottom:2px solid #ffce6b');
  if (picture) {
    // Cropped tight on the eyes
    const img = document.createElement('img');
    img.src = picture; img.alt = '';
    img.onload = () => { if (img.naturalHeight <= 200) img.style.imageRendering = 'pixelated'; };
    img.style.cssText = `right:9%;top:-14%;width:36%;height:360%;object-fit:contain;object-position:center top;transform:rotate(3deg)`;
    band.appendChild(img);
    img.animate([{ easing: OUT, transform: 'rotate(3deg) translateX(46%)' }, { transform: 'rotate(3deg) translateX(0)', offset: 0.25, easing: 'linear' }, { transform: 'rotate(3deg) translateX(-4%)' }], { duration: 1700, fill: BOTH });
  }
  const text = add(band, `left:12%;top:24%;transform:rotate(3deg);white-space:nowrap`,
    `<div style="position:relative;font-size:${px(22)};color:#ffd98a;font-weight:700">${esc(name)}</div><div style="position:relative;font-size:${px(58)};font-weight:900;font-style:italic;line-height:1.15;text-shadow:0 ${px(4)} 0 #2a0508">${esc(t('ONE LEFT!', '마지막 한 마리!', '最後の一匹！'))}</div>`);
  text.animate([{ transform: 'rotate(3deg) translateX(-60%)', opacity: 0 }, { transform: 'rotate(3deg)', opacity: 1 }], { duration: 420, delay: 160, easing: OUT, fill: BOTH });
  band.animate([{ easing: OUT, transform: 'rotate(-3deg) scaleY(0)' }, { transform: 'rotate(-3deg)', offset: 0.14, easing: 'linear' }, { transform: 'rotate(-3deg)', offset: 0.86 }, { transform: 'rotate(-3deg) scaleY(0)' }], { duration: 1750, fill: BOTH });
  veil.animate([{ opacity: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: 1750, fill: BOTH });
  withContext(scene, (ac, at) => { whoosh(ac, at, 0.4, 400, 2800, 0.1); thud(ac, at + 0.2, 0.3); thud(ac, at + 0.48, 0.22); });
  return new Promise(resolve => window.setTimeout(resolve, 1600));
}

export function showVictory(scene: Phaser.Scene): void {
  const box = layer(scene, 2500), still = calm();
  const word = add(box, `left:50%;top:27%;font-size:${px(128)};font-weight:900;letter-spacing:.08em;white-space:nowrap;transform:translateX(-50%);color:#fff3c9;text-shadow:0 ${px(5)} 0 #a8641a,0 0 ${px(50)} rgba(255,190,70,.8)`, letters(t('VICTORY', '승리', '勝利')), 'pk-serif');
  word.querySelectorAll<HTMLElement>('.ch').forEach((ch, i) => ch.animate(
    still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(2.6)', filter: 'blur(10px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
    { duration: 420, delay: 120 + i * 90, easing: OUT, fill: BOTH }));
  if (!still) for (let i = 0; i < 34; i++) {
    const a = (i * 2.39996) % 6.283, r = 160 + (i * 53) % 330;
    add(box, `left:50%;top:37%;width:${px(5 + i % 6)};height:${px(9 + i % 7)};background:${['#ffd66b', '#ff8e5a', '#fff4d2', '#7fd4c8'][i % 4]}`).animate(
      [{ transform: 'none', opacity: 1 }, { transform: `translate(calc(var(--u)*${Math.cos(a) * r}),calc(var(--u)*${Math.sin(a) * r * 0.6 + 170})) rotate(${i * 77}deg)`, opacity: 0 }], { duration: 1500 + (i * 61) % 600, delay: 260, easing: 'cubic-bezier(.1,.7,.4,1)', fill: BOTH });
  }
  word.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: 1950, fill: BOTH });
}

// ── Danger ───────────────────────────────────────────────────────────────────

const BATTLES = ['WildBattleScene', 'TrainerBattleScene', 'GymLeaderBattleScene', 'RivalBattleScene'];

/** Red breathing edge and a heartbeat while the player's Pokémon hangs on. */
export function installShowtime(game: Phaser.Game): void {
  let edge: HTMLDivElement | null = null, host: Phaser.Scene | null = null, beat = 0, beats = 0;
  const clear = () => { edge?.remove(); edge = null; host = null; beats = 0; };
  game.events.on(Phaser.Core.Events.POST_STEP, (now: number) => {
    const scene = BATTLES.map(k => game.scene.getScene(k)).find(s => s?.scene.isActive());
    const { player, state } = (scene ?? {}) as { player?: { hp: number; maxHp: number }; state?: string };
    const danger = !!scene && !!player && player.hp > 0 && player.hp / player.maxHp <= 0.2 && !!state && state !== 'over' && state !== 'loading' && state !== 'intro';
    if (!danger || !scene) { if (edge) clear(); return; }
    if (host !== scene || !edge?.isConnected) {
      clear();
      host = scene;
      edge = add(layer(scene, 600000), 'inset:0;background:radial-gradient(ellipse at center,rgba(190,16,16,0) 58%,rgba(200,18,16,.6) 100%)');
      edge.animate([{ opacity: 0.35 }, { opacity: 0.95 }, { opacity: 0.35 }], { duration: 1150, iterations: Infinity, easing: 'ease-in-out' });
    }
    // Audible only while the player decides, and only for a few beats
    if (state === 'playerAction' && now - beat > 1150 && beats < 6) {
      beat = now; beats++;
      withContext(scene, (ac, at) => { tone(ac, at, 74, 46, 0.2, 0.16); tone(ac, at + 0.2, 64, 42, 0.22, 0.11); });
    }
  });
}
