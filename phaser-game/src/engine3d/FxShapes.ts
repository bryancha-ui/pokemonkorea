import * as THREE from 'three';

// ── Shared look of everything solid inside a move effect ─────────────────────
// Rings, orbs, beams and blades used to be flat-coloured polygons. They now share
// one energy shader (edges dissolve, currents run through the body); rocks are
// chipped stone, and lightning is a forked, tapering channel.

const clock = { value: 0 };
export function tickFxShapes(dt: number): void { clock.value = (clock.value + dt) % 600; }

const NOISE = `
  float fxH(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
  float fxN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(fxH(i),fxH(i+vec3(1,0,0)),f.x),mix(fxH(i+vec3(0,1,0)),fxH(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(fxH(i+vec3(0,0,1)),fxH(i+vec3(1,0,1)),f.x),mix(fxH(i+vec3(0,1,1)),fxH(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

function energise(m: THREE.MeshBasicMaterial): void {
  const light = m.blending === THREE.AdditiveBlending;
  m.onBeforeCompile = (s) => {
    s.uniforms.fxTime = clock;
    s.vertexShader = 'varying vec3 vFxN, vFxV, vFxP;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vFxN = normalMatrix * normal; vFxV = -mvPosition.xyz; vFxP = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    s.fragmentShader = `uniform float fxTime;\nvarying vec3 vFxN, vFxV, vFxP;\n${NOISE}\n` + s.fragmentShader.replace('#include <opaque_fragment>', `
      float fxF = abs(dot(normalize(vFxN), normalize(vFxV)));
      float fxC = fxN(vFxP * 5. + vec3(0., -fxTime * 3.2, fxTime * 1.7)) * .65 + fxN(vFxP * 13. - vec3(fxTime * 4., 0., 0.)) * .35;
      ${light ? `
      diffuseColor.a *= pow(fxF, 1.7) * (.45 + 1.5 * fxC * fxC);
      outgoingLight = mix(outgoingLight, vec3(1.), pow(fxF, 5.) * .3 * fxC);` : `
      diffuseColor.a *= mix(.55, 1., fxF);
      outgoingLight *= .62 + .5 * fxF + .3 * fxC;
      outgoingLight += diffuseColor.rgb * pow(1. - fxF, 3.) * .5;`}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (light ? 'fx-energy' : 'fx-body');
}

const FLAT = /^(Ring|Circle|Plane|Shape)Geometry$/;

/** Give every plain-coloured solid of an effect the energy look. */
export function refineEffect(group: THREE.Object3D): void {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const m = mesh.material as THREE.MeshBasicMaterial | undefined;
    if (!mesh.isMesh || !m?.isMeshBasicMaterial || m.map || m.wireframe || m.userData.fx) return;
    if (FLAT.test(mesh.geometry.type) || !mesh.geometry.getAttribute('normal')) return;
    m.userData.fx = true;
    energise(m);
  });
}

/** Chip a round blank into a rock: random planes shear facets off it. */
export function stoneMesh(blank: number | THREE.BufferGeometry, color: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  let geo = typeof blank === 'number' ? new THREE.IcosahedronGeometry(blank, blank > 0.24 ? 3 : 2) : blank;
  if (geo.index) geo = geo.toNonIndexed();
  geo.computeBoundingSphere();
  const radius = geo.boundingSphere!.radius;
  const cuts: { n: THREE.Vector3; d: number }[] = [];
  for (let i = 0; i < 13; i++) {
    const z = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - z * z);
    cuts.push({ n: new THREE.Vector3(s * Math.cos(a), z, s * Math.sin(a)), d: 0.62 + Math.random() * 0.26 });
  }
  const pos = geo.getAttribute('position'), shade = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3(), base = new THREE.Color(color), c = new THREE.Color();
  const squash = 0.8 + Math.random() * 0.2, seed = Math.random() * 50;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let r = 1;
    for (const cut of cuts) { const f = v.dot(cut.n); if (f > 0.05) r = Math.min(r, cut.d / f); }
    r *= 1 + 0.035 * Math.sin(v.x * 11 + seed) * Math.sin(v.y * 13 + seed) * Math.sin(v.z * 9);
    const grain = 0.5 + 0.5 * Math.sin(v.y * 9 + Math.sin(v.x * 6 + seed) * 1.4);
    // Outer ridges are worn pale, sheared faces stay dark
    c.copy(base).multiplyScalar(0.72 + 0.62 * Math.max(0, r - 0.62) / 0.38 + 0.16 * grain);
    c.toArray(shade, i * 3);
    pos.setXYZ(i, v.x * r * radius, v.y * r * radius * squash, v.z * r * radius);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true, transparent: true, envMapIntensity: 0.7,
  }));
}

