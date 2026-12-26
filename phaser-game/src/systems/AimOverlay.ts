import type Phaser from 'phaser';
import { layer } from './Showtime';

// ── Aim overlay ──────────────────────────────────────────────────────────────
// What the player sees while a ball is drawn back: the arc it will fly, a ring
// where it lands, and one quiet plate naming the target. Nothing is on screen
// until the player chooses to aim, and nothing in it moves on its own.

interface Projector { projectField(scene: Phaser.Scene, x: number, y: number, h: number): { x: number; y: number } | null }

export interface AimTarget { x: number; y: number; ground: number; tall: number }
export interface AimPlate { name: string; level: string; state: string; tone: string; odds: string; advice: string; blocked: boolean; behind: boolean }

const NS = 'http://www.w3.org/2000/svg';
const el = (tag: string, attrs: Record<string, string>): SVGElement => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};
const esc = (s: string): string => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export class AimOverlay {
  private readonly box: HTMLDivElement;
  private readonly arc: SVGElement;
  private readonly arcEdge: SVGElement;
  private readonly landing: SVGElement;
  private readonly ring: SVGGElement;
  private readonly ticks: SVGElement[] = [];
  private readonly plate: HTMLDivElement;
  private sig = '';
  private shown = 0;
  /** Smoothed landing point in world pixels, so a strolling target never jitters the ring. */
  private at: { x: number; y: number; ground: number; tall: number } | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.box = layer(scene, Infinity);
    this.box.style.zIndex = '30';
    this.box.style.opacity = '0';
    const svg = el('svg', { viewBox: '0 0 1280 720', width: '100%', height: '100%', style: 'left:0;top:0' });
    svg.innerHTML = '<defs><linearGradient id="pk-aim" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".25" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>';
    this.arcEdge = el('path', { fill: 'none', stroke: '#0a1220', 'stroke-opacity': '.38', 'stroke-width': '7', 'stroke-linecap': 'round', 'stroke-dasharray': '1 15' });
    this.arc = el('path', { fill: 'none', stroke: 'url(#pk-aim)', 'stroke-width': '4.6', 'stroke-linecap': 'round', 'stroke-dasharray': '1 15' });
    this.landing = el('path', { fill: '#fff', 'fill-opacity': '.10', stroke: '#fff', 'stroke-opacity': '.8', 'stroke-width': '1.6' });
    this.ring = el('g', {}) as SVGGElement;
    // Four short arcs with open corners, and a point in the middle
    for (let i = 0; i < 4; i++) {
      for (const [stroke, width, op] of [['#0a1220', '6.4', '.42'], ['#fff', '3.2', '1']] as const) {
        const a0 = i * Math.PI / 2 + 0.34, a1 = (i + 1) * Math.PI / 2 - 0.34;
        const p = el('path', { d: `M${Math.cos(a0)} ${Math.sin(a0)}A1 1 0 0 1 ${Math.cos(a1)} ${Math.sin(a1)}`, fill: 'none', stroke, 'stroke-width': width, 'stroke-opacity': op, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' });
        this.ring.appendChild(p);
        if (stroke === '#fff') this.ticks.push(p);
      }
    }
    const dot = el('circle', { r: '.075', fill: '#fff', stroke: '#0a1220', 'stroke-opacity': '.5', 'stroke-width': '1.4', 'vector-effect': 'non-scaling-stroke' });
    this.ring.appendChild(dot); this.ticks.push(dot);
    svg.append(this.landing, this.arcEdge, this.arc, this.ring);
    this.box.appendChild(svg);
    this.plate = document.createElement('div');
    this.plate.style.cssText = 'left:50%;top:8.5%;transform:translateX(-50%);white-space:nowrap;text-align:center;opacity:0;transition:opacity .16s';
    this.box.appendChild(this.plate);
  }

  /** Call every frame. `on` fades the whole overlay; everything else only applies while aiming. */
  update(dt: number, on: boolean, from: { x: number; y: number; ground: number }, to: AimTarget, plate: AimPlate | null): void {
    this.shown += ((on ? 1 : 0) - this.shown) * (1 - Math.exp(-dt * (on ? 16 : 11)));
    if (this.shown < 0.01 && !on) {
      if (this.box.style.opacity !== '0') this.box.style.opacity = '0';
      this.at = null; this.sig = '';
      return;
    }
    this.box.style.opacity = this.shown.toFixed(3);
    if (!on) return;
    const eng = (window as unknown as { __pk3d?: Projector }).__pk3d;
    const cam = this.scene.cameras.main;
    const project = (x: number, y: number, h: number) => eng?.projectField?.(this.scene, x, y, h)
      ?? { x: (x - cam.worldView.x) * cam.zoom, y: (y - h * 32 - cam.worldView.y) * cam.zoom };

    if (!this.at) this.at = { ...to };
    const k = 1 - Math.exp(-dt * 13);
    for (const key of ['x', 'y', 'ground', 'tall'] as const) this.at[key] += (to[key] - this.at[key]) * k;
    const at = this.at, chest = at.ground + at.tall * 0.5;

    let d = '';
    for (let i = 0; i <= 26; i++) {
      const u = 0.07 + i / 26 * 0.93;
      const h = from.ground + (chest - from.ground) * u + Math.sin(u * Math.PI) * 1.05 + (1 - u) * 0.8;
      const p = project(from.x + (at.x - from.x) * u, from.y + (at.y - from.y) * u, h);
      if (p) d += `${d ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
    this.arc.setAttribute('d', d); this.arcEdge.setAttribute('d', d);
    const a = project(from.x, from.y, from.ground + 0.8), c = project(at.x, at.y, chest);
    const grad = this.box.querySelector('#pk-aim');
    if (a && c && grad) {
      grad.setAttribute('x1', a.x.toFixed(0)); grad.setAttribute('y1', a.y.toFixed(0));
      grad.setAttribute('x2', c.x.toFixed(0)); grad.setAttribute('y2', c.y.toFixed(0));
    }
    let foot = '';
    const rad = 10 + at.tall * 7;
    for (let i = 0; i < 28; i++) {
      const w = i / 28 * Math.PI * 2, p = project(at.x + Math.cos(w) * rad, at.y + Math.sin(w) * rad, at.ground + 0.02);
      if (p) foot += `${foot ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
    this.landing.setAttribute('d', `${foot}Z`);
    this.ring.style.display = plate && c ? '' : 'none';
    if (c && plate) {
      // Size follows the creature on screen; opening from wide to snug is the only motion
      const top = project(at.x, at.y, at.ground + at.tall), half = Math.max(19, Math.min(74, Math.hypot((top?.x ?? c.x) - c.x, (top?.y ?? c.y - 30) - c.y) * 1.18));
      this.ring.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${(half * (1.5 - 0.5 * this.shown)).toFixed(2)})`);
    }

    const sig = plate ? Object.values(plate).join('|') : '-';
    if (sig === this.sig) return;
    this.sig = sig;
    const tone = plate?.tone ?? '#ffffff';
    for (const t of this.ticks) t.setAttribute(t.tagName === 'circle' ? 'fill' : 'stroke', tone);
    this.landing.setAttribute('stroke', tone); this.landing.setAttribute('fill', tone);
    this.plate.style.opacity = plate ? '1' : '0';
    if (!plate) return;
    const u = (n: number) => `calc(var(--u) * ${n})`, rel = 'position:relative;';
    this.plate.innerHTML = `<div style="${rel}display:inline-flex;align-items:center;gap:${u(14)};padding:${u(8)} ${u(24)};background:linear-gradient(90deg,rgba(8,13,24,0),rgba(8,13,24,.86) 14%,rgba(8,13,24,.86) 86%,rgba(8,13,24,0))">
      <span style="${rel}font-size:${u(23)};font-weight:800">${esc(plate.name)}</span>
      <span style="${rel}font-size:${u(16)};color:#d8dfec">${esc(plate.level)}</span>
      ${plate.state ? `<span style="${rel}font-size:${u(14)};font-weight:700;color:#1b1407;background:${plate.behind ? '#ffd766' : '#e9edf5'};border-radius:${u(3)};padding:${u(1)} ${u(8)}">${esc(plate.state)}</span>` : ''}
      <span style="${rel}font-size:${u(19)};font-weight:800;color:${tone}">${esc(plate.odds)}</span></div>
      ${plate.advice ? `<div style="${rel}margin-top:${u(4)};font-size:${u(15)};color:${plate.blocked ? '#ffc2ba' : '#e8edf6'};text-shadow:0 1px 4px #000,0 0 8px #000">${esc(plate.advice)}</div>` : ''}`;
  }

  destroy(): void { this.box.remove(); }
}
