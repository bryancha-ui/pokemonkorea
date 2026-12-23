import * as THREE from 'three';
import { districts, roadside, treeSpecies } from './TravelDistricts';
import {
  WIDTH,
  LENGTH,
  trees,
  signs,
  paths,
  road,
  level,
  ground,
  waterDistance,
  snowAt,
  randomStream,
} from '../data/TravelWorld';
import { InteriorKit } from './InteriorKit';
import { lanternGlass, localLight } from './LocalLight';
import { travelSky } from './TravelSky';
import type { TerrainResult } from './TerrainBuilder';
import type { ThreeStage } from './ThreeStage';
import { makeMountainRange } from './Ridgeline';

const timber = 0x764528,
  ink = 0x263448,
  trim = 0x3f7c72;

function bridge(root: THREE.Group, k: InteriorKit) {
  const start = 185,
    end = 209,
    y = 1.09;
  k.box(70, 197, y - 0.31, 6.86, 24, 0.62, 0x8b6b4f);
  const pavers = randomStream(237);
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 7; i++) {
      const color = [0x9c8e7e, 0x948779, 0x8e8275, 0xa29382, 0x97897a][Math.floor(pavers() * 5)];
      k.box(67.12 + i * 0.96, 185.3 + j * 0.6, y - 0.017, 0.953, 0.595, 0.05, color);
    }
  const lights: THREE.Vector3[] = [];
  for (const sign of [-1, 1]) {
    const x = 70 + sign * 3.13;
    k.box(x, 197, y + 0.09, 0.56, 24, 0.22, 0xbba482);
    k.box(x - sign * 0.53, 197, y + 0.019, 0.077, 24, 0.024, 0xffe7b9);
    for (const h of [0.41, 1.02]) k.box(x, 197, y + h, 0.219, 24, 0.154, 0xc7af8c);
    for (let j = start; j <= end; j += 2) {
      k.box(x, j, y + 0.21, 0.48, 0.49, 0.33, 0x9e8772);
      k.box(x, j, y + 0.39, 0.391, 0.39, 0.078, 0xe2cca8);
      k.part('block', x - sign * 0.157, j, y + 0.79, 0.016, 0.152, 0.152, 0x8d6d4d, 0, 0, Math.PI / 4);
      if (j < end) for (const off of [0.5, 1, 1.5]) k.disc(x, j + off, y + 0.7, 0.094, 0.094, 0.54, 0xc8b192);
      k.box(x, j, y + 0.59, 0.31, 0.32, 1.18, 0xbaa182);
      k.box(x, j, y + 1.144, 0.372, 0.39, 0.09, 0x8f7154);
      k.ball(x, j, y + 1.35, 0.41, 0.41, 0.386, 0xcfb898);
      k.box(x, j, 0.44, 0.51, 0.61, 1.23, 0x7e6f68);
      if ((j - start) % 6 !== 0) continue;
      k.disc(x, j, y + 2.1, 0.098, 0.098, 4.2, 0x5c3a24);
      k.disc(x, j, y + 4.23, 0.167, 0.167, 0.27, 0xe6b64c);
      k.box(x - sign * 0.33, j, y + 3.91, 0.88, 0.09, 0.084, 0x452f20);
      const u = x - sign * 0.65;
      k.box(u, j, y + 3.73, 0.054, 0.062, 0.42, 0x3b271a);
      k.part('tip', u, j, y + 3.55, 0.46, 0.46, 0.158, ink, Math.PI / 4);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) k.box(u + a * 0.134, j + b * 0.134, y + 3.292, 0.025, 0.025, 0.37, 0x422e24);
      k.box(u, j, y + 3.105, 0.318, 0.32, 0.068, 0x322526);
      lights.push(new THREE.Vector3(u, y + 3.307, j));
      for (const side of [-1, 1]) {
        const v = x + side * 0.27;
        // Survey Corps indigo & crimson vertical bridge banners with golden Galaxy emblems
        k.box(v, j, y + 2.64, 0.412, 0.036, 1.63, side === sign ? 0x243b64 : 0xb83528);
        for (const face of [-1, 1])
          for (const edge of [-1, 1]) {
            k.box(v + edge * 0.178, j + face * 0.023, y + 2.64, 0.012, 0.01, 1.55, 0xe8bc54);
            for (let l = 0; l < 4; l++)
              k.part(
                'block',
                v + edge * 0.095,
                j + face * 0.024,
                y + 1.97 + l * 0.042,
                0.035,
                0.012,
                0.035,
                0xe8bc54,
                0,
                Math.PI / 4,
              );
          }
        k.box(v, j + 0.023, y + 3.423, 0.414, 0.033, 0.048, 0xf2cb72);
        k.ball(v, j + 0.03, y + 3.13, 0.25, 0.032, 0.25, 0xeab64e);
        for (let n = 0; n < 3; n++)
          k.part('block', v, j + 0.025, y + 2.79 - n * 0.32, 0.142, 0.03, 0.142, 0xfff0be, 0, Math.PI / 4);
      }
    }
    for (let i = 0; i < 34; i++)
      for (let layer = 0; layer < 4; layer++) {
        const dx = 3.72 + i * 1.03 + 0.46 * (layer % 2);
        if (dx > 17 && sign > 0) continue;
        k.box(70 + sign * dx, 185.92, 0.143 + layer * 0.277, 1.012, 0.42, 0.263, layer % 2 ? 0x958570 : 0x897a70);
      }
  }
  const glass = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.26, 0.369, 0.26),
    lanternGlass(0xffe7ba),
    lights.length,
  );
  lights.forEach((p, i) => glass.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p)));
  root.add(glass);
}

