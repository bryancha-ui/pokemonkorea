import * as THREE from 'three';

/** A continuous wave field clipped to the actual shore. Adjacent cells share
 * world-space phase and depth, including narrow streams and gaps under piers. */
export function waterSurface(
  cols: number,
  rows: number,
  cells: string[],
  tiles: string[],
  alpine: boolean,
  ocean: boolean,
) {
  const pos: number[] = [],
    edges: number[] = [],
    indexes: number[] = [];
  const wet = (x: number, z: number) => x >= 0 && z >= 0 && x < cols && z < rows && cells[z * cols + x] === 'water';
  const depth = (x: number, z: number) => {
    let d = 0;
    for (const i of [x - 1, x])
      for (const j of [z - 1, z]) {
        if (i < 0 || j < 0 || i >= cols || j >= rows) {
          d += ocean ? 0.65 : 0.28;
          continue;
        }
        if (!wet(i, j)) continue;
        const t = tiles[j * cols + i];
        d += t === 'DEEP' ? 1 : t === 'SHALLOW' || t === 'FOAM' ? 0.06 : 0.58;
      }
    return d * 0.25;
  };
  for (let z = 0; z < rows; z++)
    for (let x = 0; x < cols; x++) {
      if (!wet(x, z)) continue;
      const i = pos.length / 3;
      for (const [u, v] of [
        [x, z],
        [x + 1, z],
        [x + 1, z + 1],
        [x, z + 1],
      ]) {
        pos.push(u, depth(u, v), v);
        edges.push(
          x > 0 && !wet(x - 1, z) ? 1 : 0,
          x < cols - 1 && !wet(x + 1, z) ? 1 : 0,
          z > 0 && !wet(x, z - 1) ? 1 : 0,
          z < rows - 1 && !wet(x, z + 1) ? 1 : 0,
        );
      }
      indexes.push(i, i + 2, i + 1, i, i + 3, i + 2);
    }
  if (!indexes.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indexes);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('shore', new THREE.Float32BufferAttribute(edges, 4));
  const clock = { value: 0 },
    center = { value: new THREE.Vector2(-50, -50) };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      clock,
      center,
      shallow: { value: new THREE.Color(alpine ? 0xb8f6f2 : 0x82f2e0) },
      deep: { value: new THREE.Color(alpine ? 0x2c68ad : ocean ? 0x1a6bb8 : 0x2689c7) },
      skyTint: { value: new THREE.Color(alpine ? 0xeaf8ff : 0xd9f3ff) },
    },
    vertexShader: `
      uniform float clock;
      attribute vec4 shore;
      varying vec4 edge;
      varying vec3 vWorldPos;
      centroid varying vec3 water;
      void main() {
        water=position; edge=shore;
        float h=.050+.013*sin(2.4*position.x+1.7*position.z+clock*1.7);
        vec4 wp = modelMatrix * vec4(position.x, h, position.z, 1.);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec4 edge;
      varying vec3 vWorldPos;
      centroid varying vec3 water;
      uniform vec2 center;
      uniform vec3 deep, shallow, skyTint;
      uniform float clock;
      float hash(vec2 p) {
        vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),u.x),u.y);
      }
      void main(){
        vec2 p=water.xz;
        float t=clock*.50;
        float swell=noise(p*.5+vec2(t*.14,t*.05));
        float wobble=noise(p*2.3+vec2(.1,t*.44));
        vec2 q=p+vec2(swell,wobble*.14);
        float wave=noise(q*vec2(1.7,8.)-vec2(t*.43,t));
        float cap=noise(q*vec2(3.8,18.)+vec2(t*.26,-t));
        vec2 f=fract(p);
        vec4 d=mix(vec4(2.),vec4(f.x,1.-f.x,f.y,1.-f.y),edge);
        float bank=min(min(d.x,d.y),min(d.z,d.w));
        float foam=bank+.052*sin(t*2.1+p.x*4.+p.y*2.)+.1*(wobble-.5);
        float ring=length(p-center);
        float crest=abs(fract(ring*2.5-t*1.6)-.5);
        float wake=(1.-smoothstep(.015,.08,crest))*(1.-smoothstep(.42,1.24,ring));
        vec3 color=mix(shallow,deep,clamp(.02+water.y*.88+(swell-.5)*.58+.09*wave,0.,1.));
        color=mix(color,shallow,(1.-smoothstep(.0,.48,bank))*.80);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 nrm = normalize(vec3((wobble - .5) * .22, 1.0, (swell - .5) * .22));
        float fresnel = pow(1.0 - clamp(dot(viewDir, nrm), 0.0, 1.0), 3.0);
        color = mix(color, skyTint, fresnel * 0.34);
        vec3 sunDir = normalize(vec3(-0.46, 0.72, 0.52));
        float spec = pow(max(dot(reflect(-sunDir, nrm), viewDir), 0.0), 42.0);
        float caustic=1.-smoothstep(.014,.095,abs(noise(p*2.1+vec2(wobble*.67,t*.19))-.48));
        color+=vec3(.15,.22,.20)*caustic*(1.-water.y*.85);
        float glitter=smoothstep(.73,.92,cap*.66+wave*.34);
        float line=(1.-smoothstep(.012,.042,abs(foam-.17)))*smoothstep(.27,.60,wobble);
        float surf=1.-smoothstep(.038,.105,foam);
        color=mix(color,vec3(.95,.995,1.),clamp(glitter+.30*smoothstep(.72,.86,wave)+.86*surf+.62*line+.48*wake+spec*.55,0.,1.));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'tidal-water';
  mesh.userData.noShadow = true;
  return {
    mesh,
    update(t: number, player?: { x: number; z: number } | null) {
      clock.value = t;
      if (player && wet(Math.floor(player.x), Math.floor(player.z))) center.value.set(player.x, player.z);
      else center.value.set(-50, -50);
    },
  };
}
