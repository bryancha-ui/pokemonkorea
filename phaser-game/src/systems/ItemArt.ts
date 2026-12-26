import type Phaser from 'phaser';
import { TM_MOVE_DATA } from '../data/TMs';
import { TYPE_COLORS } from '../data/StarterData';
import { drawBattleBall } from './BattleBallFX';
import type { ItemDef } from './Items';

// ── Item art ─────────────────────────────────────────────────────────────────
// Every item is drawn, not typed: medicine in gourd bottles and folded paper,
// charms on knotted cords, goods from the counter. Emoji look different on every
// phone and cannot be lit, so they are only a fallback for an unknown key.

const mix = (c: number, to: number, k: number): string => {
  const f = (s: number) => Math.round(((c >> s) & 255) + (((to >> s) & 255) - ((c >> s) & 255)) * k);
  return `rgb(${f(16)},${f(8)},${f(0)})`;
};
const lit = (c: number, k = 0.4) => mix(c, 0xfff6e0, k);
const dim = (c: number, k = 0.4) => mix(c, 0x120c1c, k);

/** Light from the upper left. The id carries the colour, so repeats are identical. */
const grad = (c: number, round = false): [string, string] => {
  const id = `ia${round ? 'r' : 'l'}${c.toString(16)}`;
  const stops = `<stop offset="0" stop-color="${lit(c, 0.5)}"/><stop offset=".45" stop-color="${mix(c, c, 0)}"/><stop offset="1" stop-color="${dim(c, 0.46)}"/>`;
  return [round
    ? `<radialGradient id="${id}" cx=".34" cy=".28" r=".85">${stops}</radialGradient>`
    : `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2=".9">${stops}</linearGradient>`, `url(#${id})`];
};
const shape = (c: number, d: string, round = false): string => { const [def, url] = grad(c, round); return `${def}<path d="${d}" fill="${url}"/>`; };
const shine = (d: string, w = 2.4, o = 0.75): string => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
const ink = (d: string, c: string, w: number): string => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Medicine gourd with a cord at the waist; stronger medicine wears more bands. */
const gourd = (c: number, bands: number): string =>
  shape(c, 'M32 12c6 0 10 4 10 9 0 4-2 6-2 8 7 3 11 8 11 14 0 9-8 15-19 15s-19-6-19-15c0-6 4-11 11-14 0-2-2-4-2-8 0-5 4-9 10-9z', true)
  + shape(0x8a5a30, 'M28 5h8l1 9h-10z') + ink('M23 29.5c5 2.6 13 2.6 18 0', '#c8402e', 3.6) + ink('M41 30c4 1 5 5 3 9', '#c8402e', 2.2)
  + Array.from({ length: bands }, (_, i) => ink(`M${15.5 + i * 0.8} ${46 + i * 4.4}c8 ${4 - i} 25 ${4 - i} ${33 - i * 1.6} 0`, i === 3 ? '#ffe9a6' : '#fff3d6', 2)).join('')
  + shine('M20 40c1-3 3-5 5-6') + shine('M26 20c.4-1.6 1.2-2.6 2.4-3.2', 2);
/** Powder folded in paper, tied with the colour of what it cures. */
const packet = (c: number): string =>
  shape(0xf0e2c0, 'M12 22 32 12l20 10v26L32 56 12 48z') + `<path d="M12 22l20 9 20-9M32 31v25" fill="none" stroke="#b79a66" stroke-width="1.6"/>`
  + ink('M22 17.5 42 26.5v25', mix(c, c, 0), 4) + ink('M42 17.5 22 26.5v25', mix(c, c, 0), 4)
  + shape(c, 'M32 23c-5-8-13-5-10 0 2 3 7 2 10 0zm0 0c5-8 13-5 10 0-2 3-7 2-10 0z');
