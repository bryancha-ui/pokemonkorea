import * as THREE from 'three';
import { makeMountainRange } from './Ridgeline';
import {
  makeArceusFastTravelFlag,
  makeArceusWardensWatchtower,
  makePines,
  makeRocks,
  makeTrees,
  mixColor,
  toonMat,
} from './Props';
import { getProp, propById, propFailed, propLoading, type PropDef } from './PropModels';
import { bakeJoint } from './ModelBatch';
import type { EnvProfile } from './ThreeStage';

export interface ScarletVistaOptions {
  cols: number;
  rows: number;
  env: EnvProfile;
  sceneKey: string;
  waterEdges?: { north: boolean; south: boolean; east: boolean; west: boolean };
}

export interface ScarletVistaResult {
  group: THREE.Group;
  update(t: number): void;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Build a hillside 3D timber windmill with an animated 4-sail rotor.
 * Static tower parts are baked into one draw call; rotor blades into one rotating child mesh.
 */
export function makeScarletWindmill(snowy = false, scale = 1): {
  group: THREE.Group;
  rotor: THREE.Object3D;
} {
  const group = new THREE.Group();
  const tower = new THREE.Group();

  const plinthColor = snowy ? 0x9aa6b2 : 0x988e80;
  const wallColor = snowy ? 0xf2f6fa : 0xf4ebd8;
  const trimColor = snowy ? 0x4b6278 : 0x764c30;
  const roofColor = snowy ? 0x385872 : 0x364d4a;
  const sailColor = snowy ? 0xeef7ff : 0xfaf2df;

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.62, 0.9, 12), toonMat(plinthColor));
  plinth.position.y = 0.45;
  tower.add(plinth);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.34, 4.4, 12), toonMat(wallColor));
  body.position.y = 3.05;
  tower.add(body);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.08, 0.22, 12), toonMat(trimColor));
  belt.position.y = 4.55;
  tower.add(belt);

  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.44, 0.14, 12), toonMat(trimColor));
  balcony.position.y = 2.45;
  tower.add(balcony);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.18, 1.45, 12), toonMat(roofColor));
  cap.position.y = 5.92;
  tower.add(cap);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), toonMat(0xe5b94c));
  finial.position.y = 6.72;
  tower.add(finial);

  for (const y of [1.7, 3.55]) {
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.18), toonMat(trimColor));
    winFrame.position.set(0, y, 1.18 - y * 0.055);
    const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.2), toonMat(0xffe09c));
    winPane.position.copy(winFrame.position);
    tower.add(winFrame, winPane);
  }

  bakeJoint(tower);
  tower.traverse((n) => { n.userData.noShadow = true; });
  group.add(tower);

  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(0, 4.88, 1.08);
  const rotorMeshGroup = new THREE.Group();

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.55, 10), toonMat(trimColor));
  axle.rotation.x = Math.PI / 2;
  rotorMeshGroup.add(axle);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), toonMat(roofColor));
  nose.position.z = 0.22;
  rotorMeshGroup.add(nose);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;

    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.85, 0.09), toonMat(trimColor));
    spar.position.set(0, 1.48, 0.12);
    arm.add(spar);

    const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 0.06), toonMat(trimColor));
    crossA.position.set(0.24, 1.05, 0.13);
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 0.06), toonMat(trimColor));
    crossB.position.set(0.24, 2.58, 0.13);
    arm.add(crossA, crossB);

    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.05, 0.03), toonMat(sailColor));
    sail.position.set(0.27, 1.82, 0.15);
    sail.rotation.y = 0.14;
    arm.add(sail);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.2, 0.036), toonMat(0x273f6b));
    stripe.position.set(0.27, 2.52, 0.152);
    stripe.rotation.y = 0.14;
    arm.add(stripe);

    rotorMeshGroup.add(arm);
  }

  bakeJoint(rotorMeshGroup);
  rotorMeshGroup.traverse((n) => { n.userData.noShadow = true; });
  rotorPivot.add(rotorMeshGroup);
  group.add(rotorPivot);

  if (scale !== 1) group.scale.setScalar(scale);
  return { group, rotor: rotorPivot };
}

/**
 * Animated distant cliff waterfall with UV-scrolling foam ribbons & plunge mist.
 */
