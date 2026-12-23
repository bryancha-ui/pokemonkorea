import * as THREE from 'three';
import {
  road,
  waterDistance,
  ground,
  homes,
  towers,
  fixtures,
  stops,
  randomStream,
  trees,
  snowAt,
} from '../data/TravelWorld';
import { getProp, propById, propLoading, propFailed, preloadProps, type PropDef } from './PropModels';
import { performanceProfile } from './PerformanceProfile';
import {
  makePalmTree,
  makeBoat,
  makeTrees,
  makePines,
  makeRocks,
  makeGrassTufts,
  makeFlowers,
  makeArceusBaseCamp,
  makeArceusFastTravelFlag,
  makeArceusApricornTumblestone,
  makeArceusWoodenPokeballShrine,
  makeArceusWardensWatchtower,
  makeArceusCelesticaRuinPillar,
  makeArceusJubilifeVillageGate,
} from './Props';
import { bakeJoint } from './ModelBatch';
import type { ThreeStage } from './ThreeStage';
import { InteriorKit } from './InteriorKit';

interface ArceusOutpostEntry {
  x: number;
  z: number;
  yaw: number;
  targetH: number;
  propId: string;
  def: PropDef | null;
  holder: THREE.Group;
  fallback: THREE.Group;
  swapped: boolean;
}

function makeArceusOutpostFallback(propId: string): THREE.Group {
  switch (propId) {
    case 'arceus_base_camp':
      return makeArceusBaseCamp();
    case 'arceus_wardens_watchtower':
      return makeArceusWardensWatchtower();
    case 'arceus_wooden_pokeball_shrine':
      return makeArceusWoodenPokeballShrine();
    case 'arceus_celestica_ruin_pillar':
      return makeArceusCelesticaRuinPillar();
    case 'arceus_jubilife_village_gate':
      return makeArceusJubilifeVillageGate();
    case 'arceus_apricorn_tumblestone':
      return makeArceusApricornTumblestone();
    default:
      return makeArceusFastTravelFlag();
  }
}

function buildHisuiPeninsulaOutposts(root: THREE.Group): ArceusOutpostEntry[] {
  const arceusIds = [
    'arceus_base_camp',
    'arceus_fast_travel_flag',
    'arceus_apricorn_tumblestone',
    'arceus_wooden_pokeball_shrine',
    'arceus_wardens_watchtower',
    'arceus_celestica_ruin_pillar',
    'arceus_jubilife_village_gate',
  ] as const;
  preloadProps(arceusIds);

  const outGroup = new THREE.Group();
  outGroup.name = 'hisui-peninsula-outposts';
  root.add(outGroup);

  const entries: ArceusOutpostEntry[] = [];
  const occupied = [...homes, ...fixtures, ...towers];
  const clearOfPlots = (px: number, pz: number) =>
    !occupied.some((p) => Math.abs(p.x - px) < p.w + 2.2 && Math.abs(p.z - pz) < p.d + 2.2) &&
    !entries.some((e) => Math.hypot(e.x - px, e.z - pz) < 3.6);

  const pushOutpost = (propId: string, px: number, pz: number, yaw: number, targetH: number) => {
    const gy = ground(px, pz);
    if (!Number.isFinite(gy) || waterDistance(px, pz) < 2.2 || road(px, pz) < 3.1) return false;
    if (!clearOfPlots(px, pz)) return false;
    const holder = new THREE.Group();
    holder.position.set(px, gy - 0.02, pz);
    holder.rotation.y = yaw;
    const fallback = makeArceusOutpostFallback(propId);
    holder.add(fallback);
    outGroup.add(holder);
    entries.push({
      x: px,
      z: pz,
      yaw,
      targetH,
      propId,
      def: propById(propId),
      holder,
      fallback,
      swapped: false,
    });
    return true;
  };

  // Place a Survey Corps Fast-Travel Nobori Flag & regional Hisui landmark near each open-world destination
  stops.forEach((stop, idx) => {
    const angles = [0.6, -0.6, 1.35, -1.35, 2.15, -2.15, 2.8];
    for (const ang of angles) {
      const fx = stop.x + Math.cos(ang) * 4.2;
      const fz = stop.z + Math.sin(ang) * 4.2;
      if (pushOutpost('arceus_fast_travel_flag', fx, fz, Math.atan2(stop.x - fx, stop.z - fz), 2.75)) {
        break;
      }
    }
    const isSummitOrRuin = stop.z < 55 || /peak|ruin|altar|seolbong|dolmoe/i.test(stop.id);
    const secondaryId =
      idx === 0 || idx % 5 === 0
        ? 'arceus_base_camp'
        : isSummitOrRuin
          ? 'arceus_celestica_ruin_pillar'
          : idx % 4 === 1
            ? 'arceus_jubilife_village_gate'
            : idx % 4 === 2
              ? 'arceus_wardens_watchtower'
              : 'arceus_wooden_pokeball_shrine';
    const secondaryH =
      secondaryId === 'arceus_wardens_watchtower'
        ? 3.85
        : secondaryId === 'arceus_jubilife_village_gate'
          ? 3.35
          : secondaryId === 'arceus_celestica_ruin_pillar'
            ? 2.85
            : secondaryId === 'arceus_wooden_pokeball_shrine'
              ? 1.75
              : 1.55;
    for (const ang of [-1.05, 1.05, -1.85, 1.85, 2.55, -2.55]) {
      const lx = stop.x + Math.cos(ang) * 5.6;
      const lz = stop.z + Math.sin(ang) * 5.6;
      if (pushOutpost(secondaryId, lx, lz, Math.atan2(stop.x - lx, stop.z - lz), secondaryH)) {
        break;
      }
    }
  });

  // Scatter wild Apricorn & Tumblestone foraging outcrops along scenic wilderness verges
  const forageRng = randomStream(1922);
  let placedForage = 0;
  for (let attempt = 0; attempt < 260 && placedForage < 26; attempt++) {
    const fx = 24 + forageRng() * 156;
    const fz = 18 + forageRng() * 292;
    const rd = road(fx, fz);
    if (rd < 3.6 || rd > 8.5 || snowAt(fx, fz) > 0.65) continue;
    if (pushOutpost('arceus_apricorn_tumblestone', fx, fz, forageRng() * Math.PI * 2, 1.65)) {
      placedForage++;
    }
  }

  return entries;
}

