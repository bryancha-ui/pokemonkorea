import { GROUND_NOISE } from './Daylight';
import { makeBoulders } from './Stone';
import * as THREE from 'three';
import { performanceProfile } from './PerformanceProfile';

export type ArenaTickFn = (time: number) => void;

const ARENA_TICKS_KEY = 'pkArenaTicks';

/** Register a zero-allocation per-frame animation callback on the battle root. */
export function registerArenaAnimator(root: THREE.Object3D, fn: ArenaTickFn): void {
  const list = (root.userData[ARENA_TICKS_KEY] as ArenaTickFn[] | undefined) ?? [];
  list.push(fn);
  root.userData[ARENA_TICKS_KEY] = list;
}

/** Advance all registered battle-arena shaders and ambient set-pieces. */
export function tickArenaAnimations(root: THREE.Object3D, time: number): void {
  const list = root.userData[ARENA_TICKS_KEY] as ArenaTickFn[] | undefined;
  if (!list) return;
  for (let i = 0; i < list.length; i++) list[i](time);
}

export function hexCss(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function mixHex(a: number, b: number, t: number): number {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
}

let sharedRockBump: THREE.CanvasTexture | null = null;
let sharedWoodBump: THREE.CanvasTexture | null = null;

/** Shared procedural micro-grain stone bump texture (marked pkSharedDetailTexture so resetWorld keeps it). */
export function getSharedRockBump(): THREE.CanvasTexture {
  if (sharedRockBump) return sharedRockBump;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 4409;
  const rnd = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 2400; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 1.2 + rnd() * 6.5;
    const v = Math.round(92 + rnd() * 76);
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rnd() * 0.6), rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 65; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(40,40,40,0.32)' : 'rgba(215,215,215,0.22)';
    ctx.lineWidth = 0.8 + rnd() * 1.4;
    let x = rnd() * 256;
    let y = rnd() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rnd() - 0.5) * 38;
      y += (rnd() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData.pkSharedDetailTexture = true;
  sharedRockBump = tex;
  return tex;
}

/** Shared procedural wood-grain bump map. */
export function getSharedWoodBump(): THREE.CanvasTexture {
  if (sharedWoodBump) return sharedWoodBump;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = Math.round(116 + Math.sin(y * 0.24) * 18 + Math.cos(y * 0.71) * 10);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.userData.pkSharedDetailTexture = true;
  sharedWoodBump = tex;
  return tex;
}

export function pbrStoneMat(color: number, roughness = 0.78, metalness = 0.06): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    bumpMap: getSharedRockBump(),
    bumpScale: 0.035,
  });
}

export function pbrWoodMat(color: number, roughness = 0.56, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    bumpMap: getSharedWoodBump(),
    bumpScale: 0.022,
  });
}

export function pbrMetalMat(color: number, roughness = 0.28, metalness = 0.78): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

export function pbrGlowMat(color: number, intensity = 1.15, opacity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.22,
    metalness: 0.08,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  });
}

