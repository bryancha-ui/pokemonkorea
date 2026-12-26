import type Phaser from 'phaser';
import { layer } from './Showtime';

// ── "You got…" ───────────────────────────────────────────────────────────────
// What was just picked up, large, on one stroke of ink across the lower third.
// It never blocks the way and never takes input; several finds wait their turn.

export interface PickupEntry { art: string; name: string; count: number }
export interface PickupNotice { entries: PickupEntry[]; line: string; rare?: boolean; accent?: string }

const css = String.raw;
const STYLE = css`
.pk-show .pu{left:50%;bottom:15.5%;font-size:max(calc(var(--u)*17),12.5px);width:min(46em,92%);height:7.4em;margin-left:calc(min(46em,92%)/-2);color:#f7efdc}
.pk-show .pu *{position:static}
.pk-show .pu .ink{position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(10,16,28,.88) 17%,rgba(10,16,28,.88) 80%,transparent);
  -webkit-mask:linear-gradient(180deg,transparent,#000 13% 88%,transparent);mask:linear-gradient(180deg,transparent,#000 13% 88%,transparent)}
.pk-show .pu .edge{position:absolute;left:13%;right:16%;height:1.5px;background:linear-gradient(90deg,transparent,var(--a),transparent)}
.pk-show .pu .edge.t{top:.62em}.pk-show .pu .edge.b{bottom:.62em}
.pk-show .pu .in{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:1.7em}
.pk-show .pu .find{display:flex;align-items:center;gap:1.2em}
.pk-show .pu .art{position:relative;width:6.4em;height:6.4em;flex:none;margin:-1.6em 0}
.pk-show .pu.many .art{width:4.6em;height:4.6em;margin:-.8em 0}.pk-show .pu.many .find{gap:.7em}
.pk-show .pu .art .ia{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 .3em .35em rgba(0,0,0,.5))}
.pk-show .pu .art .ia-e{display:grid;place-items:center;font-size:4em}
.pk-show .pu .halo{position:absolute;inset:-38%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--a) 62%,transparent),transparent)}
.pk-show .pu .rays{position:absolute;inset:-62%;background:repeating-conic-gradient(color-mix(in srgb,var(--a) 48%,transparent) 0 7deg,transparent 7deg 24deg);-webkit-mask:radial-gradient(closest-side,#000 22%,transparent 92%);mask:radial-gradient(closest-side,#000 22%,transparent 92%)}
.pk-show .pu b{display:block;font:800 1.75em/1.2 "Nanum Myeongjo","AppleMyungjo","Noto Serif KR","Batang",serif;white-space:nowrap}
.pk-show .pu.many b{font-size:1.2em}
.pk-show .pu i{font:700 .82em system-ui,sans-serif;color:var(--a);margin-left:.35em}
.pk-show .pu p{margin:.3em 0 0;font-size:.94em;font-weight:600;color:#cfd6e0}
.pk-show .pu.many p{position:absolute;left:0;right:0;bottom:-1.15em;text-align:center;text-shadow:0 1px 6px #000}
`;

const calm = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s: string): string => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const queues = new WeakMap<Phaser.Scene, PickupNotice[]>();

export function showPickup(scene: Phaser.Scene, notice: PickupNotice): void {
  const waiting = queues.get(scene);
  if (waiting) { waiting.push(notice); return; }
  const queue = [notice];
  queues.set(scene, queue);
  scene.events.once('shutdown', () => queues.delete(scene));
  const next = () => {
    const n = queue.shift();
    if (!n || !scene.scene.isActive()) { queues.delete(scene); return; }
    play(scene, n, queue.length ? 1500 : n.rare ? 3300 : 2300, next);
  };
  next();
}

function play(scene: Phaser.Scene, n: PickupNotice, life: number, done: () => void): void {
  if (!document.getElementById('pk-pickup-style')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pk-pickup-style', textContent: STYLE }));
  const box = layer(scene, life + 60), el = document.createElement('div'), many = n.entries.length > 1;
  // Read out by screen readers even though the layer itself is only decoration
  box.removeAttribute('aria-hidden'); box.setAttribute('role', 'status');
  el.className = `pu${many ? ' many' : ''}`;
  el.style.setProperty('--a', n.accent ?? (n.rare ? '#c9a2ff' : '#e6bc56'));
  el.innerHTML = `<div class="ink"></div><div class="edge t"></div><div class="edge b"></div><div class="in">${n.entries.map(e => `<div class="find"><div class="art">${n.rare ? '<div class="rays"></div>' : ''}<div class="halo"></div>${e.art}</div>
    <div class="txt"><b>${esc(e.name)}${e.count > 1 || many ? `<i>×${e.count}</i>` : ''}</b>${many ? '' : `<p>${esc(n.line)}</p>`}</div></div>`).join('')}${many ? `<p>${esc(n.line)}</p>` : ''}</div>`;
  box.appendChild(el);
  const still = calm(), out = 'cubic-bezier(.16,1,.3,1)', all = (q: string) => [...el.querySelectorAll<HTMLElement>(q)];
  if (!still) {
    el.querySelector('.ink')!.animate([{ transform: 'scaleX(.18)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 330, easing: out });
    all('.edge').forEach(x => x.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 620, easing: out, delay: 90, fill: 'backwards' }));
    all('.art .ia').forEach((x, i) => x.animate([{ transform: 'translateY(38%) scale(.3) rotate(-16deg)', opacity: 0 }, { transform: 'translateY(-7%) scale(1.14) rotate(3deg)', opacity: 1, offset: 0.55 }, { transform: 'none' }], { duration: 520, easing: 'ease-out', delay: 80 + i * 110, fill: 'backwards' }));
    all('.halo').forEach((x, i) => x.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.35)', opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 0.8 }], { duration: 760, easing: 'ease-out', delay: 120 + i * 110, fill: 'both' }));
    all('.rays').forEach(x => { x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 260, fill: 'backwards' }); x.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(70deg)' }], { duration: life, easing: 'linear' }); });
    all('.txt').forEach((x, i) => x.animate([{ transform: 'translateX(1.6em)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: out, delay: 190 + i * 110, fill: 'backwards' }));
  }
  el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: still ? 'none' : 'translateY(.8em)' }], { duration: 240, delay: life - 240, easing: 'ease-in', fill: 'forwards' });
  window.setTimeout(done, life);
}