const crystal = (c: number, halo = false): string =>
  (halo ? `<circle cx="32" cy="32" r="26" fill="${lit(c, 0.6)}" opacity=".28"/>` : '')
  + shape(c, 'M32 6 46 22 41 50 32 58 23 50 18 22z') + `<path d="M32 6 27 24l5 34 5-34z" fill="#fff" opacity=".42"/><path d="M18 22l9 2 5-18zM46 22l-9 2-5-18z" fill="#fff" opacity=".2"/>` + shine('M24 26l3 18', 1.8);
/** Glazed porcelain vial. */
const vial = (c: number, rich: boolean): string =>
  shape(c, 'M25 20h14l1 6c7 4 10 10 10 16 0 9-7 14-18 14s-18-5-18-14c0-6 3-12 10-16z') + shape(rich ? 0xe0b24c : 0xd9d2c2, 'M24 12h16v9H24z') + shape(0x7a4a28, 'M27 6h10v7H27z')
  + ink('M18 41c6-5 9 4 14 0s8 4 14 0', '#ffffff99', 2) + (rich ? ink('M20 48c8 3 16 3 24 0', '#ffe7a0', 2) : '') + shine('M20 38c1-4 3-7 6-9');
const gem = (c: number): string =>
  shape(c, 'M20 10h24l12 16-24 30L8 26z') + '<path d="M20 10l4 16 8-16 8 16 4-16zM8 26h48L32 56z" fill="#fff" opacity=".16"/><path d="M24 26h16l-8 30z" fill="#fff" opacity=".22"/><path d="M8 26h48M24 26l8 30 8-30M20 10l4 16 8-16 8 16 4-16" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/>' + shine('M19 15l-5 7');
const berry = (c: number): string =>
  shape(0x5e9c48, 'M34 17c3-9 12-12 20-9-3 8-11 12-20 9z') + ink('M32 21c0-6-2-10-6-13', '#6b4a2a', 3) + shape(c, 'M32 18c13-4 22 5 22 17 0 13-10 21-22 21S10 48 10 35c0-12 9-21 22-17z', true) + shine('M18 33c1-5 4-8 8-9', 3);
/** Pendant on a knotted cord with a tassel. */
const charm = (c: number): string =>
  ink('M32 5v9', '#c8402e', 3) + ink('M32 14c-9-6-13 3-6 6 3 1 9 1 12 0 7-3 3-12-6-6z', '#c8402e', 2.6)
  + shape(c, 'M32 20l12 9-3 14H23l-3-14z') + '<path d="M32 20l-5 10 5 13 5-13z" fill="#fff" opacity=".3"/>' + shape(0xe0b24c, 'M25 42h14v4H25z')
  + [26, 29, 32, 35, 38].map(x => ink(`M${x} 46v12`, mix(c, 0x20141c, 0.15), 2.2)).join('') + shine('M25 30l-1 7', 1.8);
const disc = (c: number): string =>
  `${grad(0xcfd6e4, true)[0]}<circle cx="32" cy="32" r="26" fill="url(#iarcfd6e4)"/><path d="M32 32 50 13a26 26 0 0 1 8 19zM32 32 14 51a26 26 0 0 1-8-19z" fill="${lit(c, 0.2)}" opacity=".72"/><circle cx="32" cy="32" r="12" fill="${mix(c, c, 0)}"/><circle cx="32" cy="32" r="26" fill="none" stroke="#fff" stroke-opacity=".5"/><circle cx="32" cy="32" r="4.5" fill="#0f1829"/>` + shine('M15 25a18 18 0 0 1 9-10');
const band = (c: number, plate: number): string =>
  shape(c, 'M6 26c16-9 36-9 52 0v12c-16-9-36-9-52 0z') + shape(plate, 'M22 19h20l3 12-13 6-13-6z') + ink('M56 34c3 6 1 12-3 18M54 35c0 6-3 10-8 13', mix(c, 0x120c1c, 0.2), 4) + shine('M25 23h9');