/** High-resolution PBR outdoor battle court texture set (Albedo + Bump + Roughness). */
export function makeOutdoorGroundPBR(opts: {
  geography: string;
  center: number;
  middle: number;
  edge: number;
  spot: number;
  accent: number;
}): THREE.MeshStandardMaterial {
  const res = performanceProfile().constrained ? 1024 : 1536;
  const scale = res / 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = albedoCanvas.height = res;
  const ctx = albedoCanvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Rich multi-stop radial terrain base
  const grad = ctx.createRadialGradient(256, 250, 24, 256, 256, 265);
  grad.addColorStop(0, hexCss(mixHex(opts.center, 0xffffff, 0.08)));
  grad.addColorStop(0.45, hexCss(opts.center));
  grad.addColorStop(0.76, hexCss(opts.middle));
  grad.addColorStop(1, hexCss(opts.edge));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  let seed = 9187;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

  const geo = opts.geography;
  const isWoodDeck = geo === 'ferry';
  const isWater = geo === 'ocean';
  const isSand = geo === 'coast' || geo === 'autumnCoast';
  const isSnow = geo === 'snow' || geo === 'snowForest';
  const isIce = geo === 'iceCave';
  const isStoneRuins = geo === 'ruins' || geo === 'haunted';
  const isVolcano = geo === 'volcano';
  const isCave = geo === 'cave';

  if (isWoodDeck) {
    // Teak yacht/ferry planks with dark marine caulking & subtle plank tone variation
    for (let i = 0; i < 22; i++) {
      const y = i * 24;
      const shade = (i % 3 === 0 ? 0.06 : i % 2 === 0 ? -0.04 : 0.02);
      ctx.fillStyle = shade >= 0
        ? hexCss(mixHex(opts.center, 0xffffff, shade))
        : hexCss(mixHex(opts.center, 0x2b1708, -shade));
      ctx.fillRect(0, y, 512, 23);
      ctx.fillStyle = 'rgba(48, 28, 14, 0.72)';
      ctx.fillRect(0, y + 22.4, 512, 1.6);
      bctx.fillStyle = '#303030';
      bctx.fillRect(0, y + 22, 512, 2);
      for (let x = (i % 2) * 64; x < 512; x += 128) {
        ctx.fillStyle = 'rgba(48, 28, 14, 0.55)';
        ctx.fillRect(x, y, 1.4, 23);
        // Brass deck rivets
        ctx.fillStyle = 'rgba(218, 182, 112, 0.65)';
        ctx.beginPath();
        ctx.arc(x + 4, y + 5, 1.1, 0, Math.PI * 2);
        ctx.arc(x + 4, y + 18, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (isStoneRuins) {
    // Ancient Korean stone courtyard flagstones with mossy/shadowed joints
    const ringCount = 7;
    ctx.strokeStyle = geo === 'ruins' ? 'rgba(62, 88, 48, 0.55)' : 'rgba(22, 16, 30, 0.65)';
    bctx.strokeStyle = '#363636';
    for (let r = 1; r <= ringCount; r++) {
      const rad = r * 34;
      ctx.lineWidth = 2.2;
      bctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(256, 256, rad, 0, Math.PI * 2); ctx.stroke();
      bctx.beginPath(); bctx.arc(256, 256, rad, 0, Math.PI * 2); bctx.stroke();
      const segs = 8 + r * 4;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2 + (r % 2) * 0.14;
        ctx.beginPath();
        ctx.moveTo(256 + Math.cos(a) * (rad - 34), 256 + Math.sin(a) * (rad - 34));
        ctx.lineTo(256 + Math.cos(a) * rad, 256 + Math.sin(a) * rad);
        ctx.stroke();
        bctx.beginPath();
        bctx.moveTo(256 + Math.cos(a) * (rad - 34), 256 + Math.sin(a) * (rad - 34));
        bctx.lineTo(256 + Math.cos(a) * rad, 256 + Math.sin(a) * rad);
        bctx.stroke();
      }
    }
  } else if (isIce) {
    // Glacial specular ice with subsurface crystalline fracture lines
    for (let i = 0; i < 36; i++) {
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(130,225,255,0.28)';
      bctx.strokeStyle = '#a8a8a8';
      ctx.lineWidth = bctx.lineWidth = 0.8 + rand() * 1.6;
      let x = 40 + rand() * 432;
      let y = 40 + rand() * 432;
      ctx.beginPath(); ctx.moveTo(x, y);
      bctx.beginPath(); bctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rand() - 0.5) * 68;
        y += (rand() - 0.5) * 68;
        ctx.lineTo(x, y);
        bctx.lineTo(x, y);
      }
      ctx.stroke();
      bctx.stroke();
    }
  } else if (isVolcano || isCave) {
    // Cracked basalt / magma-veined subterranean stone
    for (let i = 0; i < 28; i++) {
      ctx.strokeStyle = isVolcano
        ? (i % 2 === 0 ? 'rgba(255, 108, 32, 0.62)' : 'rgba(255, 190, 80, 0.38)')
        : 'rgba(164, 142, 210, 0.24)';
      bctx.strokeStyle = '#2d2d2d';
      ctx.lineWidth = isVolcano ? 1.8 + rand() * 2.2 : 1.3;
      bctx.lineWidth = 2.5;
      let x = 48 + rand() * 416;
      let y = 48 + rand() * 416;
      ctx.beginPath(); ctx.moveTo(x, y);
      bctx.beginPath(); bctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rand() - 0.5) * 58;
        y += (rand() - 0.5) * 58;
        ctx.lineTo(x, y);
        bctx.lineTo(x, y);
      }
      ctx.stroke();
      bctx.stroke();
    }
  } else if (isSand) {
    // Wind-rippled coastal sand & wet tide ring at outer perimeter
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.24)';
    bctx.strokeStyle = '#969696';
    ctx.lineWidth = bctx.lineWidth = 1.6;
    for (let y = 24; y < 492; y += 16) {
      ctx.beginPath(); bctx.beginPath();
      for (let x = 16; x <= 496; x += 12) {
        const yy = y + Math.sin(x * 0.04 + y * 0.07) * 3.4;
        if (x === 16) { ctx.moveTo(x, yy); bctx.moveTo(x, yy); }
        else { ctx.lineTo(x, yy); bctx.lineTo(x, yy); }
      }
      ctx.stroke(); bctx.stroke();
    }
  } else if (!isWater && !isSnow) {
    // Mowed stadium-lawn subtle diagonal turf stripes for meadow/woodland/forest/mountain
    ctx.save();
    ctx.globalAlpha = 0.045;
    for (let i = -8; i < 16; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#0f2410';
      ctx.fillRect(0, i * 40, 512, 20);
    }
    ctx.restore();
  }

  // Worn earth / snow / sand combatant footpads at the exact player & enemy anchors
  if (!isWater && !isWoodDeck && !isIce) {
    const drawPad = (x: number, y: number, r: number) => {
      const g = ctx.createRadialGradient(x, y, 6, x, y, r);
      g.addColorStop(0, hexCss(opts.spot));
      g.addColorStop(0.55, `${hexCss(opts.spot)}cc`);
      g.addColorStop(1, `${hexCss(opts.spot)}00`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    ctx.save();
    ctx.globalAlpha = isSnow ? 0.42 : 0.58;
    drawPad(215, 266, 64);
    drawPad(303, 200, 68);
    ctx.restore();
  }

  // High-density organic micro-detail (grass blades, pebbles, snow sparkles, autumn leaves)
  const detailCount = performanceProfile().constrained ? 6500 : 11500;
  for (let j = 0; j < detailCount; j++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const pick = rand();
    if (isSnow) {
      ctx.fillStyle = pick > 0.5 ? 'rgba(255,255,255,0.42)' : 'rgba(165,205,238,0.22)';
    } else if (geo === 'autumnCoast' && pick > 0.86) {
      ctx.fillStyle = pick > 0.93 ? 'rgba(214,68,36,0.58)' : 'rgba(235,168,44,0.52)';
    } else {
      ctx.fillStyle = pick > 0.5 ? 'rgba(255,248,215,0.16)' : 'rgba(32,26,38,0.11)';
    }
    const rx = 0.25 + rand() * 1.15;
    const ry = 0.12 + rand() * 0.48;
    const ang = rand() * Math.PI;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
    if (j % 3 === 0) {
      bctx.fillStyle = pick > 0.5 ? 'rgba(175,175,175,0.24)' : 'rgba(86,86,86,0.24)';
      bctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // Crisp Korean-accented Pokémon Battle Court lines (Scarlet/Violet + Hanok geometric corner fretwork)
  ctx.save();
  const lineCol = isWoodDeck
    ? 'rgba(255, 236, 188, 0.46)'
    : isSnow || isIce
      ? 'rgba(110, 178, 230, 0.42)'
      : isVolcano
        ? 'rgba(255, 166, 92, 0.36)'
        : 'rgba(255, 255, 255, 0.30)';
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(74, 94, 364, 324);
  // Corner Korean fretwork accents (귀갑/전통 모서리 장식)
  for (const [cx, cy, sx, sy] of [[74, 94, 1, 1], [438, 94, -1, 1], [74, 418, 1, -1], [438, 418, -1, -1]] as const) {
    ctx.strokeRect(cx, cy, sx * 16, sy * 16);
  }
  ctx.beginPath();
  ctx.moveTo(74, 256); ctx.lineTo(202, 256);
  ctx.moveTo(310, 256); ctx.lineTo(438, 256);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(256, 256, 54, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(256, 256, 15, 0, Math.PI * 2); ctx.stroke();
  // Outer stone/turf border ring near CircleGeometry edge
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath(); ctx.arc(256, 256, 242, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;

  const roughness = isIce ? 0.14
    : isWater ? 0.18
    : isWoodDeck ? 0.52
    : isSand ? 0.72
    : isSnow ? 0.68
    : isStoneRuins ? 0.74
    : 0.84;

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: isIce ? 0.012 : isWoodDeck ? 0.022 : 0.032,
    roughness,
    metalness: isIce ? 0.12 : isWoodDeck ? 0.06 : 0.03,
  });
  // Subtle self-illumination in dark caves/volcanoes so ground detail always reads clearly on mobile GPUs
  if (isCave || isVolcano || geo === 'haunted' || isIce) {
    mat.emissive = new THREE.Color(opts.center);
    mat.emissiveIntensity = 0.14;
  }
  return mat;
}

/** High-resolution PBR indoor / stadium / League championship court floor material. */
export function makeIndoorCourtPBR(opts: {
  family: string;
  motif: string;
  floor: number;
  floorAlt: number;
  trim: number;
  accent: number;
}): THREE.MeshStandardMaterial {
  const res = performanceProfile().constrained ? 1024 : 1536;
  const scale = res / 512;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = res;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Base floor fill with subtle stadium spotlight vignette
  const bgGrad = ctx.createRadialGradient(256, 256, 30, 256, 256, 340);
  bgGrad.addColorStop(0, hexCss(mixHex(opts.floorAlt, 0xffffff, 0.08)));
  bgGrad.addColorStop(0.58, hexCss(opts.floor));
  bgGrad.addColorStop(1, hexCss(mixHex(opts.floor, 0x05070d, 0.32)));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  const isWood = opts.motif === 'dojo' || (opts.family === 'lab' && opts.motif === 'tide');
  const isIce = opts.motif === 'frost';
  const isMarble = opts.motif === 'idol' || opts.motif === 'throne' || opts.motif === 'shadow'
    || opts.motif === 'spirit' || opts.motif === 'crane';
  const isSteel = opts.motif === 'forge' || opts.motif === 'storm';

  if (isWood) {
    // Waxed Korean 마루 hardwood planks
    for (let row = 0; row < 16; row++) {
      const y = row * 32;
      ctx.fillStyle = row % 2 === 0
        ? `${hexCss(opts.floorAlt)}cc`
        : `${hexCss(mixHex(opts.floor, 0xffffff, 0.05))}cc`;
      ctx.fillRect(0, y, 512, 31);
      ctx.fillStyle = 'rgba(28, 16, 8, 0.45)';
      ctx.fillRect(0, y + 30.8, 512, 1.2);
      bctx.fillStyle = '#3c3c3c';
      bctx.fillRect(0, y + 30, 512, 2);
      for (let x = (row % 2) * 64; x < 512; x += 128) {
        ctx.fillRect(x, y, 1.1, 32);
        bctx.fillRect(x, y, 1.5, 32);
      }
    }
  } else if (isIce) {
    // Polished figure-skating / championship ice rink with subtle arc skate traces
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.38)' : 'rgba(155,220,255,0.28)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(90 + (i * 57) % 340, 80 + (i * 83) % 350, 36 + (i % 5) * 18, 0.2, 2.1);
      ctx.stroke();
    }
  } else {
    // Architectural stone / marble / steel large tiles with beveled grout seams
    const cols = 8;
    const rows = 8;
    const cw = 512 / cols;
    const ch = 512 / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillStyle = `${hexCss(opts.floorAlt)}88`;
          ctx.fillRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
        }
        if (isMarble) {
          // Subtle diagonal marble veining
          ctx.strokeStyle = `${hexCss(mixHex(opts.accent, 0xffffff, 0.5))}1a`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(x * cw + 6, y * ch + 12 + ((x * 17) % 24));
          ctx.bezierCurveTo(
            x * cw + 24, y * ch + 4,
            x * cw + 42, y * ch + 52,
            x * cw + cw - 6, y * ch + 28,
          );
          ctx.stroke();
        }
      }
    }
    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i <= cols; i++) {
      ctx.beginPath(); ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * ch); ctx.lineTo(512, i * ch); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(i * cw, 0); bctx.lineTo(i * cw, 512); bctx.stroke();
      bctx.beginPath(); bctx.moveTo(0, i * ch); bctx.lineTo(512, i * ch); bctx.stroke();
    }
  }

  // Championship Stadium Court Regulation Lines + Korean Dancheong Corner Seals
  const accentHex = hexCss(opts.accent);
  ctx.save();
  ctx.strokeStyle = `${accentHex}99`;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(42, 54, 428, 404);
  ctx.strokeStyle = `${hexCss(mixHex(opts.accent, 0xffffff, 0.55))}cc`;
  ctx.lineWidth = 1.3;
  ctx.strokeRect(48, 60, 416, 392);

  // Corner Korean traditional geometric seals
  for (const [cx, cy, sx, sy] of [[48, 60, 1, 1], [464, 60, -1, 1], [48, 452, 1, -1], [464, 452, -1, -1]] as const) {
    ctx.strokeRect(cx, cy, sx * 22, sy * 22);
    ctx.strokeRect(cx + sx * 6, cy + sy * 6, sx * 10, sy * 10);
  }

  // Center division line & Poké Ball stadium emblem
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(48, 256); ctx.lineTo(186, 256);
  ctx.moveTo(326, 256); ctx.lineTo(464, 256);
  ctx.stroke();

  ctx.lineWidth = 3.0;
  ctx.beginPath(); ctx.arc(256, 256, 70, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(256, 256, 58, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = `${accentHex}22`;
  ctx.beginPath(); ctx.arc(256, 256, 58, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(256, 256, 20, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;

  const roughness = isIce ? 0.11
    : isMarble ? 0.24
    : isSteel ? 0.34
    : isWood ? 0.44
    : opts.family === 'lab' ? 0.32
    : 0.46;
  const metalness = isSteel ? 0.48
    : isMarble ? 0.16
    : isIce ? 0.10
    : 0.08;

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: isIce ? 0.008 : 0.02,
    roughness,
    metalness,
  });
}

/** Animated GLSL 3D water surface with shoreline foam, caustics and sky specular sheen. */
export function makeAnimatedWaterSurface(
  root: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  opts: {
    deepColor: number;
    shallowColor: number;
    foamColor?: number;
    innerShoreRadius?: number;
    opacity?: number;
  },
): THREE.Mesh {
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color(opts.deepColor) },
    uShallow: { value: new THREE.Color(opts.shallowColor) },
    uFoam: { value: new THREE.Color(opts.foamColor ?? 0xe8fbff) },
    uShoreR: { value: opts.innerShoreRadius ?? 11.05 },
    uOpacity: { value: opts.opacity ?? 0.92 },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float wave = sin(wp.x * 0.85 + uTime * 1.65) * 0.035
                   + cos(wp.z * 0.95 - uTime * 1.35) * 0.03;
        wp.y += wave;
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uFoam;
      uniform float uShoreR;
      uniform float uOpacity;
      varying vec3 vWorld;
      varying vec2 vUv;
      ${GROUND_NOISE}
      float sea(vec2 p){
        return pkNoise(p*.62+uTime*vec2(.10,.16))*.55+pkNoise(p*vec2(1.5,2.3)-uTime*vec2(.22,-.17))*.30
          +pkNoise(p*vec2(3.4,5.2)+uTime*vec2(-.31,.44))*.15;
      }
      void main() {
        vec2 p = vWorld.xz;
        float r = length(p), shoreDist = abs(r - uShoreR);
        float h = sea(p); const float e = .09;
        vec2 slope = vec2(sea(p + vec2(e, 0.)) - h, sea(p + vec2(0., e)) - h) / e;
        vec3 n = normalize(vec3(-slope.x * .55, 1., -slope.y * .55));
        vec3 v = normalize(cameraPosition - vWorld);
        float facing = clamp(dot(n, v), 0., 1.), fresnel = pow(1. - facing, 3.6);

        // Clear over the shelf, deep further out, with light webbing through the shallows
        float shelf = uShoreR > .5 ? exp(-shoreDist * .34) : exp(-r * r * .012) * .75;
        vec3 col = mix(uDeep, uShallow, clamp(shelf + (h - .5) * .75, 0., 1.));
        vec2 w = p * 1.15 + slope * .35;
        float web = min(abs(pkNoise(w + uTime * .16) - .5), abs(pkNoise(w * 1.3 - uTime * .13 + 7.) - .5));
        col += uFoam * (1. - smoothstep(.0, .07, web)) * .16 * (.35 + shelf);

        vec3 sky = mix(uFoam * .92, uDeep * 1.6 + .10, smoothstep(.05, .7, reflect(-v, n).y));
        col = mix(col, sky, clamp(.05 + fresnel * .72, 0., .68));
        vec3 sun = normalize(vec3(-.42, .62, -.66));
        float glint = pow(max(dot(n, normalize(sun + v)), 0.), 210.);
        col += vec3(1., .93, .78) * glint * 1.5;
        col = mix(col, uFoam, smoothstep(.70, .80, h) * .42 * pkNoise(p * 6.5));

        if (uShoreR > 0.5) {
          float ragged = (pkNoise(p * 1.7 + uTime * .25) - .5) * .8;
          float lap = sin(shoreDist * 3.6 - uTime * 1.5 + ragged * 3.);
          float foam = exp(-(shoreDist + ragged * .35) * 1.35) * smoothstep(.1, .9, lap) * (.55 + .45 * pkNoise(p * 9.));
          foam = max(foam, (1. - smoothstep(.05, .24, shoreDist + ragged * .2)) * .8);
          col = mix(col, uFoam, clamp(foam, 0., .9));
        }
        // Melt into the painted horizon instead of ending in a hard rim
        gl_FragColor = vec4(mix(col, sky, smoothstep(13., 23., r) * .55), uOpacity * (1. - smoothstep(20.5, 23.9, r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.userData.noShadow = true;
  registerArenaAnimator(root, (t) => { uniforms.uTime.value = t; });
  return mesh;
}

/** Animated GLSL molten magma / forge lava surface. */
export function makeAnimatedLavaSurface(
  root: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  opacity = 0.95,
): THREE.Mesh {
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: opacity },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: opacity < 1,
    depthWrite: opacity >= 1,
    uniforms,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec3 vWorld;
      void main() {
        float n1 = sin(vWorld.x * 1.9 + uTime * 1.3) * cos(vWorld.z * 1.8 - uTime * 1.1);
        float n2 = sin((vWorld.x - vWorld.z) * 2.7 + uTime * 1.9);
        float heat = clamp(0.5 + 0.35 * n1 + 0.25 * n2, 0.0, 1.0);
        vec3 crust = vec3(0.22, 0.05, 0.02);
        vec3 magma = vec3(1.0, 0.33, 0.05);
        vec3 core = vec3(1.0, 0.84, 0.32);
        vec3 col = heat < 0.55 ? mix(crust, magma, heat / 0.55) : mix(magma, core, (heat - 0.55) / 0.45);
        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.userData.noShadow = true;
  registerArenaAnimator(root, (t) => { uniforms.uTime.value = t; });
  return mesh;
}

/** Soft volumetric diagonal sunbeam / spotlight shafts behind the arena. */
export function addSunbeamShafts(
  root: THREE.Object3D,
  positions: ReadonlyArray<readonly [number, number, number]>,
  colorHex: number,
  opacity = 0.085,
  tiltZ = -0.24,
): void {
  // Approximate the optical path through a shaft. A flat cylinder with a
  // constant opacity produces hard polygon edges as the camera pans.
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { tint: { value: new THREE.Color(colorHex) }, strength: { value: opacity } },
    vertexShader: `
      varying vec3 n, eye;
      varying float h;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        eye = -p.xyz;
        n = normalMatrix * normal;
        h = uv.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float strength;
      varying vec3 n, eye;
      varying float h;
      void main() {
        float edge = max(0., dot(normalize(n), normalize(eye)));
        float taper = smoothstep(0.,0.25,h) * (1. - smoothstep(.68,1.,h));
        gl_FragColor = vec4(tint, strength * edge * edge * taper * 1.85);
        #include <colorspace_fragment>
      }`,
  });
  const beams: THREE.Mesh[] = [];
  for (const [x, y, z] of positions) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.25, 6.4, 14, 1, true), mat);
    beam.position.set(x, y, z);
    beam.rotation.z = tiltZ;
    beam.userData.noShadow = true;
    root.add(beam);
    beams.push(beam);
  }
  registerArenaAnimator(root, (t) => {
    mat.uniforms.strength.value = opacity * (0.82 + 0.18 * Math.sin(t * 0.9));
  });
}