// Offscreen buildings keep a low-poly Hisui hanji-timber & celadon-giwa silhouette.
// Request GLBs in distance order, and retain the original material and bounds of each cached clone.
export function districts(root: THREE.Group, stage: ThreeStage, base: InteriorKit) {
  const compact = performanceProfile().constrained;
  const shells = new THREE.Group();
  shells.name = 'districts';
  root.add(shells);
  const outposts = buildHisuiPeninsulaOutposts(root);
  const size = new THREE.Vector3();
  const box = new THREE.Box3();
  const plots = [...homes, ...fixtures, ...towers].map((plot) => {
    const { x, z, w, d, h, street } = plot;
    const y = ground(x, z);
    const proxy = new THREE.Group();
    proxy.position.set(x, y, z);
    if (!street) {
      const land = [-w, w].flatMap((dx) => [-d, d].map((dz) => ground(x + dx, z + dz)));
      const top = Math.min(y + 0.56, Math.max(y, ...land) + 0.09);
      const height = top - Math.min(...land, y) + 0.24;
      base.box(x, z, top - height / 2, 2 * w, 2 * d, height, 0x8f8276);
      base.box(x, z, top - 0.07, w * 2 + 0.09, d * 2 + 0.09, 0.14, 0xcab89c);
      const step = Math.min(0.18, height * 0.26);
      const side = Math.cos(plot.yaw);
      for (let j = 1; j <= 3; j++) {
        base.box(x, z + side * (d + j * 0.18), top - j * step - 0.08, 1.68 + j * 0.16, 0.3, 0.23, 0xb2a39a);
      }
      const vh = h * 1.32;
      proxy.position.y = top;
      // Hisui / Jubilife Village warm hanji-plaster & seasoned-timber distant architectural shell
      const facade = new THREE.Mesh(
        new THREE.BoxGeometry(w * 2.02, vh * 0.76, d * 2.04),
        new THREE.MeshStandardMaterial({ color: h > 6 ? 0xdacbb2 : 0xefe0c2, roughness: 0.88 }),
      );
      facade.position.y = vh * 0.38;
      const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 1, 0.23 * vh, 4),
        new THREE.MeshStandardMaterial({ color: h > 6 ? 0x2f524c : 0x385e56, roughness: 0.78 }),
      );
      roof.scale.set(w * 1.76, 1, d * 1.74);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = vh * 0.848;
      if (h > 6) {
        facade.scale.y = 1.24;
        facade.position.y = vh * 0.47;
        roof.scale.y = 0.22;
        roof.position.y = vh * 0.96;
        const bands = new THREE.InstancedMesh(
          new THREE.BoxGeometry(w * 2.06, 0.32, d * 2.07),
          new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.85 }),
          Math.floor(vh * 0.68),
        );
        for (let j = 0; j < bands.count; j++) bands.setMatrixAt(j, new THREE.Matrix4().makeTranslation(0, j * 1.38 + 1.0, 0));
        proxy.add(bands);
      }
      proxy.add(facade, roof);
    }
    shells.add(proxy);
    return { plot, proxy, def: propById(plot.model), model: null as THREE.Group | null, dist: Infinity };
  });
  let next = 0;
  return (t: number, x: number, z: number) => {
    if (t < next) return;
    next = t + 0.16;
    let changes = 0;
    const pending = new Set<string>();
    for (const entry of plots) {
      const p = entry.plot;
      entry.dist = Math.hypot(x - p.x, z - p.z);
      const near = entry.dist < (compact ? 29 : 42) + (entry.model ? 5 : 0);
      if (entry.model) entry.model.visible = near;
      entry.proxy.visible = entry.dist < 87 && (!entry.model || !near);
      if (entry.def && propLoading(entry.def)) pending.add(entry.def.id);
    }
    plots.sort((a, b) => a.dist - b.dist);
    for (const entry of plots) {
      if (entry.dist > (compact ? 30 : 43) || changes > 3) break;
      const { plot, def, proxy } = entry;
      if (entry.model || !def || propFailed(def) || propLoading(def) || pending.size >= 5) continue;
      const obj = getProp(def);
      if (!obj) {
        pending.add(def.id);
        continue;
      }
      const group = new THREE.Group();
      group.add(obj);
      group.name = 'travel:' + plot.model;
      group.rotation.y = plot.yaw;
      box.setFromObject(group).getSize(size);
      const scaleFactor = plot.street ? 1 : 1.28;
      const heightFactor = plot.street ? 1.18 : 1.56;
      const scale = Math.min(
        (plot.w * 2.1 * scaleFactor) / size.x,
        (plot.d * 2.14 * scaleFactor) / size.z,
        (plot.h * heightFactor) / size.y,
      );
      group.scale.setScalar(scale);
      group.position.copy(proxy.position);
      group.position.y -= 0.018;
      entry.model = group;
      shells.add(group);
      proxy.visible = false;
      changes++;
    }

    // Stream Blender Legends: Arceus `.glb` props into nearby peninsula outposts
    const cullDist = compact ? 52 : 76;
    for (const out of outposts) {
      const d = Math.hypot(x - out.x, z - out.z);
      out.holder.visible = d < cullDist;
      if (!out.holder.visible || out.swapped || !out.def || propFailed(out.def)) continue;
      if (d < (compact ? 36 : 54) && changes <= 4) {
        const glb = getProp(out.def);
        if (glb) {
          glb.scale.setScalar(out.targetH);
          out.holder.remove(out.fallback);
          out.holder.add(glb);
          out.swapped = true;
          changes++;
        }
      }
    }

    if (changes) stage.requestMeshPreparation();
  };
}