const bundle = (c: number): string =>
  shape(c, 'M10 34c2-10 12-14 22-14s20 4 22 14c2 14-8 23-22 23S8 48 10 34z', true) + shape(c, 'M32 22c-4-14-18-16-18-6 0 6 10 8 18 6zm0 0c4-14 18-16 18-6 0 6-10 8-18 6z') + ink('M32 24c-8 6-13 14-14 24M32 24c8 6 13 14 14 24', '#ffffff44', 2) + shape(0xe0b24c, 'M27 18h10v8H27z') + shine('M16 36c1-4 4-7 7-8');
const drink = (c: number, label: number): string =>
  shape(c, 'M26 6h12v8c6 3 8 8 8 13v27c0 3-2 5-5 5H23c-3 0-5-2-5-5V27c0-5 2-10 8-13z') + shape(label, 'M18 32h28v14H18z') + shape(0xd9d2c2, 'M25 4h14v6H25z') + shine('M23 24v28', 2.6, 0.55);

const NAMED: Record<string, () => string> = {
  potion: () => gourd(0xb98a56, 1), superpotion: () => gourd(0xc9763e, 2), hyperpotion: () => gourd(0xb84a5e, 3), maxpotion: () => gourd(0x4c74b8, 4),
  antidote: () => packet(0x9a4fb0), paralyzeheal: () => packet(0xe0b22c), burnheal: () => packet(0xd8542e), iceheal: () => packet(0x58b4d8), awakening: () => packet(0x5870c8), fullheal: () => packet(0x35a878),
  revive: () => crystal(0xe8b23a), maxrevive: () => crystal(0xf0c848, true), ether: () => vial(0x6fb3a6, false), elixir: () => vial(0x5a62b8, true),
  firestone: () => gem(0xe5562c), waterstone: () => gem(0x2f86d8), thunderstone: () => gem(0xe8b820), leafstone: () => gem(0x4fa24a), icestone: () => gem(0x86d4e8), moonstone: () => gem(0x8088b8), sunstone: () => gem(0xe88a28), shinystone: () => gem(0xd8d8b0), duskstone: () => gem(0x5a3a80), dawnstone: () => gem(0x58c4a8),
  oranberry: () => berry(0x3f62c0), sitrusberry: () => berry(0xe8c032), lumberry: () => berry(0x5fae4a),
  leftovers: () => shape(0x8c4a2e, 'M8 24h48l-4 28c0 3-2 4-5 4H17c-3 0-5-1-5-4z') + shape(0xf6f0e0, 'M10 24c0-8 10-12 22-12s22 4 22 12z', true) + shape(0xd8542e, 'M26 14h12v8H26z') + shape(0x4c8a3e, 'M40 17h10v6H40z') + shape(0xe8b83a, 'M14 17h10v6H14z') + ink('M12 32h40', '#e0b24c', 2.4),
  focussash: () => band(0xc8402e, 0xe0b24c), muscleband: () => band(0xd87a2a, 0x8a94a4), expertbelt: () => band(0x20242e, 0xe0b24c),
  shellbell: () => shape(0xe0c090, 'M32 10c12 0 17 12 18 26l4 10H10l4-10c1-14 6-26 18-26z') + ink('M32 12v32M24 16c-3 8-4 18-4 28M40 16c3 8 4 18 4 28', '#a5733c', 1.8) + shape(0xc89038, 'M27 46h10c0 7-2 9-5 9s-5-2-5-9z', true) + ink('M32 10c-5-7 5-7 0 0', '#c8402e', 2.6) + shine('M20 30c1-6 3-10 6-13'),
  wiseglasses: () => `<circle cx="19" cy="34" r="12" fill="#bfe4f0" opacity=".45"/><circle cx="45" cy="34" r="12" fill="#bfe4f0" opacity=".45"/>` + ink('M31 33c0-3 2-3 2 0M7 32 4 22M57 32l3-10', '#5a4030', 3) + '<circle cx="19" cy="34" r="12" fill="none" stroke="#5a4030" stroke-width="3.5"/><circle cx="45" cy="34" r="12" fill="none" stroke="#5a4030" stroke-width="3.5"/>' + shine('M13 31c1-3 3-4 5-5') + shine('M39 31c1-3 3-4 5-5'),
  rockyhelmet: () => shape(0x8a7a66, 'M8 42c0-18 10-29 24-29s24 11 24 29z', true) + shape(0x6a5c4c, 'M5 41h54v8H5z') + shape(0xa89880, 'M32 4l5 12H27zM14 14l8 7-9 5zM50 14l-8 7 9 5z') + shine('M17 33c2-6 5-9 9-11'),
  quickclaw: () => [0, 12, 24].map(x => shape(0xf2e8d2, `M${12 + x} 46c-4-14 0-28 9-38 0 13 5 24 1 38z`)).join('') + shape(0x7a4a28, 'M9 42h46v11H9z') + ink('M12 47h40', '#e0b24c', 2.4),
  freshwater: () => drink(0x9ad4ea, 0x3f86c8), sodapop: () => drink(0x5fae8a, 0xf0e2c0), lemonade: () => drink(0xf0d468, 0xf6f0e0), moomoomilk: () => drink(0xf6f0e6, 0x6a86b8),
  lavacookie: () => shape(0xb87a44, 'M32 8c14 0 24 10 24 24S46 56 32 56 8 46 8 32 18 8 32 8z', true) + [[24, 24], [40, 22], [44, 38], [29, 42], [20, 36]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#5a2c1c"/>`).join('') + ink('M20 30c6-4 8 6 14 2s8 2 12-2', '#d8542e', 3),
  expshare: () => shape(0x3c5a86, 'M14 20h36c3 0 5 2 5 5v26c0 3-2 5-5 5H14c-3 0-5-2-5-5V25c0-3 2-5 5-5z') + shape(0x9fe0d0, 'M15 27h22v14H15z') + ink('M44 20 52 5', '#d9d2c2', 3) + `<circle cx="46" cy="31" r="4" fill="#e0b24c"/><circle cx="46" cy="43" r="4" fill="#c8402e"/>` + ink('M16 48h20', '#ffffff66', 2.4),
};
const HELD_TYPE: Record<string, string> = { silkscarf: 'normal', charcoal: 'fire', mysticwater: 'water', miracleseed: 'grass', magnet: 'electric', nevermeltice: 'ice', blackbelt: 'fighting', poisonbarb: 'poison', softsand: 'ground', sharpbeak: 'flying', twistedspoon: 'psychic', silverpowder: 'bug', hardstone: 'rock', spelltag: 'ghost', dragonfang: 'dragon', blackglasses: 'dark', metalcoat: 'steel', pixieplate: 'fairy' };
const SOUVENIR: Record<string, number> = { sv_munkain: 0x5f9c52, sv_vipour: 0xd0602e, sv_onnurian: 0x3c80b8, sv_corrpanda: 0x5a4a74, sv_nabi: 0xb84a7e, sv_jangseung: 0x8a7a66 };

const MATERIAL: Record<string, () => string> = {
  apricorn: () => shape(0xd8622a, 'M32 22c14 0 21 8 21 17S44 57 32 57 11 48 11 39s7-17 21-17z', true) + shape(0x6b4a2a, 'M12 30c3-10 11-14 20-14s17 4 20 14c-6-3-12-4-20-4s-14 1-20 4z') + ink('M32 16c0-5 2-8 6-10', '#5b4128', 3.6) + shine('M18 40c0-4 1-6 3-8', 3),
  tumblestone: () => shape(0x8a8276, 'M8 46l8-10 18-3 18 6 5 9-8 8H16z') + shape(0xf0a040, 'M22 38 26 14l7-6 6 8-3 24z') + shape(0xe08a2c, 'M36 40l4-18 7-3 4 8-7 15z') + '<path d="M26 14l7-6-2 30-9 0z" fill="#fff" opacity=".32"/>' + shine('M28 18l-2 14', 1.8),
  medicinal_leek: () => shape(0xf4f0dc, 'M26 60c-4-6-3-12 1-18h10c4 6 5 12 1 18z') + shape(0x5fa858, 'M27 44C20 28 14 18 8 12c12 4 20 14 23 30z') + shape(0x4c9448, 'M37 44c6-16 12-26 19-31-11 4-20 13-22 29z') + shape(0x78bc62, 'M28 44c-1-18 0-30 5-40 4 11 5 23 3 40z') + ink('M27 48h10', '#c8402e', 3) + shine('M32 14v20', 1.6, 0.5),
  iron_chunk: () => shape(0x8794a6, 'M10 40l6-18 16-10 18 8 6 18-12 16H22z') + '<path d="M16 22l14 8 20-10M30 30l-8 24M30 30l14 22" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1.6"/><path d="M16 22l14 8-8 24-12-14z" fill="#0d1522" opacity=".2"/>' + shine('M20 24l10-7'),
  smoke_herb: () => ink('M32 60C31 42 31 26 36 8', '#4c7f5c', 3.4) + [14, 22, 30, 38, 46].map((y, i) => shape(0x72b095, `M${35 - i * 0.6} ${y + 4}c-8-9-${13 + i * 2}-8-${17 + i * 2}-3 5 4 11 6 ${17 + i * 2} 3z`) + shape(0x5f9c80, `M${35 - i * 0.6} ${y + 4}c7-9 ${11 + i * 2}-9 ${15 + i * 2}-4-4 5-9 7-${15 + i * 2} 4z`)).join(''),
  smoke_bomb: () => shape(0x6a5f86, 'M32 20c12 0 20 8 20 19S43 59 32 59s-20-9-20-20 8-19 20-19z', true) + ink('M13 38c10 4 28 4 38 0', '#d8c49a', 3) + shape(0xd8c49a, 'M27 14h10v8H27z') + ink('M32 14c0-7 6-9 11-6', '#8a5a30', 2.6) + '<circle cx="44" cy="8" r="3.4" fill="#ffb33c"/>' + shine('M19 36c1-5 3-7 6-9'),
};
export const materialArt = (key: string): string => `<svg class="ia" viewBox="0 0 64 64" aria-hidden="true">${(MATERIAL[key] ?? MATERIAL.iron_chunk)()}</svg>`;

const balls = new Map<string, string>();
/** The game's own wooden Balls, painted once by the same code that throws them. */
function ballImage(scene: Phaser.Scene, key: string): string {
  const hit = balls.get(key);
  if (hit) return hit;
  const name = `__itemart_${key}`, g = scene.make.graphics({ x: 0, y: 0 }, false);
  drawBattleBall(g, 64, 62, key, 46);
  g.generateTexture(name, 128, 128);
  g.destroy();
  const url = (scene.textures.get(name).getSourceImage() as HTMLCanvasElement).toDataURL();
  scene.textures.remove(name);
  balls.set(key, url);
  return url;
}

/** Markup for an item's picture; it fills whatever box it is put in. */
export function itemArt(scene: Phaser.Scene, def: ItemDef): string {
  if (def.category === 'ball') return `<img class="ia" alt="" draggable="false" src="${ballImage(scene, def.key)}">`;
  const tone = (type: string | undefined) => (TYPE_COLORS as Record<string, number>)[type ?? ''] ?? 0x8a94a4;
  const art = NAMED[def.key]?.()
    ?? (HELD_TYPE[def.key] ? charm(tone(HELD_TYPE[def.key])) : undefined)
    ?? (def.category === 'hm' ? disc(def.key.startsWith('hm') ? 0xe0b24c : tone(TM_MOVE_DATA[(def.move ?? '').toLowerCase()]?.type)) : undefined)
    ?? (def.category === 'souvenir' ? bundle(SOUVENIR[def.key] ?? 0x8a5a9a) : undefined);
  return art ? `<svg class="ia" viewBox="0 0 64 64" aria-hidden="true">${art}</svg>` : `<span class="ia ia-e">${def.icon}</span>`;
}