/** Authentic Korean carved granite stone lantern (석등) with warm glowing chamber. */
export function addKoreanStoneLantern(
  root: THREE.Object3D,
  x: number,
  z: number,
  glowColor: number,
  scale = 1,
  stoneColor = 0x8a867e,
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const stoneMat = pbrStoneMat(stoneColor, 0.76);
  const darkStone = pbrStoneMat(mixHex(stoneColor, 0x222026, 0.25), 0.8);

  // Octagonal plinth & lotus base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 0.20, 8), darkStone);
  base.position.y = 0.10;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.68, 8), stoneMat);
  shaft.position.y = 0.54;
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.14, 8), darkStone);
  table.position.y = 0.95;
  g.add(base, shaft, table);

  // Four corner posts + glowing paper/flame core
  const glowMat = pbrGlowMat(glowColor, 1.45, 0.92);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.36, 8), glowMat);
  core.position.y = 1.20;
  g.add(core);
  for (const [px, pz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.06), stoneMat);
    post.position.set(px, 1.20, pz);
    g.add(post);
  }

  // Curved Korean pagoda roof stone (옥개석) + finial (보주)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.28, 8), darkStone);
  roof.position.y = 1.52;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), stoneMat);
  finial.position.y = 1.70;
  g.add(roof, finial);

  root.add(g);
  registerArenaAnimator(root, (t) => {
    glowMat.emissiveIntensity = 1.28 + Math.sin(t * 2.7 + x * 1.3) * 0.22;
  });
}

