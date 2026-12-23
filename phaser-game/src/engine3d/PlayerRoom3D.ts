import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ── High-craft 3D Protagonist's 2F Bedroom (PlayerRoomScene) ─────────────────
// Built in room-local tile coordinates (1 unit = 1 interior tile = 32 px) on a
// 16 × 13 grid so every 3D volume lines up 1:1 with PlayerRoomScene collisions:
//   • Walls: north z = 0..1.05, west x = 0..0.95, east x = 15.05..16, south sill z = 12.15..13
//   • Bed: x = 1.10..3.95, z = 1.22..5.45  | Nightstand: x = 4.10..5.05, z = 1.25..2.25
//   • Study/Gaming Desk: x = 5.25..8.15, z = 1.20..2.38 | Swivel Chair: x = 6.65, z = 2.95
//   • Sunlit Window: north wall x = 8.35..10.85
//   • Bookshelf & Trophy Display: x = 11.05..14.75, z = 1.18..2.26 (map hung above/beside)
//   • Wardrobe & Backpack: x = 1.08..2.32, z = 5.95..7.95
//   • TV Media Stand & Docked Console: x = 1.15..4.20, z = 9.55..10.80
//   • Recessed 3D Stairwell to 1F: x = 11.00..15.00, z = 6.00..9.85 (open mouth on west x = 11.0)
//   • Potted Monstera: x = 13.35..14.65, z = 10.25..11.55

function makeWoodFloorTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = bc.height = 1024;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#d9ad7c';
  ctx.fillRect(0, 0, 1024, 1024);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 1024, 1024);

  const plankRows = 16;
  const rowH = 1024 / plankRows;
  const tones = ['#e2b887', '#d8ab79', '#cfa06d', '#e6be8f', '#d4a673'];

  for (let r = 0; r < plankRows; r++) {
    const y = r * rowH;
    let x = -((r * 137) % 220);
    let idx = 0;
    while (x < 1024) {
      const w = 210 + ((r * 53 + idx * 71) % 90);
      const tone = tones[(r * 3 + idx * 5) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x + 1, y + 1, w - 2, rowH - 2);

      // Subtle wood grain streaks
      for (let g = 0; g < 9; g++) {
        const gy = y + 5 + ((g * 7 + r * 3) % (rowH - 10));
        ctx.fillStyle = g % 2 === 0 ? 'rgba(135, 86, 44, 0.10)' : 'rgba(255, 236, 206, 0.11)';
        ctx.fillRect(x + 4, gy, w - 8, 2);
      }

      // Bevel seams
      ctx.fillStyle = 'rgba(102, 63, 32, 0.42)';
      ctx.fillRect(x, y, w, 2);
      ctx.fillRect(x, y, 2, rowH);

      bctx.fillStyle = '#969696';
      bctx.fillRect(x + 2, y + 2, w - 4, rowH - 4);
      bctx.fillStyle = '#484848';
      bctx.fillRect(x, y, w, 2);
      bctx.fillRect(x, y, 2, rowH);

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

function makeRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256, cy = 256;
  // Outer woven hemp fringe ring
  ctx.strokeStyle = '#ead7b3';
  ctx.lineWidth = 8;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 36) {
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
    ctx.lineTo(cx + Math.cos(a) * 248, cy + Math.sin(a) * 248);
    ctx.stroke();
  }

  // Hisui Survey Corps deep indigo border
  ctx.fillStyle = '#22385c';
  ctx.beginPath();
  ctx.arc(cx, cy, 236, 0, Math.PI * 2);
  ctx.fill();

  // Brushed Arceus celestial gold trim & tatami-sage inner ring
  ctx.strokeStyle = '#e5b852';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 218, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#688459';
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f4e7cb';
  ctx.beginPath();
  ctx.arc(cx, cy, 186, 0, Math.PI * 2);
  ctx.fill();

  // Golden Arceus compass spokes around center crest
  ctx.strokeStyle = 'rgba(222, 174, 72, 0.55)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 144, cy + Math.sin(a) * 144);
    ctx.lineTo(cx + Math.cos(a) * 178, cy + Math.sin(a) * 178);
    ctx.stroke();
  }

  // Handcrafted Wooden & Vermilion Hisui Poké Ball center medallion
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 136, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#c83e2e';
  ctx.fillRect(cx - 140, cy - 140, 280, 140);
  ctx.fillStyle = '#b9834e';
  ctx.fillRect(cx - 140, cy, 280, 140);
  ctx.fillStyle = '#262328';
  ctx.fillRect(cx - 140, cy - 11, 280, 22);
  // Top brass steam-vent cap motif
  ctx.fillStyle = '#e5b852';
  ctx.fillRect(cx - 24, cy - 136, 48, 22);
  ctx.restore();

  ctx.strokeStyle = '#262328';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 136, 0, Math.PI * 2);
  ctx.stroke();

  // Brass front clasp & ivory button
  ctx.fillStyle = '#e4b44c';
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fbf3e0';
  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, Math.PI * 2);
  ctx.fill();

  // Woven tatami/hemp texture lines
  ctx.fillStyle = 'rgba(72, 52, 28, 0.07)';
  for (let y = 16; y < 496; y += 6) {
    ctx.fillRect(16, y, 480, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeQuiltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;

  // Hisui Survey Corps deep indigo quilted futon cover
  ctx.fillStyle = '#233a5e';
  ctx.fillRect(0, 0, 512, 512);

  // Unbleached Washi-linen top sheet fold-back band
  ctx.fillStyle = '#f8eed8';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#e4b64e';
  ctx.fillRect(0, 92, 512, 8);

  // Traditional Sashiko diamond quilting stitches
  ctx.strokeStyle = 'rgba(248, 234, 204, 0.24)';
  ctx.lineWidth = 3;
  for (let i = -512; i < 1024; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 100);
    ctx.lineTo(i + 420, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 420, 100);
    ctx.lineTo(i, 512);
    ctx.stroke();
  }

  // Vermilion Survey blanket foot throw with brushed-gold trim
  ctx.fillStyle = '#b93b2d';
  ctx.fillRect(0, 392, 512, 120);
  ctx.fillStyle = '#e8bd58';
  ctx.fillRect(0, 392, 512, 8);

  // Embroidered Golden Hisui Survey & Wooden Poké Ball crest
  const cx = 256, cy = 248;
  ctx.strokeStyle = '#e8bd58';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f6ebd2';
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c83e2e';
  ctx.beginPath();
  ctx.arc(cx, cy, 42, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b67f4a';
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#262328';
  ctx.fillRect(cx - 44, cy - 5, 88, 10);
  ctx.fillStyle = '#e4b64e';
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMonitorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Warm illuminated Hanji-Parchment Survey Field Atlas display
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#f4e6c8');
  grad.addColorStop(1, '#e3cca2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Top Survey Indigo header bar with gold border
  ctx.fillStyle = '#192944';
  ctx.fillRect(0, 0, 512, 30);
  ctx.fillStyle = '#e4b64e';
  ctx.fillRect(0, 28, 512, 3);
  ctx.fillStyle = '#c83e2e'; ctx.beginPath(); ctx.arc(18, 15, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e4b64e'; ctx.beginPath(); ctx.arc(36, 15, 5, 0, Math.PI * 2); ctx.fill();

  // Left card: Sumi-Watercolor Onnuri Region Field Survey Map
  ctx.fillStyle = 'rgba(218, 232, 230, 0.85)';
  ctx.fillRect(18, 44, 210, 188);
  ctx.strokeStyle = '#263a5c';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 44, 210, 188);

  // Sumi-sage peninsula silhouette
  ctx.fillStyle = '#739b67';
  ctx.strokeStyle = '#273649';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(118, 62);
  ctx.lineTo(154, 72);
  ctx.lineTo(148, 122);
  ctx.lineTo(160, 168);
  ctx.lineTo(126, 196);
  ctx.lineTo(96, 184);
  ctx.lineTo(92, 132);
  ctx.lineTo(82, 92);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Southern island & Vermilion Survey seal pin
  ctx.fillRect(98, 208, 24, 9);
  ctx.fillStyle = '#c83e2e';
  ctx.beginPath();
  ctx.arc(114, 138, 6, 0, Math.PI * 2);
  ctx.fill();

  // Right cards: Hisui Pokédex Research Tallies
  ctx.fillStyle = 'rgba(250, 242, 224, 0.92)';
  ctx.strokeStyle = '#7a5634';
  ctx.lineWidth = 2;
  ctx.fillRect(246, 44, 248, 86);
  ctx.strokeRect(246, 44, 248, 86);
  ctx.fillRect(246, 144, 248, 88);
  ctx.strokeRect(246, 144, 248, 88);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = ['#243b64', '#c83e2e', '#4d7c55'][i];
    ctx.fillRect(262, 60 + i * 22, 164 - i * 24, 10);
    ctx.fillRect(262, 160 + i * 22, 192 - i * 32, 10);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTvScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 288;
  const ctx = c.getContext('2d')!;

  // Sunny sky + green meadow + waterfall RPG scene on TV
  const sky = ctx.createLinearGradient(0, 0, 0, 170);
  sky.addColorStop(0, '#2d8cf0');
  sky.addColorStop(1, '#a9e4ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 170);

  // Mountains
  ctx.fillStyle = '#4e7994';
  ctx.beginPath();
  ctx.moveTo(0, 170); ctx.lineTo(120, 78); ctx.lineTo(250, 170);
  ctx.lineTo(380, 66); ctx.lineTo(512, 170);
  ctx.closePath();
  ctx.fill();

  // Meadow
  ctx.fillStyle = '#5ec462';
  ctx.fillRect(0, 170, 512, 118);
  // Path
  ctx.fillStyle = '#e4c68e';
  ctx.fillRect(216, 170, 80, 118);
  // Red-capped chibi sprite in center
  ctx.fillStyle = '#e63946';
  ctx.fillRect(244, 186, 24, 14);
  ctx.fillStyle = '#ffd6a5';
  ctx.fillRect(246, 200, 20, 14);
  ctx.fillStyle = '#2a5caa';
  ctx.fillRect(246, 214, 20, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeOnnuriMapPosterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  // Vintage sea & parchment border
  ctx.fillStyle = '#f5ead2';
  ctx.fillRect(0, 0, 512, 384);
  ctx.fillStyle = '#8ecae6';
  ctx.fillRect(18, 18, 476, 348);

  // Korean / Onnuri peninsula landmass
  ctx.fillStyle = '#95d5b2';
  ctx.strokeStyle = '#40916c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(220, 44);
  ctx.lineTo(334, 52);
  ctx.lineTo(306, 118);
  ctx.lineTo(322, 186);
  ctx.lineTo(318, 268);
  ctx.lineTo(266, 304);
  ctx.lineTo(212, 294);
  ctx.lineTo(202, 214);
  ctx.lineTo(186, 152);
  ctx.lineTo(166, 102);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jeju Island
  ctx.beginPath();
  ctx.ellipse(226, 338, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Route lines & red town markers
  const nodes: [number, number][] = [
    [224, 186], [248, 168], [288, 146], [304, 214],
    [296, 268], [242, 258], [226, 338], [254, 96],
  ];
  ctx.strokeStyle = '#e76f51';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  nodes.forEach(([nx, ny], i) => {
    if (i === 0) ctx.moveTo(nx, ny);
    else ctx.lineTo(nx, ny);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  for (const [nx, ny] of nodes) {
    ctx.fillStyle = '#d62828';
    ctx.beginPath();
    ctx.arc(nx, ny, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Compass rose in corner
  ctx.strokeStyle = '#264653';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(82, 298, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d62828';
  ctx.beginPath();
  ctx.moveTo(82, 266); ctx.lineTo(90, 298); ctx.lineTo(74, 298); ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPlayerRoom3D(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'room:PlayerRoomScene';

  // ── Shared PBR materials (private to this room instance so disposeDeep cleans cleanly) ──
  const { map: floorMap, bumpMap: floorBump } = makeWoodFloorTextures();
  const matOak = new THREE.MeshPhysicalMaterial({
    color: 0xc28552, roughness: 0.48, metalness: 0.02, clearcoat: 0.18, clearcoatRoughness: 0.38,
  });
  const matDarkWalnut = new THREE.MeshPhysicalMaterial({
    color: 0x67402c, roughness: 0.52, metalness: 0.03, clearcoat: 0.16, clearcoatRoughness: 0.42,
  });
  const matLightAsh = new THREE.MeshStandardMaterial({
    color: 0xe8cfb0, roughness: 0.62, metalness: 0.01,
  });
  const matWallpaper = new THREE.MeshStandardMaterial({
    color: 0xf7efe1, roughness: 0.84, metalness: 0.0,
  });
  const matWainscot = new THREE.MeshStandardMaterial({
    color: 0xe5d3b8, roughness: 0.68, metalness: 0.01,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xf0c25e, roughness: 0.28, metalness: 0.72,
  });
  const matCharcoal = new THREE.MeshStandardMaterial({
    color: 0x222834, roughness: 0.42, metalness: 0.22,
  });
  const matSilver = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1, roughness: 0.32, metalness: 0.58,
  });
  const matCreamFabric = new THREE.MeshStandardMaterial({
    color: 0xfff8ec, roughness: 0.88, metalness: 0.0,
  });
  const matNavyFabric = new THREE.MeshStandardMaterial({
    color: 0x2e466e, roughness: 0.84, metalness: 0.0,
  });
  const matCoral = new THREE.MeshStandardMaterial({
    color: 0xe04f4f, roughness: 0.55, metalness: 0.04,
  });
  const matSkyJoy = new THREE.MeshStandardMaterial({
    color: 0x3ec6f2, roughness: 0.42, metalness: 0.08,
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

  // ── 1. Hardwood Floor Slabs with True Cutout Stairwell [11..15] × [6.0..9.85] ──
  const addFloorSection = (x0: number, z0: number, x1: number, z1: number) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const subMap = floorMap.clone();
    subMap.needsUpdate = true;
    subMap.repeat.set(w / 4, d / 4);
    subMap.offset.set(x0 / 4, z0 / 4);
    const subBump = floorBump.clone();
    subBump.needsUpdate = true;
    subBump.repeat.set(w / 4, d / 4);
    subBump.offset.set(x0 / 4, z0 / 4);

    const mat = new THREE.MeshPhysicalMaterial({
      map: subMap,
      bumpMap: subBump,
      bumpScale: 0.018,
      roughness: 0.46,
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.36,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), mat);
    slab.position.set((x0 + x1) / 2, -0.12, (z0 + z1) / 2);
    root.add(slab);
  };

  // Main bedroom floor + landing sections framing the stairwell opening
  addFloorSection(0, 0, 11.05, 13);
  addFloorSection(11.05, 0, 16, 6.02);
  addFloorSection(11.05, 9.83, 16, 13);
  addFloorSection(14.95, 6.02, 16, 9.83);
  // Dispose base template textures on unload by attaching only cloned maps, so release raw templates now:
  floorMap.dispose();
  floorBump.dispose();

  // Outer diorama timber base skirt (framing the cutaway exterior cleanly)
  addBox(root, 16.16, 0.32, 0.22, 8, -0.18, 12.95, matDarkWalnut);
  addBox(root, 0.22, 0.32, 13.1, 0.04, -0.18, 6.5, matDarkWalnut);
  addBox(root, 0.22, 0.32, 13.1, 15.96, -0.18, 6.5, matDarkWalnut);

  // ── 2. Cutaway Architectural Walls & Trim ──
  const wallH = 3.05;
  // North full-height wall (z = 0.55..1.05)
  addBox(root, 16, wallH, 0.48, 8, wallH / 2, 0.78, matWallpaper);
  // North wainscot paneling + oak chair rail + baseboard + crown molding
  addBox(root, 15.2, 0.96, 0.08, 8, 0.48, 1.04, matWainscot);
  for (let i = 1; i <= 14; i++) {
    addBox(root, 0.05, 0.84, 0.1, i + 0.5, 0.48, 1.06, matOak);
  }
  addBox(root, 15.4, 0.10, 0.14, 8, 0.98, 1.06, matOak);
  addBox(root, 15.4, 0.12, 0.13, 8, 0.06, 1.06, matDarkWalnut);
  addBox(root, 16.06, 0.16, 0.58, 8, wallH - 0.06, 0.80, matDarkWalnut);

  // Corner & mid-wall timber pilasters
  for (const px of [0.95, 5.15, 10.95, 15.05]) {
    addBox(root, 0.22, wallH, 0.22, px, wallH / 2, 1.04, matDarkWalnut);
  }

  // West & East cutaway side walls (tapered from full height at north corner to diorama cutaway)
  const sideWallH = 1.28;
  addBox(root, 0.48, sideWallH, 12.1, 0.72, sideWallH / 2, 6.95, matWallpaper);
  addBox(root, 0.56, 0.11, 12.16, 0.72, sideWallH + 0.04, 6.95, matDarkWalnut);
  addBox(root, 0.10, 0.12, 11.9, 0.98, 0.06, 6.95, matDarkWalnut);
  // North-west corner step transition
  addBox(root, 0.48, 2.25, 1.6, 0.72, 1.125, 1.75, matWallpaper);
  addBox(root, 0.56, 0.11, 1.68, 0.72, 2.28, 1.75, matDarkWalnut);

  addBox(root, 0.48, sideWallH, 12.1, 15.28, sideWallH / 2, 6.95, matWallpaper);
  addBox(root, 0.56, 0.11, 12.16, 15.28, sideWallH + 0.04, 6.95, matDarkWalnut);
  addBox(root, 0.10, 0.12, 11.9, 15.02, 0.06, 6.95, matDarkWalnut);
  // North-east corner step transition
  addBox(root, 0.48, 2.25, 1.6, 15.28, 1.125, 1.75, matWallpaper);
  addBox(root, 0.56, 0.11, 1.68, 15.28, 2.28, 1.75, matDarkWalnut);

  // Low cutaway south wall threshold sill (z = 12.2..12.95) so camera view is 100% unobstructed
  addBox(root, 15.04, 0.22, 0.76, 8, 0.11, 12.56, matDarkWalnut);
  addBox(root, 15.10, 0.06, 0.80, 8, 0.24, 12.56, matOak, true);

  // ── 3. Recessed 3D Stairwell & Oak Staircase Descending to 1F [11.0..15.0] × [6.02..9.83] ──
  const stairGroup = new THREE.Group();
  stairGroup.name = 'stairwell-to-1f';
  root.add(stairGroup);

  // Enclosed stairwell shaft walls extending below y = 0 so there is zero void bleed
  const shaftDepthY = 1.72;
  addBox(stairGroup, 4.04, shaftDepthY, 0.14, 13.0, -shaftDepthY / 2, 5.98, matWainscot);
  addBox(stairGroup, 4.04, shaftDepthY, 0.14, 13.0, -shaftDepthY / 2, 9.88, matWainscot);
  addBox(stairGroup, 0.14, shaftDepthY, 3.96, 15.0, -shaftDepthY / 2, 7.93, matWainscot);
  addBox(stairGroup, 0.14, shaftDepthY, 3.96, 11.0, -shaftDepthY / 2 - 0.12, 7.93, matDarkWalnut);
  addBox(stairGroup, 4.06, 0.12, 3.96, 13.0, -shaftDepthY, 7.93, matDarkWalnut);

  // Warm 1F living-room amber bounce light glowing from the bottom of the stairwell
  const matDownstairsGlow = new THREE.MeshBasicMaterial({
    color: 0xffcf7d,
    transparent: true,
    opacity: 0.48,
  });
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.5), matDownstairsGlow);
  glowPlane.rotation.x = -Math.PI / 2;
  glowPlane.position.set(14.25, -1.56, 7.93);
  glowPlane.userData.noShadow = true;
  stairGroup.add(glowPlane);

  // 8 Solid Oak Stair Treads + Cream Risers + Crimson Runner descending West (x=11.05) -> East (x=14.85)
  const numSteps = 8;
  const stepSpanX = 3.80 / numSteps;
  const stepDropY = 0.185;
  const matRunner = new THREE.MeshStandardMaterial({ color: 0xb93b42, roughness: 0.86 });
  const matRunnerGold = new THREE.MeshStandardMaterial({ color: 0xf2c66d, roughness: 0.52 });

  for (let s = 0; s < numSteps; s++) {
    const sx = 11.08 + (s + 0.5) * stepSpanX;
    const topY = -s * stepDropY;
    // Cream vertical riser
    addBox(stairGroup, 0.06, stepDropY + 0.04, 3.56, sx - stepSpanX * 0.46, topY - stepDropY * 0.5, 7.93, matLightAsh);
    // Solid oak tread with slight bullnose overhang
    addBox(stairGroup, stepSpanX + 0.07, 0.075, 3.60, sx, topY - 0.035, 7.93, matOak, true);
    // Crimson stair carpet runner with gold border stripes
    addBox(stairGroup, stepSpanX + 0.04, 0.02, 1.48, sx, topY + 0.008, 7.93, matRunner);
    addBox(stairGroup, stepSpanX + 0.04, 0.022, 0.08, sx, topY + 0.009, 7.93 - 0.68, matRunnerGold);
    addBox(stairGroup, stepSpanX + 0.04, 0.022, 0.08, sx, topY + 0.009, 7.93 + 0.68, matRunnerGold);
  }

  // Top landing threshold trim at x = 11.02 (inviting entrance to stairs)
  addBox(stairGroup, 0.16, 0.03, 3.66, 11.02, 0.015, 7.93, matOak, true);

  // Oak Balustrade Railings along North edge (z = 6.08) and South edge (z = 9.78) + East guard (x = 14.92)
  const railHeight = 0.92;
  const newelCoords: [number, number][] = [
    [11.08, 6.08], [14.92, 6.08],
    [11.08, 9.78], [14.92, 9.78],
  ];
  for (const [nx, nz] of newelCoords) {
    addBox(stairGroup, 0.20, railHeight + 0.10, 0.20, nx, (railHeight + 0.10) / 2, nz, matDarkWalnut, true);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), matBrass);
    finial.position.set(nx, railHeight + 0.16, nz);
    stairGroup.add(finial);
  }

  for (const rz of [6.08, 9.78]) {
    // Bottom shoe rail & top handrail
    addBox(stairGroup, 3.84, 0.08, 0.12, 13.0, 0.08, rz, matDarkWalnut);
    addBox(stairGroup, 3.92, 0.10, 0.16, 13.0, railHeight, rz, matOak, true);
    // Turned wooden balusters (spindles) so player sees right through to the 3D stairs!
    for (let bx = 11.40; bx <= 14.62; bx += 0.36) {
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, railHeight - 0.12, 10), matLightAsh);
      spindle.position.set(bx, railHeight * 0.5, rz);
      stairGroup.add(spindle);
    }
  }
  // East end connecting handrail
  addBox(stairGroup, 0.14, 0.08, 3.70, 14.92, 0.08, 7.93, matDarkWalnut);
  addBox(stairGroup, 0.16, 0.10, 3.76, 14.92, railHeight, 7.93, matOak, true);
  for (let bz = 6.44; bz <= 9.44; bz += 0.38) {
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, railHeight - 0.12, 10), matLightAsh);
    spindle.position.set(14.92, railHeight * 0.5, bz);
    stairGroup.add(spindle);
  }

  // ── 4. Center Woven Circular Bedroom Rug (x = 7.25, z = 7.25) ──
  const rugTex = makeRugTexture();
  const matRug = new THREE.MeshStandardMaterial({
    map: rugTex,
    transparent: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const rugMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.18, 0.028, 40), matRug);
  rugMesh.position.set(7.25, 0.015, 7.25);
  rugMesh.scale.set(1.06, 1, 0.88);
  root.add(rugMesh);

  // ── 5. Sunlit Casement Window + Curtains + Sunbeam (north wall x = 9.45, z = 1.06) ──
  const winX = 9.45, winY = 1.88, winW = 2.35, winH = 1.38;
  addBox(root, winW + 0.24, winH + 0.22, 0.14, winX, winY, 1.05, matDarkWalnut, true);
  // Glowing sky pane
  const matWindowSky = new THREE.MeshStandardMaterial({
    color: 0xb9ebff,
    emissive: 0x8fd6ff,
    emissiveIntensity: 0.78,
    roughness: 0.15,
  });
  addBox(root, winW, winH, 0.06, winX, winY, 1.08, matWindowSky);
  // Warm sun disc outside window
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff3b8 }),
  );
  sunDisc.position.set(winX + 0.55, winY + 0.30, 1.115);
  sunDisc.userData.noShadow = true;
  root.add(sunDisc);

  // Window mullions & sill
  addBox(root, 0.08, winH, 0.10, winX, winY, 1.11, matCreamFabric);
  addBox(root, winW, 0.07, 0.10, winX, winY + 0.05, 1.11, matCreamFabric);
  addBox(root, winW + 0.44, 0.09, 0.28, winX, winY - winH / 2 - 0.08, 1.14, matOak, true);

  // Curtain rod & draped pastel curtains
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, winW + 0.95, 12), matDarkWalnut);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(winX, winY + winH / 2 + 0.18, 1.18);
  root.add(rod);
  const matCurtain = new THREE.MeshStandardMaterial({ color: 0x5c85b8, roughness: 0.85 });
  for (const side of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), matBrass);
    finial.position.set(winX + side * (winW / 2 + 0.48), winY + winH / 2 + 0.18, 1.18);
    root.add(finial);
    for (let fold = 0; fold < 3; fold++) {
      const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, winH + 0.42, 12), matCurtain);
      drape.position.set(winX + side * (winW / 2 + 0.06 + fold * 0.12), winY - 0.02, 1.18 + (fold % 2) * 0.03);
      drape.scale.set(1, 1, 0.65);
      root.add(drape);
    }
    // Gold curtain tie-back band
    addBox(root, 0.40, 0.06, 0.16, winX + side * (winW / 2 + 0.18), winY - 0.18, 1.20, matBrass, true);
  }

  // Soft sunlit floor glow patch cast from window onto bedroom planks
  const sunPatchCanvas = document.createElement('canvas');
  sunPatchCanvas.width = sunPatchCanvas.height = 128;
  const spCtx = sunPatchCanvas.getContext('2d')!;
  const spGrad = spCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  spGrad.addColorStop(0, 'rgba(255, 241, 186, 0.34)');
  spGrad.addColorStop(0.6, 'rgba(255, 234, 165, 0.14)');
  spGrad.addColorStop(1, 'rgba(255, 234, 165, 0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 128, 128);
  const sunPatchTex = new THREE.CanvasTexture(sunPatchCanvas);
  const sunPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.8),
    new THREE.MeshBasicMaterial({ map: sunPatchTex, transparent: true, depthWrite: false }),
  );
  sunPatch.rotation.x = -Math.PI / 2;
  sunPatch.rotation.z = -0.18;
  sunPatch.position.set(9.1, 0.032, 3.8);
  sunPatch.userData.noShadow = true;
  root.add(sunPatch);

  // ── 6. Protagonist's Cozy Bed [x = 1.12..3.92, z = 1.22..5.42] ──
  const bedG = new THREE.Group();
  root.add(bedG);
  const bedX = 2.52, bedZ = 3.35, bedW = 2.72, bedD = 4.10;
  // Four solid oak legs
  for (const lx of [-bedW / 2 + 0.14, bedW / 2 - 0.14]) {
    for (const lz of [-bedD / 2 + 0.14, bedD / 2 - 0.14]) {
      addBox(bedG, 0.18, 0.32, 0.18, bedX + lx, 0.16, bedZ + lz, matDarkWalnut, true);
    }
  }
  // Oak bedframe & slatted headboard + low footboard
  addBox(bedG, bedW, 0.24, bedD, bedX, 0.32, bedZ, matOak, true);
  addBox(bedG, bedW + 0.08, 1.32, 0.18, bedX, 0.72, bedZ - bedD / 2 + 0.08, matOak, true);
  addBox(bedG, bedW - 0.22, 0.74, 0.08, bedX, 0.84, bedZ - bedD / 2 + 0.16, matLightAsh, true);
  addBox(bedG, bedW + 0.04, 0.56, 0.15, bedX, 0.36, bedZ + bedD / 2 - 0.06, matOak, true);

  // Plush mattress
  addBox(bedG, bedW - 0.14, 0.26, bedD - 0.26, bedX, 0.54, bedZ + 0.02, matCreamFabric, true);

  // Quilted Poké Ball comforter
  const matQuilt = new THREE.MeshStandardMaterial({
    map: makeQuiltTexture(),
    roughness: 0.84,
    metalness: 0.0,
  });
  addBox(bedG, bedW - 0.08, 0.22, bedD - 1.05, bedX, 0.62, bedZ + 0.40, matQuilt, true);

  // Two fluffy pillows + cute 3D Poké Ball plush cushion
  for (const pxOff of [-0.62, 0.62]) {
    const pillow = addBox(bedG, 1.04, 0.19, 0.64, bedX + pxOff, 0.73, bedZ - bedD / 2 + 0.58, matCreamFabric, true);
    pillow.rotation.x = 0.16;
  }
  const plushG = new THREE.Group();
  plushG.position.set(bedX + 0.52, 0.84, bedZ - 0.35);
  plushG.rotation.set(0.2, -0.35, 0.12);
  const plushTop = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), matCoral);
  const plushBot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), matOak);
  const plushBand = new THREE.Mesh(new THREE.CylinderGeometry(0.224, 0.224, 0.042, 18), matCharcoal);
  const plushCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.045, 12), matBrass);
  plushCap.position.y = 0.22;
  const plushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.035, 14), matBrass);
  plushBtn.rotation.x = Math.PI / 2;
  plushBtn.position.z = 0.215;
  plushG.add(plushTop, plushBot, plushBand, plushCap, plushBtn);
  bedG.add(plushG);

  // Wall clock & pennant above bed on north wall
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 24), matOak);
  clockRim.rotation.x = Math.PI / 2;
  clockRim.position.set(bedX, 2.15, 1.07);
  root.add(clockRim);
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.08, 24), matCreamFabric);
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(bedX, 2.15, 1.075);
  root.add(clockFace);
  addBox(root, 0.03, 0.18, 0.02, bedX, 2.21, 1.12, matCharcoal);
  addBox(root, 0.14, 0.03, 0.02, bedX + 0.06, 2.15, 1.12, matCoral);

  // ── 7. Bedside Nightstand & Warm Lamp [x = 4.55, z = 1.72] ──
  const nsX = 4.55, nsZ = 1.72;
  addBox(root, 0.88, 0.64, 0.82, nsX, 0.32, nsZ, matOak, true);
  addBox(root, 0.72, 0.22, 0.05, nsX, 0.44, nsZ + 0.41, matLightAsh, true);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), matBrass);
  knob.position.set(nsX, 0.44, nsZ + 0.45);
  root.add(knob);
  // Warm bedside lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 14), matBrass);
  lampBase.position.set(nsX, 0.68, nsZ);
  root.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 10), matBrass);
  lampStem.position.set(nsX, 0.80, nsZ);
  root.add(lampStem);
  const matLampShade = new THREE.MeshStandardMaterial({
    color: 0xfff1cc,
    emissive: 0xffc96b,
    emissiveIntensity: 0.82,
    roughness: 0.4,
  });
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.26, 16), matLampShade);
  lampShade.position.set(nsX, 0.98, nsZ);
  root.add(lampShade);

  // ── 8. Study & Gaming Desk + Ultrawide Monitor + PC Tower + Swivel Chair [x = 6.68, z = 1.78] ──
  const deskX = 6.68, deskZ = 1.78, deskW = 2.82, deskD = 1.14, deskH = 0.80;
  // Tabletop
  addBox(root, deskW, 0.09, deskD, deskX, deskH, deskZ, matOak, true);
  // Left drawer cabinet leg + right matte-steel frame leg
  addBox(root, 0.76, deskH - 0.05, deskD - 0.10, deskX - deskW / 2 + 0.42, (deskH - 0.05) / 2, deskZ, matDarkWalnut, true);
  for (let d = 0; d < 3; d++) {
    addBox(root, 0.64, 0.19, 0.04, deskX - deskW / 2 + 0.42, 0.18 + d * 0.23, deskZ + deskD / 2 - 0.04, matLightAsh, true);
  }
  addBox(root, 0.09, deskH - 0.05, deskD - 0.12, deskX + deskW / 2 - 0.12, (deskH - 0.05) / 2, deskZ, matCharcoal);

  // Desk mat + Mechanical Keyboard + Mouse
  addBox(root, 1.38, 0.015, 0.56, deskX - 0.12, deskH + 0.05, deskZ + 0.16, matNavyFabric, true);
  addBox(root, 0.76, 0.035, 0.26, deskX - 0.24, deskH + 0.068, deskZ + 0.18, matCreamFabric, true);
  addBox(root, 0.70, 0.015, 0.20, deskX - 0.24, deskH + 0.088, deskZ + 0.18, matCharcoal);
  const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), matCreamFabric);
  mouse.scale.set(0.85, 0.5, 1.25);
  mouse.position.set(deskX + 0.36, deskH + 0.07, deskZ + 0.18);
  root.add(mouse);

  // Ultrawide Monitor & Stand
  addBox(root, 0.42, 0.03, 0.26, deskX - 0.12, deskH + 0.06, deskZ - 0.26, matSilver, true);
  addBox(root, 0.09, 0.34, 0.09, deskX - 0.12, deskH + 0.22, deskZ - 0.30, matSilver);
  addBox(root, 1.54, 0.82, 0.07, deskX - 0.12, deskH + 0.62, deskZ - 0.24, matCharcoal, true);
  const monitorTex = makeMonitorTexture();
  const matScreen = new THREE.MeshStandardMaterial({
    map: monitorTex,
    emissive: 0xd8a85c,
    emissiveMap: monitorTex,
    emissiveIntensity: 0.46,
    roughness: 0.32,
  });
  const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.72), matScreen);
  screenPlane.position.set(deskX - 0.12, deskH + 0.62, deskZ - 0.202);
  root.add(screenPlane);

  // Hisui Survey Brass-Trimmed Field Transceiver Cabinet (warm lantern amber glow)
  const pcX = deskX + 1.02, pcZ = deskZ - 0.04;
  addBox(root, 0.44, 0.64, 0.74, pcX, deskH + 0.36, pcZ, matDarkWalnut, true);
  const matRgbStrip = new THREE.MeshStandardMaterial({
    color: 0xf6c96b, emissive: 0xd99b38, emissiveIntensity: 0.78, roughness: 0.28,
  });
  addBox(root, 0.04, 0.52, 0.04, pcX - 0.20, deskH + 0.36, pcZ + 0.36, matRgbStrip);
  const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 18), matRgbStrip);
  fanRing.position.set(pcX, deskH + 0.46, pcZ + 0.375);
  root.add(fanRing);

  // Ceramic mug on desk
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.15, 14), matCoral);
  mug.position.set(deskX - 1.05, deskH + 0.12, deskZ + 0.20);
  root.add(mug);

  // Ergonomic Swivel Gaming/Study Chair [x = 6.62, z = 2.94]
  const chairG = new THREE.Group();
  chairG.position.set(6.62, 0, 2.94);
  chairG.rotation.y = 0.24;
  root.add(chairG);
  const chairPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.38, 10), matCharcoal);
  chairPiston.position.y = 0.24;
  chairG.add(chairPiston);
  for (let leg = 0; leg < 5; leg++) {
    const a = (leg * Math.PI * 2) / 5;
    const spoke = addBox(chairG, 0.07, 0.05, 0.42, Math.sin(a) * 0.20, 0.07, Math.cos(a) * 0.20, matCharcoal, true, a);
    spoke.position.y = 0.07;
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), matCharcoal);
    wheel.position.set(Math.sin(a) * 0.38, 0.048, Math.cos(a) * 0.38);
    chairG.add(wheel);
  }
  // Seat, backrest facing desk (-Z), headrest & armrests
  addBox(chairG, 0.78, 0.13, 0.74, 0, 0.46, 0, matNavyFabric, true);
  addBox(chairG, 0.74, 0.92, 0.14, 0, 0.94, 0.32, matNavyFabric, true);
  addBox(chairG, 0.46, 0.18, 0.08, 0, 0.64, 0.24, matCoral, true);
  for (const side of [-1, 1]) {
    addBox(chairG, 0.08, 0.26, 0.08, side * 0.40, 0.58, 0.04, matCharcoal);
    addBox(chairG, 0.11, 0.05, 0.42, side * 0.40, 0.71, 0.04, matCharcoal, true);
  }

  // ── 9. Tall Bookshelf, Poké Ball Replicas & Framed Onnuri Map [x = 11.1..14.7, z = 1.72] ──
  // Bookshelf at x = 12.15, z = 1.68 (width 2.2) + Onnuri Map hung right beside it at x = 14.0, y = 1.88
  const shelfX = 12.15, shelfZ = 1.68, shelfW = 2.15, shelfD = 0.92, shelfH = 2.18;
  addBox(root, shelfW, shelfH, 0.10, shelfX, shelfH / 2, shelfZ - shelfD / 2 + 0.06, matDarkWalnut);
  addBox(root, 0.12, shelfH, shelfD, shelfX - shelfW / 2 + 0.06, shelfH / 2, shelfZ, matOak);
  addBox(root, 0.12, shelfH, shelfD, shelfX + shelfW / 2 - 0.06, shelfH / 2, shelfZ, matOak);
  for (let lv = 0; lv <= 4; lv++) {
    const sy = 0.08 + lv * 0.52;
    addBox(root, shelfW, 0.08, shelfD, shelfX, sy, shelfZ, lv === 4 ? matDarkWalnut : matOak);
  }
  // Books on shelves 0, 1, 2
  const bookPalette = [0xd94f4e, 0x3b82f6, 0x2a9d8f, 0xe9c46a, 0x6d597a, 0xf4a261, 0x457b9d];
  for (let lv = 0; lv < 3; lv++) {
    const baseY = 0.12 + lv * 0.52;
    let bx = shelfX - shelfW / 2 + 0.22;
    let bi = 0;
    while (bx < shelfX + shelfW / 2 - 0.26) {
      if (lv === 2 && bi > 4) break; // leave room on 3rd shelf for Poké Ball display!
      const bw = 0.11 + ((bi * 3 + lv) % 3) * 0.03;
      const bh = 0.34 + ((bi * 7 + lv * 2) % 4) * 0.035;
      const bMat = new THREE.MeshStandardMaterial({
        color: bookPalette[(bi * 2 + lv * 3) % bookPalette.length],
        roughness: 0.65,
      });
      addBox(root, bw, bh, 0.56, bx + bw / 2, baseY + bh / 2, shelfZ + 0.05, bMat, true);
      bx += bw + 0.018;
      bi++;
    }
  }
  // Handcrafted Hisui Wooden Poké Ball, Great Ball & Ultra Ball replicas on 3rd shelf!
  const ballColors = [0xc83e2e, 0x2d68b8, 0x2c2e38];
  ballColors.forEach((col, idx) => {
    const bx = shelfX + 0.18 + idx * 0.28;
    const by = 0.12 + 2 * 0.52 + 0.14;
    const topMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.36, metalness: 0.12 });
    const topHemi = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), topMat);
    const botHemi = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), matOak);
    const seam = new THREE.Mesh(new THREE.CylinderGeometry(0.113, 0.113, 0.022, 14), matCharcoal);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.026, 10), matBrass);
    topHemi.position.set(bx, by, shelfZ + 0.12);
    botHemi.position.set(bx, by, shelfZ + 0.12);
    seam.position.set(bx, by, shelfZ + 0.12);
    vent.position.set(bx, by + 0.11, shelfZ + 0.12);
    root.add(topHemi, botHemi, seam, vent);
  });
  // Golden Trainer Trophy on top shelf (lv = 3)
  const trophyY = 0.12 + 3 * 0.52;
  addBox(root, 0.26, 0.08, 0.26, shelfX - 0.35, trophyY + 0.04, shelfZ + 0.08, matDarkWalnut);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.26, 16), matBrass);
  cup.position.set(shelfX - 0.35, trophyY + 0.22, shelfZ + 0.08);
  root.add(cup);

  // Framed Onnuri Region Wall Map [x = 13.95, y = 1.85, z = 1.08] + Low Storage Chest below it [z = 1.72]
  addBox(root, 1.38, 1.12, 0.10, 13.98, 1.88, 1.08, matDarkWalnut, true);
  const mapPoster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 0.96),
    new THREE.MeshStandardMaterial({ map: makeOnnuriMapPosterTexture(), roughness: 0.72 }),
  );
  mapPoster.position.set(13.98, 1.88, 1.136);
  root.add(mapPoster);
  // Storage chest / bench beneath the map so collision (11..14, row 2) matches solid 3D furniture across full span
  addBox(root, 1.36, 0.68, 0.86, 13.98, 0.34, 1.70, matOak, true);
  addBox(root, 1.24, 0.10, 0.78, 13.98, 0.72, 1.70, matCreamFabric, true);

  // ── 10. Oak Wardrobe Closet & Trainer Backpack [x = 1.65, z = 6.95] ──
  const wdX = 1.65, wdZ = 6.95;
  addBox(root, 1.08, 1.86, 1.84, wdX, 0.93, wdZ, matOak, true);
  addBox(root, 1.14, 0.10, 1.92, wdX, 1.90, wdZ, matDarkWalnut, true);
  // Full-length mirror panel on upper door + wood panel on lower door (facing +X into the room)
  const matMirror = new THREE.MeshPhysicalMaterial({
    color: 0xd9eefc, roughness: 0.08, metalness: 0.82, clearcoat: 0.9,
  });
  addBox(root, 0.04, 1.52, 0.74, wdX + 0.54, 0.96, wdZ - 0.44, matMirror);
  addBox(root, 0.04, 1.52, 0.74, wdX + 0.54, 0.96, wdZ + 0.44, matLightAsh);
  addBox(root, 0.06, 0.24, 0.04, wdX + 0.57, 0.96, wdZ - 0.05, matBrass, true);
  addBox(root, 0.06, 0.24, 0.04, wdX + 0.57, 0.96, wdZ + 0.07, matBrass, true);

  // Trainer Adventure Backpack leaning beside wardrobe at (1.82, 8.15)
  const bagG = new THREE.Group();
  bagG.position.set(1.82, 0, 8.15);
  bagG.rotation.y = 0.45;
  root.add(bagG);
  addBox(bagG, 0.48, 0.58, 0.34, 0, 0.29, 0, matCoral, true);
  addBox(bagG, 0.40, 0.26, 0.12, 0, 0.20, 0.19, matNavyFabric, true);
  addBox(bagG, 0.44, 0.16, 0.36, 0, 0.54, 0, matDarkWalnut, true);

  // ── 11. Low TV Media Stand + Flatscreen TV + Docked Two-Tone Game Console [x = 2.68, z = 10.18] ──
  const tvX = 2.68, tvZ = 10.18;
  // Low walnut & oak media console
  addBox(root, 2.86, 0.46, 1.04, tvX, 0.26, tvZ, matDarkWalnut, true);
  addBox(root, 2.92, 0.07, 1.08, tvX, 0.51, tvZ, matOak, true);
  for (const dx of [-0.92, 0, 0.92]) {
    addBox(root, 0.84, 0.32, 0.04, tvX + dx, 0.26, tvZ - 0.52, matLightAsh, true);
  }

  // Flatscreen TV angled slightly toward the center rug (facing -Z / +X)
  const tvUnit = new THREE.Group();
  tvUnit.position.set(tvX - 0.32, 0.55, tvZ + 0.06);
  tvUnit.rotation.y = 2.86; // faces into the room toward (7, 7)
  root.add(tvUnit);
  addBox(tvUnit, 0.56, 0.04, 0.32, 0, 0.02, 0, matCharcoal, true);
  addBox(tvUnit, 0.10, 0.22, 0.10, 0, 0.12, -0.04, matCharcoal);
  addBox(tvUnit, 1.66, 0.96, 0.08, 0, 0.62, 0, matCharcoal, true);
  const tvTex = makeTvScreenTexture();
  const matTvScreen = new THREE.MeshStandardMaterial({
    map: tvTex,
    emissive: 0xffffff,
    emissiveMap: tvTex,
    emissiveIntensity: 0.58,
    roughness: 0.22,
  });
  const tvGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.86), matTvScreen);
  tvGlass.position.set(0, 0.62, 0.045);
  tvUnit.add(tvGlass);

  // Iconic Docked Two-Tone Handheld Game Console (Red & Sky-Blue Joy-Grips!)
  const dockG = new THREE.Group();
  dockG.position.set(tvX + 0.86, 0.55, tvZ - 0.08);
  dockG.rotation.y = -0.25;
  root.add(dockG);
  addBox(dockG, 0.44, 0.24, 0.18, 0, 0.12, 0, matCharcoal, true);
  addBox(dockG, 0.38, 0.28, 0.05, 0, 0.20, 0, matCharcoal, true);
  // Left Sky-Blue & Right Coral-Red joy controllers protruding from dock!
  addBox(dockG, 0.11, 0.27, 0.06, -0.23, 0.20, 0, matSkyJoy, true);
  addBox(dockG, 0.11, 0.27, 0.06, 0.23, 0.20, 0, matCoral, true);
  // Pro controller sitting on the media stand
  addBox(dockG, 0.26, 0.06, 0.18, -0.34, 0.03, -0.24, matCharcoal, true);

  // Cozy floor pouf cushion in front of the TV (walkable / low profile or soft accent at x = 3.1, z = 8.95)
  const pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.18, 20), matCoral);
  pouf.position.set(3.05, 0.09, 8.88);
  root.add(pouf);

  // ── 12. Potted Monstera Plant in Front-Right Corner [x = 13.95, z = 10.92] ──
  const potX = 13.95, potZ = 10.92;
  const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.56, 18), matCreamFabric);
  planter.position.set(potX, 0.28, potZ);
  root.add(planter);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.035, 8, 20), matOak);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.set(potX, 0.56, potZ);
  root.add(potRim);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.05, 16), matDarkWalnut);
  soil.position.set(potX, 0.54, potZ);
  root.add(soil);

  const leafColors = [0x2d7a4f, 0x3b9660, 0x4ead72];
  for (let lf = 0; lf < 8; lf++) {
    const ang = (lf * Math.PI * 2) / 8 + 0.3;
    const tilt = lf < 3 ? 0.38 : 0.78;
    const dist = lf < 3 ? 0.18 : 0.34;
    const stemH = lf < 3 ? 0.92 : 0.74;
    const leafMat = new THREE.MeshStandardMaterial({
      color: leafColors[lf % leafColors.length],
      roughness: 0.48,
    });
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), leafMat);
    leaf.scale.set(0.95, 0.14, 1.48);
    leaf.position.set(potX + Math.sin(ang) * dist, stemH, potZ + Math.cos(ang) * dist);
    leaf.rotation.set(tilt * Math.cos(ang), ang, -tilt * Math.sin(ang));
    root.add(leaf);
  }

  return root;
}