/** Midpoint-displaced path between two points. */
function fork(a: THREE.Vector3, b: THREE.Vector3, sway: number): THREE.Vector3[] {
  let pts = [a.clone(), b.clone()];
  for (let level = 0; level < 5; level++, sway *= 0.52) {
    const next: THREE.Vector3[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const mid = pts[i - 1].clone().lerp(pts[i], 0.5);
      mid.x += (Math.random() - 0.5) * sway; mid.y += (Math.random() - 0.5) * sway; mid.z += (Math.random() - 0.5) * sway;
      next.push(mid, pts[i]);
    }
    pts = next;
  }
  return pts;
}

function channel(pts: THREE.Vector3[], radius: number, pos: number[], nor: number[], idx: number[]): void {
  const S = 5, t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), start = pos.length / 3;
  pts.forEach((p, i) => {
    t.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    u.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize();
    w.crossVectors(t, u);
    const r = radius * (1 - 0.72 * i / (pts.length - 1));
    for (let k = 0; k < S; k++) {
      const c = Math.cos(k / S * 6.283), s = Math.sin(k / S * 6.283);
      const nx = u.x * c + w.x * s, ny = u.y * c + w.y * s, nz = u.z * c + w.z * s;
      pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); nor.push(nx, ny, nz);
      if (i) {
        const q = start + (i - 1) * S + k, q1 = start + (i - 1) * S + (k + 1) % S;
        idx.push(q, q1, q + S, q1, q1 + S, q + S);
      }
    }
  });
}

export interface Lightning { group: THREE.Group; show(alpha: number, time: number): void }

/** Forked lightning that re-strikes along a new path several times a second. */
export function lightning(a: THREE.Vector3, b: THREE.Vector3, radius: number, color: number, sway = 0.2, forks = 4): Lightning {
  const group = new THREE.Group();
  const span = a.distanceTo(b);
  const paths = [0, 1, 2].map(() => {
    const trunk = fork(a, b, span * sway);
    const lines: [THREE.Vector3[], number][] = [[trunk, 1]];
    for (let i = 0; i < forks; i++) {
      const k = 3 + Math.floor(Math.random() * (trunk.length - 9)), from = trunk[k];
      const out = trunk[Math.min(trunk.length - 1, k + 6)].clone().sub(from).multiplyScalar(1.1);
      out.x += (Math.random() - 0.5) * span * 0.34; out.y += (Math.random() - 0.5) * span * 0.34; out.z += (Math.random() - 0.5) * span * 0.2;
      lines.push([fork(from, from.clone().add(out), span * sway * 0.4), 0.45]);
    }
    const build = (scale: number, material: THREE.MeshBasicMaterial): THREE.Mesh => {
      const pos: number[] = [], nor: number[] = [], idx: number[] = [];
      for (const [pts, w] of lines) channel(pts, radius * scale * w, pos, nor, idx);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      return mesh;
    };
    const halo = build(4.2, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const core = build(1, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.75).multiplyScalar(1.9), transparent: true, opacity: 0, depthWrite: false }));
    core.material = Object.assign(core.material, { userData: { fx: true } });
    core.renderOrder = 7; halo.renderOrder = 6;
    group.add(halo, core);
    return { halo, core };
  });
  return {
    group,
    show(alpha, time) {
      const beat = time * 17, on = Math.floor(beat) % 3, decay = 1 - (beat % 1) * 0.55;
      paths.forEach(({ halo, core }, i) => {
        halo.visible = core.visible = i === on && alpha > 0.01;
        (halo.material as THREE.Material).opacity = alpha * decay * 0.5;
        (core.material as THREE.Material).opacity = Math.min(1, alpha * decay * 1.2);
      });
    },
  };
}