/** Authentic Korean hanging silk lantern (청사초롱 / 연등) with gentle breeze sway. */
export function addKoreanSilkLantern(
  root: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  upperShade: number,
  lowerShade: number,
  glowColor: number,
  scale = 1,
): void {
  const pivot = new THREE.Group();
  pivot.position.set(x, y + 0.48 * scale, z);
  pivot.scale.setScalar(scale);

  const wood = pbrWoodMat(0x3a2418, 0.5);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), wood);
  cord.position.y = -0.22;
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.07, 12), wood);
  topCap.position.y = -0.44;

  const upperMat = pbrGlowMat(upperShade, 0.88, 0.94);
  const lowerMat = pbrGlowMat(lowerShade, 0.96, 0.94);
  const upperBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.26, 14), upperMat);
  upperBody.position.y = -0.60;
  const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.26, 14), lowerMat);
  lowerBody.position.y = -0.86;

  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.16, 0.07, 12), wood);
  botCap.position.y = -1.02;
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 8), pbrGlowMat(glowColor, 0.7));
  tassel.rotation.z = Math.PI;
  tassel.position.y = -1.18;

  pivot.add(cord, topCap, upperBody, lowerBody, botCap, tassel);
  root.add(pivot);

  registerArenaAnimator(root, (t) => {
    pivot.rotation.z = Math.sin(t * 1.45 + x * 0.7) * 0.055;
    pivot.rotation.x = Math.cos(t * 1.15 + x * 0.5) * 0.035;
  });
}