// Bake the existing models into local batches. Unlike the flat town scenes,
// every instance here needs a separate vertical offset for the terrain.
export function roadside(root: THREE.Group) {
  const rand = randomStream(807);
  const matrix = new THREE.Matrix4();
  const species = [
    makeTrees(1, 0x4f9249),
    makeTrees(1, 0xf6a6bc),
    makePines(1),
    makeRocks(1, 0x524c48),
    null,
    makeGrassTufts(1, 0x679e42),
    makeFlowers(1, 0xf2965c),
  ];
  const batches = new Map<number, THREE.Matrix4[]>();
  const palms = makePalmTree(2);
  bakeJoint(palms);
  const palm = palms.children[0] as THREE.Mesh;
  function place(kind: number, x: number, y: number, z: number, s: number) {
    const id = kind + 10 * (Math.floor(x / 32) + Math.floor(z / 32) * 16);
    const transforms = batches.get(id) ?? [];
    matrix.makeRotationY(rand() * 6.28);
    matrix.scale(new THREE.Vector3(s, s, s));
    matrix.setPosition(x, y, z);
    transforms.push(matrix.clone());
    batches.set(id, transforms);
  }
  for (const { x, z, h } of trees) {
    const kind = treeSpecies(x, z);
    if (kind >= 0) place(kind, x, ground(x, z) - 0.047, z, h / (kind === 4 ? 3.6 : 2.05));
  }
  for (let i = 0; i < 80; i++) {
    const x = 173 + rand() * 6,
      z = 237 + rand() * 39;
    place(3, x, -0.15, z, 0.5 + rand() * 2.2);
  }
  const wind = { value: 0 };
  const grass = species[5]!.meshes[0].material as THREE.MeshLambertMaterial;
  grass.onBeforeCompile = (shader) => {
    shader.uniforms.travelWind = wind;
    shader.vertexShader =
      'uniform float travelWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   vec2 anchor=instanceMatrix[3].xz;
   transformed.x+=position.y*position.y*.33*sin(dot(anchor,vec2(.85,.48))+travelWind*1.76);
  `,
      );
  };
  for (let i = 0; i < 2800; i++) {
    const x = 43 + rand() * 58,
      z = 155 + rand() * 70;
    if (
      road(x, z) < 2.72 ||
      waterDistance(x, z) < 2 ||
      homes.some((p) => Math.abs(p.x - x) < p.w && Math.abs(p.z - z) < p.d)
    )
      continue;
    place(i % 9 === 0 ? 6 : 5, x, ground(x, z) - 0.015, z, 0.5 + rand() * 0.57);
  }
  for (let i = 0; i < 260; i++) {
    const x = 167.55 + rand() * 0.47,
      z = 237 + rand() * 28;
    place(i % 11 === 0 ? 6 : 5, x, ground(x, z) - 0.01, z, 0.48 + rand() * 0.61);
  }
  for (const [id, transforms] of batches) {
    const source = id % 10 === 4 ? palm : species[id % 10]!.meshes[0];
    const mesh = new THREE.InstancedMesh(source.geometry, source.material, transforms.length);
    mesh.name = 'roadside';
    transforms.forEach((mat, i) => mesh.setMatrixAt(i, mat));
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  const skiffs = [
    [180, 248],
    [186, 262],
    [54, 200],
    [85, 192],
    [48, 305],
  ].map(([x, z], i) => {
    const boat = makeBoat();
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.023, 1.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x734747 }),
    );
    mast.position.set(0, 1.25, 0);
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0.03, 0.51, 0, 1.24, 0.51, 0, 0.03, 2.16, 0, -0.06, 0.52, 0, -0.89, 0.52, 0, -0.06, 1.93, 0],
        3,
      ),
    );
    sailGeo.computeVertexNormals();
    const sail = new THREE.Mesh(
      sailGeo,
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0xffc489 : 0xfff5d9, side: THREE.DoubleSide }),
    );
    boat.add(mast, sail);
    bakeJoint(boat);
    boat.position.set(x, -0.17, z);
    boat.rotation.y = 0.22 + i * 0.5;
    boat.scale.setScalar(1.46);
    root.add(boat);
    return boat;
  });
  return (t: number, x: number, z: number) => {
    wind.value = t;
    skiffs.forEach((boat, i) => {
      boat.visible = Math.hypot(x - boat.position.x, z - boat.position.z) < 72;
      boat.position.y = -0.17 + 0.052 * Math.sin(t * 1.26 + i);
      boat.rotation.z = 0.044 * Math.sin(t * 0.93 + i);
    });
  };
}

export function treeSpecies(x: number, z: number) {
  if (z > 300 || (x > 157 && z > 238 && z < 269)) return 4;
  if (snowAt(x, z) > 0.4) return -1;
  if (z > 157 && z < 224 && x > 46 && x < 95) return 1;
  return Math.floor(3 * x + 11 * z) % 3 === 0 ? 2 : 0;
}