export function makeScarletCliffWaterfall(
  height = 11,
  width = 3.2,
  rockColor = 0x766e64,
  snowy = false,
): {
  group: THREE.Group;
  update(t: number): void;
} {
  const group = new THREE.Group();
  const cliff = new THREE.Group();
  const stoneColor = snowy ? 0x8b98a6 : rockColor;
  const capColor = snowy ? 0xf2f8ff : 0x5c964e;

  for (const [ox, oy, oz, sx, sy, sz] of [
    [-width * 0.72, height * 0.48, -0.5, width * 0.85, height * 1.04, 2.4],
    [width * 0.72, height * 0.46, -0.45, width * 0.85, height * 1.0, 2.3],
    [0, height * 0.45, -1.15, width * 1.9, height * 0.96, 1.9],
  ] as const) {
    const pillar = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), toonMat(stoneColor));
    pillar.position.set(ox, oy, oz);
    pillar.scale.set(sx * 0.65, sy * 0.56, sz * 0.6);
    cliff.add(pillar);
  }

  const crestCap = new THREE.Mesh(
    new THREE.BoxGeometry(width * 2.1, 0.55, 2.3),
    toonMat(capColor),
  );
  crestCap.position.set(0, height * 0.98, -0.8);
  cliff.add(crestCap);
  bakeJoint(cliff);
  cliff.traverse((n) => { n.userData.noShadow = true; });
  group.add(cliff);

  // Procedural scrolling waterfall ribbon texture
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grd = ctx.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, '#e3f7fa');
  grd.addColorStop(0.3, '#72cae8');
  grd.addColorStop(0.75, '#3b9cd1');
  grd.addColorStop(1, '#c9eff7');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = 'rgba(255,253,245,0.78)';
  for (let i = 0; i < 14; i++) {
    const x = 3 + ((i * 19) % 56);
    const y = (i * 23) % 128;
    ctx.fillRect(x, y, 2 + (i % 2), 26);
    ctx.fillRect(x, (y - 128), 2 + (i % 2), 26);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, Math.max(1.5, height / 4.2));

  const fallMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(width, height * 0.98), fallMat);
  sheet.position.set(0, height * 0.49, 0.14);
  sheet.rotation.x = -0.05;
  group.add(sheet);

  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xe4f7fa,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(width * 0.95, 18), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.08, 0.55);
  group.add(pool);

  const mistPuffs: THREE.Mesh[] = [];
  const mistGeo = new THREE.SphereGeometry(width * 0.34, 8, 6);
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xf6fbf7,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(mistGeo, mistMat);
    puff.userData.sharedGeo = true;
    puff.userData.sharedMat = true;
    puff.position.set((i - 1) * width * 0.42, 0.45 + (i % 2) * 0.18, 0.55);
    group.add(puff);
    mistPuffs.push(puff);
  }

  return {
    group,
    update(t: number): void {
      tex.offset.y = (t * 0.85) % 1;
      pool.scale.setScalar(0.96 + Math.sin(t * 3.1) * 0.06);
      for (let i = 0; i < mistPuffs.length; i++) {
        const s = 0.88 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 2.1));
        mistPuffs[i].scale.set(s * 1.25, s * 0.68, s);
        mistPuffs[i].position.y = 0.38 + s * 0.26;
      }
    },
  };
}

/**
 * Wraps any outdoor tile-grid town, city, or route (`[0..cols] x [0..rows]`) in a
 * seamless 360-degree Pokémon Legends: Arceus (Hisui) watercolor open-wilderness vista:
 * rolling sage-ochre terrain apron, distant ocean where water borders the map, multi-tier
 * sculpted sumi mountain massifs, Blender Warden Watchtowers & Survey Corps waypost flags,
 * outer groves, spinning hillside windmills, and cascading cliffside waterfalls.
 *
 * Strictly zero footprint inside `[0..cols] x [0..rows]`, zero collision changes.
 */