/** Sculpted Korean Hanok / Championship Colonnade Column with granite 주춧돌 plinth & 공포 bracket capital. */
export function addHanokStadiumColumn(
  root: THREE.Object3D,
  x: number,
  z: number,
  height: number,
  shaftColor: number,
  plinthColor: number,
  bracketColor: number,
  accentColor: number,
): void {
  const plinthMat = pbrStoneMat(plinthColor, 0.72);
  const shaftMat = pbrWoodMat(shaftColor, 0.42, 0.08);
  const bracketMat = pbrWoodMat(bracketColor, 0.48, 0.10);
  const accentMat = pbrGlowMat(accentColor, 0.85);

  // Carved stone plinth (주춧돌)
  const baseSq = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.96), plinthMat);
  baseSq.position.set(x, 0.09, z);
  const baseOct = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.48, 0.22, 8), plinthMat);
  baseOct.position.set(x, 0.29, z);

  // Entasis cylindrical/octagonal column shaft
  const shaftH = Math.max(1.2, height - 0.82);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, shaftH, 14), shaftMat);
  shaft.position.set(x, 0.40 + shaftH * 0.5, z);

  // Glowing accent ring collars
  const lowerRing = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.032, 8, 24), accentMat);
  lowerRing.rotation.x = Math.PI / 2;
  lowerRing.position.set(x, 0.54, z);
  const upperRing = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.032, 8, 24), accentMat);
  upperRing.rotation.x = Math.PI / 2;
  upperRing.position.set(x, 0.40 + shaftH - 0.18, z);

  // Layered Korean bracket capital (공포 / 주두)
  const capY = 0.40 + shaftH;
  const judu = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.84), bracketMat);
  judu.position.set(x, capY + 0.09, z);
  const gongpo1 = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.92), shaftMat);
  gongpo1.position.set(x, capY + 0.26, z);
  const gongpo2 = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 1.02), accentMat);
  gongpo2.position.set(x, capY + 0.42, z);

  root.add(baseSq, baseOct, shaft, lowerRing, upperRing, judu, gongpo1, gongpo2);
}