function land(cloudClock: { value: number }) {
  const geo = new THREE.PlaneGeometry(WIDTH, LENGTH, WIDTH, LENGTH);
  geo.rotateX(-Math.PI / 2);
  geo.translate(WIDTH / 2, 0, LENGTH / 2);
  const pos = geo.getAttribute('position'),
    rgb = new Float32Array(pos.count * 3);
  const green = new THREE.Color(0x5b8a47),
    lime = new THREE.Color(0xa6b95c),
    heather = new THREE.Color(0x869756),
    sand = new THREE.Color(0xdfc089),
    snow = new THREE.Color(0xd7eaf6),
    c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    pos.setY(i, level(x, z));
    const patch = 0.45 + 0.22 * Math.sin(x * 0.51 + z * 0.07) + 0.19 * Math.sin(z * 0.54 - x * 0.19);
    const wash = 0.5 + 0.5 * Math.cos(x * 0.18 + z * 0.23);
    c.copy(green)
      .lerp(lime, patch)
      .lerp(heather, wash * 0.28)
      .lerp(snow, snowAt(x, z))
      .lerp(sand, 1 - THREE.MathUtils.smoothstep(waterDistance(x, z), 1, 4));
    c.toArray(rgb, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  geo.computeVertexNormals();
  const sheet = document.createElement('canvas');
  sheet.width = WIDTH * 8;
  sheet.height = LENGTH * 8;
  const g = sheet.getContext('2d')!;
  g.scale(8, 8);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, WIDTH, LENGTH);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (let i = 0; i <= 16; i++) {
    const lum = Math.round(255 * (1 - i / 16));
    g.strokeStyle = 'rgb(' + lum + ',' + lum + ',' + lum + ')';
    g.lineWidth = 6.4 - i * 0.2;
    for (const path of paths) {
      g.beginPath();
      for (const n of path) g.lineTo(n.x, n.z);
      g.stroke();
    }
  }
  const map = new THREE.CanvasTexture(sheet);
  map.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.96 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHisuiCloudTime = cloudClock;
    shader.fragmentShader =
      'uniform float uHisuiCloudTime;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
    vec3 paint=texture2D(map,vMapUv).rgb;
    float edge=paint.r;
    float path=1.-smoothstep(.56,.72,edge);
    // Hisui hand-packed ochre-loam & river-cobble expedition trail (replaces modern black asphalt & yellow lines)
    vec2 worldXZ=vMapUv*vec2(${WIDTH.toFixed(1)},${LENGTH.toFixed(1)});
    float pebble=fract(sin(dot(floor(worldXZ*3.6),vec2(27.1,91.7)))*43758.5453);
    float brushWash=.5+.5*sin(worldXZ.x*.42+sin(worldXZ.y*.31)*1.7);
    vec3 loamCenter=mix(vec3(.58,.47,.33),vec3(.66,.55,.39),brushWash);
    vec3 cobbleVerges=mix(vec3(.43,.40,.33),vec3(.51,.47,.38),pebble);
    vec3 surface=mix(loamCenter,cobbleVerges,smoothstep(.30,.62,edge));
    float rut=1.-smoothstep(.02,.085,abs(edge-.24));
    surface*=1.-.09*rut;
    vec2 pixel=floor(vMapUv*vec2(9600.,15600.));
    float dither=fract(sin(dot(pixel,vec2(43.28,17.64)))*43051.);
    diffuseColor.rgb=mix(diffuseColor.rgb,surface,path)*(.94+.11*dither);
    vec2 cUv=worldXZ*.032+vec2(uHisuiCloudTime*.014,uHisuiCloudTime*.008);
    float cWave=sin(cUv.x*2.1+cos(cUv.y*1.7))+0.55*cos(cUv.y*3.3-cUv.x*1.4);
    float cShade=smoothstep(.45,1.15,cWave);
    diffuseColor.rgb*=mix(1.,.86,cShade);
    `,
        );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.noShadow = true;
  mesh.name = 'peninsula';
  return mesh;
}

function vegetation(root: THREE.Group) {
  const chunks = new Map<number, InteriorKit>(),
    random = randomStream(202);
  function at(x: number, z: number) {
    const id = Math.floor(x / 32) + Math.floor(z / 32) * 16;
    let k = chunks.get(id);
    if (!k) {
      k = new InteriorKit(0x6e9449);
      chunks.set(id, k);
    }
    return k;
  }
  for (const { x, z, h } of trees) {
    const k = at(x, z),
      y = ground(x, z);
    if (treeSpecies(x, z) < 0) {
      k.disc(x, z, y + h * 0.25, 0.3, 0.3, h * 0.62, 0x684434);
      for (let j = 0; j < 4; j++) {
        const w = h * (0.62 - j * 0.102),
          v = y + h * (0.39 + j * 0.158);
        k.part('tip', x, z, v, w, w, h * 0.44, 0x265e53, j);
        k.part('tip', x, z, v + h * 0.056, w * 0.89, w * 0.89, h * 0.41, 0xeef8fc, j);
      }
    }
    k.shadow(x, z, h * 0.5, h * 0.5, y + 0.046);
  }
  for (let i = 0; i < 16600; i++) {
    const x = 15 + random() * 176,
      z = 6 + random() * 317;
    if (waterDistance(x, z) < 1.8 || road(x, z) < 2.64 || snowAt(x, z) > 0.5) continue;
    const k = at(x, z),
      y = ground(x, z),
      s = 0.18 + random() * 0.29;
    for (let j = -1; j <= 1; j++)
      k.part('sprig', x + j * 0.085, z, y + s * 0.32, 0.09, 0.083, s, j ? 0x568c3a : 0x99b644, 0, -j * 0.43);
    if (i % 7 === 0) k.blossom(x, z, y + s * 0.76, 0.21, i % 2 ? 0xe87b46 : 0xf7e6ae);
  }
  for (let j = 0; j < 198; j++) {
    const z = 237 + j * 0.154,
      x = 168.22,
      y = ground(x, z),
      k = at(x, z);
    if (j % 3 === 0)
      for (let h = 0; h < 3; h++)
        k.part('stone', x, z, y + 0.09 + h * 0.205, 0.51, 0.72, 0.41, h === 2 ? 0x594e52 : 0x403b43, j);
    const a = x - 0.59 - random() * 0.18,
      b = ground(a, z),
      h = 0.55 + random() * 0.64;
    k.part('block', a, z, b + h * 0.45, 0.021, 0.026, h, 0x929743, 0, -0.25);
    k.ball(a + 0.162, z, b + h * 0.89, 0.083, 0.074, 0.37, 0xffe6ad, -0.62);
    if (j % 4 === 0) k.blossom(a - 0.25, z, b + 0.22, 0.28, j % 3 ? 0xff8751 : 0xffb1be);
  }
  const patches = [...chunks].map(([id, k]) => {
    const mesh = k.finish('grove');
    root.add(mesh);
    return { mesh, x: (id % 16) * 32 + 16, z: Math.floor(id / 16) * 32 + 16 };
  });
  return (x: number, z: number) => {
    for (const p of patches) p.mesh.visible = Math.abs(x - p.x) < 58 && Math.abs(z - p.z) < 58;
  };
}

export function buildTravelTerrain(stage: ThreeStage): TerrainResult {
  const group = new THREE.Group(),
    random = randomStream(82),
    cloudClock = { value: 0 };
  group.add(land(cloudClock));
  const sky = travelSky(group, stage, true);
  const k = new InteriorKit(trim);
  bridge(group, k);
  const updateDistricts = districts(group, stage, k);
  const updateCoast = roadside(group);
  // Capital skyline and traditional Hisui/Joseon tiled gateway at the end of the causeway.
  for (const side of [-1, 1]) {
    for (let q = 0; q < 6; q++) {
      const x = 70 + side * (2.94 + 0.126 * q);
      k.box(x, 178, 4.24 + 0.115 * q, 0.24, 1.32 + 0.21 * q, 0.16, q % 2 ? 0x396c60 : 0xb23b2c);
      k.box(x, 178.7 + 0.12 * q, 4.24 + 0.115 * q, 0.12, 0.08, 0.079, 0xffce7f);
    }
    k.box(70 + side * 2.78, 178, 3, 0.32, 0.42, 4.06, 0x8d3224);
    k.box(70 + side * 2.78, 178, 1.49, 0.59, 0.59, 0.96, 0xb4ae9f);
  }
  for (let i = 0; i < 7; i++)
    k.box(70, 178, 5 + i * 0.17, 8.6 - i * 0.72, 3.62 - i * 0.52, 0.235, i === 0 ? trim : ink);
  k.box(70, 178, 4.61, 6, 0.4, 0.53, 0x9e3828);
  for (const side of [-1, 1]) {
    k.box(70, 178 + side * 0.23, 4.61, 2.72, 0.129, 0.59, 0xe4ab52);
    k.box(70, 178 + side * 0.31, 4.61, 2.61, 0.1, 0.51, 0x1e3556);
    for (let j = -1; j <= 1; j++)
      k.part('block', 70 + j * 0.65, 178 + side * 0.38, 4.61, 0.243, 0.07, 0.243, 0xffdc91, 0, Math.PI / 4);
    for (const j of [-1, 1]) k.lantern(70 + 2.17 * j, 178 + side * 0.64, 4.24, 1.26, 0xffb84d);
    for (let i = 0; i < 30; i++)
      k.part('drum', 65.85 + i * 0.285, 178 + side * 1.1, 5.63, 0.128, 0.128, 1.94, 0x3b5856, 0, 0, -side * 1.05);
  }
  // Hisui Survey Corps wooden directional trailposts with indigo crest plaques & warm lanterns
  for (const { x, z } of signs) {
    const y = ground(x, z);
    k.box(x, z, y + 0.92, 0.125, 0.125, 1.9, timber);
    k.box(x, z, y + 1.64, 0.68, 0.18, 0.48, 0x243b64);
    k.part('block', x, z + 0.106, y + 1.64, 0.22, 0.06, 0.22, 0xe8bc4e, 0, Math.PI / 4);
  }
  group.add(k.finish('villages'));
  const updateTrees = vegetation(group);
  const drift = seasonalDrift(group);
  for (let i = 0; i < 7; i++) {
    const hills = makeMountainRange(46, 19, true, 114 + i);
    hills.scale.set(1.29, 3.5 + random() * 2, 1.46);
    hills.position.set(i * 46 - 25, -1, -4);
    group.add(hills);
  }
  localLight(group, []);
  return {
    group,
    cols: WIDTH,
    rows: LENGTH,
    blockers: [],
    plots: [],
    env: 'day',
    envStats: { light: 0.1, dark: 0.05, vivid: 0.5 },
    update(t, p) {
      cloudClock.value = t;
      sky(t);
      if (p) {
        updateDistricts(t, p.x, p.z);
        updateCoast(t, p.x, p.z);
        updateTrees(p.x, p.z);
        drift(t, p.x, p.z);
      }
    },
  };
}

// World-anchored wind. The petals keep their positions as the camera turns.
function seasonalDrift(group: THREE.Group) {
  const count = 296,
    random = randomStream(117);
  const flakes = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 5, 3),
    new THREE.MeshBasicMaterial({ color: 0xffd9e3 }),
    count,
  );
  flakes.frustumCulled = false;
  flakes.userData.noShadow = true;
  flakes.name = 'petals';
  const obj = new THREE.Object3D();
  const seeds = Array.from({ length: count }, () => [random() * 20, random() * 7, random() * 20, random() + 0.64]);
  group.add(flakes);
  return (t: number, x: number, z: number) => {
    const snow = snowAt(x, z) > 0.54;
    flakes.visible = snow || Math.hypot(x - 70, (z - 193) * 0.63) < 19;
    if (!flakes.visible) return;
    flakes.material.color.set(snow ? 0xf4faff : 0xffccdf);
    const y = ground(x, z);
    seeds.forEach(([a, b, c, size], i) => {
      const q = t * size;
      const u = x + ((a + q * 0.7 + Math.sin(q + c) - x + 230) % 20) - 10;
      const v = z + ((c + Math.sin(q + a) - z + 350) % 20) - 10;
      const h = THREE.MathUtils.euclideanModulo(b - q * 0.53 - y, 7) + y;
      obj.position.set(u, h, v);
      obj.rotation.set(q * 3, b + q * 1.4, c + q * 2.8);
      obj.scale.set(0.014 * size, snow ? 0.014 : 0.007, 0.023 * size);
      obj.updateMatrix();
      flakes.setMatrixAt(i, obj.matrix);
    });
    flakes.instanceMatrix.needsUpdate = true;
  };
}
