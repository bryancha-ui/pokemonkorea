import type Phaser from 'phaser';
import { addStyle, overlay } from './GameUi';

// ── Out in the world ─────────────────────────────────────────────────────────
// Everything on screen while walking: where to go, what your hands can do, how far
// you have come. It sits on the picture without boxes, keeps to the corners, and
// each part is owned by the system that fills it.

const css = String.raw;
const STYLE = css`
.fh{font:600 15u/1.4 "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:#fbf5e6;word-break:keep-all;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;text-shadow:0 1px 2px rgba(5,9,17,.85),0 0 9px rgba(5,9,17,.55)}
.fh *{box-sizing:border-box}
.deck-away .fh>:not(.fh-note){visibility:hidden}
:where(.fh) button{all:unset;box-sizing:border-box;cursor:pointer;pointer-events:auto;touch-action:none}
.fh>*{transition:opacity .18s}.fh>.off{opacity:0;visibility:hidden;pointer-events:none}
.fh>.off *{pointer-events:none!important}

.fh-tl{position:absolute;left:max(22u,env(safe-area-inset-left));top:max(20u,env(safe-area-inset-top));display:flex;flex-direction:column;align-items:flex-start;gap:10u;max-width:420u}
.fh.touch .fh-tl{left:max(14u,env(safe-area-inset-left));top:max(12u,env(safe-area-inset-top));max-width:min(330u,44%);font-size:14u}
.fh-way{display:flex!important;align-items:center;gap:13u;position:relative;padding:4u 22u 4u 0;isolation:isolate}
.fh-way::before{content:"";position:absolute;inset:-14u -34u -14u -30u;z-index:-1;background:radial-gradient(closest-side at 34% 50%,rgba(7,12,22,.62),rgba(7,12,22,.34) 60%,transparent)}
.fh-dial{position:relative;width:52u;height:52u;flex:none;border-radius:50%;background:radial-gradient(circle at 50% 38%,#22344f,#0c1525);box-shadow:0 3u 12u rgba(0,0,0,.42),inset 0 0 0 1.5u rgba(245,234,210,.55)}
.fh.touch .fh-dial{width:44u;height:44u}
.fh-dial::after{content:"";position:absolute;left:50%;top:50%;width:5u;height:5u;margin:-2.5u;border-radius:50%;background:#f5ead2}
.fh-dial i{position:absolute;inset:0;transition:transform .35s cubic-bezier(.3,1.3,.5,1)}
.fh-dial i::before{content:"";position:absolute;left:50%;top:13%;width:13u;height:37%;margin-left:-6.5u;background:#e8674f;clip-path:polygon(50% 0,100% 100%,50% 82%,0 100%)}
.fh-dial i::after{content:"";position:absolute;left:50%;bottom:15%;width:11u;height:35%;margin-left:-5.5u;background:#c9d0da;clip-path:polygon(50% 100%,100% 0,50% 18%,0 0);opacity:.75}
.fh-dial.here i{display:none}.fh-dial.here{animation:fh-here 1.4s ease-in-out infinite;box-shadow:0 0 0 1.5u #f5ead2,0 0 20u rgba(230,188,86,.8)}
.fh-dial.here::before{content:"";position:absolute;inset:30%;border-radius:50%;background:#e6bc56}
.fh-words{min-width:0;display:block}
.fh-words b{display:block;font-size:1.16em;font-weight:800;line-height:1.3}
.fh-words span{display:block;font-size:.95em;color:#e9e4d6}
.fh-words small{display:block;font-size:.86em;color:#a9dccf;font-weight:700}
.fh-way.mini .fh-words{display:none}
.fh-row{display:flex;flex-wrap:wrap;gap:6u}
.fh-key{display:flex!important;align-items:center;gap:6u;min-height:30u;padding:3u 12u!important;border-radius:16u;background:rgba(10,16,28,.58);box-shadow:inset 0 0 0 1u rgba(245,234,210,.22);font-size:.92em;transition:background .12s,color .12s}
.fh.touch .fh-key{min-height:38u;padding:4u 13u!important;font-size:.94em}
.fh-key:hover,.fh-key:active{background:#f5ead2;color:#131c2b;text-shadow:none}
.fh kbd{font:700 .82em/1 system-ui,sans-serif;color:#131c2b;background:rgba(245,234,210,.92);border-radius:4u;padding:3u 5u;text-shadow:none}
.fh.touch kbd{display:none}

.fh-tr{position:absolute;right:max(24u,env(safe-area-inset-right));top:max(20u,env(safe-area-inset-top));text-align:right;font-variant-numeric:tabular-nums;font-size:14u}
.fh-tr b{font-size:1.4em;font-weight:800}.fh-tr div{color:#f3d58d}
.fh.touch .fh-tr{position:static;text-align:left;font-size:12.5u}.fh.touch .fh-tr b{font-size:1.1em}

.fh-act{position:absolute;right:max(26u,env(safe-area-inset-right));bottom:max(24u,env(safe-area-inset-bottom));display:flex;align-items:flex-end;gap:10u}
.fh-act-tools,.fh-act-aim{display:flex;align-items:flex-end;gap:10u}
.fh.touch .fh-act{position:absolute;inset:0;pointer-events:none;display:block}
.fh.touch .fh-act-tools{position:absolute;left:47.5%;transform:translateX(-50%);bottom:max(10u,env(safe-area-inset-bottom));gap:8u}
.fh.touch .fh-act-aim{position:absolute;right:max(14u,env(safe-area-inset-right));bottom:max(150u,118px);gap:8u;align-items:center}
.fh-do{position:relative;display:grid!important;justify-items:center;gap:4u;font-size:12.5u;text-align:center}
.fh-do .disc{position:relative;width:50u;height:50u;border-radius:50%;display:grid;place-items:center;background:rgba(10,16,28,.58);box-shadow:inset 0 0 0 1.5u rgba(245,234,210,.30),0 3u 10u rgba(0,0,0,.25);transition:background .12s,color .12s,transform .14s cubic-bezier(.2,.9,.3,1)}
.fh-do svg.gl{width:27u;height:27u;filter:none}
.fh-do .ia{width:36u;height:36u;object-fit:contain}
.fh-do:hover .disc,.fh-do.on .disc{background:#f5ead2;color:#131c2b}
.fh-do:active .disc{transform:scale(.92)}
.fh-do kbd{position:absolute;left:50%;top:-6u;transform:translateX(-50%);z-index:1}
.fh-do em{position:absolute;right:-3u;bottom:-3u;min-width:21u;padding:1u 5u;border-radius:11u;background:#f5ead2;color:#131c2b;font:800 12.5u/1.45 system-ui,sans-serif;text-shadow:none}
.fh-do.big .disc{width:82u;height:82u}.fh-do.big .ia{width:60u;height:60u}.fh-do.big svg.gl{width:42u;height:42u}
.fh-do.big .disc{box-shadow:inset 0 0 0 2u rgba(245,234,210,.62),0 5u 18u rgba(0,0,0,.34)}
.fh-do.big.hot .disc{background:#c23f2b;box-shadow:inset 0 0 0 2u #ffe3c4,0 0 26u rgba(232,103,79,.6)}
.fh-do.big.pick .disc{background:#2f7562;box-shadow:inset 0 0 0 2u #d9f3ea,0 0 24u rgba(108,201,182,.5)}
.fh-do.big.hold .disc{background:#f5ead2;color:#131c2b;transform:scale(1.1)}
.fh-do.none{opacity:.55}
.fh.touch .fh-do .disc{width:46u;height:46u}.fh.touch .fh-do.big .disc{width:68u;height:68u}.fh.touch .fh-do.big .ia{width:48u;height:48u}
.fh.touch .fh-do>span:last-child{font-size:11.5u}

.fh-note{position:absolute;top:max(22u,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:15u;max-width:min(620u,70%);padding:12u 24u 12u 13u;border-radius:13u;background:rgba(10,16,28,.88);text-shadow:none;box-shadow:0 9u 28u rgba(0,0,0,.34);animation:fh-note .3s cubic-bezier(.16,1,.3,1) both}
.fh.touch .fh-note{top:max(10u,env(safe-area-inset-top));max-width:46%}
.fh-note.out{opacity:0;transform:translate(-50%,-10u);transition:opacity .2s,transform .2s}
.fh-note strong{flex:none;min-width:50u;padding:6u 11u;border-radius:8u;background:var(--a);color:#fff;font-size:.95em;font-weight:800;text-align:center;white-space:nowrap}
.fh-note b{display:block;font-size:1.1em;line-height:1.35}.fh-note small{display:block;margin-top:2u;color:#c3cad6;font-size:.92em}
@keyframes fh-here{50%{transform:scale(1.07)}}
@keyframes fh-note{from{opacity:0;transform:translate(-50%,-24px)}}
@media (prefers-reduced-motion:reduce){.fh *{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

export type HudPart = 'way' | 'steps' | 'act';
const CLASS: Record<HudPart, string> = { way: 'fh-tl', steps: 'fh-tr', act: 'fh-act' };
const huds = new WeakMap<Phaser.Scene, FieldHud>();

export class FieldHud {
  readonly root: HTMLDivElement;
  private constructor(scene: Phaser.Scene) {
    addStyle('fh-style', STYLE);
    this.root = overlay(scene, 'fh', 45);
    scene.events.once('shutdown', () => huds.delete(scene));
  }

  /** One screen for every system that has something to show in this scene. */
  static of(scene: Phaser.Scene): FieldHud {
    let hud = huds.get(scene);
    if (!hud) { hud = new FieldHud(scene); huds.set(scene, hud); }
    return hud;
  }

  part(name: HudPart): HTMLElement {
    const have = this.root.querySelector<HTMLElement>(`.${CLASS[name]}`);
    if (have) return have;
    const el = document.createElement('div');
    el.className = CLASS[name];
    // A phone keeps its top-right corner for buttons, so the step count joins the guide
    if (name === 'steps' && this.root.classList.contains('touch')) this.part('way').appendChild(el);
    else this.root.appendChild(el);
    return el;
  }

  show(name: HudPart, on: boolean): void { this.part(name).classList.toggle('off', !on); }
}

/** A brief word at the top of the screen: rank gained, out of Balls, a hit taken. */
export function hudNote(scene: Phaser.Scene, html: string, accent: string, holdMs: number): void {
  const root = FieldHud.of(scene).root;
  root.querySelectorAll('.fh-note').forEach(el => el.remove());
  const el = document.createElement('div');
  el.className = 'fh-note';
  el.setAttribute('role', 'status');
  el.style.setProperty('--a', accent);
  el.innerHTML = html;
  root.appendChild(el);
  window.setTimeout(() => el.classList.add('out'), holdMs);
  window.setTimeout(() => el.remove(), holdMs + 220);
}