/** Multi-tiered PBR stratified Korean granite/basalt rock cluster. */
export function addStratifiedBoulder(
  root: THREE.Object3D,
  x: number,
  z: number,
  color: number,
  scale = 1,
  snowCap = false,
): void {
  // One worn mass, a shoulder leaning on it, and what has broken off at its foot
  const side = x < 0 ? 1 : -1, dark = mixHex(color, 0x1b1e26, 0.22), pale = mixHex(color, 0xfff2d8, 0.14);
  const rock = (dx: number, y: number, dz: number, w: number, h: number, d: number, yaw: number, tint: number) =>
    ({ x: x + dx * side * scale, y: y * scale, z: z + dz * scale, w: w * scale, h: h * scale, d: d * scale, yaw, tint });
  root.add(makeBoulders([
    rock(0, 0.44, 0, 1.75, 1.35, 1.35, x * 0.43, color),
    rock(0.66, 0.24, 0.30, 1.05, 0.78, 0.95, x * 0.2 + 1.1, dark),
    rock(-0.70, 0.20, 0.36, 0.78, 0.60, 0.70, x * 0.7 + 2.3, pale),
    rock(0.20, 0.09, 0.86, 0.44, 0.30, 0.40, x + 0.6, dark),
    rock(-0.32, 0.06, 0.94, 0.28, 0.20, 0.26, x + 3.1, color),
  ], snowCap ? 'snowy' : 'rock'));
}

