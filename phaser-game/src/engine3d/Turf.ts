import * as THREE from 'three';
import { GROUND_NOISE } from './Daylight';
import { EARTH } from './NaturalGround';
import { performanceProfile } from './PerformanceProfile';

// ── Turf ─────────────────────────────────────────────────────────────────────
// A carpet of short grass that travels with the view. One instanced draw: each
// clump finds its own spot by wrapping around the focus, reads the painted ground
// beneath it, and only grows where that ground is green. Nothing runs per blade
// on the CPU.

export interface Turf { mesh: THREE.Mesh; update(t: number, focus: { x: number; z: number }, feet?: { x: number; z: number } | null): void }

/** `allow` holds a growth factor per tile (0 = never grow here); `lift` its ground
 *  height; `origin` the world position of the painted ground's north-west corner. */
export function makeTurf(ground: THREE.Texture, cols: number, rows: number, allow: ArrayLike<number>, lift?: Float32Array, origin = { x: 0, z: 0 }, wander = false): Turf {
  const low = performanceProfile().constrained;
  const step = low ? .30 : .185, wide = low ? 17 : 27, deep = low ? 14 : 22;
  const nx = Math.round(wide / step), nz = Math.round(deep / step);

  const pos: number[] = [], tip: number[] = [], idx: number[] = [];
  const blades = low ? 5 : 7;
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + .5) / blades) * step * .72, h = .10 + ((i * 37) % 11) / 11 * .12;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, w = low ? .021 : .0145, yaw = a * 1.7, lean = .035 + (i % 3) * .018;
    const cx = Math.cos(yaw) * w, cz = Math.sin(yaw) * w, lx = Math.cos(a) * lean, lz = Math.sin(a) * lean, s = pos.length / 3;
    pos.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x - cx * .72 + lx * .4, h * .58, z - cz * .72 + lz * .4, x + cx * .72 + lx * .4, h * .58, z + cz * .72 + lz * .4, x + lx, h, z + lz);
    tip.push(0, 0, .58, .58, 1);
    idx.push(s, s + 1, s + 2, s + 2, s + 1, s + 3, s + 2, s + 3, s + 4);
  }
  // One wildflower or seed head per clump, switched on by the shader where a meadow has them
  {
    const s = pos.length / 3, h = .25;
    pos.push(-.0045, 0, 0, .0045, 0, 0, 0, h, .012); tip.push(2, 2, 2); idx.push(s, s + 1, s + 2);
    const c = s + 3;
    pos.push(0, h + .012, .012); tip.push(3);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; pos.push(Math.cos(a) * .034, h + .004, .012 + Math.sin(a) * .034); tip.push(4); }
    for (let i = 0; i < 6; i++) idx.push(c, c + 1 + (i + 1) % 6, c + 1 + i);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  geo.setIndex(idx);
  const cell = new Float32Array(nx * nz * 2);
  for (let i = 0; i < nx * nz; i++) { cell[i * 2] = i % nx; cell[i * 2 + 1] = Math.floor(i / nx); }
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
  geo.instanceCount = nx * nz;

  const data = new Float32Array(cols * rows * 4);
  for (let i = 0; i < cols * rows; i++) { data[i * 4] = allow[i]; data[i * 4 + 1] = lift?.[i] ?? 0; }
  const mask = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.FloatType);
  mask.needsUpdate = true;

  const u = {
    uGround: { value: ground }, uMask: { value: mask }, uSpan: { value: new THREE.Vector2(cols, rows) }, uOrigin: { value: new THREE.Vector2(origin.x, origin.z) },
    uFocus: { value: new THREE.Vector2() }, uFeet: { value: new THREE.Vector2(1e4, 1e4) }, uTime: { value: 0 },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, envMapIntensity: .28 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = `uniform sampler2D uGround,uMask; uniform vec2 uSpan,uOrigin,uFocus,uFeet; uniform float uTime;
      attribute float aTip; attribute vec2 aCell; varying vec3 vTurf; varying float vTip,vGrow,vSheen,vBloom; varying vec2 vWorldTurf;${EARTH}
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
      vec2 field=vec2(${(nx * step).toFixed(4)},${(nz * step).toFixed(4)}), home=aCell*${step.toFixed(4)};
      home+=floor((uFocus-home)/field+.5)*field;
      float r1=pkHash(home*.713+2.1), r2=pkHash(home*1.37+8.3);
      home+=(vec2(r1,r2)-.5)*${(step * .9).toFixed(4)};
      vec2 guv=(home-uOrigin)/uSpan; vec4 m=vec4(0.); vec3 soil=vec3(0.);
      if(guv.x>0.&&guv.y>0.&&guv.x<1.&&guv.y<1.){ m=texture2D(uMask,guv); vec2 at=guv+${wander ? 'pkWander(home)/uSpan' : 'vec2(0.)'}; soil=textureLod(uGround,vec2(at.x,1.-at.y),1.).rgb; }
      float green=smoothstep(1.10,1.45,soil.g/max(soil.r,.004))*smoothstep(1.15,1.6,soil.g/max(soil.b,.004));
      vec2 off=abs(home-uFocus)/(field*.5);
      float grow=m.r*green*(1.-smoothstep(.80,.98,max(off.x,off.y)))*(.50+.95*r1*(.35+pkNoise(home*.42))+.55*smoothstep(.55,.85,pkNoise(home*.19+23.)));
      float cs=cos(r2*6.283), sn=sin(r2*6.283);
      vec3 transformed=vec3(position.x*cs+position.z*sn,position.y,-position.x*sn+position.z*cs)*vec3(1.,grow,1.);
      // Wildflowers gather in drifts rather than sprinkling evenly
      float drift=smoothstep(.52,.74,pkNoise(home*.31+60.));
      bool bloom=aTip>1.5; vBloom=0.;
      if(bloom){ float on=step(1.-.20*drift,fract(r1*31.7+r2*11.3))*step(.35,grow); transformed=vec3(position.x*cs+position.z*sn,position.y*(.75+.5*r2),-position.x*sn+position.z*cs)*on; vBloom=aTip>3.5?1.+floor(pkNoise(home*.23+9.)*3.99):aTip>2.5?6.:0.; }
      if(grow<.06) transformed*=0.;
      float lifted=min(aTip,1.); float bend=bloom?(aTip>2.5?1.:position.y*4.):lifted*lifted;
      float gust=sin(dot(home,vec2(.55,.38))+uTime*1.7)*.5+sin(dot(home,vec2(1.9,-1.3))+uTime*3.1)*.22+.35;
      // The wind is visible as it crosses: a travelling front leans and brightens the grass
      float front=pkNoise(home*vec2(.17,.24)-uTime*vec2(.42,.16)), wave=smoothstep(.50,.80,front);
      vSheen=wave;
      transformed.xz+=vec2(.060,.030)*(gust+wave*1.5)*bend*max(grow,.5); transformed.y*=1.-.12*wave*bend;
      vec2 away=home-uFeet; float near=1.-smoothstep(.12,.46,length(away));
      transformed.xz+=normalize(away+1e-4)*near*.11*bend; transformed.y*=1.-.62*near;
      transformed+=vec3(home.x,m.g,home.y);
      vWorldTurf=home; vTurf=soil; vTip=bloom?.35:aTip; vGrow=grow;`);
    shader.fragmentShader = `varying vec3 vTurf; varying float vTip,vGrow,vSheen,vBloom; varying vec2 vWorldTurf; uniform vec2 uSpan;${GROUND_NOISE}
      ` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 blade=mix(vTurf*mix(1.,.60,smoothstep(.2,.8,vGrow)),vTurf*vec3(1.42,1.30,1.02)+vec3(.012,.016,0.),max(vTip,.55*(1.-smoothstep(.2,.7,vGrow))));
        // Every clump its own green; straw where the ground is dry, silver where wind turns the blades
        blade=mix(blade,blade*vec3(1.34,1.08,.52),smoothstep(.58,.84,pkNoise(vWorldTurf*.27+4.))*.55);
        blade+=(vec3(.10,.13,.045)+vTurf*.55)*vSheen*vTip*vTip;
        if(vBloom>.5){ blade=vBloom>5.5?vec3(.86,.56,.07):vBloom>3.5?vec3(.62,.30,.62):vBloom>2.5?vec3(.92,.30,.24):vBloom>1.5?vec3(.95,.78,.20):vec3(.92,.92,.86); }
        diffuseColor.rgb=blade;`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifndef TONE_MAPPING\n gl_FragColor.a=0.;\n#endif')
      // A lawn is lit like the ground it covers, not like thousands of tiny walls
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;');
  };
  mat.customProgramCacheKey = () => `pk-turf2-${low ? 1 : 0}-${wander ? 1 : 0}`;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'turf';
  mesh.userData.noShadow = true;
  mesh.addEventListener('dispose' as never, () => mask.dispose());
  mat.addEventListener('dispose', () => mask.dispose());
  return {
    mesh,
    update(t, focus, feet) {
      u.uTime.value = t;
      u.uFocus.value.set(focus.x, focus.z - 4);     // the view looks north, so most of the field lies ahead
      if (feet) u.uFeet.value.set(feet.x, feet.z);
    },
  };
}