export function buildScarletVista3D(opts: ScarletVistaOptions): ScarletVistaResult {
  const { cols, rows, env, sceneKey } = opts;
  const group = new THREE.Group();
  group.name = 'scarlet-vista-3d';

  const snowy = env === 'snow';
  const coastal = /Ocean|Coast|Beach|Harbor|Port|Island|Haean|Wonsan|Nampo|Sunrise|Jeju|Ferry/i.test(sceneKey);
  const fullOcean = sceneKey === 'OceanScene' || sceneKey === 'FerryScene';
  const urban = /Capitol|Sudo|Seoul|Pyeongyang|Kaesong|Geumgang|Hamhung|Chongjin|Sinuiju/i.test(sceneKey);
  const rnd = seeded(hashString(sceneKey || 'Onnuri') ^ (cols * 131 + rows * 977));

  const waterEdges = opts.waterEdges ?? {
    north: fullOcean,
    south: fullOcean || /Haean|Nampo|Wonsan|JejuPort/i.test(sceneKey),
    east: fullOcean || /Haean|Sunrise|Wonsan|Sijung/i.test(sceneKey),
    west: fullOcean || /Nampo/i.test(sceneKey),
  };

  // Signed distance outside the playable [0..cols] x [0..rows] rectangle.
  const outsideDist = (wx: number, wz: number): number => {
    const dx = wx < 0 ? -wx : wx > cols ? wx - cols : 0;
    const dz = wz < 0 ? -wz : wz > rows ? wz - rows : 0;
    return Math.hypot(dx, dz);
  };

  const isSeaSector = (wx: number, wz: number): boolean => {
    if (fullOcean) return true;
    if (waterEdges.south && wz > rows + 1.5 && wx > -28 && wx < cols + 28) return true;
    if (waterEdges.north && wz < -1.5 && wx > -28 && wx < cols + 28) return true;
    if (waterEdges.east && wx > cols + 1.5 && wz > -28 && wz < rows + 28) return true;
    if (waterEdges.west && wx < -1.5 && wz > -28 && wz < rows + 28) return true;
    return false;
  };

  // ── 1. Seamless 360-degree Hisui watercolor rolling outer terrain apron ──
  const PAD = 148;
  const totalW = cols + PAD * 2;
  const totalD = rows + PAD * 2;
  const segX = Math.min(72, Math.max(36, Math.round(totalW / 5.5)));
  const segZ = Math.min(72, Math.max(36, Math.round(totalD / 5.5)));

  const apronGeo = new THREE.PlaneGeometry(totalW, totalD, segX, segZ);
  apronGeo.rotateX(-Math.PI / 2);
  apronGeo.translate(cols / 2, 0, rows / 2);

  const pos = apronGeo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);

  // Hisui Obsidian Fieldlands / Crimson Mirelands watercolor sage, warm ochre & pine-slate palette
  const cGrass = new THREE.Color(snowy ? 0xe4eef6 : coastal ? 0x6f9e52 : 0x5c9449);
  const cLime = new THREE.Color(snowy ? 0xf5fafe : 0xa5b95b);
  const cOchre = new THREE.Color(snowy ? 0xd9e6f2 : 0xb8a364);
  const cHill = new THREE.Color(snowy ? 0xbfd2e4 : 0x45754a);
  const cPeak = new THREE.Color(snowy ? 0xf7fbff : 0x7c786e);
  const cSand = new THREE.Color(0xdcc38f);
  const cSeaShallow = new THREE.Color(0x47b4d6);
  const cSeaDeep = new THREE.Color(0x1f699c);
  const cScratch = new THREE.Color();

  const elevationAt = (wx: number, wz: number): number => {
    const d = outsideDist(wx, wz);
    if (d <= 0.4) return -0.34;
    if (isSeaSector(wx, wz)) {
      return -0.22 - Math.min(1.6, d * 0.02);
    }
    const t = THREE.MathUtils.smoothstep(d, 1.2, 72);
    const wave =
      Math.sin(wx * 0.075 + wz * 0.042) * 0.5 +
      Math.cos(wz * 0.068 - wx * 0.051) * 0.5 +
      0.35 * Math.sin((wx + wz) * 0.14);
    const ridge = Math.max(0, wave + 0.55) * (2.6 + d * 0.11) * t;
    return -0.18 + t * 1.45 + ridge;
  };

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i);
    const d = outsideDist(wx, wz);
    const sea = isSeaSector(wx, wz);
    const y = d <= 0.05 ? -0.36 : elevationAt(wx, wz);
    pos.setY(i, y);

    if (sea && d > 0.4) {
      const seaT = THREE.MathUtils.clamp((d - 1.5) / 45, 0, 1);
      cScratch.copy(cSand).lerp(cSeaShallow, THREE.MathUtils.smoothstep(d, 0.5, 5.5)).lerp(cSeaDeep, seaT);
    } else {
      const patch = 0.5 + 0.35 * Math.sin(wx * 0.12 + wz * 0.09) + 0.2 * Math.cos(wz * 0.16 - wx * 0.07);
      const ochreWash = Math.max(0, Math.sin(wx * 0.055 - wz * 0.062) * 0.42);
      cScratch.copy(cGrass).lerp(cLime, THREE.MathUtils.clamp(patch, 0, 1)).lerp(cOchre, ochreWash);
      if (y > 3.2) {
        cScratch.lerp(cHill, THREE.MathUtils.clamp((y - 3.2) / 5.5, 0, 0.68));
      }
      if (y > 7.5) {
        cScratch.lerp(cPeak, THREE.MathUtils.clamp((y - 7.5) / 6.5, 0, 0.86));
      }
    }
    colors[i * 3] = cScratch.r;
    colors[i * 3 + 1] = cScratch.g;
    colors[i * 3 + 2] = cScratch.b;
  }

  apronGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  apronGeo.computeVertexNormals();

  const apronMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
  });
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.name = 'scarlet-vista-apron';
  apronMesh.userData.noShadow = true;
  apronMesh.receiveShadow = false;
  group.add(apronMesh);

  // ── 2. Distant horizon sea shimmer plane for coastal / island scenes ─────
  if (fullOcean || waterEdges.north || waterEdges.south || waterEdges.east || waterEdges.west) {
    const seaMat = new THREE.MeshBasicMaterial({
      color: snowy ? 0x5d9cc4 : 0x2c8ec4,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    const seaPlane = new THREE.Mesh(new THREE.PlaneGeometry(totalW, totalD), seaMat);
    seaPlane.rotation.x = -Math.PI / 2;
    seaPlane.position.set(cols / 2, -0.32, rows / 2);
    seaPlane.renderOrder = -1;
    seaPlane.userData.noShadow = true;
    group.add(seaPlane);
  }

  if (fullOcean) {
    const seaRocks = makeRocks(14, 0x677a8a);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rnd() * 0.25;
      const r = Math.max(cols, rows) * 0.65 + 26 + rnd() * 32;
      const rx = cols / 2 + Math.cos(a) * r;
      const rz = rows / 2 + Math.sin(a) * r;
      seaRocks.place(rx, rz, 4.5 + rnd() * 5.5, rnd() * Math.PI * 2);
    }
    seaRocks.finalize();
    for (const m of seaRocks.meshes) {
      m.userData.noShadow = true;
      group.add(m);
    }
    return { group, update() { /* open sea */ } };
  }

  // ── 3. Multi-tier 3D mountain massifs around the horizon ─────────────────
  const cx = cols / 2;
  const cz = rows / 2;
  const spanX = cols / 2;
  const spanZ = rows / 2;

  const massifConfigs: Array<{ x: number; z: number; w: number; d: number; sy: number; rot: number }> = [
    { x: cx - spanX * 0.72, z: -26, w: Math.max(30, cols * 0.58), d: 18, sy: 2.35, rot: 0.06 },
    { x: cx + spanX * 0.66, z: -30, w: Math.max(32, cols * 0.62), d: 19, sy: 2.65, rot: -0.08 },
    { x: cx + (rnd() - 0.5) * 10, z: -56, w: Math.max(54, cols * 1.15), d: 24, sy: 3.85, rot: 0.02 },
    { x: -30, z: cz - spanZ * 0.35, w: Math.max(28, rows * 0.55), d: 17, sy: 2.25, rot: Math.PI / 2 + 0.08 },
    { x: cols + 30, z: cz - spanZ * 0.3, w: Math.max(28, rows * 0.55), d: 17, sy: 2.3, rot: -Math.PI / 2 - 0.07 },
  ];

  massifConfigs.forEach((mc, idx) => {
    if (isSeaSector(mc.x, mc.z)) return;
    const range = makeMountainRange(mc.w, mc.d, snowy, (idx + 1) * 733 + cols);
    range.position.set(mc.x, Math.max(-0.5, elevationAt(mc.x, mc.z) - 0.9), mc.z);
    range.rotation.y = mc.rot;
    range.scale.set(1.08, mc.sy, 1.12);
    range.traverse((n) => { n.userData.noShadow = true; });
    group.add(range);
  });

  // ── 4. Instanced outer hillside trees & boulders (1-2 draw calls total) ──
  const canopyTone = /Chilbo/i.test(sceneKey)
    ? 0xc95a34
    : /Geumgang|HanRiver/i.test(sceneKey)
      ? 0xe893ae
      : /Forest|Route5/i.test(sceneKey)
        ? 0x34785c
        : 0x51964c;
  const outerTrees = snowy ? makePines(76) : makeTrees(76, canopyTone);
  const outerRocks = makeRocks(32, snowy ? 0x8998a6 : mixColor(0x887f73, 0x6f7b6a, 0.34));

  let placedTrees = 0;
  for (let attempt = 0; attempt < 220 && placedTrees < 72; attempt++) {
    const angle = -Math.PI * 0.98 + rnd() * Math.PI * 1.32;
    const distOut = 4.5 + rnd() * 44;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const wx = cx + dirX * (spanX + distOut);
    const wz = cz + dirZ * (spanZ + distOut);
    if (outsideDist(wx, wz) < 3.5 || isSeaSector(wx, wz)) continue;
    outerTrees.place(wx, wz, 1.05 + rnd() * 0.72, rnd() * Math.PI * 2);
    placedTrees++;
  }
  for (let i = 0; i < 26; i++) {
    const angle = rnd() * Math.PI * 2;
    const distOut = 3.5 + rnd() * 34;
    const wx = cx + Math.cos(angle) * (spanX + distOut);
    const wz = cz + Math.sin(angle) * (spanZ + distOut);
    if (outsideDist(wx, wz) < 3.0 || isSeaSector(wx, wz)) continue;
    outerRocks.place(wx, wz, 0.9 + rnd() * 1.35, rnd() * Math.PI * 2);
  }
  outerTrees.finalize();
  outerRocks.finalize();
  const liftInstances = (prop: { meshes: THREE.InstancedMesh[]; placements: ReadonlyArray<{ x: number; z: number; s: number; rot: number }> }) => {
    const m4 = new THREE.Matrix4();
    const posV = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (const im of prop.meshes) {
      for (let i = 0; i < prop.placements.length; i++) {
        im.getMatrixAt(i, m4);
        m4.decompose(posV, quat, scl);
        posV.y += Math.max(-0.15, elevationAt(posV.x, posV.z));
        m4.compose(posV, quat, scl);
        im.setMatrixAt(i, m4);
      }
      im.instanceMatrix.needsUpdate = true;
      im.userData.noShadow = true;
      group.add(im);
    }
  };
  liftInstances(outerTrees);
  liftInstances(outerRocks);

  // ── 5. Blender Legends: Arceus Warden Watchtowers & Survey Corps Waypost Flags ──
  const pendingVistaGlbs: Array<{
    holder: THREE.Group;
    fallback: THREE.Object3D;
    def: PropDef;
    scale: number;
    wait: number;
  }> = [];

  if (!urban && !/SacredPeak|Nosdan/i.test(sceneKey)) {
    const towerDef = propById('arceus_wardens_watchtower');
    const flagDef = propById('arceus_fast_travel_flag');
    const watchSpots: Array<[number, number, number, number]> = [
      [cx - spanX * 0.45 - 6.5, -8.5, 4.6, 0.24],
      [cols + 8.5, cz - spanZ * 0.22, 4.3, -0.58],
    ];
    watchSpots.forEach(([tx, tz, glbH, yaw]) => {
      if (isSeaSector(tx, tz)) return;
      const holder = new THREE.Group();
      const fb = makeArceusWardensWatchtower();
      fb.traverse((n) => { n.userData.noShadow = true; });
      holder.add(fb);
      holder.position.set(tx, Math.max(-0.12, elevationAt(tx, tz) - 0.14), tz);
      holder.rotation.y = yaw;
      group.add(holder);
      if (towerDef) {
        pendingVistaGlbs.push({ holder, fallback: fb, def: towerDef, scale: glbH, wait: 0 });
      }
    });

    const flagSpots: Array<[number, number, number, number]> = [
      [cx + spanX * 0.36 + 3.5, -5.2, 2.35, -0.18],
      [-5.2, cz - spanZ * 0.14, 2.25, 0.42],
    ];
    flagSpots.forEach(([fx, fz, glbH, yaw]) => {
      if (isSeaSector(fx, fz)) return;
      const holder = new THREE.Group();
      const fb = makeArceusFastTravelFlag();
      fb.traverse((n) => { n.userData.noShadow = true; });
      holder.add(fb);
      holder.position.set(fx, Math.max(-0.12, elevationAt(fx, fz) - 0.08), fz);
      holder.rotation.y = yaw;
      group.add(holder);
      if (flagDef) {
        pendingVistaGlbs.push({ holder, fallback: fb, def: flagDef, scale: glbH, wait: 0 });
      }
    });
  }

  // ── 6. Spinning hillside 3D Windmills ────────────────────────────────────
  const rotors: Array<{ node: THREE.Object3D; speed: number; phase: number }> = [];
  if (!/SacredPeak|League|Nosdan|Rangrim|DolmoeRuins/i.test(sceneKey)) {
    const millCandidates: Array<[number, number, number, number]> = urban
      ? [
          [cx - spanX - 11, -12, 1.05, 0.28],
          [cx + spanX + 12, -14, 1.12, -0.32],
        ]
      : [
          [cx - spanX * 0.62, -13.5, 1.08, 0.22],
          [cx + spanX * 0.68, -14.5, 1.18, -0.26],
        ];
    millCandidates.forEach(([mx, mz, sc, yaw], idx) => {
      if (isSeaSector(mx, mz)) return;
      const mill = makeScarletWindmill(snowy, sc);
      mill.group.position.set(mx, Math.max(-0.1, elevationAt(mx, mz) - 0.12), mz);
      mill.group.rotation.y = yaw;
      group.add(mill.group);
      rotors.push({ node: mill.rotor, speed: 0.68 + idx * 0.11, phase: idx * 1.57 });
    });
  }

  // ── 7. Distant cascading 3D Cliff Waterfalls ─────────────────────────────
  const waterfalls: Array<{ update(t: number): void }> = [];
  if (!urban || /Waterfall|WorldMap|Geumgang|Baekdu|Capitol|HanRiver/i.test(sceneKey)) {
    const wfX = cx + (rnd() > 0.5 ? 1 : -1) * (spanX * 0.44 + 4);
    const wfZ = -19.5;
    if (!isSeaSector(wfX, wfZ)) {
      const wf = makeScarletCliffWaterfall(11.5, 3.4, 0x766e64, snowy);
      wf.group.position.set(wfX, Math.max(-0.2, elevationAt(wfX, wfZ) - 0.35), wfZ);
      wf.group.rotation.y = wfX > cx ? -0.22 : 0.22;
      group.add(wf.group);
      waterfalls.push(wf);
    }
  }

  let lastVistaT = -1;
  return {
    group,
    update(t: number): void {
      const dt = lastVistaT < 0 ? 0 : Math.max(0, Math.min(0.5, t - lastVistaT));
      lastVistaT = t;
      for (const r of rotors) {
        r.node.rotation.z = t * r.speed + r.phase;
      }
      for (const wf of waterfalls) {
        wf.update(t);
      }
      for (let i = pendingVistaGlbs.length - 1; i >= 0; i--) {
        const p = pendingVistaGlbs[i];
        const model = getProp(p.def);
        if (!model) {
          p.wait += dt;
          if (propFailed(p.def) || (!propLoading(p.def) && p.wait > 4.5)) {
            pendingVistaGlbs.splice(i, 1);
          }
          continue;
        }
        model.scale.multiplyScalar(p.scale);
        model.traverse((n) => { n.userData.noShadow = true; });
        p.fallback.visible = false;
        p.holder.add(model);
        pendingVistaGlbs.splice(i, 1);
      }
    },
  };
}
