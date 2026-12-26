import * as THREE from 'three';
import { GROUND_NOISE } from './Daylight';
import { performanceProfile } from './PerformanceProfile';

// ── Rock and snow surfaces ───────────────────────────────────────────────────
// Weathering is computed in world space, so a cliff, a boulder and the scree
// between them carry the same strata without any texture files or visible seams.

const FBM = `${GROUND_NOISE}
  float pkFbm(vec2 p){ return pkNoise(p)*.52+pkNoise(p*2.13+3.7)*.29+pkNoise(p*4.41+9.2)*.19; }
  // Two projections blended by facing: enough for terrain, half the cost of three
  float pkRock(vec3 p, vec3 n){
    float side=pkFbm(vec2(p.x+p.z*.7,p.y*1.6)); float top=pkFbm(p.xz);
    return mix(side,top,smoothstep(.45,.85,abs(n.y))); }`;

/** @param snow 0 bare rock, 1 snow settles on everything that is not steep, 2 solid snow */
export function rockMaterial(snow = 0): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vRockPos;\nvarying vec3 vRockNormal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vRockPos = (m * vec4(transformed, 1.)).xyz;
        // Flattened instances need the inverse scale, or their tops read as cliffs
        mat3 r = mat3(m);
        vRockNormal = normalize(r * (objectNormal / vec3(dot(r[0], r[0]), dot(r[1], r[1]), dot(r[2], r[2]))));
      }`,
    );
    shader.fragmentShader = `varying vec3 vRockPos;\nvarying vec3 vRockNormal;\n${FBM}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rn = normalize(vRockNormal);
        float grain = pkRock(vRockPos * 1.7, rn);
        float fine = pkRock(vRockPos * 6.3, rn);
        float bed = sin(vRockPos.y * 7.5 + grain * 5.5 + vRockPos.x * .35) * .5 + .5;
        float steep = 1. - smoothstep(.55, .86, rn.y);
        diffuseColor.rgb *= .68 + .46 * grain + .24 * fine;
        diffuseColor.rgb *= mix(1., mix(.80, 1.12, bed), steep * .75);
        // Cracks: thin dark seams where the noise folds over
        diffuseColor.rgb *= 1. - .42 * steep * (1. - smoothstep(.0, .045, abs(grain - .5)));
        float settled = clamp(${snow.toFixed(2)} * smoothstep(.34, .60, rn.y + (grain - .5) * .55) + ${(snow - 1).toFixed(2)}, 0., 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.87, .925, .985) * (.93 + .09 * fine), settled);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Relief from the same field the colour uses
          vec3 dx = dFdx(vRockPos), dy = dFdy(vRockPos);
          float h = (grain * .16 + fine * .045) * (1. - .8 * settled);
          vec3 vn = normalize((viewMatrix * vec4(rn, 0.)).xyz);
          vec3 r1 = cross((viewMatrix * vec4(dy, 0.)).xyz, vn), r2 = cross(vn, (viewMatrix * vec4(dx, 0.)).xyz);
          float det = dot((viewMatrix * vec4(dx, 0.)).xyz, r1);
          vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          normal = normalize(abs(det) * normal - grad);
        }`);
  };
  mat.customProgramCacheKey = () => `pk-rock-v1-${snow.toFixed(2)}`;
  return mat;
}

export interface BoulderSpot { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; tint: number }

/** Water-worn boulders or wind-smoothed snow drifts, one draw call for the set. */
export function makeBoulders(spots: readonly BoulderSpot[], kind: 'rock' | 'snowy' | 'drift'): THREE.InstancedMesh {
  const low = performanceProfile().constrained || spots.length > 500;
  const geo = new THREE.SphereGeometry(0.5, low ? 12 : 20, low ? 8 : 13);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    if (kind === 'drift') {
      // Long windward slope, steeper lee side
      v.x += 0.16 * Math.max(0, n.y);
      v.y *= 0.94 + 0.08 * Math.sin(n.x * 4 + n.z * 3);
    } else {
      // Planed facets with rounded shoulders, not a ball and not a gem
      const plane = Math.max(...FACETS.map(f => n.dot(f)));
      v.copy(n).multiplyScalar(0.5 * Math.min(1.12, 0.83 / Math.max(0.6, plane)) * (0.96 + 0.05 * Math.sin(n.x * 7 + n.y * 5)));
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3));
  const mesh = new THREE.InstancedMesh(geo, rockMaterial(kind === 'rock' ? 0 : kind === 'snowy' ? 1 : 2), spots.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach((s, i) => {
    o.position.set(s.x, s.y, s.z);
    o.rotation.y = s.yaw;
    o.scale.set(s.w, s.h, s.d);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(s.tint));
  });
  mesh.computeBoundingSphere();
  mesh.name = `${kind}-boulders`;
  return mesh;
}

const FACETS = Array.from({ length: 13 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 13, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
});
