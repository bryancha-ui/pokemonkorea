import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { propById, getProp, propFailed } from './PropModels';

// ── AAAA-Craft 3D Joseon Royal Ancestral Sanctuary (CapitolShrineScene / 종묘 정전) ──
// Built in room-local tile coordinates (1 unit = 1 interior tile = 32 px) on a
// 20 × 16 grid so every 3D architectural volume aligns 1:1 with CapitolShrineScene:
//   • Outer sanctuary walls: north z = 0..1.10, west x = 0..1.02, east x = 18.98..20,
//     south threshold sill z = 15.10..16 with central ceremonial entrance x = 8.4..11.6
//   • Samdo (삼도 / 신로) triple granite & royal brocade spirit path: x = 8.35..11.65, z = 3.8..15.2
//   • 10 Entasis Vermilion Pillars (배흘림 붉은 기둥) on carved granite plinths:
//     x = 3.15 & x = 16.85 at z = 3.6, 6.2, 8.8, 11.4, 13.9
//   • North Two-Tier Granite & Walnut Royal Sanctuary Dais + 3 Golden Spirit Chambers (신실):
//     x = 3.8..16.2, z = 1.08..3.75 (backed by royal Ilwolobongdo & Dancheong mural)
//   • Royal Ritual Altar (전안상, x = 8.3..11.7, z = 4.05..4.95) & Bronze Tripod Incense Ding (향로, x = 10.0, z = 5.85)
//   • Joseon Royal Court Music Galleries (종묘제례악):
//     - West Pyeonjong (편종 16 gilt-bronze bells): x = 4.45..6.55, z = 6.75..8.05
//     - East Pyeongyeong (편경 16 jade chimes) & Jingo Drum: x = 13.45..15.55, z = 6.75..8.05
//   • Founding Chronicle Tortoise Stele (종묘 공덕비): x = 4.75..6.15, z = 11.25..12.45
//   • Ritual Brass Wash Basin Stand (관세위): x = 13.85..15.25, z = 11.25..12.45

function makeSanctuaryFloorTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = bc.height = 1024;
  const bctx = bc.getContext('2d')!;

  // Deep seasoned royal Korean pine/zelkova sanctuary planks (마루)
  ctx.fillStyle = '#583822';
  ctx.fillRect(0, 0, 1024, 1024);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 1024, 1024);

  const rows = 16;
  const rowH = 1024 / rows;
  const tones = ['#5e3c25', '#53341f', '#664229', '#4d301c', '#613f27'];

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    let x = -((r * 149) % 240);
    let idx = 0;
    while (x < 1024) {
      const w = 220 + ((r * 61 + idx * 83) % 96);
      ctx.fillStyle = tones[(r * 3 + idx * 5) % tones.length];
      ctx.fillRect(x + 1, y + 1, w - 2, rowH - 2);

      for (let g = 0; g < 10; g++) {
        const gy = y + 4 + ((g * 7 + r * 5) % (rowH - 8));
        ctx.fillStyle = g % 2 === 0 ? 'rgba(28, 14, 6, 0.16)' : 'rgba(168, 118, 72, 0.10)';
        ctx.fillRect(x + 4, gy, w - 8, 2);
      }

      ctx.fillStyle = 'rgba(24, 12, 5, 0.55)';
      ctx.fillRect(x, y, w, 2.5);
      ctx.fillRect(x, y, 2.5, rowH);

      bctx.fillStyle = '#9a9a9a';
      bctx.fillRect(x + 3, y + 3, w - 6, rowH - 6);
      bctx.fillStyle = '#3c3c3c';
      bctx.fillRect(x, y, w, 3);
      bctx.fillRect(x, y, 3, rowH);

      x += w;
      idx++;
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function makeGraniteStoneTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = bc.height = 512;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#d7d2c8';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, 512, 512);

  // Cut Joseon granite bakseok blocks + mineral flecks
  const courses = 8;
  const ch = 512 / courses;
  const stoneTones = ['#ded9cf', '#d2cdc2', '#e3dfd6', '#cbc5ba'];
  let seed = 0x51f2a9;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let r = 0; r < courses; r++) {
    const y = r * ch;
    let x = -((r * 79) % 128);
    let colIdx = 0;
    while (x < 512) {
      const w = 112 + ((r * 37 + colIdx * 53) % 52);
      ctx.fillStyle = stoneTones[(r + colIdx) % stoneTones.length];
      ctx.fillRect(x + 2, y + 2, w - 4, ch - 4);

      for (let sp = 0; sp < 42; sp++) {
        const sx = x + 4 + rnd() * (w - 8);
        const sy = y + 4 + rnd() * (ch - 8);
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,252,244,0.22)' : 'rgba(72,68,62,0.18)';
        ctx.fillRect(sx, sy, 2, 2);
      }

      ctx.fillStyle = 'rgba(84, 79, 71, 0.52)';
      ctx.fillRect(x, y, w, 3);
      ctx.fillRect(x, y, 3, ch);

      bctx.fillStyle = '#9c9c9c';
      bctx.fillRect(x + 3, y + 3, w - 6, ch - 6);
      bctx.fillStyle = '#424242';
      bctx.fillRect(x, y, w, 3);
      bctx.fillRect(x, y, 3, ch);

      x += w;
      colIdx++;
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function makeIlwolobongdoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Deep royal indigo-navy silk backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#0c1c38');
  bg.addColorStop(0.65, '#152d54');
  bg.addColorStop(1, '#1d3b5e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle silk weave lines
  ctx.fillStyle = 'rgba(255,245,215,0.03)';
  for (let y = 0; y < 512; y += 4) ctx.fillRect(0, y, 1024, 1);

  // Golden cloud scrolls
  ctx.strokeStyle = 'rgba(228, 190, 105, 0.45)';
  ctx.lineWidth = 3;
  for (const [cx, cy] of [[150, 130], [874, 130], [295, 175], [730, 175]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ivory Full Moon (west) & Crimson Royal Sun (east)
  ctx.fillStyle = '#fdf7e2';
  ctx.beginPath();
  ctx.arc(276, 128, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e5be63';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#d4382c';
  ctx.beginPath();
  ctx.arc(748, 128, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f0c96a';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Five Sacred Emerald Peaks (오봉) with malachite-green, cobalt ridge shading & gold outlines
  const peaks: [number, number, number][] = [
    [184, 210, 175],
    [352, 176, 195],
    [512, 112, 240],
    [672, 176, 195],
    [840, 210, 175],
  ];
  for (const [px, topY, halfW] of peaks) {
    const pGrad = ctx.createLinearGradient(px, topY, px, 435);
    pGrad.addColorStop(0, '#49a078');
    pGrad.addColorStop(0.55, '#2b6f54');
    pGrad.addColorStop(1, '#1a4438');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.moveTo(px - halfW, 442);
    ctx.quadraticCurveTo(px - halfW * 0.52, topY + 75, px, topY);
    ctx.quadraticCurveTo(px + halfW * 0.52, topY + 75, px + halfW, 442);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#e4be68';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Inner cobalt & gold ridge folds
    ctx.strokeStyle = '#1e4b8f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px - halfW * 0.42, 430);
    ctx.quadraticCurveTo(px - 14, topY + 70, px, topY + 26);
    ctx.quadraticCurveTo(px + 14, topY + 70, px + halfW * 0.42, 430);
    ctx.stroke();
  }

  // Twin Silver Waterfalls cascading between peaks
  for (const wx of [272, 752]) {
    const wGrad = ctx.createLinearGradient(wx, 250, wx, 430);
    wGrad.addColorStop(0, '#e6f7ff');
    wGrad.addColorStop(1, '#9ad9f5');
    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.moveTo(wx - 16, 252);
    ctx.quadraticCurveTo(wx + 8, 330, wx + 22, 428);
    ctx.lineTo(wx - 24, 428);
    ctx.quadraticCurveTo(wx - 14, 330, wx - 28, 252);
    ctx.closePath();
    ctx.fill();
  }

  // Stylized Joseon wave crests along lower foreground
  for (let row = 0; row < 3; row++) {
    const wy = 414 + row * 24;
    for (let x = 24; x < 1000; x += 84) {
      const cx = x + (row % 2) * 42;
      ctx.fillStyle = row % 2 === 0 ? '#245f68' : '#1b4854';
      ctx.beginPath();
      ctx.arc(cx, wy + 22, 48, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#eef8fb';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  // Red-barked Royal Pine Trees framing left and right
  for (const side of [-1, 1]) {
    const bx = side < 0 ? 112 : 912;
    ctx.strokeStyle = '#9e3a26';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, 456);
    ctx.quadraticCurveTo(bx + side * 28, 340, bx + side * 12, 238);
    ctx.stroke();

    for (const [ox, oy, rx] of [
      [0, 232, 46],
      [side * 38, 268, 42],
      [-side * 26, 286, 38],
      [side * 24, 322, 40],
    ]) {
      ctx.fillStyle = '#235e3f';
      ctx.beginPath();
      ctx.ellipse(bx + ox, oy, rx, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5ab882';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Ornate Royal Dancheong Border Frame
  ctx.strokeStyle = '#c83c2b';
  ctx.lineWidth = 28;
  ctx.strokeRect(14, 14, 996, 484);
  ctx.strokeStyle = '#3c8d74';
  ctx.lineWidth = 12;
  ctx.strokeRect(24, 24, 976, 464);
  ctx.strokeStyle = '#f0c665';
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 32, 960, 448);

  // Lotus rosettes along top & bottom Dancheong border
  for (let lx = 64; lx <= 960; lx += 96) {
    for (const ly of [18, 494]) {
      ctx.fillStyle = '#f2c96b';
      ctx.beginPath();
      ctx.arc(lx, ly, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d94838';
      ctx.beginPath();
      ctx.arc(lx, ly, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDancheongBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#285e4e';
  ctx.fillRect(0, 0, 512, 128);

  // Vermilion, gold, indigo and white Korean Dancheong 머리초 bands
  ctx.fillStyle = '#9e2b22';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillRect(0, 106, 512, 22);

  ctx.fillStyle = '#eaba56';
  ctx.fillRect(0, 22, 512, 6);
  ctx.fillRect(0, 100, 512, 6);

  for (let x = 32; x < 512; x += 64) {
    // Stylized lotus medallion
    ctx.fillStyle = '#1b3d6e';
    ctx.beginPath();
    ctx.arc(x, 64, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f3cb6e';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#d94432';
    ctx.beginPath();
    ctx.arc(x, 64, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff5d8';
    ctx.beginPath();
    ctx.arc(x, 64, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function buildCapitolShrine3D(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'room:CapitolShrineScene';

  const { map: woodMap, bumpMap: woodBump } = makeSanctuaryFloorTextures();
  woodMap.repeat.set(5, 4);
  woodBump.repeat.set(5, 4);

  const { map: stoneMap, bumpMap: stoneBump } = makeGraniteStoneTextures();
  stoneMap.repeat.set(4, 4);
  stoneBump.repeat.set(4, 4);

  const dancheongTex = makeDancheongBeamTexture();
  dancheongTex.repeat.set(5, 1);

  const matFloorWood = new THREE.MeshPhysicalMaterial({
    map: woodMap,
    bumpMap: woodBump,
    bumpScale: 0.02,
    roughness: 0.44,
    metalness: 0.03,
    clearcoat: 0.28,
    clearcoatRoughness: 0.34,
  });
  const matGranite = new THREE.MeshPhysicalMaterial({
    map: stoneMap,
    bumpMap: stoneBump,
    bumpScale: 0.024,
    roughness: 0.62,
    metalness: 0.02,
  });
  const matDarkGranite = new THREE.MeshStandardMaterial({
    color: 0x565961,
    roughness: 0.56,
    metalness: 0.06,
  });
  const matVermilion = new THREE.MeshPhysicalMaterial({
    color: 0xa82820,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
  });
  const matDeepWalnut = new THREE.MeshPhysicalMaterial({
    color: 0x3b2314,
    roughness: 0.46,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
  });
  const matWarmPlaster = new THREE.MeshStandardMaterial({
    color: 0xf1e5ce,
    roughness: 0.82,
    metalness: 0.0,
  });
  const matDancheong = new THREE.MeshStandardMaterial({
    map: dancheongTex,
    roughness: 0.52,
    metalness: 0.06,
  });
  const matCeladon = new THREE.MeshPhysicalMaterial({
    color: 0x569b86,
    roughness: 0.26,
    metalness: 0.05,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  });
  const matGiltGold = new THREE.MeshPhysicalMaterial({
    color: 0xf2c456,
    roughness: 0.22,
    metalness: 0.84,
    clearcoat: 0.32,
  });
  const matAgedBronze = new THREE.MeshPhysicalMaterial({
    color: 0x9c783c,
    roughness: 0.32,
    metalness: 0.78,
  });
  const matRoyalSilk = new THREE.MeshStandardMaterial({
    color: 0x8f1d22,
    roughness: 0.78,
    metalness: 0.04,
  });
  const matSpiritGlow = new THREE.MeshStandardMaterial({
    color: 0xffe8a6,
    emissive: 0xffb946,
    emissiveIntensity: 1.05,
    roughness: 0.2,
  });

  const addBox = (
    parent: THREE.Object3D,
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    mat: THREE.Material,
    rounded = false,
    ry = 0,
  ): THREE.Mesh => {
    const geo = rounded
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.14)
      : new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (ry !== 0) m.rotation.y = ry;
    parent.add(m);
    return m;
  };

  // ── 1. Sanctuary Timber Floor + Exterior Granite Woldae Skirt ──────────────
  addBox(root, 20, 0.26, 16, 10, -0.13, 8, matFloorWood);
  addBox(root, 20.5, 0.32, 16.5, 10, -0.30, 8, matGranite);

  // ── 2. Samdo (삼도 / 신로) Triple Ceremonial Spirit Path [x = 8.35..11.65, z = 3.75..15.8] ──
  // Raised center King/Spirit lane + flanking East/West ritual lanes
  addBox(root, 3.30, 0.032, 12.05, 10, 0.016, 9.78, matGranite);
  addBox(root, 1.46, 0.052, 11.95, 10, 0.026, 9.75, matDarkGranite);
  // Royal crimson-and-gold woven ceremonial runner atop the central spirit lane
  addBox(root, 1.16, 0.060, 11.40, 10, 0.030, 9.55, matRoyalSilk);
  addBox(root, 0.08, 0.064, 11.40, 10 - 0.52, 0.032, 9.55, matGiltGold);
  addBox(root, 0.08, 0.064, 11.40, 10 + 0.52, 0.032, 9.55, matGiltGold);

  // South Ceremonial Stone Steps at the entrance [x = 8.3..11.7, z = 15.1..16.0]
  addBox(root, 3.4, 0.06, 0.96, 10, 0.02, 15.52, matGranite, true);

  // ── 3. Sanctuary Perimeter Walls, Dancheong Entablature & Clerestory Lattice Windows ──
  const northH = 3.55;
  // North monumental wall
  addBox(root, 20, northH, 0.56, 10, northH / 2, 0.78, matWarmPlaster);
  addBox(root, 19.6, 0.85, 0.12, 10, 0.42, 1.08, matDeepWalnut);
  addBox(root, 20.1, 0.34, 0.66, 10, northH - 0.18, 0.82, matDancheong);
  addBox(root, 20.2, 0.16, 0.74, 10, northH + 0.06, 0.82, matDeepWalnut);

  // North wall structural vermilion pillars
  for (const px of [1.0, 4.0, 7.2, 12.8, 16.0, 19.0]) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, northH, 16), matVermilion);
    pil.position.set(px, northH / 2, 1.06);
    root.add(pil);
  }

  // Cutaway West & East Sanctuary Walls with glowing Hanji lattice windows
  const sideH = 1.48;
  for (const side of [-1, 1]) {
    const wx = side < 0 ? 0.68 : 19.32;
    addBox(root, 0.52, sideH, 14.3, wx, sideH / 2, 8.05, matWarmPlaster);
    addBox(root, 0.60, 0.20, 14.4, wx, sideH + 0.08, 8.05, matDancheong);
    addBox(root, 0.64, 0.10, 14.46, wx, sideH + 0.22, 8.05, matDeepWalnut);
    // Stepped higher north corners
    addBox(root, 0.52, 2.55, 2.2, wx, 1.275, 2.0, matWarmPlaster);
    addBox(root, 0.60, 0.20, 2.3, wx, 2.62, 2.0, matDancheong);

    // Warm sunlit Hanji lattice windows along side walls
    for (const wz of [4.8, 8.8, 12.6]) {
      const innerX = wx - side * 0.27;
      addBox(root, 0.06, 0.78, 1.56, innerX, 0.88, wz, matDeepWalnut);
      addBox(root, 0.04, 0.66, 1.42, innerX - side * 0.01, 0.88, wz, matSpiritGlow);
      for (const dz of [-0.36, 0, 0.36]) {
        addBox(root, 0.07, 0.68, 0.035, innerX - side * 0.02, 0.88, wz + dz, matDeepWalnut);
      }
    }
  }

  // Low South Cutaway Sill flanking the grand open Jongmyo portal (leaving x = 8.3..11.7 open!)
  for (const sx of [4.15, 15.85]) {
    addBox(root, 7.6, 0.28, 0.68, sx, 0.14, 15.52, matGranite);
    addBox(root, 7.66, 0.09, 0.72, sx, 0.31, 15.52, matDeepWalnut, true);
  }
  // Twin portal threshold pillars framing the south doorway
  for (const dx of [8.15, 11.85]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.22, 16), matGranite);
    base.position.set(dx, 0.11, 15.50);
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.74, 16), matVermilion);
    stub.position.set(dx, 0.56, 15.50);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), matGiltGold);
    cap.position.set(dx, 0.98, 15.50);
    root.add(base, stub, cap);
  }

  // ── 4. Ten Monumental Entasis Vermilion Colonnade Pillars (배흘림 기둥) & Gongpo Brackets ──
  const pillarRows = [3.6, 6.2, 8.8, 11.4, 13.9];
  for (const px of [3.15, 16.85]) {
    // Longitudinal upper Dancheong tie-beam running above the colonnade (kept high at y=2.92 so sightline is clear)
    addBox(root, 0.34, 0.26, 11.6, px, 2.94, 8.7, matDancheong);
    addBox(root, 0.42, 0.12, 11.7, px, 3.12, 8.7, matDeepWalnut);

    for (const pz of pillarRows) {
      // Carved white granite lotus plinth (주춧돌)
      addBox(root, 0.68, 0.12, 0.68, px, 0.06, pz, matGranite, true);
      const plinthDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.16, 18), matGranite);
      plinthDrum.position.set(px, 0.18, pz);
      root.add(plinthDrum);

      // Entasis vermilion timber shaft
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.245, 2.58, 20), matVermilion);
      shaft.position.set(px, 1.54, pz);
      root.add(shaft);

      // Gilt brass collar ring + Korean Gongpo (공포) two-tier bracket capital
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 20), matGiltGold);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(px, 2.66, pz);
      root.add(ring);

      addBox(root, 0.56, 0.14, 0.56, px, 2.76, pz, matVermilion, true);
      addBox(root, 0.76, 0.14, 0.42, px, 2.88, pz, matCeladon, true);
    }
  }

  // ── 5. Grand Royal Ilwolobongdo Screen & Three Golden Spirit Chambers (정전 신실) ──
  // Mounted on the North wall above the two-tier granite & walnut sanctuary dais [x = 3.8..16.2, z = 1.1..3.75]
  addBox(root, 12.4, 0.28, 2.65, 10, 0.14, 2.42, matGranite, true);
  addBox(root, 11.4, 0.24, 2.10, 10, 0.38, 2.25, matDeepWalnut, true);
  addBox(root, 11.46, 0.05, 2.14, 10, 0.51, 2.25, matGiltGold);

  // Royal Ilwolobongdo mural framing the sovereign spirit sanctuary on the upper North wall
  const muralTex = makeIlwolobongdoTexture();
  addBox(root, 8.8, 2.38, 0.12, 10, 2.16, 1.12, matDeepWalnut, true);
  const muralMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.46, 2.14),
    new THREE.MeshStandardMaterial({
      map: muralTex,
      emissive: 0x1d2b44,
      emissiveMap: muralTex,
      emissiveIntensity: 0.24,
      roughness: 0.56,
    }),
  );
  muralMesh.position.set(10, 2.16, 1.19);
  root.add(muralMesh);

  // Three Royal Spirit Tabernacles (감실 / 신실: West Lineage x=6.0, Central Sovereign x=10.0, East Lineage x=14.0)
  const chambers: Array<{ x: number; scale: number }> = [
    { x: 6.0, scale: 0.88 },
    { x: 10.0, scale: 1.08 },
    { x: 14.0, scale: 0.88 },
  ];
  for (const { x: cx, scale: sc } of chambers) {
    const tab = new THREE.Group();
    tab.position.set(cx, 0.52, 2.05);
    tab.scale.setScalar(sc);
    root.add(tab);

    // Lacquered shrine cabinet + celadon-giwa canopy roof
    addBox(tab, 2.10, 1.66, 1.16, 0, 0.83, 0, matDeepWalnut, true);
    addBox(tab, 1.84, 1.44, 0.10, 0, 0.82, -0.46, matRoyalSilk);
    // Canopy eave
    addBox(tab, 2.48, 0.14, 1.44, 0, 1.72, 0.04, matDancheong, true);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.55, 0.46, 4), matCeladon);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.22, 1, 0.78);
    roof.position.set(0, 2.00, 0.04);
    tab.add(roof);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), matGiltGold);
    finial.position.set(0, 2.28, 0.04);
    tab.add(finial);

    // Swung-open lattice doors + crimson silk valance
    addBox(tab, 1.84, 0.22, 0.08, 0, 1.44, 0.58, matRoyalSilk);
    addBox(tab, 1.86, 0.05, 0.10, 0, 1.32, 0.59, matGiltGold);
    for (const side of [-1, 1]) {
      addBox(tab, 0.52, 1.36, 0.07, side * 1.12, 0.74, 0.66, matVermilion, true, side * -0.58);
      addBox(tab, 0.38, 1.12, 0.08, side * 1.12, 0.74, 0.66, matGiltGold, false, side * -0.58);
    }

    // Gilded Spirit Throne (독 / 교의) & Sacred Spirit Tablet (신주 / 신위) glowing inside!
    addBox(tab, 0.86, 0.32, 0.64, 0, 0.16, -0.05, matDeepWalnut, true);
    addBox(tab, 0.62, 0.14, 0.48, 0, 0.38, -0.05, matRoyalSilk, true);
    addBox(tab, 0.32, 0.82, 0.12, 0, 0.84, -0.06, matGiltGold, true);
    const tabletCrown = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), matGiltGold);
    tabletCrown.scale.set(1, 0.65, 0.4);
    tabletCrown.position.set(0, 1.26, -0.06);
    tab.add(tabletCrown);

    // Inner sanctuary spirit flame halo
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    aura.position.set(0, 0.88, 0.06);
    aura.userData.noShadow = true;
    tab.add(aura);
  }

  // ── 6. Royal Ritual Offering Table (전안상, z = 4.5) & Sacred Bronze Incense Ding (청동 향로, z = 5.85) ──
  const altarX = 10, altarZ = 4.50;
  addBox(root, 3.30, 0.78, 0.88, altarX, 0.39, altarZ, matDeepWalnut, true);
  addBox(root, 3.44, 0.10, 0.96, altarX, 0.82, altarZ, matVermilion, true);
  addBox(root, 2.80, 0.03, 0.76, altarX, 0.88, altarZ, matRoyalSilk);

  // Brass Jegi (제기) offering pedestals & Jade Jak (작) libation cups across the altar
  for (const ox of [-1.12, -0.56, 0, 0.56, 1.12]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.16, 14), matAgedBronze);
    foot.position.set(altarX + ox, 0.96, altarZ);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.10, 0.07, 16), matGiltGold);
    dish.position.set(altarX + ox, 1.07, altarZ);
    root.add(foot, dish);

    if (ox === 0) {
      // Celadon jade ritual wine ewer (용준) in center
      const vase = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), matCeladon);
      vase.scale.set(1, 1.35, 1);
      vase.position.set(altarX, 1.24, altarZ);
      root.add(vase);
    } else {
      // Stylized sacred fruit / rice-cake offerings
      const mound = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 8),
        new THREE.MeshStandardMaterial({ color: ox < 0 ? 0xd94e3b : 0xf4e4b8, roughness: 0.55 }),
      );
      mound.position.set(altarX + ox, 1.15, altarZ);
      root.add(mound);
    }
  }
  // Twin tall golden candlesticks flanking the altar
  for (const side of [-1, 1]) {
    const cx = altarX + side * 1.48;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.08, 0.42, 12), matGiltGold);
    stem.position.set(cx, 1.08, altarZ);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 10), matWarmPlaster);
    candle.position.set(cx, 1.38, altarZ);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 10), matSpiritGlow);
    flame.position.set(cx, 1.54, altarZ);
    root.add(stem, candle, flame);
  }

  // Grand Bronze Tripod Incense Brazier (청동 정·향로) on carved granite pedestal [x = 10, z = 5.85]
  const incZ = 5.85;
  addBox(root, 1.06, 0.18, 1.06, 10, 0.09, incZ, matGranite, true);

  const dingHolder = new THREE.Group();
  dingHolder.name = 'royal-incense-ding-holder';
  dingHolder.position.set(10, 0.18, incZ);
  root.add(dingHolder);

  const fallbackDing = new THREE.Group();
  dingHolder.add(fallbackDing);
  for (let leg = 0; leg < 3; leg++) {
    const a = (leg * Math.PI * 2) / 3 + Math.PI / 6;
    const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.44, 10), matAgedBronze);
    lMesh.position.set(Math.cos(a) * 0.24, 0.18, Math.sin(a) * 0.24);
    fallbackDing.add(lMesh);
  }
  const cauldron = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), matAgedBronze);
  cauldron.scale.set(1, 0.78, 1);
  cauldron.position.set(0, 0.46, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.045, 10, 24), matGiltGold);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.64, 0);
  const emberBed = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 18), matSpiritGlow);
  emberBed.position.set(0, 0.63, 0);
  fallbackDing.add(cauldron, rim, emberBed);
  // Dragon-ear handles
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 14, Math.PI * 1.3), matGiltGold);
    ear.position.set(side * 0.36, 0.64, 0);
    ear.rotation.z = side * -0.4;
    fallbackDing.add(ear);
  }

  // Attach baked Blender-grade glTF 2.0 PBR Royal Bronze Tripod Incense Ding (assets/map3d/diorama/royal_incense_ding.glb)
  const dingDef = propById('royal_incense_ding');
  if (dingDef) {
    const attachBakedDing = (model: THREE.Group) => {
      model.scale.multiplyScalar(0.92);
      fallbackDing.visible = false;
      dingHolder.add(model);
    };
    const cachedDing = getProp(dingDef);
    if (cachedDing) {
      attachBakedDing(cachedDing);
    } else if (typeof window !== 'undefined') {
      let attempts = 0;
      const pollDing = () => {
        if (!dingHolder.parent || propFailed(dingDef) || attempts++ > 40) return;
        const loaded = getProp(dingDef);
        if (loaded) {
          attachBakedDing(loaded);
          return;
        }
        window.setTimeout(pollDing, 120);
      };
      window.setTimeout(pollDing, 90);
    }
  }
  // Rising translucent incense wisps above the bronze brazier
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xfff2cf,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  for (let w = 0; w < 5; w++) {
    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.10 + w * 0.03, 10, 8), wispMat);
    wisp.scale.set(0.85, 1.55, 0.85);
    wisp.position.set(10 + Math.sin(w * 1.4) * 0.09, 1.05 + w * 0.24, incZ + Math.cos(w * 1.2) * 0.06);
    wisp.userData.noShadow = true;
    root.add(wisp);
  }

  // ── 7. Joseon Royal Court Music Galleries (종묘제례악 — 편종 & 편경) ──────────
  // West Gallery: Pyeonjong (편종 — 16 gilt-bronze bells in 2 tiers) at [x = 5.5, z = 7.4]
  const buildChimeRack = (cx: number, cz: number, isJadeStone: boolean) => {
    const rack = new THREE.Group();
    rack.position.set(cx, 0, cz);
    root.add(rack);

    addBox(rack, 2.04, 0.14, 0.86, 0, 0.07, 0, matGranite, true);
    // White guardian tiger bases (백호 받침)
    for (const sx of [-0.78, 0.78]) {
      addBox(rack, 0.30, 0.24, 0.56, sx, 0.24, 0, matWarmPlaster, true);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.78, 12), matVermilion);
      post.position.set(sx, 1.22, 0);
      rack.add(post);
      // Golden phoenix finial
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), matGiltGold);
      crest.position.set(sx, 2.20, 0);
      rack.add(crest);
    }
    // Lower & upper crossbeams
    addBox(rack, 1.82, 0.10, 0.12, 0, 1.32, 0, matVermilion, true);
    addBox(rack, 1.96, 0.14, 0.16, 0, 2.06, 0, matDancheong, true);

    // 16 suspended bells (편종) or L-shaped celadon jade chimes (편경)
    for (const tierY of [1.10, 1.78]) {
      for (let i = 0; i < 8; i++) {
        const bx = -0.63 + i * 0.18;
        if (!isJadeStone) {
          const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.062, 0.24, 12), matGiltGold);
          bell.position.set(bx, tierY, 0);
          rack.add(bell);
        } else {
          const jadeA = addBox(rack, 0.11, 0.045, 0.03, bx - 0.02, tierY + 0.04, 0, matCeladon, false, 0);
          jadeA.rotation.z = 0.52;
          const jadeB = addBox(rack, 0.13, 0.045, 0.03, bx + 0.03, tierY - 0.01, 0, matCeladon, false, 0);
          jadeB.rotation.z = -0.62;
        }
      }
    }
  };

  buildChimeRack(5.5, 7.4, false); // West: Pyeonjong (편종)
  buildChimeRack(14.5, 7.4, true); // East: Pyeongyeong (편경)

  // Ceremonial Royal Barrel Drum (절고) beside East Pyeongyeong at [x = 15.35, z = 8.45]
  const drumG = new THREE.Group();
  drumG.position.set(15.25, 0, 8.45);
  root.add(drumG);
  addBox(drumG, 0.62, 0.42, 0.62, 0, 0.21, 0, matDeepWalnut, true);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.56, 18), matVermilion);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.72, 0);
  const skinF = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.58, 18), matWarmPlaster);
  skinF.rotation.x = Math.PI / 2;
  skinF.position.set(0, 0.72, 0);
  drumG.add(barrel, skinF);

  // ── 8. Royal Founding Chronicle Stele (공덕비) & Ritual Wash Basin (관세위) ──
  // West: Granite Tortoise Stele [x = 5.45, z = 11.85]
  const steleX = 5.45, steleZ = 11.85;
  addBox(root, 1.24, 0.18, 1.06, steleX, 0.09, steleZ, matGranite, true);
  const tortoise = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), matGranite);
  tortoise.scale.set(1.05, 0.55, 1.22);
  tortoise.position.set(steleX, 0.30, steleZ + 0.04);
  const tortoiseHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), matGranite);
  tortoiseHead.position.set(steleX, 0.36, steleZ + 0.56);
  root.add(tortoise, tortoiseHead);
  addBox(root, 0.76, 1.46, 0.20, steleX, 1.18, steleZ, matDarkGranite, true);
  addBox(root, 0.92, 0.32, 0.30, steleX, 2.02, steleZ, matGranite, true);
  addBox(root, 0.58, 1.18, 0.02, steleX, 1.18, steleZ + 0.105, matGiltGold);

  // East: Gwansewi Ritual Brass Wash Basin & Ewer [x = 14.55, z = 11.85]
  const washX = 14.55, washZ = 11.85;
  addBox(root, 1.18, 0.72, 0.92, washX, 0.36, washZ, matDeepWalnut, true);
  addBox(root, 1.26, 0.08, 1.00, washX, 0.75, washZ, matVermilion, true);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.16, 20), matGiltGold);
  basin.position.set(washX - 0.18, 0.87, washZ);
  const waterDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.02, 18),
    new THREE.MeshPhysicalMaterial({ color: 0x8fe8ff, roughness: 0.08, metalness: 0.1, clearcoat: 1 }),
  );
  waterDisc.position.set(washX - 0.18, 0.95, washZ);
  const ewer = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.30, 14), matAgedBronze);
  ewer.position.set(washX + 0.28, 0.94, washZ);
  root.add(basin, waterDisc, ewer);

  // ── 9. Four Sacred Korean Floor Lanterns (장명등) & Sunlit Sanctuary Light Patches ──
  for (const [lx, lz] of [[7.55, 5.2], [12.45, 5.2], [7.55, 13.4], [12.45, 13.4]] as [number, number][]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 0.14, 8), matGranite);
    base.position.set(lx, 0.07, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.76, 10), matDeepWalnut);
    pole.position.set(lx, 0.50, lz);
    const lampBox = addBox(root, 0.28, 0.34, 0.28, lx, 1.04, lz, matSpiritGlow, true);
    lampBox.userData.noShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 4), matCeladon);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(lx, 1.32, lz);
    root.add(base, pole, cap);
  }

  // Soft golden sanctuary light pool around the Bronze Incense Ding
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d')!;
  const grad = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 224, 138, 0.36)');
  grad.addColorStop(0.55, 'rgba(255, 198, 98, 0.14)');
  grad.addColorStop(1, 'rgba(255, 198, 98, 0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  const floorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(10, 0.068, 5.85);
  floorGlow.userData.noShadow = true;
  root.add(floorGlow);

  return root;
}