/** Multi-prism translucent glowing PBR crystal cluster (for ice, cave, psychic, quarry arenas). */
export function addPbrCrystalCluster(
  root: THREE.Object3D,
  x: number,
  z: number,
  color: number,
  scale = 1,
): void {
  const mat = new THREE.MeshStandardMaterial({
    color: mixHex(color, 0xffffff, 0.25),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.62,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.84,
  });
  const specs: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0, 0, 0.30, 1.55, 0, 0],
    [-0.28, 0.10, 0.20, 0.98, -0.22, 0.28],
    [0.26, -0.06, 0.22, 1.10, 0.18, -0.26],
    [0.06, 0.24, 0.16, 0.72, 0.30, 0.12],
  ];
  for (const [dx, dz, r, h, rx, rz] of specs) {
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28 * scale, r * scale, h * scale, 6), mat);
    prism.position.set(x + dx * scale, (h * 0.46) * scale, z + dz * scale);
    prism.rotation.set(rx, x * 0.3 + dx, rz);
    root.add(prism);
  }
}

/** Ornate bronze/granite flame brazier (화롯대) with animated flickering fire core. */
export function addFlameBrazier(
  root: THREE.Object3D,
  x: number,
  z: number,
  flameColor: number,
  standColor = 0x3b3532,
  scale = 1,
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const metal = pbrMetalMat(standColor, 0.42, 0.64);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.40, 0.76, 8), metal);
  pedestal.position.y = 0.38;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.24, 0.30, 12), metal);
  bowl.position.y = 0.88;
  g.add(pedestal, bowl);

  const outerMat = pbrGlowMat(flameColor, 1.55, 0.88);
  const innerMat = pbrGlowMat(0xfff3c4, 1.85, 0.95);
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.68, 8), outerMat);
  flameOuter.position.y = 1.28;
  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 8), innerMat);
  flameInner.position.y = 1.22;
  g.add(flameOuter, flameInner);
  root.add(g);

  registerArenaAnimator(root, (t) => {
    const pulse = 1 + Math.sin(t * 7.5 + x * 2.1) * 0.12 + Math.cos(t * 11.3 + z) * 0.06;
    flameOuter.scale.set(1 / Math.sqrt(pulse), pulse, 1 / Math.sqrt(pulse));
    flameInner.scale.setScalar(0.92 + Math.sin(t * 9.2 + x) * 0.10);
  });
}
