import { addLeafCards, leafSpray, type Spray } from './LeafCards';
import { bakeJoint } from './ModelBatch';
import { performanceProfile } from './PerformanceProfile';
import { daylight, GROUND_NOISE } from './Daylight';
import { makeBoulders } from './Stone';
import * as THREE from 'three';

// ── Procedural prop library ──────────────────────────────────────────────────
// Low-poly trees, rocks, grass tufts, flowers, water and wall blocks in a soft
// toon style. Everything is built from primitives at runtime — no asset files.

let gradientMap: THREE.DataTexture | null = null;

/** Six-step Pokémon Legends: Arceus (Hisui) sumi-watercolor cel ramp.
 * Cool pine-indigo ink shadows transition through sage-washi midtones into
 * sunlit hanji-parchment highlights for a hand-painted wilderness look. */
export function toonRamp(): THREE.DataTexture {
  if (gradientMap) return gradientMap;
  const data = new Uint8Array([
    78,  86,  108, 255,
    122, 132, 148, 255,
    168, 174, 180, 255,
    210, 210, 204, 255,
    242, 237, 224, 255,
    255, 251, 238, 255,
  ]);
  gradientMap = new THREE.DataTexture(data, 6, 1, THREE.RGBAFormat);
  gradientMap.magFilter = THREE.LinearFilter;
  gradientMap.minFilter = THREE.LinearFilter;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

export function toonMat(color: number, opts: { transparent?: boolean; opacity?: number } = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color, gradientMap: toonRamp(),
    transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
  });
}

// Creature geometry must come from an approved local GLB. This prop module
// intentionally contains no code-built Pokémon substitutes.

// ── Blob shadow (shared geometry+material, cloned cheaply) ──────────────────
let blobGeo: THREE.CircleGeometry | null = null;
let blobMat: THREE.MeshBasicMaterial | null = null;

export function makeBlobShadow(radius: number): THREE.Mesh {
  if (!blobGeo) blobGeo = new THREE.CircleGeometry(1, 20);
  if (!blobMat) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(20,24,40,0.42)');
    g.addColorStop(1, 'rgba(20,24,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    blobMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  }
  const m = new THREE.Mesh(blobGeo, blobMat);
  // Geometry/material (and its texture) are intentionally shared by every
  // character. Scene cleanup must not dispose them out from under the next map.
  m.userData.sharedGeo = true;
  m.userData.sharedMat = true;
  m.rotation.x = -Math.PI / 2;
  m.scale.setScalar(radius);
  m.position.y = 0.02;
  m.renderOrder = 1;
  return m;
}

// ── Trees ───────────────────────────────────────────────────────────────────
export interface InstancedProp {
  meshes: THREE.InstancedMesh[];
  /** Original transforms, shared by every mesh part of an instance. */
  placements: ReadonlyArray<{ x: number; z: number; s: number; rot: number }>;
  /** Place one instance; call finalize() when done. */
  place(x: number, z: number, s: number, rot: number): void;
  /** Tilt one placed instance around its rooted position (used by grass rustle). */
  setSway(index: number, pitch: number, roll: number): void;
  /** Upload changed instance matrices after a batch of setSway calls. */
  commit(): void;
  finalize(): void;
  count: number;
}

interface InstancedPart {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  y: number;
  /** Local offsets/scale let organic props use clustered silhouettes while
   * retaining the single instanced draw call per component. */
  x?: number;
  z?: number;
  scale?: number;
}

function makeInstanced(parts: InstancedPart[], max: number): InstancedProp {
  const meshes = parts.map(p => {
    const im = new THREE.InstancedMesh(p.geo, p.mat, max);
    im.count = 0;
    im.frustumCulled = false;
    return im;
  });
  const dummy = new THREE.Object3D();
  const placements: { x: number; z: number; s: number; rot: number }[] = [];
  let n = 0;
  const writeTransform = (index: number, pitch = 0, roll = 0) => {
    const p = placements[index];
    if (!p) return;
    for (let i = 0; i < meshes.length; i++) {
      const part = parts[i];
      const lx = (part.x ?? 0) * p.s, lz = (part.z ?? 0) * p.s;
      const sin = Math.sin(p.rot), cos = Math.cos(p.rot);
      dummy.position.set(
        p.x + lx * cos + lz * sin,
        part.y * p.s,
        p.z - lx * sin + lz * cos,
      );
      dummy.scale.setScalar(p.s * (part.scale ?? 1));
      dummy.rotation.set(pitch, p.rot, roll);
      dummy.updateMatrix();
      meshes[i].setMatrixAt(index, dummy.matrix);
    }
  };
  return {
    meshes,
    placements,
    count: 0,
    place(x, z, s, rot) {
      if (n >= max) return;
      placements.push({ x, z, s, rot });
      writeTransform(n);
      n++;
      this.count = n;
    },
    setSway(index, pitch, roll) { writeTransform(index, pitch, roll); },
    commit() { for (const m of meshes) m.instanceMatrix.needsUpdate = true; },
    finalize() {
      for (const m of meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; }
    },
  };
}

// Each botanical model has a single indexed geometry with baked vertex
// colours. A forest and a single specimen have the same draw-call count.
function botanical(max:number, draw:(part:(geo:THREE.BufferGeometry,color:number,x:number,y:number,z:number,tilt?:number)=>void)=>void) {
  const g=new THREE.Group();
  draw((geo,color,x,y,z,tilt=0)=>{
    const m=new THREE.Mesh(geo,toonMat(color));
    m.position.set(x,y,z); m.rotation.z=tilt;g.add(m);
  });
  bakeJoint(g);
  const m=g.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  return makeInstanced([{geo:m.geometry,mat:m.material,y:0}],max);
}

function leafMaterial(source:THREE.MeshStandardMaterial,spray:Spray='broadleaf') {
  source.side=THREE.DoubleSide;source.roughness=.82;source.map=leafSpray(spray);source.alphaTest=.5;
  source.onBeforeCompile=shader=>{
    shader.uniforms.uPkWindTime=foliageWindUniform;
    shader.uniforms.uPkNight=daylight.night;
    shader.vertexShader='uniform float uPkWindTime;\nattribute float aLeaf;\nattribute float aCore;\nvarying float vCore;\nvarying vec3 vBark;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vCore=aCore;vBark=position;
      #ifdef USE_INSTANCING
        vec2 root=instanceMatrix[3].xz;
      #else
        vec2 root=vec2(0.);
      #endif
      float gust=.55+.45*sin(uPkWindTime*.47+dot(root,vec2(.13,.09)));
      float lean=sin(uPkWindTime*1.15+dot(root,vec2(.31,.23)));
      float flutter=sin(uPkWindTime*4.7+dot(position,vec3(19.,13.,17.)));
      transformed+=vec3(lean*.10+flutter*.045,flutter*.03,cos(uPkWindTime*.9+root.y)*.05+flutter*.03)*aLeaf*gust;`);
    // Both faces of a blade share the crown's outward normal, plus sun bleeding through thin leaves
    shader.fragmentShader='uniform float uPkNight;\nvarying float vCore;\nvarying vec3 vBark;\n'+GROUND_NOISE+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
      float leafTone=1.;
      if(vCore<.5){
        vec4 spray=texture2D(map,vMapUv);
        // Distant sprays keep their cover instead of thinning out as they shrink
        vec2 fp=fwidth(vMapUv)*512.;float lod=max(0.,log2(max(fp.x,fp.y)));
        diffuseColor.a=spray.a*(1.+lod*.13);leafTone=spray.r;
        diffuseColor.rgb*=mix(.42,1.46,leafTone*leafTone);
      } else if(vCore>1.5){
        // Bark: long plates split by dark fissures, mossy where the trunk meets the ground
        float turn=atan(vBark.x,vBark.z);
        float plate=pkNoise(vec2(turn*3.4+pkNoise(vBark.yy*5.)*1.6,vBark.y*4.6));
        float fissure=smoothstep(.0,.16,abs(plate-.5));
        diffuseColor.rgb*=mix(.46,1.12,fissure)*(.86+.28*pkNoise(vec2(turn*9.,vBark.y*22.)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.17,.045),(1.-smoothstep(.03,.24,vBark.y))*.55*pkNoise(vec2(turn*4.,vBark.y*9.)));
      }`)
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      .replace('#include <opaque_fragment>',`outgoingLight+=diffuseColor.rgb*(1.-.93*uPkNight)*max(0.,1.-vCore)*vec3(.24,.28,.07)*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
      #include <opaque_fragment>
      #ifndef TONE_MAPPING                 // only on the way to post-processing, never straight to screen
        gl_FragColor.a=vCore<.5?0.:1.;
      #endif`);
  };
  source.customProgramCacheKey=()=>'pk-leaf-v5';
  return source;
}

type P3 = readonly [number, number, number];

/** A limb that thins along its curve; the first ring can flare into roots. */
function limb(points:readonly P3[],thick:readonly number[],sides=9,flare=0):THREE.BufferGeometry {
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))), steps=(points.length-1)*3;
  const frames=curve.computeFrenetFrames(steps,false), pos:number[]=[], idx:number[]=[];
  for(let i=0;i<=steps;i++){
    const u=i/steps,c=curve.getPoint(u),q=u*(thick.length-1),k=Math.min(thick.length-2,Math.floor(q));
    const r=THREE.MathUtils.lerp(thick[k],thick[k+1],q-k);
    for(let j=0;j<=sides;j++){
      const a=j/sides*Math.PI*2, root=flare*Math.max(0,1-i/2)*Math.max(0,Math.sin(a*2.5+.6))**2;
      const w=r*(1+root+.07*Math.sin(a*3+u*5)),x=Math.cos(a)*w,y=Math.sin(a)*w,n=frames.normals[i],b=frames.binormals[i];
      pos.push(c.x+n.x*x+b.x*y,c.y+n.y*x+b.y*y,c.z+n.z*x+b.z*y);
    }
  }
  for(let i=0;i<steps;i++)for(let j=0;j<sides;j++){const a=i*(sides+1)+j,b=a+sides+1;idx.push(a,b,a+1,a+1,b,b+1);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  // Winding depends on the curve's frame; make sure the bark faces outwards
  const nr=g.getAttribute('normal'),c0=curve.getPoint(0);
  if(nr.getX(0)*(pos[0]-c0.x)+nr.getY(0)*(pos[1]-c0.y)+nr.getZ(0)*(pos[2]-c0.z)<0){
    for(let i=0;i<idx.length;i+=3){const q=idx[i];idx[i]=idx[i+1];idx[i+1]=q;}
    g.setIndex(idx);g.computeVertexNormals();
  }
  return g;
}

interface Species {
  limbs:{at:readonly P3[];r:readonly number[];flare?:number}[];
  lobes:number[][];
  cards:readonly [low:number,many:number,few:number];
  size:number;
  bark:number;
  shade:number; mid:number; light:number;
  spray?:Spray; tiered?:boolean;
}

function growTree(max:number,k:Species):InstancedProp {
  const low=performanceProfile().constrained, count=k.cards[low?0:max>60?1:2];
  let bark=0;
  const tree=botanical(max,add=>{
    for(const l of k.limbs){const g=limb(l.at,l.r,low||max>60?7:10,l.flare);bark+=g.attributes.position.count;add(g,k.bark,0,0,0);}
    // Tiered crowns need only their spine filled in; the boughs overlap enough to hide the rest
    for(const [x,y,z,r,flat=1] of k.lobes) if(!k.tiered||flat>.6||max<=6) add(new THREE.SphereGeometry(r*(k.tiered?.52:.80),9,6).scale(1,flat,1),mixColor(k.shade,k.mid,.12),x,y,z);
  });
  const mesh=tree.meshes[0];
  mesh.geometry=addLeafCards(mesh.geometry,k.lobes,k.shade,k.mid,k.light,count,k.size*Math.min(1.45,Math.sqrt(k.cards[2]/count)),bark,k.tiered);
  leafMaterial(mesh.material as THREE.MeshStandardMaterial,k.spray);
  return tree;
}

/** Several species behind one interface, each still a single instanced draw. */
function mixedGrove(kinds:{prop:InstancedProp;share:number}[]):InstancedProp {
  const placements:{x:number;z:number;s:number;rot:number}[]=[], tint=new THREE.Color();
  const pick=(x:number,z:number)=>{const h=Math.sin(x*127.1+z*311.7)*43758.5453;let f=h-Math.floor(h);for(const k of kinds){if((f-=k.share)<0)return k.prop;}return kinds[0].prop;};
  return {
    meshes:kinds.map(k=>k.prop.meshes[0]), placements, count:0,
    place(x,z,s,rot){pick(x,z).place(x,z,s,rot);placements.push({x,z,s,rot});this.count=placements.length;},
    setSway(){/* trees sway on the GPU */}, commit(){},
    finalize(){
      for(const {prop} of kinds){
        prop.finalize();
        // No two neighbours quite the same green
        prop.placements.forEach((p,i)=>{const h=Math.abs(Math.sin(p.x*12.9+p.z*78.2)*43758.5)%1,v=.86+.24*h;prop.meshes[0].setColorAt(i,tint.setRGB(v*(1+.10*(h-.5)),v,v*(1-.10*(h-.5))));});
      }
    },
  };
}

export function makeTrees(max:number,canopy=0x479750,trunk=0x6a4c38):InstancedProp {
  const red=(canopy>>16)&255,green=(canopy>>8)&255,blossom=red>green*1.2&&(canopy&255)>green*.8;
  const shade=mixColor(canopy,blossom?0x7a2c56:red>green?0x5a2414:0x15372e,blossom?.4:.44), light=mixColor(canopy,blossom?0xfff4f2:0xffec95,blossom?.6:.34);
  const tones={shade,mid:canopy,light,bark:trunk};
  const ring=(n:number,r:number,y:number,size:number,jig=0)=>Array.from({length:n},(_,i)=>{const a=i*2.39996+jig;return [r*Math.cos(a),y+(i%3)*.07,r*Math.sin(a),size*(.92+(i%4)*.06)];});
  // Spreading crown on a forked trunk
  const broad:Species={...tones,cards:[70,96,230],size:.66,
    limbs:[{at:[[0,-.04,0],[.03,.34,.01],[-.03,.72,.02],[.02,1.24,-.02]],r:[.17,.105,.092,.045],flare:.75},
      {at:[[-.02,.62,.02],[-.22,.86,.08],[-.40,1.12,.10]],r:[.062,.046,.022]},{at:[[0,.70,.02],[.22,.93,-.05],[.42,1.20,-.04]],r:[.060,.044,.020]},{at:[[0,.74,0],[.04,.98,.24],[.05,1.18,.40]],r:[.05,.036,.018]}],
    lobes:[[0,1.30,0,.46],...ring(5,.46,1.13,.33),...ring(4,.27,1.52,.31,.8),[-.03,1.80,.02,.27]]};
  if(max===1||blossom) return growTree(max,broad);
  // Upright, layered crown
  const tall:Species={...tones,shade:mixColor(shade,0x0e2f30,.25),mid:mixColor(canopy,0x2e7a4c,red>green?0:.28),cards:[70,92,220],size:.70,
    limbs:[{at:[[0,-.04,0],[-.02,.5,.02],[.03,1.1,0],[0,1.9,0]],r:[.15,.096,.075,.028],flare:.65},{at:[[0,.78,0],[.24,1.0,.10]],r:[.042,.018]},{at:[[0,.92,0],[-.24,1.18,-.06]],r:[.04,.018]}],
    lobes:[[0,1.08,0,.42],...ring(4,.30,1.12,.30),...ring(3,.24,1.56,.29,.5),[.02,1.98,0,.28],[-.03,2.24,.02,.17]]};
  if(red>green) return mixedGrove([{prop:growTree(max,broad),share:.6},{prop:growTree(max,tall),share:.4}]);
  // Korean red pine: a leaning, sinuous trunk under flat clouds of needles
  const pine:Species={...tones,shade:0x12362c,mid:0x2f6d46,light:0x9cbc62,bark:0x9c5534,cards:[80,110,240],size:.62,spray:'needle',tiered:true,
    limbs:[{at:[[0,-.04,0],[.10,.42,.02],[-.05,.92,-.03],[.12,1.42,.02],[.04,1.96,0]],r:[.14,.098,.082,.058,.024],flare:.55},
      {at:[[-.03,.98,-.02],[-.28,1.18,.05],[-.52,1.27,.08]],r:[.046,.034,.014]},{at:[[.08,1.28,0],[.34,1.46,-.05],[.56,1.53,-.06]],r:[.044,.030,.014]},{at:[[.05,1.50,.01],[-.10,1.68,.24]],r:[.034,.014]}],
    lobes:[[-.54,1.33,.08,.32,.40],[-.30,1.38,.02,.24,.42],[.57,1.60,-.06,.33,.40],[.30,1.63,-.04,.25,.42],[-.12,1.78,.26,.29,.42],[.05,2.05,0,.36,.44],[.18,1.90,-.20,.24,.42]]};
  return mixedGrove([{prop:growTree(max,broad),share:.46},{prop:growTree(max,tall),share:.30},{prop:growTree(max,pine),share:.24}]);
}

export interface BushSpot { x:number; y:number; z:number; w:number; h:number; d:number; yaw:number; tint:number }

/** Leafy, wind-touched shrubs drawn in one call; each spot has its own size and hue. */
export function makeBushes(plan:readonly BushSpot[]):THREE.InstancedMesh {
  // A tall thicket is several crowns heaped up, never one shrub stretched skywards
  const spots=plan.flatMap(s=>{
    const tiers=Math.min(3,Math.max(1,Math.round(s.h/Math.max(s.w,s.d)/1.05)));
    if(tiers===1) return [s];
    const h=s.h/tiers*1.35, foot=s.y-s.h*.5;
    return Array.from({length:tiers},(_,k)=>({...s,h,w:s.w*(1.06-.16*k),d:s.d*(1.06-.16*k),
      y:foot+h*.42+k*(s.h-h*.9)/(tiers-1||1), x:s.x+Math.sin(s.yaw*3+k*2.1)*.22*k, z:s.z+Math.cos(s.yaw*5+k*1.7)*.2*k, yaw:s.yaw+k*2.2}));
  });
  // A whole treeline gets a lighter shrub than the few that frame a battle
  const many=spots.length>300;
  const lobes=many?[[0,.0,0,.43],[.25,-.1,.09,.32],[-.24,-.09,-.05,.33]]:[[0,-.04,0,.40],[.24,-.10,.10,.29],[-.25,-.08,.06,.30],[.05,-.12,.25,.28],[-.06,.12,-.05,.31]];
  const low=performanceProfile().constrained;
  // Neutral greens: the instance tint supplies the hue
  const bush=botanical(1,add=>{
    for(const [x,y,z,r] of lobes) add(new THREE.SphereGeometry(r*.80,many?7:9,many?5:6),0x4a5650,x,y,z);
  });
  const source=bush.meshes[0];
  const geo=addLeafCards(source.geometry,lobes,0x56645c,0xc9d2c0,0xffffd2,many?(low?16:26):low?34:70,many?(low?1.1:.98):low?.9:.72);
  const sway=geo.getAttribute('aLeaf') as THREE.BufferAttribute, pos=geo.getAttribute('position');
  for(let i=0;i<sway.count;i++) sway.setX(i,sway.getX(i)*.55+Math.max(0,pos.getY(i))*.12);
  const mesh=new THREE.InstancedMesh(geo,leafMaterial(source.material as THREE.MeshStandardMaterial),spots.length);
  const o=new THREE.Object3D(),c=new THREE.Color();
  spots.forEach((s,i)=>{
    o.position.set(s.x,s.y,s.z);o.rotation.y=s.yaw;o.scale.set(s.w,s.h,s.d);o.updateMatrix();
    mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,c.set(s.tint));
  });
  mesh.computeBoundingSphere();
  mesh.name='leafy-bushes';
  return mesh;
}

/** Snow-laden fir: drooping needle tiers, white wherever they face the sky. */
export function makePines(max:number,needles=0x28645b,trunk=0x65422e):InstancedProp {
  const lobes:number[][]=[];
  // Whorls of boughs, each tier narrower than the one below and hanging a little at its tips
  for(let i=0;i<8;i++){
    const u=i/7,y=.40+u*1.78,r=.60*(1-u)**.85+.07,n=i<3?6:i<6?5:3;
    for(let j=0;j<n;j++){const a=j/n*Math.PI*2+i*.77;lobes.push([Math.cos(a)*r*.62,y-r*.16,Math.sin(a)*r*.62,r*.40+.03,.42]);}
    lobes.push([0,y+.05,0,r*.46+.03,.7]);
  }
  lobes.push([0,2.34,0,.075,2.2]);
  return growTree(max,{limbs:[{at:[[0,-.04,0],[.02,.7,0],[0,2.2,0]],r:[.13,.09,.02],flare:.5}],lobes,cards:[120,150,380],size:1.08,
    bark:trunk,shade:mixColor(needles,0x0c2a30,.45),mid:mixColor(needles,0xdceaf2,.30),light:0xffffff,spray:'needle',tiered:true});
}

export { makeMountainRange } from './Ridgeline';

/**
 * A true-3D cloud sea for Sacred Peak. It occupies only the sky tiles along
 * both sides of the ridge, stays below eye level, and has no camera blocker so
 * the summit cast and the player's route remain unobstructed.
 */
export function makeSacredPeakCloudSea(width: number, depth: number): {
  group: THREE.Group;
  update(t: number): void;
} {
  const group = new THREE.Group();
  group.name = 'sacred-peak-cloud-sea';
  const cloudMaterial = new THREE.MeshToonMaterial({
    color: 0xf5f8ff,
    gradientMap: toonRamp(),
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  });
  const mistMaterial = new THREE.MeshBasicMaterial({
    color: 0xdcecff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // A thin mist floor ties the individual cloud masses into a continuous sea.
  for (const x of [2.35, width - 2.35]) {
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(4.7, depth), mistMaterial);
    mist.rotation.x = -Math.PI / 2;
    mist.position.set(x, -0.16, depth / 2);
    mist.renderOrder = -2;
    group.add(mist);
  }

  const puffGeometry = new THREE.SphereGeometry(1, 14, 9);
  const banks: THREE.Group[] = [];
  const zRows = [2.2, 5.8, 9.6, 14.3, 20.2, 27.1, 34.1, 38.2];
  for (let row = 0; row < zRows.length; row++) {
    for (const side of [-1, 1]) {
      const bank = new THREE.Group();
      const baseX = side < 0 ? 2.15 + (row % 2) * 0.45 : width - 2.15 - (row % 2) * 0.45;
      const baseY = -0.12 + (row % 3) * 0.06;
      bank.position.set(baseX, baseY, zRows[row]);
      bank.userData.baseX = baseX;
      bank.userData.baseY = baseY;
      bank.userData.phase = row * 0.83 + (side > 0 ? 1.7 : 0);

      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(puffGeometry, cloudMaterial);
        const spread = (i - 2.5) * 0.62;
        const scale = 0.72 + ((row * 7 + i * 5) % 6) * 0.09;
        puff.position.set(spread, (i % 3) * 0.13, ((i * 11 + row * 3) % 5 - 2) * 0.28);
        puff.scale.set(scale * 1.45, scale * 0.48, scale * 0.92);
        puff.castShadow = false;
        puff.receiveShadow = false;
        puff.renderOrder = -1;
        bank.add(puff);
      }
      banks.push(bank);
      group.add(bank);
    }
  }

  return {
    group,
    update(t: number) {
      for (const bank of banks) {
        const phase = bank.userData.phase as number;
        bank.position.x = (bank.userData.baseX as number) + Math.sin(t * 0.09 + phase) * 0.12;
        bank.position.y = (bank.userData.baseY as number) + Math.sin(t * 0.18 + phase) * 0.055;
      }
    },
  };
}

/** Rocks / boulders. */
export function makeRocks(max: number, color = 0x8d8578): InstancedProp {
  const source = makeBoulders([{ x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, yaw: 0, tint: 0xffffff }], 'rock');
  const g = source.geometry.scale(0.92, 0.62, 0.74);
  const tone = new THREE.Color(color), paint = g.getAttribute('color');
  for (let i = 0; i < paint.count; i++) paint.setXYZ(i, tone.r, tone.g, tone.b);
  source.dispose();
  return makeInstanced([{ geo: g, mat: source.material as THREE.Material, y: 0.2 }], max);
}

const foliageWindUniform = { value: 0 };

/** Advance the shared GPU vertex wind uniform driving all 3D grass tufts & wildflowers. */
export function advanceFoliageWind(timeSec: number): void {
  foliageWindUniform.value = timeSec;
}

function attachFoliageWindShader(mat: THREE.Material, amplitude = 0.24): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPkWindTime = foliageWindUniform;
    shader.vertexShader =
      'uniform float uPkWindTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 pkAnchor = instanceMatrix[3].xz;
        #else
          vec2 pkAnchor = vec2(0.0);
        #endif
        float pkBend = max(0.0, position.y);
        pkBend = pkBend * pkBend * ${amplitude.toFixed(3)};
        float pkWave = sin(dot(pkAnchor, vec2(0.72, 0.46)) + uPkWindTime * 2.15);
        float pkGust = cos(dot(pkAnchor, vec2(0.31, -0.58)) + uPkWindTime * 1.42) * 0.45;
        transformed.x += pkBend * (pkWave + pkGust);
        transformed.z += pkBend * 0.42 * cos(dot(pkAnchor, vec2(0.54, 0.63)) + uPkWindTime * 1.88);`,
      );
  };
  mat.customProgramCacheKey = () => `pk-foliage-wind-${amplitude.toFixed(3)}`;
}

// Tapered, swept blades are solid from above and bend around the same
// root when the player pushes past, while a zero-CPU GPU wind wave ripples
// continuously across fields like Scarlet & Violet (Switch 2).
export function makeGrassTufts(max:number,tone=0x49b23a,snowy=false):InstancedProp {
  const pos:number[]=[],rgb:number[]=[],idx:number[]=[];
  const base=new THREE.Color(tone);
  const low=performanceProfile().constrained, blades=low?20:38;
  for(let i=0;i<blades;i++) {
    // Slim blades that rise together and arch over near the tip, no two alike
    const a=i*2.399963, x=Math.sin(a), z=Math.cos(a), r=Math.sqrt(i/blades)*.38;
    const vary=.72+((i*53)%17)/17*.5, h=(.80-r*.72)*vary, arch=.07+r*.55+((i*29)%13)/13*.10, wide=(low?.052:.036)*(.8+((i*7)%5)*.1);
    const twist=((i*31)%19)/19*1.2-.6, sx=z*Math.cos(twist)+x*Math.sin(twist), sz=-x*Math.cos(twist)+z*Math.sin(twist);
    const start=pos.length/3, dry=((i*17)%23)/23;
    [[0,0,.85],[.40,.10,1],[.74,.42,.72],[1,1,0]].forEach(([u,bow,w],row)=>{
      const cx=x*(r+arch*bow),cz=z*(r+arch*bow),y=h*(u-.10*bow*u);
      const c=base.clone().lerp(new THREE.Color(0x24543a),.62*(1-u)).multiplyScalar(.40+.95*u);
      c.lerp(new THREE.Color(snowy?0xf4fdff:dry>.8?0xd8c67a:0xb6d65c),(snowy?.86:.42)*u*u);
      for(const side of row===3?[0]:[-1,1]){pos.push(cx+sx*wide*w*side,y,cz+sz*wide*w*side);rgb.push(c.r,c.g,c.b);}
    });
    for(const j of [0,2,1,1,2,3,2,4,3,3,4,5,4,6,5])idx.push(start+j);
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  attachFoliageWindShader(mat, snowy ? 0.16 : 0.25);
  return makeInstanced([{geo,mat,y:0}],max);
}

export function makeFlowers(max:number,petal=0xffcc4a):InstancedProp {
  const inst = botanical(max,add=>{
    for(let i=-1;i<=1;i++){
      const x=.18*i,z=i===0?-.095:.05,h=i===0?.396:.271;
      add(new THREE.CylinderGeometry(.014,.018,h,5),0x41874c,x,h/2,z);
      add(new THREE.OctahedronGeometry(.108).scale(1,.43,.7),0x79b449,x+.067,h*.44,z,.54);
      for(let j=0;j<5;j++){
        const a=j*Math.PI*.4;
        add(new THREE.IcosahedronGeometry(.059).scale(1,.58,1),i===0?0xfff8d9:petal,x+Math.cos(a)*.074,h,z+Math.sin(a)*.074);
      }
      add(new THREE.IcosahedronGeometry(.054),0xffaf35,x,h+.018,z);
    }
  });
  for (const m of inst.meshes) attachFoliageWindShader(m.material as THREE.Material, 0.20);
  return inst;
}

export function mixColor(a: number, b: number, t: number): number {
  const ca = new THREE.Color(a), cb = new THREE.Color(b);
  return ca.lerp(cb, t).getHex();
}

// ── Placed decorative props (single 3D objects pinned to a tile) ─────────────

/** The single four-storey 노스단 headquarters from the original 2D facade.
 *  It deliberately remains one uninterrupted building volume: dark inset
 *  walls, four bands of red windows, a central crimson gate and the two long
 *  faction banners are lifted directly from the painted version. */
/**
 * The Onnuri Pokémon League hall — a 3D reproduction of LeaguePlazaScene's painted
 * hanok palace (drawPalace): a stone woldae platform with a central stair, a dark
 * hall wall fronted by vermilion pillars, dancheong bands, gold-studded double
 * doors, a gilt signboard, and a two-tier (중층) hip roof.
 *
 * It is deliberately built as ONE continuous vertical mass: the second tier is a
 * real clerestory WALL sitting on the lower roof (not a free-floating roof), so the
 * whole thing reads as a single grand hall rather than two stacked buildings.
 * Built to the plot's own width/depth; front (doors) faces +Z toward the courtyard.
 */
export function makeHanokPalace(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const RED_WALL = 0x6e1f1a, PILLAR = 0xb23a2c, STONE = 0xd0c7b3, STONE_DK = 0xbcb29c;
  const ROOF_LO = 0x33524a, ROOF_HI = 0x3a5e53, RIDGE = 0x223833, GOLD = 0xddb24a, DOOR = 0x241208;
  const bodyH = Math.max(3.6, Math.min(5.4, width * 0.24));
  const bodyD = depth * 0.72;
  const frontZ = bodyD / 2;

  // A frustum roof (truncated 4-sided pyramid) so the tier above has a flat top to
  // sit on — the flat top is what ties the two tiers into one building.
  const addRoof = (baseW: number, baseD: number, topRatio: number, h: number, yBottom: number, color: number, ridgeFrac = 0.5) => {
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(topRatio, 1, h, 4), toonMat(color));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(baseW / Math.SQRT2, 1, baseD / Math.SQRT2);
    roof.position.y = yBottom + h / 2;
    g.add(roof);
    const topY = yBottom + h;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(baseW * ridgeFrac, 0.24, 0.34), toonMat(RIDGE));
    ridge.position.set(0, topY - 0.06, 0); g.add(ridge);
    for (const rx of [-baseW * ridgeFrac / 2, baseW * ridgeFrac / 2]) {
      const chimi = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), toonMat(0x1a2a26));
      chimi.position.set(rx, topY, 0); g.add(chimi);
    }
    return topY;
  };
  // A dark wall fronted by vermilion pillars + a dancheong band — the shared look of
  // both storeys, so the clerestory clearly belongs to the same building.
  const addStorey = (w: number, d: number, h: number, yBottom: number, nCol: number) => {
    const fz = d / 2;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(RED_WALL));
    wall.position.y = yBottom + h / 2; g.add(wall);
    for (let i = 0; i <= nCol; i++) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.34), toonMat(PILLAR));
      pillar.position.set(-w / 2 + (w * i) / nCol, yBottom + h / 2, fz + 0.02); g.add(pillar);
    }
    const bandPalette = [0x2b6ea8, 0x2f9c5a, 0xc7402f, 0xe0b24a];
    const segW = (w + 0.4) / 4;
    for (let s = 0; s < 4; s++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.28, 0.12), toonMat(bandPalette[s]));
      band.position.set(-((w + 0.4) / 2) + segW * (s + 0.5), yBottom + h - 0.18, fz + 0.14); g.add(band);
    }
  };

  // Stone platform (woldae) with a lower apron, the hall sits on top.
  const woldaeH = 0.6;
  const apron = new THREE.Mesh(new THREE.BoxGeometry(width + 1.6, 0.34, depth + 1.6), toonMat(STONE_DK));
  apron.position.y = 0.17; g.add(apron);
  const woldae = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, woldaeH, depth + 0.6), toonMat(STONE));
  woldae.position.y = 0.34 + woldaeH / 2; g.add(woldae);
  const platTop = 0.34 + woldaeH;
  // Central staircase down the front.
  for (let s = 0; s < 3; s++) {
    const h = platTop * (1 - s / 3);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 0.5), toonMat(s % 2 ? STONE_DK : STONE));
    step.position.set(0, h / 2, depth / 2 + 0.3 + s * 0.5); g.add(step);
  }

  // First storey (the tall main hall).
  addStorey(width, bodyD, bodyH, platTop, 8);

  // Gold-studded double doors at the centre front of the first storey.
  const doorH = Math.min(2.2, bodyH * 0.62), doorW = 1.9;
  const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.2), toonMat(DOOR));
  door.position.set(0, platTop + doorH / 2, frontZ + 0.12); g.add(door);
  const studMat = toonMat(0xe0b24a);
  for (let yy = 0; yy < 4; yy++) for (const sx of [-0.45, 0.45]) {
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10), studMat);
    stud.rotation.x = Math.PI / 2;
    stud.position.set(sx, platTop + 0.35 + yy * (doorH - 0.5) / 3, frontZ + 0.23); g.add(stud);
  }

  // Lower (skirt) roof — its flat top carries the clerestory.
  const eaveY = platTop + bodyH;
  const loBaseW = width + 2.4, loBaseD = depth + 1.6, loTopRatio = 0.52, loH = 1.4;
  const loTopY = addRoof(loBaseW, loBaseD, loTopRatio, loH, eaveY - 0.25, ROOF_LO, 0.5);

  // Second storey (clerestory) — sits ON the lower roof's flat top, tying the tiers
  // together so the hall reads as a single building.
  const clW = loBaseW * loTopRatio - 0.6, clD = loBaseD * loTopRatio - 0.4, clH = bodyH * 0.44;
  addStorey(clW, clD, clH, loTopY - 0.1, 5);

  // Upper (crowning) roof over the clerestory.
  addRoof(clW + 1.8, clD + 1.4, 0.22, 1.4, loTopY - 0.1 + clH - 0.1, ROOF_HI, 0.42);

  // Signboard (현판) hung on the first storey under the lower eave.
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.16), toonMat(GOLD));
  boardFrame.position.set(0, eaveY + 0.05, frontZ + 0.2); g.add(boardFrame);
  const boardFace = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.66, 0.1), toonMat(0x1b110a));
  boardFace.position.set(0, eaveY + 0.05, frontZ + 0.29); g.add(boardFace);

  return g;
}

/**
 * The Onnuri Pokémon League — a 3D reconstruction of the hall the courtyard paints
 * in 2D (LeaguePlazaScene.drawPalace): stone woldae with a balustrade and a central
 * stair, one continuous vermilion colonnade over a dark wall, gold-studded double
 * doors, a dancheong band under each eave, and two sweeping tiers with upturned
 * eave tips and chimi ridge ornaments.
 *
 * It replaces the shared `hanok-palace` here for one reason: EVERY piece is built
 * symmetrically about x = 0 and spans the full plot width, so the facade is one
 * flat mass. The generic palace sized several of its parts independently, which
 * left one end standing proud of the wall and read as a separate block bolted onto
 * the side of the building.
 *
 * Front (doors) faces +Z toward the courtyard; feet at y = 0.
 */
export function makeOnnuriLeague(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const WALL = 0x6e1f1a, PILLAR = 0xb23a2c, STONE = 0xd0c7b3, STONE_DK = 0xbcb29c, STONE_RAIL = 0xc6bca6;
  const ROOF_LO = 0x2f5048, ROOF_HI = 0x385e54, RIDGE = 0x203530, CHIMI = 0x182824;
  const GOLD = 0xe2b84c, DOOR_DK = 0x241208, DOOR = 0x4e321a, LATTICE = 0xd9c29c;
  const DANCHEONG = [0x2f7a44, 0x2f4f9a, 0xb83636, 0xeae2cf];

  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(color));
    m.position.set(x, y, z); g.add(m); return m;
  };

  // Fill the full building plot cleanly as ONE monumental royal hall (Geunjeongjeon style).
  const bodyW = width;
  const bodyD = Math.max(4.4, depth * 0.90);
  const frontZ = bodyD / 2;
  const bodyH = Math.max(4.4, Math.min(6.0, width * 0.25));

  // ── Two-stage monumental stone Woldae terrace + continuous balustrade + imperial stair ──
  const apronH = 0.38, platH = 0.68;
  box(bodyW + 2.4, apronH, bodyD + 2.0, STONE_DK, 0, apronH / 2, 0);
  box(bodyW + 1.2, platH, bodyD + 1.0, STONE, 0, apronH + platH / 2, 0);
  const platTop = apronH + platH;
  const railZ = (bodyD + 1.0) / 2;
  const stairW = Math.min(4.8, bodyW * 0.24);
  for (const side of [-1, 1]) {
    const runW = (bodyW + 1.2) / 2 - stairW / 2;
    box(runW, 0.38, 0.28, STONE_RAIL, side * (stairW / 2 + runW / 2), platTop + 0.19, railZ);
    box(0.28, 0.38, bodyD + 0.8, STONE_RAIL, side * ((bodyW + 1.2) / 2 - 0.14), platTop + 0.19, 0);
  }
  for (let s = 0; s < 4; s++) {
    const h = platTop * (1 - s / 4);
    box(stairW, h, 0.44, s % 2 ? STONE_DK : STONE_RAIL, 0, h / 2, railZ + 0.22 + s * 0.44);
  }

  // ── Unified full-width Grand Hall body, lattice bays, 11-bay colonnade & dancheong ──
  box(bodyW, bodyH, bodyD, WALL, 0, platTop + bodyH / 2, 0);
  const nCol = 10;
  for (let i = 0; i <= nCol; i++) {
    const px = -bodyW / 2 + (bodyW * i) / nCol;
    box(0.50, bodyH, 0.42, PILLAR, px, platTop + bodyH / 2, frontZ + 0.04);
    box(0.50, bodyH, 0.42, PILLAR, px, platTop + bodyH / 2, -frontZ - 0.04);
    if (i < nCol) {
      const bayMidX = -bodyW / 2 + (bodyW * (i + 0.5)) / nCol;
      if (Math.abs(bayMidX) > 2.2) {
        box((bodyW / nCol) * 0.56, bodyH * 0.46, 0.10, LATTICE, bayMidX, platTop + bodyH * 0.52, frontZ + 0.03);
      }
    }
  }
  const bandY = platTop + bodyH - 0.22;
  const bandW = bodyW / 16;
  for (let i = 0; i < 16; i++) {
    box(bandW * 0.95, 0.34, 0.18, DANCHEONG[i % DANCHEONG.length],
      -bodyW / 2 + bandW * (i + 0.5), bandY, frontZ + 0.16);
  }

  // ── Grand central double throne-hall doors with gold studs ───────────────
  const doorH = Math.min(2.8, bodyH * 0.64), doorW = 2.8;
  box(doorW + 0.44, doorH + 0.30, 0.22, DOOR_DK, 0, platTop + (doorH + 0.30) / 2, frontZ + 0.10);
  for (const side of [-1, 1]) {
    box(doorW / 2 - 0.08, doorH, 0.14, DOOR, side * (doorW / 4 + 0.04), platTop + doorH / 2, frontZ + 0.21);
  }
  const studMat = toonMat(GOLD);
  for (let yy = 0; yy < 4; yy++) for (const sx of [-0.62, 0.62]) {
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), studMat);
    stud.rotation.x = Math.PI / 2;
    stud.position.set(sx, platTop + 0.45 + yy * (doorH - 0.75) / 3, frontZ + 0.29);
    g.add(stud);
  }

  const tier = (baseW: number, baseD: number, topRatio: number, h: number, yBottom: number, color: number) => {
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(topRatio, 1, h, 4), toonMat(color));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(baseW / Math.SQRT2, 1, baseD / Math.SQRT2);
    roof.position.y = yBottom + h / 2;
    g.add(roof);
    const topY = yBottom + h;
    box(baseW * topRatio * 0.94, 0.30, 0.40, RIDGE, 0, topY - 0.04, 0);
    for (const rx of [-1, 1]) {
      box(0.42, 0.52, 0.42, CHIMI, rx * baseW * topRatio * 0.47, topY + 0.18, 0);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, baseD * 0.92), toonMat(color));
      tip.position.set(rx * (baseW / 2 + 0.36), yBottom + 0.36, 0);
      tip.rotation.z = rx * -0.40;
      g.add(tip);
    }
    const segW = baseW / 16;
    for (let i = 0; i < 16; i++) {
      box(segW * 0.93, 0.22, 0.14, DANCHEONG[i % DANCHEONG.length],
        -baseW / 2 + segW * (i + 0.5), yBottom + 0.12, baseD / 2 + 0.05);
    }
    return topY;
  };

  const eaveY = platTop + bodyH;
  const loW = bodyW + 2.6, loD = bodyD + 1.8, loRatio = 0.78, loH = 1.45;
  const loTop = tier(loW, loD, loRatio, loH, eaveY - 0.22, ROOF_LO);

  const clW = bodyW * 0.80, clD = bodyD * 0.78, clH = bodyH * 0.46;
  box(clW, clH, clD, WALL, 0, loTop + clH / 2 - 0.12, 0);
  const clFrontZ = clD / 2;
  for (let i = 0; i <= 8; i++) {
    box(0.42, clH, 0.34, PILLAR, -clW / 2 + (clW * i) / 8, loTop + clH / 2 - 0.12, clFrontZ + 0.03);
  }
  const hiTop = tier(clW + 2.2, clD + 1.5, 0.34, 1.65, loTop + clH - 0.26, ROOF_HI);

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), toonMat(GOLD));
  crest.position.set(0, hiTop + 0.38, 0);
  g.add(crest);

  const boardW = Math.min(5.2, bodyW * 0.26);
  box(boardW, 1.12, 0.18, GOLD, 0, loTop + clH * 0.45, clFrontZ + 0.22);
  box(boardW - 0.36, 0.80, 0.10, 0x1b110a, 0, loTop + clH * 0.45, clFrontZ + 0.32);

  return g;
}

/**
 * A grand northern-capital palace — a wide granite hall raised on a stone woldae,
 * a full front colonnade under a gold cornice, flanking corner towers, and a
 * crowning central pavilion topped with a gold spire. Built entirely from toon
 * primitives (no GLB) so its full majesty renders on every device instead of the
 * flat grey box a disabled/absent landmark GLB falls back to. Front faces +Z;
 * feet at y=0; sized to fill a `width`×`depth` plot.
 */
export function makeGrandPalace(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const GRANITE = 0x6c6f77, GRANITE_DK = 0x53565e, STONE = 0x9297a2, STONE_DK = 0x777b84;
  const ROOF = 0x2e323b, ROOF_HI = 0x3b404a, GOLD = 0xd8b44a, DOOR = 0x181209, NAVY = 0x24314d;
  const bodyD = Math.max(2.6, depth * 0.82);
  const frontZ = bodyD / 2;
  const bodyH = Math.max(4.5, Math.min(6.6, width * 0.26));
  const mesh = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(color));
    m.position.set(x, y, z); g.add(m); return m;
  };

  // ── Woldae (raised stone platform) + apron, with a balustrade and grand stair ──
  mesh(width + 1.8, 0.34, depth + 1.6, STONE_DK, 0, 0.17, 0);
  const platH = 0.8;
  mesh(width + 0.9, platH, depth + 0.9, STONE, 0, 0.34 + platH / 2, 0);
  const platTop = 0.34 + platH;
  for (let i = 0; i <= 12; i++) mesh(0.16, 0.5, 0.16, STONE_DK, -width / 2 + (width * i) / 12, platTop + 0.25, frontZ + 0.55);
  for (let s = 0; s < 4; s++) { const h = platTop * (1 - s / 4); mesh(width * 0.34, h, 0.5, s % 2 ? STONE_DK : STONE, 0, h / 2, frontZ + 0.55 + s * 0.5); }

  // ── Main granite hall with an inset facade ──
  mesh(width * 0.92, bodyH, bodyD, GRANITE, 0, platTop + bodyH / 2, 0);
  mesh(width * 0.7, bodyH * 0.84, 0.2, GRANITE_DK, 0, platTop + bodyH * 0.5, frontZ + 0.02);

  // ── Full front colonnade (fluted columns with bases + capitals) ──
  const nCol = 11;
  for (let i = 0; i < nCol; i++) {
    const cx = -width * 0.44 + width * 0.88 * (i / (nCol - 1));
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, bodyH * 0.9, 12), toonMat(STONE));
    col.position.set(cx, platTop + bodyH * 0.45 + 0.1, frontZ + 0.14); g.add(col);
    mesh(0.76, 0.24, 0.5, STONE_DK, cx, platTop + 0.12, frontZ + 0.14);
    mesh(0.76, 0.26, 0.5, STONE_DK, cx, platTop + bodyH * 0.9, frontZ + 0.14);
  }
  // Entablature beam + gold cornice crowning the columns.
  mesh(width * 0.94, 0.5, bodyD + 0.4, GRANITE_DK, 0, platTop + bodyH + 0.05, 0);
  mesh(width * 0.97, 0.16, bodyD + 0.55, GOLD, 0, platTop + bodyH + 0.33, 0);

  // ── Wide low hip roof over the hall ──
  const roofBase = platTop + bodyH + 0.42;
  g.add(hipRoof(width * 1.0, bodyD + 1.3, 1.4, roofBase, ROOF));

  // ── Flanking corner towers (grand wide silhouette) ──
  for (const sx of [-1, 1]) {
    const tx = sx * width * 0.42, tw = Math.max(1.4, width * 0.1), tH = bodyH * 1.28;
    mesh(tw, tH, bodyD * 0.72, GRANITE, tx, platTop + tH / 2, 0);
    mesh(tw + 0.3, 0.14, bodyD * 0.72 + 0.3, GOLD, tx, platTop + tH, 0);
    g.add(hipRoof(tw + 1.0, bodyD * 0.72 + 0.8, 1.0, platTop + tH, ROOF_HI));
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 6), toonMat(GOLD));
    fin.position.set(tx, platTop + tH + 1.15, 0); g.add(fin);
  }

  // ── Crowning central pavilion + grand gold spire ──
  const pavW = width * 0.34, pavD = bodyD * 0.82, pavH = bodyH * 0.62;
  const pavBase = roofBase + 0.9;
  mesh(pavW, pavH, pavD, GRANITE, 0, pavBase + pavH / 2, 0);
  mesh(pavW * 0.8, pavH * 0.5, 0.16, NAVY, 0, pavBase + pavH * 0.55, pavD / 2 + 0.02);
  g.add(hipRoof(pavW + 1.6, pavD + 1.2, 1.5, pavBase + pavH, ROOF_HI));
  const spireBase = pavBase + pavH + 1.5;
  mesh(0.5, 0.5, 0.5, GOLD, 0, spireBase + 0.1, 0);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.28, 1.6, 8), toonMat(GOLD));
  spire.position.set(0, spireBase + 1.0, 0); g.add(spire);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), toonMat(GOLD));
  orb.position.set(0, spireBase + 1.95, 0); g.add(orb);

  // ── Grand central doorway (gold frame + studded doors) + banners + signboard ──
  const doorH = Math.min(2.6, bodyH * 0.6), doorW = 2.0;
  mesh(doorW + 0.4, doorH + 0.4, 0.16, GOLD, 0, platTop + (doorH + 0.4) / 2, frontZ + 0.16);
  mesh(doorW, doorH, 0.2, DOOR, 0, platTop + doorH / 2, frontZ + 0.22);
  const studMat = toonMat(GOLD);
  for (let yy = 0; yy < 5; yy++) for (const sx of [-0.5, 0.5]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10), studMat);
    s.rotation.x = Math.PI / 2; s.position.set(sx, platTop + 0.4 + yy * (doorH - 0.6) / 4, frontZ + 0.33); g.add(s);
  }
  for (const sx of [-1, 1]) {
    const bx = sx * doorW * 1.15;
    mesh(0.5, doorH * 1.1, 0.1, NAVY, bx, platTop + doorH * 0.6, frontZ + 0.2);
    mesh(0.5, 0.24, 0.12, GOLD, bx, platTop + doorH * 1.12, frontZ + 0.22);
  }
  mesh(3.2, 0.8, 0.16, GOLD, 0, platTop + doorH + 0.6, frontZ + 0.2);
  mesh(2.9, 0.56, 0.1, 0x1b120a, 0, platTop + doorH + 0.6, frontZ + 0.29);

  return g;
}

/**
 * A coastal palm tree — a gently leaning tan trunk with segment rings and a crown
 * of drooping green fronds (with a couple of coconuts). Toon-styled, feet at y=0.
 * Suits seaside cities like Parangpo. Vary `seed` so a row of palms isn't identical.
 */
export function makePalmTree(seed = 0): THREE.Group {
  const g = new THREE.Group();
  const rnd = (n: number) => ((Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  const trunkH = 2.6 + rnd(1) * 0.9;
  const lean = (rnd(2) - 0.5) * 0.5;
  const trunkMat = toonMat(0xb08a4a);
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.16 - t * 0.05, 0.2 - t * 0.05, trunkH / segs + 0.04, 8), trunkMat);
    seg.position.set(lean * t * trunkH * 0.4, (i + 0.5) * (trunkH / segs), 0);
    seg.rotation.z = -lean * 0.5;
    g.add(seg);
  }
  const topX = lean * trunkH * 0.4, topY = trunkH;
  // Coconuts clustered under the crown.
  const nutMat = toonMat(0x5a3a1e);
  for (const a of [0.3, -0.5, 1.4]) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), nutMat);
    nut.position.set(topX + Math.cos(a) * 0.22, topY - 0.15, Math.sin(a) * 0.22);
    g.add(nut);
  }
  // Crown: arched midribs carrying paired leaflets that shorten toward the tip and
  // hang a little lower each step, merged into one mesh.
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const deep = new THREE.Color(0x2b7440), lit = new THREE.Color(0x86b64c), c = new THREE.Color();
  const nFronds = 11, steps = 13;
  for (let i = 0; i < nFronds; i++) {
    const a = (i / nFronds) * Math.PI * 2 + rnd(i + 3) * 0.4;
    const reach = 1.35 + rnd(i + 20) * 0.35, rise = i % 2 ? 0.62 : 0.28;
    const dx = Math.cos(a), dz = Math.sin(a);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, r = reach * t;
      const y = topY + 0.05 + rise * Math.sin(t * 1.9) - 0.95 * t * t;
      const len = 0.42 * Math.sin(Math.min(1, t * 1.25 + 0.18) * Math.PI * 0.86) + 0.07;
      for (const side of [-1, 1]) {
        const b = pos.length / 3;
        const bx = topX + dx * r, bz = dz * r, w = 0.055;
        // Leaflet: rib edge, rib edge, then a tip swept forward and down
        pos.push(bx - dx * w, y, bz - dz * w, bx + dx * w, y - 0.01, bz + dz * w,
          bx + dx * len * 0.55 - dz * side * len, y - len * (0.30 + 0.35 * t), bz + dz * len * 0.55 + dx * side * len);
        idx.push(b, b + 1, b + 2);
        c.copy(deep).lerp(lit, 0.2 + 0.55 * t + 0.2 * rnd(i * 31 + k));
        col.push(c.r * 0.78, c.g * 0.78, c.b * 0.78, c.r * 0.78, c.g * 0.78, c.b * 0.78, c.r, c.g, c.b);
      }
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  crown.setIndex(idx);
  crown.computeVertexNormals();
  g.add(new THREE.Mesh(crown, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 })));
  return g;
}

/** A hip roof (truncated wide pyramid) sized to a footprint, apex at the centre. */
function hipRoof(w: number, d: number, h: number, yBottom: number, color: number): THREE.Mesh {
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1, h, 4), toonMat(color));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.SQRT2, 1, d / Math.SQRT2);
  roof.position.y = yBottom + h / 2;
  return roof;
}

/**
 * Recognizable Pokémon Center — cream hall, red hip roof, white cross, glass front
 * doors. Used as the everywhere-safe procedural building (e.g. the GLB is disabled
 * on mobile to protect the GPU), so the Center is never an unmarked grey box.
 * Front faces +Z toward the street.
 */
export function makePokemonCenter(width: number, depth: number, doorOffsetX = 0): THREE.Group {
  const g = new THREE.Group();
  const h = Math.max(3.15, Math.min(4.45, Math.min(width, depth) * 0.84));
  const frontZ = depth / 2;
  const doorX = Math.max(-width * 0.28, Math.min(width * 0.28, doorOffsetX));

  const stoneMat = toonMat(0x938d80);
  const plasterMat = toonMat(0xf5ebda);
  const wainscotMat = toonMat(0x825330);
  const timberMat = toonMat(0x5e3a20);
  const roofCrimson = 0xa8382c;
  const goldMat = toonMat(0xe2b44e);
  const shojiMat = new THREE.MeshBasicMaterial({ color: 0xffe6a6 });

  // River-stone plinth + warm hinoki plaster hall + cedar wainscot & corner posts
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.20, 0.24, depth + 0.20), stoneMat);
  plinth.position.y = 0.12; g.add(plinth);
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), plasterMat);
  body.position.y = 0.24 + h / 2; g.add(body);
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, h * 0.28, depth + 0.04), wainscotMat);
  wainscot.position.y = 0.24 + h * 0.14; g.add(wainscot);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.16, h + 0.04, 0.16), timberMat);
      pil.position.set(sx * (width / 2 - 0.05), 0.24 + h / 2, sz * (depth / 2 - 0.05));
      g.add(pil);
    }
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.11, depth + 0.08), timberMat);
  topBeam.position.y = 0.24 + h * 0.96; g.add(topBeam);

  // Sweeping Hisui Medical Relief vermilion-terracotta hip roof + gold ridge finial
  const roofH = Math.min(1.68, width * 0.35);
  g.add(hipRoof(width + 0.72, depth + 0.72, roofH, 0.24 + h, roofCrimson));
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), goldMat);
  finial.position.set(0, 0.24 + h + roofH + 0.08, 0); g.add(finial);

  // Handcrafted Hisui Poké Ball healing emblem & vermilion noren header over doorway
  const ballSign = makePokeBallProp();
  ballSign.scale.setScalar(1.45);
  ballSign.position.set(doorX, 0.24 + h * 0.69, frontZ + 0.14);
  g.add(ballSign);

  const doorW = Math.min(1.52, width * 0.30), doorH = Math.max(1.52, h * 0.48);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.56, 0.11, 0.38), toonMat(roofCrimson));
  canopy.position.set(doorX, 0.24 + doorH + 0.14, frontZ + 0.16); g.add(canopy);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.16, doorH + 0.08, 0.10), timberMat);
  frame.position.set(doorX, 0.24 + (doorH + 0.08) / 2, frontZ + 0.03); g.add(frame);
  for (const s of [-1, 1]) {
    const leafW = doorW / 2 - 0.03;
    const lx = doorX + s * (doorW / 4 + 0.005);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.04, 0.08), wainscotMat);
    leaf.position.set(lx, 0.24 + doorH / 2, frontZ + 0.05);
    const shoji = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.10, doorH * 0.58, 0.09), shojiMat);
    shoji.position.set(lx, 0.24 + doorH * 0.58, frontZ + 0.055);
    g.add(leaf, shoji);
  }
  const noren = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.06, 0.26, 0.05), toonMat(0xc83e2e));
  noren.position.set(doorX, 0.24 + doorH - 0.12, frontZ + 0.11); g.add(noren);

  // Warm glowing shoji lattice windows & hanging paper lanterns
  const winW = width * 0.17, winH = h * 0.26;
  for (const baseSx of [-width * 0.33, width * 0.33]) {
    const sx = Math.abs(baseSx - doorX) < (doorW / 2 + winW / 2 + 0.14)
      ? (baseSx < 0 ? Math.max(-width * 0.41, doorX - doorW / 2 - winW / 2 - 0.15) : Math.min(width * 0.41, doorX + doorW / 2 + winW / 2 + 0.15))
      : baseSx;
    if (Math.abs(sx) + winW / 2 <= width * 0.47) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.08, winH + 0.08, 0.09), timberMat);
      wf.position.set(sx, 0.24 + h * 0.54, frontZ + 0.04);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.10), shojiMat);
      wg.position.set(sx, 0.24 + h * 0.54, frontZ + 0.05);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, winH, 0.11), timberMat);
      bar.position.set(sx, 0.24 + h * 0.54, frontZ + 0.055);
      g.add(wf, wg, bar);
    }
  }
  return g;
}

/**
 * Hisui General Store & Craftworks (프렌들리숍 / 공작 상점) — stone plinth, warm
 * plaster & dark cedar framing, Survey-indigo giwa hip roof, 3-panel indigo noren
 * curtains with golden emblems, and warm glowing shoji lattice doors. Front faces +Z.
 */
export function makePokeMart(width: number, depth: number, doorOffsetX = 0): THREE.Group {
  const g = new THREE.Group();
  const h = Math.max(3.15, Math.min(4.45, Math.min(width, depth) * 0.84));
  const frontZ = depth / 2;
  const doorX = Math.max(-width * 0.28, Math.min(width * 0.28, doorOffsetX));

  const stoneMat = toonMat(0x8e887b);
  const plasterMat = toonMat(0xefe2c8);
  const wainscotMat = toonMat(0x7c4e2d);
  const timberMat = toonMat(0x57351d);
  const roofIndigo = 0x2c4b68;
  const norenIndigo = toonMat(0x233b64);
  const goldMat = toonMat(0xe6b84e);
  const shojiMat = new THREE.MeshBasicMaterial({ color: 0xffe5a4 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.20, 0.24, depth + 0.20), stoneMat);
  plinth.position.y = 0.12; g.add(plinth);
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), plasterMat);
  body.position.y = 0.24 + h / 2; g.add(body);
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, h * 0.28, depth + 0.04), wainscotMat);
  wainscot.position.y = 0.24 + h * 0.14; g.add(wainscot);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.16, h + 0.04, 0.16), timberMat);
      pil.position.set(sx * (width / 2 - 0.05), 0.24 + h / 2, sz * (depth / 2 - 0.05));
      g.add(pil);
    }
  }

  const roofH = Math.min(1.68, width * 0.35);
  g.add(hipRoof(width + 0.72, depth + 0.72, roofH, 0.24 + h, roofIndigo));

  // Traditional wooden guild plaque with brushed-gold trim
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.48, 0.11), timberMat);
  signBoard.position.set(0, 0.24 + h * 0.78, frontZ + 0.08);
  const signFace = new THREE.Mesh(new THREE.BoxGeometry(width * 0.50, 0.36, 0.12), goldMat);
  signFace.position.set(0, 0.24 + h * 0.78, frontZ + 0.085);
  g.add(signBoard, signFace);

  const doorW = Math.min(1.52, width * 0.30), doorH = Math.max(1.52, h * 0.48);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.68, 0.10, 0.44), toonMat(roofIndigo));
  awning.position.set(doorX, 0.24 + doorH + 0.16, frontZ + 0.18);
  awning.rotation.x = 0.16;
  g.add(awning);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.16, doorH + 0.08, 0.10), timberMat);
  frame.position.set(doorX, 0.24 + (doorH + 0.08) / 2, frontZ + 0.03); g.add(frame);
  for (const s of [-1, 1]) {
    const leafW = doorW / 2 - 0.03;
    const lx = doorX + s * (doorW / 4 + 0.005);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.04, 0.08), wainscotMat);
    leaf.position.set(lx, 0.24 + doorH / 2, frontZ + 0.05);
    const shoji = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.10, doorH * 0.56, 0.09), shojiMat);
    shoji.position.set(lx, 0.24 + doorH * 0.58, frontZ + 0.055);
    g.add(leaf, shoji);
  }
  // 3-panel Survey Indigo Noren curtains
  for (const idx of [-1, 0, 1]) {
    const panelW = doorW / 3 - 0.04;
    const nx = doorX + idx * (doorW / 3);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.30, 0.045), norenIndigo);
    panel.position.set(nx, 0.24 + doorH - 0.13, frontZ + 0.12);
    const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), goldMat);
    crest.rotation.x = Math.PI / 2;
    crest.position.set(nx, 0.24 + doorH - 0.13, frontZ + 0.125);
    g.add(panel, crest);
  }

  const winW = width * 0.17, winH = h * 0.26;
  for (const baseSx of [-width * 0.33, width * 0.33]) {
    const sx = Math.abs(baseSx - doorX) < (doorW / 2 + winW / 2 + 0.14)
      ? (baseSx < 0 ? Math.max(-width * 0.41, doorX - doorW / 2 - winW / 2 - 0.15) : Math.min(width * 0.41, doorX + doorW / 2 + winW / 2 + 0.15))
      : baseSx;
    if (Math.abs(sx) + winW / 2 <= width * 0.47) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.08, winH + 0.08, 0.09), timberMat);
      wf.position.set(sx, 0.24 + h * 0.54, frontZ + 0.04);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.10), shojiMat);
      wg.position.set(sx, 0.24 + h * 0.54, frontZ + 0.05);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, winH, 0.11), timberMat);
      bar.position.set(sx, 0.24 + h * 0.54, frontZ + 0.055);
      g.add(wf, wg, bar);
    }
  }
  return g;
}

/**
 * Bespoke 3D Waterfall City Town Hall (폭포시티 마을회관) — warm ivory-plaster &
 * seasoned timber civic hall crowned by a celadon-slate giwa hip roof, central
 * clock-gable dormer, colonnade porch, civic noticeboard and flush double doors.
 */
export function makeTownHall(width: number, depth: number, doorOffsetX = 0): THREE.Group {
  const g = new THREE.Group();
  const h = Math.max(3.3, Math.min(4.5, Math.min(width, depth) * 0.88));
  const frontZ = depth / 2;
  const doorX = Math.max(-width * 0.26, Math.min(width * 0.26, doorOffsetX));

  const stoneMat = toonMat(0xc2bab0);
  const wallMat = toonMat(0xf3ead8);
  const timberMat = toonMat(0x6e472b);
  const roofColor = 0x2f5d50;
  const roofMat = toonMat(roofColor);
  const goldMat = toonMat(0xd9ab42);
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xa6e4ff });
  const warmGlassMat = new THREE.MeshBasicMaterial({ color: 0xffe8b3 });

  // Stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, 0.22, depth + 0.22), stoneMat);
  plinth.position.y = 0.11;
  g.add(plinth);

  // Main civic hall body + corner timber pilasters
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), wallMat);
  body.position.y = 0.22 + h / 2;
  g.add(body);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.16, h + 0.04, 0.16), timberMat);
      pil.position.set(sx * (width / 2 - 0.05), 0.22 + h / 2, sz * (depth / 2 - 0.05));
      g.add(pil);
    }
  }
  const midBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.10, depth + 0.08), timberMat);
  midBeam.position.y = 0.22 + h * 0.96;
  g.add(midBeam);

  // Celadon-slate Korean civic hipped giwa roof + central clock gable
  const roofH = Math.min(1.38, width * 0.30);
  g.add(hipRoof(width + 0.68, depth + 0.68, roofH, 0.22 + h, roofColor));

  const dormerW = Math.min(1.5, width * 0.34), dormerH = 0.76;
  const dormer = new THREE.Mesh(new THREE.BoxGeometry(dormerW, dormerH, 0.65), wallMat);
  dormer.position.set(0, 0.22 + h + dormerH * 0.45, frontZ - 0.15);
  g.add(dormer);
  g.add( (() => {
    const dr = hipRoof(dormerW + 0.34, 0.95, 0.38, 0.22 + h + dormerH * 0.84, roofColor);
    dr.position.z = frontZ - 0.15;
    return dr;
  })() );
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 18), goldMat);
  clockRim.rotation.x = Math.PI / 2;
  clockRim.position.set(0, 0.22 + h + dormerH * 0.48, frontZ + 0.19);
  g.add(clockRim);
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.09, 18), toonMat(0xfcf8ee));
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(0, 0.22 + h + dormerH * 0.48, frontZ + 0.195);
  g.add(clockFace);
  const handV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), timberMat);
  handV.position.set(0, 0.22 + h + dormerH * 0.52, frontZ + 0.245);
  const handH = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.03), timberMat);
  handH.position.set(0.04, 0.22 + h + dormerH * 0.48, frontZ + 0.245);
  g.add(handV, handH);

  // Welcoming front timber portico & double civic doors
  const doorW = Math.min(1.36, width * 0.28), doorH = h * 0.48;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.66, 0.11, 0.48), roofMat);
  canopy.position.set(doorX, 0.22 + doorH + 0.16, frontZ + 0.20);
  g.add(canopy);
  for (const s of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, doorH + 0.14, 10), timberMat);
    col.position.set(doorX + s * (doorW / 2 + 0.22), 0.22 + (doorH + 0.14) / 2, frontZ + 0.34);
    g.add(col);
  }
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.14, doorH + 0.08, 0.10), timberMat);
  doorFrame.position.set(doorX, 0.22 + (doorH + 0.08) / 2, frontZ + 0.03);
  g.add(doorFrame);
  for (const s of [-1, 1]) {
    const leafW = doorW / 2 - 0.025;
    const lx = doorX + s * (doorW / 4 + 0.005);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.04, 0.08), timberMat);
    leaf.position.set(lx, 0.22 + doorH / 2, frontZ + 0.05);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.10, doorH * 0.56, 0.09), warmGlassMat);
    pane.position.set(lx, 0.22 + doorH * 0.58, frontZ + 0.055);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.05), goldMat);
    handle.position.set(doorX + s * 0.07, 0.22 + doorH * 0.45, frontZ + 0.10);
    g.add(leaf, pane, handle);
  }
  const signPlaque = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.85, 0.22, 0.08), timberMat);
  signPlaque.position.set(doorX, 0.22 + doorH + 0.36, frontZ + 0.06);
  const signTrim = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.76, 0.13, 0.09), goldMat);
  signTrim.position.set(doorX, 0.22 + doorH + 0.36, frontZ + 0.065);
  g.add(signPlaque, signTrim);

  // Symmetrical mullioned windows flanking the entrance
  const winW = width * 0.18, winH = h * 0.28;
  for (const s of [-1, 1]) {
    const wx = s * width * 0.33;
    if (Math.abs(wx - doorX) < doorW / 2 + winW / 2 + 0.15) continue;
    const wf = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.08, winH + 0.08, 0.09), timberMat);
    wf.position.set(wx, 0.22 + h * 0.54, frontZ + 0.03);
    const wg = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.10), glassMat);
    wg.position.set(wx, 0.22 + h * 0.54, frontZ + 0.04);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, winH, 0.11), timberMat);
    bar.position.set(wx, 0.22 + h * 0.54, frontZ + 0.045);
    g.add(wf, wg, bar);
  }

  return g;
}

export function makeNosdanHQ(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const height = Math.max(5.2, Math.min(7.2, width * 0.36));
  const frontZ = depth / 2;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    toonMat(0x22222e),
  );
  body.position.y = height / 2;
  g.add(body);

  // Slightly raised front panel reproduces the lighter inset rectangle in the
  // 2D building while giving the facade real depth.
  const inset = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.48, height - 0.38, 0.16),
    toonMat(0x303040),
  );
  inset.position.set(0, height / 2 - 0.02, frontZ + 0.09);
  g.add(inset);

  // Four floors, separated by the same dark horizontal storey lines.
  const floorH = height / 4;
  for (let floor = 1; floor < 4; floor++) {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.42, 0.1, 0.22),
      toonMat(0x14141c),
    );
    band.position.set(0, floor * floorH, frontZ + 0.19);
    g.add(band);
  }

  // Three red-lit windows on every floor, matching the original sprite.
  const glow = new THREE.MeshBasicMaterial({ color: 0xff5a6a });
  const windowW = Math.min(1.18, width * 0.075);
  const windowH = Math.min(0.52, floorH * 0.38);
  for (let floor = 0; floor < 4; floor++) {
    const y = floor * floorH + floorH * 0.62;
    for (const x of [-width * 0.2, 0, width * 0.2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(windowW, windowH, 0.12), glow);
      win.position.set(x, y, frontZ + 0.23);
      g.add(win);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(windowW + 0.16, 0.08, 0.18), toonMat(0x161620));
      sill.position.set(x, y - windowH / 2 - 0.07, frontZ + 0.24);
      g.add(sill);
    }
  }

  // Central entrance aligned with the map's single walkable gate tile.
  const doorW = Math.min(2.0, width * 0.15);
  const doorH = Math.min(2.1, height * 0.34);
  const gate = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.22), toonMat(0x5a1024));
  gate.position.set(0, doorH / 2, frontZ + 0.25);
  g.add(gate);
  const gateInset = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.26, doorH - 0.22, 0.1), toonMat(0x8a1a34));
  gateInset.position.set(0, doorH / 2, frontZ + 0.39);
  g.add(gateInset);

  // The two crimson vertical banners and gold round emblems are the strongest
  // identifying marks in the existing 2D art.
  for (const x of [-width * 0.42, width * 0.42]) {
    const bannerH = height - 0.58;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.36, width * 0.035), bannerH, 0.1),
      toonMat(0x8a1020),
    );
    banner.position.set(x, height / 2, frontZ + 0.27);
    g.add(banner);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16), toonMat(0xffd24a));
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(x, height / 2, frontZ + 0.36);
    g.add(emblem);
  }

  // One flat roof and parapet complete the single-building silhouette.
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.32, 0.22, depth + 0.32), toonMat(0x111119));
  roof.position.y = height + 0.11;
  g.add(roof);
  const base = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, 0.18, depth + 0.18), toonMat(0x171720));
  base.position.y = 0.09;
  g.add(base);

  return g;
}

/**
 * Bespoke Ice-type Gym — the Frostbell Gym of Seorae (서리종 체육관). A pale
 * glacier-blue hall crowned by a translucent crystal spire and flanked by
 * ice-shard towers, with a great golden frost-bell hung above glowing cyan
 * doors and icicles dripping from the eaves. Procedural (like the Nosdan HQ and
 * the two palaces) so it always reads as a proper ice gym on every device,
 * never a flat grey fallback box. Front faces +Z toward the street.
 */
export function makeFrostGym(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const h = Math.max(4.0, Math.min(5.6, Math.min(width, depth) * 0.94));
  const frontZ = depth / 2;
  const ICE = 0xcfe8f5, ICE_DEEP = 0x7fb4d4, ICE_GLASS = 0x9fd8f0, GOLD = 0xe8c34a;

  // Frozen plinth the whole hall sits on.
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.4, depth + 0.4), toonMat(0x9fc6dc));
  plinth.position.y = 0.2; g.add(plinth);

  // Main glacier-blue hall.
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), toonMat(ICE));
  body.position.y = h / 2 + 0.4; g.add(body);

  // Deep-blue corner pilasters give the facade some crystalline structure.
  for (const sx of [-width / 2 + 0.25, width / 2 - 0.25]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 0.5), toonMat(ICE_DEEP));
    col.position.set(sx, h / 2 + 0.4, frontZ - 0.25); g.add(col);
  }

  // Eave band + a row of hanging icicles across the front.
  const eave = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.26, depth + 0.4), toonMat(ICE_DEEP));
  eave.position.y = h + 0.4; g.add(eave);
  for (let i = 0; i < 6; i++) {
    const icicle = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.35 + (i % 3) * 0.18, 6),
      toonMat(0xdff4ff, { transparent: true, opacity: 0.9 }),
    );
    icicle.rotation.x = Math.PI;   // point the tip downward
    icicle.position.set(-width / 2 + 0.5 + i * (width - 1) / 5, h + 0.26, frontZ + 0.04);
    g.add(icicle);
  }

  // Great translucent crystal spire crowning the hall.
  const spireH = Math.min(3.4, width * 0.5);
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.6, spireH, 4),
    toonMat(ICE_GLASS, { transparent: true, opacity: 0.8 }),
  );
  spire.rotation.y = Math.PI / 4;
  spire.position.y = h + 0.53 + spireH / 2; g.add(spire);
  const spireTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), toonMat(0xeafbff, { transparent: true, opacity: 0.95 }));
  spireTip.position.y = h + 0.53 + spireH + 0.2; g.add(spireTip);

  // Flanking ice-shard towers.
  for (const sx of [-width * 0.42, width * 0.42]) {
    const shardH = h * 0.95;
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(0.6, shardH, 5),
      toonMat(0xafe0f5, { transparent: true, opacity: 0.85 }),
    );
    shard.position.set(sx, 0.4 + shardH / 2, frontZ - 0.5); g.add(shard);
  }

  // Glowing cyan windows either side of the door.
  const glow = new THREE.MeshBasicMaterial({ color: 0x7fefff });
  for (const sx of [-width * 0.29, width * 0.29]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(width * 0.15, h * 0.34, 0.12), glow);
    win.position.set(sx, h * 0.55 + 0.4, frontZ + 0.06); g.add(win);
  }

  // Icy entrance.
  const doorW = Math.min(1.8, width * 0.26), doorH = h * 0.5;
  const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.14), toonMat(0x274a5e));
  door.position.set(0, doorH / 2 + 0.4, frontZ + 0.07); g.add(door);
  const doorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(doorW - 0.24, doorH - 0.22, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x4a86a6 }),
  );
  doorGlow.position.set(0, doorH / 2 + 0.4, frontZ + 0.13); g.add(doorGlow);

  // The gym's emblem — a great golden frost-bell hung on a beam over the door.
  const yBell = doorH + 0.4 + 0.55;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.7, 0.18, 0.3), toonMat(0x6b4a2c));
  beam.position.set(0, yBell + 0.34, frontZ + 0.26); g.add(beam);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.52, 14), toonMat(GOLD));
  bell.position.set(0, yBell, frontZ + 0.26); g.add(bell);
  const bellCrown = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), toonMat(GOLD));
  bellCrown.position.set(0, yBell + 0.28, frontZ + 0.26); g.add(bellCrown);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), toonMat(0x8a6a2a));
  clapper.position.set(0, yBell - 0.3, frontZ + 0.26); g.add(clapper);

  return g;
}

/** Snow-dusted alpine pine: a trunk under three stacked needle tiers, each
 *  capped with a little snow cone — a true 3D version of the town's 2D pines. */
export function makePineTree(): THREE.Group {
  const g = new THREE.Group();
  const pine=makePines(1);
  pine.place(0,0,.93,0);
  pine.finalize();
  g.add(...pine.meshes);
  return g;
}

/** Korean stone lantern (석등): a stacked stone post topped by a warm glowing
 *  light box under a hip roof — the light uses an unlit bright material so it
 *  reads as lit without a per-lantern point light (mobile-friendly). */
export function makeStoneLantern(): THREE.Group {
  const g = new THREE.Group();
  const stone = 0x9a978f, dark = 0x7a776f;
  const add = (mesh: THREE.Mesh, y: number) => { mesh.position.y = y; g.add(mesh); };
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.16, 6), toonMat(dark)), 0.08);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 6), toonMat(stone)), 0.42);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.08, 6), toonMat(dark)), 0.71);
  // Glowing light chamber (driven by ThreeStage time-of-day lighting).
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd680,
    emissive: 0xffcf6e,
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0,
  });
  lanternGlowMat.userData.dioramaLamp = true;
  add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), lanternGlowMat), 0.9);
  add(new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 6), toonMat(stone)), 1.14);
  add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), toonMat(dark)), 1.29);
  return g;
}

/** A hand-placed coastal boulder cluster. Unlike the broad colour-based terrain
 * classifier, this only appears where a scene has an authored rock tile. */
export function makeScenicRock(): THREE.Group {
  const g = new THREE.Group();
  const rocks = makeRocks(3, 0x817a70);
  rocks.place(0, 0, 1.25, 0.25);
  rocks.place(-0.28, 0.18, 0.62, 1.4);
  rocks.place(0.3, 0.2, 0.48, 2.2);
  rocks.finalize();
  g.add(...rocks.meshes);
  return g;
}

/** One lush broadleaf tree for authored parks and forest towns. */
export function makeForestTree(): THREE.Group {
  const g = new THREE.Group();
  const trees = makeTrees(1, 0x3f9345, 0x604329);
  trees.place(0, 0, 1.2, 0);
  trees.finalize();
  g.add(...trees.meshes);
  return g;
}

/** A compact flower bed that keeps the underlying walkable tile natural green. */
export function makeFlowerBed(): THREE.Group {
  const g = new THREE.Group();
  const pink = makeFlowers(2, 0xf27fc2);
  pink.place(-0.18, 0, 1.05, 0.2);
  pink.place(0.2, 0.08, 0.9, 1.2);
  pink.finalize();
  g.add(...pink.meshes);
  return g;
}

/** Bioluminescent woodland mushrooms. MeshBasic caps remain softly luminous
 * without adding expensive point lights on mobile. */
export function makeGlowPlants(): THREE.Group {
  const g = new THREE.Group();
  const stemMat = toonMat(0xb8e7d1);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x70f5cf });
  for (const [x, z, s] of [[-0.22, 0.08, 1], [0.18, -0.08, 0.72], [0.04, 0.22, 0.55]] as [number, number, number][]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * s, 0.05 * s, 0.28 * s, 7), stemMat);
    stem.position.set(x, 0.14 * s, z);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13 * s, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), glowMat);
    cap.position.set(x, 0.3 * s, z);
    g.add(stem, cap);
  }
  return g;
}

/** Low wooden footbridge for ponds. The deck sits close to the ground so the
 * Phaser collision grid remains authoritative and characters never appear sunk. */
export function makeWoodBridge(width = 2, depth = 3): THREE.Group {
  const g = new THREE.Group();
  const deckMat = toonMat(0x9a7448), edgeMat = toonMat(0x60452e);
  const planks = Math.max(4, Math.round(depth * 3));
  for (let i = 0; i < planks; i++) {
    const z = -depth / 2 + (i + 0.5) * depth / planks;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.11, depth / planks * 0.88), deckMat);
    plank.position.set(0, 0.14 + Math.sin((i / (planks - 1)) * Math.PI) * 0.08, z);
    g.add(plank);
  }
  for (const x of [-width / 2 + 0.08, width / 2 - 0.08]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, depth), edgeMat);
    beam.position.set(x, 0.11, 0);
    g.add(beam);
  }
  return g;
}

/** A straight run of railway track (gravel bed + wooden sleepers + two steel
 *  rails) `len` world-units long, laid along the X axis and centred on origin.
 *  Low profile so it never blocks the player. */
export function makeRailTrack(len: number): THREE.Group {
  const g = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.92), toonMat(0x6b6560));
  bed.position.y = 0.04;
  g.add(bed);
  const nTies = Math.max(2, Math.round(len / 0.5));
  for (let i = 0; i < nTies; i++) {
    const x = -len / 2 + (i + 0.5) * (len / nTies);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.82), toonMat(0x5a4433));
    tie.position.set(x, 0.1, 0);
    g.add(tie);
  }
  for (const z of [-0.28, 0.28]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.06), toonMat(0x9098a0));
    rail.position.set(0, 0.16, z);
    g.add(rail);
  }
  return g;
}

/** Translucent ice sculpture on a pedestal: stacked ice-blue snow-figure
 *  spheres crowned by a faceted crystal — the 3D take on the town's snow
 *  sculptures / Ice Bell landmarks. */
export function makeIceStatue(): THREE.Group {
  const g = new THREE.Group();
  const ice = toonMat(0xbfeaff, { transparent: true, opacity: 0.72 });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.3, 8), toonMat(0x9fbfd6));
  ped.position.y = 0.15;
  g.add(ped);
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), ice); b1.position.y = 0.72; g.add(b1);
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), ice); b2.position.y = 1.36; g.add(b2);
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), ice);
  crown.position.y = 1.9; crown.rotation.y = 0.5;
  g.add(crown);
  return g;
}

/** Traditional Korean 옹기 pottery jar — glossy dark-clay body with a narrow
 *  mouth and rolled rim, a wide-bellied fermenting urn. */
export function makePot(): THREE.Group {
  const g = new THREE.Group();
  const clay = 0x4a3324, glaze = 0x6a4a34;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 9), toonMat(glaze));
  body.scale.set(1, 1.12, 1); body.position.y = 0.36;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 12), toonMat(clay));
  foot.position.y = 0.04;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.13, 12), toonMat(glaze));
  neck.position.y = 0.66;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 6, 14), toonMat(clay));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.72;
  g.add(foot, body, neck, rim);
  return g;
}

/** Street lamp: a slim post with a warm glowing lantern head (unlit bright
 *  material so it reads as lit without a per-lamp light — mobile-friendly). */
export function makeStreetlamp(): THREE.Group {
  const g = new THREE.Group();
  const metal = 0x3a3a42;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.16, 8), toonMat(metal));
  base.position.y = 0.08;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.6, 8), toonMat(metal));
  post.position.y = 0.9;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 6), toonMat(metal));
  arm.rotation.z = Math.PI / 2; arm.position.set(0, 1.7, 0);
  // Warm glowing lamp head (driven by ThreeStage time-of-day lighting).
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe6a0,
    emissive: 0xffdf8e,
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0,
  });
  lampGlowMat.userData.dioramaLamp = true;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.2), lampGlowMat);
  glass.position.y = 1.62;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 6), toonMat(metal));
  cap.position.y = 1.8;
  g.add(base, post, arm, glass, cap);
  return g;
}

/** Wooden mine cart heaped with ore, on four steel wheels. */
export function makeMineCart(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0x6a4a2a, metal = 0x39332f, ore = 0x5a5262;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.34, 0.42), toonMat(wood));
  body.position.y = 0.34;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.46), toonMat(metal));
  rim.position.y = 0.5;
  const heap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), toonMat(ore));
  heap.scale.set(1.2, 0.6, 0.85); heap.position.y = 0.54;
  for (const [x, z] of [[-0.22, -0.17], [0.22, -0.17], [-0.22, 0.17], [0.22, 0.17]] as [number, number][]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), toonMat(metal));
    w.rotation.x = Math.PI / 2; w.position.set(x, 0.1, z); g.add(w);
  }
  g.add(body, rim, heap);
  return g;
}

/** Cherry-blossom tree — a trunk under two soft pink canopy puffs. */
export function makeCherryTree(): THREE.Group {
  const g = new THREE.Group();
  const trees = makeTrees(1, 0xf3a3bd, 0x5d4038);
  trees.place(0, 0, 1.05, 0);
  trees.finalize();
  g.add(...trees.meshes);
  return g;
}

/** Open-front market stall: a wooden counter with goods under a striped awning
 *  on two posts — a street vendor / fish-market stand. */
export function makeStall(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0x9a6a3a, awning = 0xd84a3a;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 0.5), toonMat(wood));
  counter.position.set(0, 0.2, 0.05);
  const goods = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.4), toonMat(0x9fd0e6));
  goods.position.set(0, 0.46, 0.05);
  for (const x of [-0.42, 0.42]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), toonMat(0x6a4a2a));
    post.position.set(x, 0.55, -0.18); g.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.56), toonMat(awning));
  roof.position.set(0, 1.0, 0.02); roof.rotation.x = -0.18;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.04), toonMat(0xf0f0f0));
  trim.position.set(0, 0.95, 0.28); trim.rotation.x = -0.18;
  g.add(counter, goods, roof, trim);
  return g;
}

/** A small moored wooden rowboat (나룻배): a tapered plank hull with a hollow
 *  interior well, two seat thwarts and a pair of oars resting across the
 *  gunwales. Built from primitives so it works offline. Long axis runs along X
 *  (~2 tiles), so it spans a 2-wide pier berth without extra rotation. */
export function makeBoat(): THREE.Group {
  const g = new THREE.Group();
  const hull = 0x7a4a2a, hullDark = 0x4f3320, seat = 0x8a5a34, oarWood = 0x9a6a3a;
  const L = 1.9, W = 0.64, H = 0.3;
  const top = 0.18 + H / 2;                                    // gunwale height
  // Hull body — the surrounding rim reads as the gunwale once the well is inset.
  const body = new THREE.Mesh(new THREE.BoxGeometry(L, H, W), toonMat(hull));
  body.position.y = 0.18;
  g.add(body);
  // Pointed bow + stern: 4-sided cones (square pyramids) laid on their sides.
  for (const dir of [1, -1]) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(W / 2, 0.5, 4), toonMat(hull));
    tip.rotation.y = Math.PI / 4;                              // align square base with hull
    tip.rotation.z = -dir * Math.PI / 2;                       // point along ±X
    tip.position.set(dir * (L / 2 + 0.18), 0.18, 0);
    g.add(tip);
  }
  // Hollow interior well (its open top sits flush with the gunwale).
  const well = new THREE.Mesh(new THREE.BoxGeometry(L * 0.82, H * 0.7, W * 0.66), toonMat(hullDark));
  well.position.y = top - (H * 0.7) / 2;
  g.add(well);
  // Two seat thwarts across the beam.
  for (const x of [-0.42, 0.42]) {
    const thwart = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, W * 0.9), toonMat(seat));
    thwart.position.set(x, top - 0.02, 0);
    g.add(thwart);
  }
  // A pair of oars laid across the gunwales, blades outboard.
  for (const side of [-1, 1]) {
    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.3, 6), toonMat(oarWood));
    oar.rotation.z = Math.PI / 2; oar.rotation.y = 0.28 * side;
    oar.position.set(0, top + 0.04, side * 0.16);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.12), toonMat(hullDark));
    blade.position.set(side * 0.62, top + 0.04, side * 0.34);
    g.add(oar, blade);
  }
  return g;
}

/** A vertical cascading waterfall: a tall water sheet with white flow streaks,
 *  a foam pool at the base and a rock ledge at the crest. Built from primitives
 *  (no external asset), so it works offline and reads as falling water. */
export function makeWaterfall(height = 3, width = 1.4): THREE.Group {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const ctx = c.getContext('2d')!;
  const grd = ctx.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, '#cdeeff'); grd.addColorStop(0.16, '#5fc8f0'); grd.addColorStop(1, '#2f9fd8');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 64, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const x = 4 + i * 6 + (i % 2) * 2;
    ctx.beginPath(); ctx.moveTo(x, 0);
    for (let y = 0; y <= 128; y += 8) ctx.lineTo(x + Math.sin(y * 0.11 + i) * 2, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sheetMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.93, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(width, height), sheetMat);
  sheet.position.y = height / 2; g.add(sheet);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.06, height), sheetMat);
  back.position.set(0, height / 2, -0.07); g.add(back);
  const foam = new THREE.Mesh(new THREE.CircleGeometry(width * 0.72, 16), new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.85 }));
  foam.rotation.x = -Math.PI / 2; foam.position.y = 0.04; g.add(foam);
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(width * 1.3, 0.3, 0.55), toonMat(0x6a6058));
  ledge.position.y = height + 0.08; g.add(ledge);
  return g;
}

// ── Department-store interior fixtures ─────────────────────────────────────
// These are deliberately procedural: every floor can share a coherent visual
// language without depending on external model downloads, and the 2D fallback
// remains usable when WebGL is unavailable.
export type StoreFixtureKind =
  | 'store-wall' | 'store-counter' | 'store-shelf' | 'store-display'
  | 'store-tmrack' | 'store-table' | 'store-elevator' | 'store-planter'
  | 'store-bench' | 'store-directory' | 'store-sofa' | 'store-vending'
  | 'store-railing';

/** Low-poly fixture sized in world tiles and centred on the origin. */
export function makeStoreFixture(
  kind: StoreFixtureKind,
  width = 1,
  depth = 1,
  color = 0x6a7f9a,
): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(0.18, width), d = Math.max(0.12, depth);
  const dark = 0x343946, metal = 0xaeb8c4, wood = 0x8b623e;
  const box = (bw: number, bh: number, bd: number, matColor: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), toonMat(matColor));
    m.position.set(x, y, z); g.add(m); return m;
  };

  if (kind === 'store-wall') {
    box(w, 1.3, d, color, 0, 0.65, 0);
    box(w, 0.08, d + 0.04, 0xe1c77c, 0, 1.18, 0);
  } else if (kind === 'store-counter') {
    // Waist-high (≈0.55) so the clerk's face stays visible over the counter
    // from the elevated interior camera.
    box(w * 0.96, 0.46, d * 0.86, color, 0, 0.23, 0);
    box(w, 0.09, d, 0xe5d4b0, 0, 0.505, 0);
    box(w * 0.78, 0.07, 0.04, dark, 0, 0.3, d * 0.45);
  } else if (kind === 'store-shelf') {
    for (const x of [-w * 0.46, w * 0.46]) box(0.08, 1.45, d * 0.84, dark, x, 0.73, 0);
    for (const y of [0.16, 0.62, 1.08, 1.46]) box(w, 0.08, d * 0.9, color, 0, y, 0);
    const count = Math.max(3, Math.min(10, Math.round(w * 3)));
    const productColors = [0xf26b5b, 0x5ba8e8, 0xf0c44f, 0x70c98b, 0xb787d7];
    for (let i = 0; i < count; i++) {
      const x = -w * 0.42 + (i + 0.5) * (w * 0.84 / count);
      box(Math.max(0.08, w * 0.55 / count), 0.22, d * 0.46, productColors[i % productColors.length], x, 0.31 + (i % 3) * 0.46, 0);
    }
  } else if (kind === 'store-display' || kind === 'store-tmrack') {
    box(w * 0.82, 0.48, d * 0.82, color, 0, 0.24, 0);
    box(w * 0.94, 0.1, d * 0.94, 0xf0dfbd, 0, 0.53, 0);
    if (kind === 'store-tmrack') {
      for (const [x, c] of [[-0.22, 0x55c8ff], [0, 0xffd85a], [0.22, 0xff6cae]] as [number, number][]) {
        const disc = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 14), toonMat(c));
        disc.position.set(x * Math.min(1, w), 0.86, 0); disc.rotation.x = Math.PI / 2.8; g.add(disc);
      }
    } else {
      const gift = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.min(0.3, w * 0.24), 0), toonMat(0xff8ab4));
      gift.position.y = 0.84; gift.rotation.y = 0.45; g.add(gift);
      box(0.06, 0.58, 0.06, 0xf4d04e, 0, 0.86, 0);
    }
  } else if (kind === 'store-table') {
    box(w * 0.72, 0.12, d * 0.72, 0xd8b47a, 0, 0.72, 0);
    box(0.13, 0.68, 0.13, dark, 0, 0.35, 0);
    for (const [x, z] of [[-w * 0.43, 0], [w * 0.43, 0], [0, -d * 0.43], [0, d * 0.43]] as [number, number][]) {
      box(0.34, 0.1, 0.34, color, x, 0.42, z);
      box(0.09, 0.4, 0.09, dark, x, 0.2, z);
    }
  } else if (kind === 'store-elevator') {
    box(w, 2.4, d * 0.34, dark, 0, 1.2, -d * 0.33);
    box(0.16, 2.35, d, metal, -w * 0.45, 1.17, 0);
    box(0.16, 2.35, d, metal, w * 0.45, 1.17, 0);
    box(w, 0.2, d, metal, 0, 2.28, 0);
    box(w * 0.43, 2.0, 0.08, 0x7297b8, -w * 0.22, 1.1, d * 0.42);
    box(w * 0.43, 2.0, 0.08, 0x7297b8, w * 0.22, 1.1, d * 0.42);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd85a }));
    lamp.position.set(w * 0.38, 1.45, d * 0.5); g.add(lamp);
  } else if (kind === 'store-planter') {
    box(w * 0.94, 0.42, d * 0.94, color, 0, 0.21, 0);
    box(w * 0.82, 0.08, d * 0.82, 0x4a3324, 0, 0.44, 0);
    const n = Math.max(2, Math.round(w * 2));
    for (let i = 0; i < n; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), toonMat(i % 2 ? 0x4e9b52 : 0x397a45));
      leaf.scale.set(0.8, 1.45, 0.8);
      leaf.position.set(-w * 0.34 + (i + 0.5) * (w * 0.68 / n), 0.75, (i % 2 ? 0.12 : -0.1) * d);
      g.add(leaf);
    }
  } else if (kind === 'store-bench') {
    box(w, 0.12, d * 0.72, wood, 0, 0.48, 0);
    box(w, 0.5, 0.1, color, 0, 0.76, -d * 0.28);
    for (const x of [-w * 0.36, w * 0.36]) box(0.1, 0.48, 0.1, dark, x, 0.24, 0);
  } else if (kind === 'store-directory') {
    box(w * 0.85, 1.35, 0.14, 0x334863, 0, 1.05, 0);
    box(w, 0.12, d * 0.62, metal, 0, 0.08, 0);
    for (let i = 0; i < 6; i++) box(w * 0.62, 0.055, 0.02, i % 2 ? 0xffd76a : 0xcfe8ff, 0, 1.48 - i * 0.18, 0.08);
  } else if (kind === 'store-sofa') {
    box(w, 0.42, d * 0.88, color, 0, 0.31, 0);
    box(w, 0.58, 0.22, color, 0, 0.68, -d * 0.34);
    for (const x of [-w * 0.46, w * 0.46]) box(0.16, 0.42, d, dark, x, 0.42, 0);
  } else if (kind === 'store-vending') {
    box(w * 0.9, 1.72, d * 0.78, color, 0, 0.86, 0);
    box(w * 0.68, 0.82, 0.05, 0xc8efff, 0, 1.12, d * 0.41);
    for (let i = 0; i < 6; i++) box(0.1, 0.18, 0.06, [0x5cc9ff, 0xff6d73, 0xffd04f][i % 3], -0.22 + (i % 3) * 0.22, 1.37 - Math.floor(i / 3) * 0.32, d * 0.46);
    box(w * 0.42, 0.16, 0.05, dark, 0, 0.3, d * 0.42);
  } else if (kind === 'store-railing') {
    box(w, 0.1, Math.max(0.08, d), metal, 0, 0.9, 0);
    const n = Math.max(2, Math.round(w / 0.7));
    for (let i = 0; i <= n; i++) box(0.07, 0.92, Math.max(0.08, d), dark, -w / 2 + i * (w / n), 0.46, 0);
  }
  return g;
}

/** Grey-granite civic obelisk with a stepped base and gold finial. */
export function makeGrandObelisk(): THREE.Group {
  const g = new THREE.Group();
  const granite = toonMat(0x62666f);
  const dark = toonMat(0x454952);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.9), dark);
  base.position.y = 0.11;
  g.add(base);
  const step = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.62), granite);
  step.position.y = 0.34;
  g.add(step);
  const shaft = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.65, 4), granite);
  shaft.position.y = 1.78;
  shaft.rotation.y = Math.PI / 4;
  g.add(shaft);
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), toonMat(0xd8b44a));
  finial.position.y = 3.22;
  g.add(finial);
  return g;
}

/** Bronze civic figure on a low granite plinth. */
export function makeBronzeStatue(): THREE.Group {
  const g = new THREE.Group();
  const bronze = toonMat(0x98743a);
  const stone = toonMat(0x4b4f58);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 0.72), stone);
  plinth.position.y = 0.21;
  g.add(plinth);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.65, 0.24), bronze);
  legs.position.y = 0.78;
  g.add(legs);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.72, 0.3), bronze);
  torso.position.y = 1.43;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), bronze);
  head.position.y = 1.96;
  g.add(head);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.72, 6), bronze);
    arm.position.set(side * 0.38, 1.5 + (side > 0 ? 0.08 : 0), 0);
    arm.rotation.z = side * (Math.PI / 2.8);
    g.add(arm);
  }
  return g;
}

/** Walk-through ceremonial arch sized for a two-tile avenue. */
export function makeTriumphalArch(): THREE.Group {
  const g = new THREE.Group();
  const stone = toonMat(0x5b5f68);
  const trim = toonMat(0x3f434b);
  for (const x of [-0.78, 0.78]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.62), trim);
    foot.position.set(x, 0.09, 0);
    g.add(foot);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.15, 0.48), stone);
    pillar.position.set(x, 1.17, 0);
    g.add(pillar);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.48, 0.58), stone);
  beam.position.y = 2.28;
  g.add(beam);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.16, 0.7), trim);
  crown.position.y = 2.6;
  g.add(crown);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), toonMat(0xd8b44a));
  star.position.set(0, 2.3, 0.34);
  g.add(star);
  return g;
}

// ── Water surface ───────────────────────────────────────────────────────────
/** Paint one bright-cyan water tile with curved light ribbons and soft glints. */
function paintWaterTile(sparkleSeed: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  // Flat vivid cyan base with a soft vertical brighten toward the top-left.
  const grd = ctx.createLinearGradient(0, 0, 128, 128);
  grd.addColorStop(0, '#38c6f4');
  grd.addColorStop(1, '#1ba3e6');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  // Broad curved ribbons imply a continuous surface instead of pixel chunks.
  ctx.strokeStyle = 'rgba(218,248,255,0.48)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let band = 0; band < 5; band++) {
    const y0 = 16 + band * 24;
    ctx.beginPath();
    for (let x = -8; x <= 136; x += 8) {
      const y = y0 + Math.sin(x * 0.07 + band * 1.7) * 4;
      if (x === -8) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Small highlights keep the surface lively without a pixel-art checker.
  let s = sparkleSeed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
  ctx.fillStyle = 'rgba(236,252,255,0.86)';
  for (let i = 0; i < 12; i++) {
    const x = Math.floor(rnd() * 120) + 4;
    const y = Math.floor(rnd() * 120) + 4;
    ctx.beginPath(); ctx.ellipse(x, y, 3 + rnd() * 3, 1.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  return c;
}

/** Animated bright-cyan water sheet placed over painted water regions.
 *  Two crossfading sparkle layers drift slowly for a gentle shimmer. */
export function makeWater(width: number, depth: number): { mesh: THREE.Mesh; update(t: number): void } {
  const mkTex = (seed: number) => {
    const t = new THREE.CanvasTexture(paintWaterTile(seed));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.repeat.set(Math.max(1, width / 3.2), Math.max(1, depth / 3.2));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const tex = mkTex(0x9e3779b9);
  const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.94, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  return {
    mesh,
    update(t: number) {
      // Slow drift + a subtle vertical bob so the glints twinkle rather than slide.
      tex.offset.x = t * 0.012;
      tex.offset.y = Math.sin(t * 0.5) * 0.03;
      (mat).opacity = 0.9 + Math.sin(t * 1.3) * 0.05;
    },
  };
}

/**
 * A stylized passenger/car ferry — the overnight 남해 연락선. Built from toon
 * primitives so it renders anywhere without an asset file. The bow points toward
 * +Z; the model sits with its waterline at y≈0 (hull below, deck above) so it can
 * be dropped straight onto a sea plane. `length` runs along Z, `beam` along X.
 */
export function makeFerry(length = 9, beam = 3.2): THREE.Group {
  const g = new THREE.Group();
  const hullH = beam * 0.5;
  const halfL = length / 2;

  // ── Hull ── dark navy body, most of it below the waterline.
  const hull = new THREE.Mesh(new THREE.BoxGeometry(beam, hullH, length * 0.82), toonMat(0x1b3b5f));
  hull.position.set(0, -hullH * 0.28, -length * 0.04);
  g.add(hull);
  // Red boot-topping stripe along the waterline.
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(beam + 0.04, hullH * 0.16, length * 0.82), toonMat(0xb5352f));
  stripe.position.set(0, hullH * 0.02, -length * 0.04);
  g.add(stripe);
  // Bow wedge — a 4-sided prism narrowing to a point at the bow (+Z).
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.001, hullH * 0.9, beam, 4), toonMat(0x1b3b5f));
  bow.rotation.z = Math.PI / 2;              // point along ±X → then aim down +Z
  bow.rotation.y = Math.PI / 2;
  bow.scale.set(1, length * 0.16, 1);
  bow.position.set(0, -hullH * 0.2, halfL * 0.82);
  g.add(bow);

  // ── Main deck ── pale planked platform on top of the hull.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.98, 0.18, length * 0.86), toonMat(0xd8c39a));
  deck.position.set(0, hullH * 0.22, -length * 0.02);
  g.add(deck);

  // ── Superstructure ── two white cabin tiers set back from the bow.
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.8, hullH * 0.7, length * 0.5), toonMat(0xf2f0ea));
  tier1.position.set(0, hullH * 0.22 + hullH * 0.35, -length * 0.12);
  g.add(tier1);
  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.6, hullH * 0.55, length * 0.34), toonMat(0xf6f5f0));
  tier2.position.set(0, hullH * 0.22 + hullH * 0.7 + hullH * 0.27, -length * 0.14);
  g.add(tier2);
  // Bridge windows — blue bands wrapping each tier.
  for (const [y, w, z] of [
    [hullH * 0.22 + hullH * 0.35, beam * 0.82, length * 0.5],
    [hullH * 0.22 + hullH * 0.7 + hullH * 0.27, beam * 0.62, length * 0.34],
  ] as const) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w, hullH * 0.16, z), toonMat(0x2f6fa8));
    band.position.set(0, y + hullH * 0.08, -length * 0.13);
    g.add(band);
  }

  // ── Funnel ── red stack with a black cap, set aft (−Z).
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(beam * 0.16, beam * 0.19, hullH * 0.75, 12), toonMat(0xc23a30));
  funnel.position.set(0, hullH * 0.22 + hullH * 0.7 + hullH * 0.55, -length * 0.22);
  g.add(funnel);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(beam * 0.18, beam * 0.18, hullH * 0.12, 12), toonMat(0x1c1c22));
  cap.position.set(0, funnel.position.y + hullH * 0.4, funnel.position.z);
  g.add(cap);

  // ── Rails ── thin posts + a top rail down both deck edges.
  const railMat = toonMat(0xece7db);
  const deckY = hullH * 0.22 + 0.09;
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, length * 0.8), railMat);
    rail.position.set(sx * beam * 0.47, deckY + 0.34, -length * 0.02);
    g.add(rail);
    for (let i = -4; i <= 4; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), railMat);
      post.position.set(sx * beam * 0.47, deckY + 0.17, i * (length * 0.8 / 9) - length * 0.02);
      g.add(post);
    }
  }

  g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}

// ── Merged wall/cliff blocks (vertex-colored) ───────────────────────────────
export class WallBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private tmp = new THREE.Color();

  /** Add one box spanning tile-space [x0,x1)×[z0,z1) with height h, tinted `color`. */
  add(x0: number, z0: number, x1: number, z1: number, h: number, color: number): void {
    const c = this.tmp.set(color);
    const shade = (f: number) => [c.r * f, c.g * f, c.b * f] as const;
    const top = shade(1.08), bevelTone = shade(0.94), front = shade(0.82), side = shade(0.7);
    const base = () => this.pos.length / 3;
    const quad = (
      pts: number[], rgb: readonly [number, number, number],
    ) => {
      const b = base();
      this.pos.push(...pts);
      for (let i = 0; i < 4; i++) this.col.push(rgb[0], rgb[1], rgb[2]);
      this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    // Chamfered cap: a small sloped shoulder catches the sun and prevents long
    // cliff runs from reading as stacked rectangular blocks.
    const bevel = Math.min(0.14, (x1 - x0) * 0.12, (z1 - z0) * 0.12, h * 0.18);
    const yShoulder = h - bevel;
    const ix0 = x0 + bevel, ix1 = x1 - bevel, iz0 = z0 + bevel, iz1 = z1 - bevel;
    quad([ix0, h, iz0, ix1, h, iz0, ix1, h, iz1, ix0, h, iz1], top);
    quad([x0, yShoulder, z0, x1, yShoulder, z0, ix1, h, iz0, ix0, h, iz0], bevelTone);
    quad([x1, yShoulder, z1, x0, yShoulder, z1, ix0, h, iz1, ix1, h, iz1], bevelTone);
    quad([x0, yShoulder, z1, x0, yShoulder, z0, ix0, h, iz0, ix0, h, iz1], bevelTone);
    quad([x1, yShoulder, z0, x1, yShoulder, z1, ix1, h, iz1, ix1, h, iz0], bevelTone);
    // Vertical faces stop at the shoulder.
    quad([x0, 0, z1, x1, 0, z1, x1, yShoulder, z1, x0, yShoulder, z1], front);
    quad([x1, 0, z0, x0, 0, z0, x0, yShoulder, z0, x1, yShoulder, z0], front);
    quad([x0, 0, z0, x0, 0, z1, x0, yShoulder, z1, x0, yShoulder, z0], side);
    quad([x1, 0, z1, x1, 0, z0, x1, yShoulder, z0, x1, yShoulder, z1], side);
  }

  build(): THREE.Mesh | null {
    if (this.idx.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
    return new THREE.Mesh(g, m);
  }
}

// ── Coastal harbour dressing ─────────────────────────────────────────────────
// A fishing town lives on its quayside clutter: iced fish counters under bright
// awnings, stacked crates, drying racks, mooring bollards and floating buoys.
// All primitive-built, so the harbour works offline and stays cheap to draw.

/** A fish-market counter: iced tray of the day's catch under a striped awning,
 *  with a hanging scale and a chalk price board. Faces −Z (toward the shopper). */
export function makeFishStall(): THREE.Group {
  const g = new THREE.Group();
  const wood = 0x9a6a3a, post = 0x6a4a2a;

  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.44, 0.72), toonMat(wood));
  counter.position.set(0, 0.22, 0);
  const iceTray = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.1, 0.58), toonMat(0xdfeef6));
  iceTray.position.set(0, 0.49, 0);
  g.add(counter, iceTray);

  // The catch: silver, red-snapper and squid tones laid on the ice.
  const catchTones = [0xbfc9d4, 0xd8654f, 0xe8d9c0, 0xa9b6c4];
  for (let i = 0; i < 7; i++) {
    const fish = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), toonMat(catchTones[i % catchTones.length]));
    fish.scale.set(1.7, 0.5, 0.7);
    fish.position.set(-0.52 + (i % 4) * 0.34, 0.56, -0.12 + Math.floor(i / 4) * 0.24);
    fish.rotation.y = (i % 3) * 0.4;
    g.add(fish);
  }

  // Posts + striped awning.
  for (const x of [-0.72, 0.72]) {
    for (const z of [-0.3, 0.3]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), toonMat(post));
      p.position.set(x, 0.75, z);
      g.add(p);
    }
  }
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(1.72 / stripes, 0.06, 1.0),
      toonMat(i % 2 ? 0xf2f2ee : 0x2f8fd0),
    );
    seg.position.set(-0.86 + (i + 0.5) * (1.72 / stripes), 1.54, -0.06);
    seg.rotation.x = -0.14;
    g.add(seg);
  }
  // Valance along the shopper side.
  const valance = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.16, 0.04), toonMat(0x2f8fd0));
  valance.position.set(0, 1.46, 0.44);
  g.add(valance);

  // Hanging scale + chalk board.
  const scaleArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 5), toonMat(0x555a60));
  scaleArm.position.set(0.6, 1.28, 0.1);
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.05, 10), toonMat(0xb9bfc6));
  pan.position.set(0.6, 1.09, 0.1);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.3, 0.03), toonMat(0x2a2f36));
  board.position.set(-0.62, 0.72, 0.37);
  board.rotation.x = 0.2;
  g.add(scaleArm, pan, board);
  return g;
}

/** A stack of quayside crates, some open with fish or nets inside. */
export function makeCrateStack(): THREE.Group {
  const g = new THREE.Group();
  const tones = [0xa87a48, 0x926a3e, 0xb98a52];
  const boxes: [number, number, number, number][] = [
    [0, 0.22, 0, 0.44], [0.34, 0.2, 0.22, 0.4], [-0.28, 0.19, 0.26, 0.38],
    [0.08, 0.62, 0.06, 0.4],
  ];
  boxes.forEach(([x, y, z, s], i) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), toonMat(tones[i % tones.length]));
    c.position.set(x, y, z);
    c.rotation.y = (i * 0.5) % 1.2;
    g.add(c);
    // slat lines
    const slat = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.08, s * 1.02), toonMat(0x6f4f2c));
    slat.position.copy(c.position);
    slat.rotation.y = c.rotation.y;
    g.add(slat);
  });
  const catchTop = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 5), toonMat(0xbfc9d4));
  catchTop.scale.set(1.6, 0.5, 0.8);
  catchTop.position.set(0.08, 0.83, 0.06);
  g.add(catchTop);
  return g;
}

/** A drying rack: split fish hung from a timber frame, a coastal-village staple. */
export function makeDryingRack(): THREE.Group {
  const g = new THREE.Group();
  const timber = 0x8a6238;
  for (const x of [-0.7, 0.7]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 6), toonMat(timber));
    leg.position.set(x, 0.75, 0);
    g.add(leg);
  }
  for (const y of [1.42, 1.05]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), toonMat(timber));
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, y, 0);
    g.add(bar);
  }
  for (let i = 0; i < 8; i++) {
    const row = i % 2;
    const fish = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.04), toonMat(row ? 0xd8c9a8 : 0xc7b494));
    fish.position.set(-0.6 + (i % 4) * 0.4 + row * 0.1, (row ? 1.05 : 1.42) - 0.2, row ? 0.05 : -0.05);
    g.add(fish);
  }
  return g;
}

/** A cast-iron mooring bollard with a coiled rope at its foot. */
export function makeBollard(): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.5, 8), toonMat(0x3a4048));
  post.position.y = 0.25;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), toonMat(0x3a4048));
  cap.scale.y = 0.6; cap.position.y = 0.5;
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 6, 12), toonMat(0xcbb388));
  rope.rotation.x = Math.PI / 2; rope.position.y = 0.045;
  g.add(post, cap, rope);
  return g;
}

/** A floating harbour buoy — bobbing is applied by the caller if desired. */
export function makeBuoy(): THREE.Group {
  const g = new THREE.Group();
  const float = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), toonMat(0xd8483a));
  float.scale.y = 0.85; float.position.y = 0.2;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 10), toonMat(0xf2f2ee));
  band.position.y = 0.24;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 5), toonMat(0x55606a));
  mast.position.y = 0.6;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 5), new THREE.MeshBasicMaterial({ color: 0xfff0a8 }));
  lamp.position.y = 0.82;
  g.add(float, band, mast, lamp);
  return g;
}

/** A fishing net draped over a frame, drying on the quay. */
export function makeFishingNet(): THREE.Group {
  const g = new THREE.Group();
  const frame = 0x7f5a34;
  for (const x of [-0.5, 0.5]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.05, 6), toonMat(frame));
    leg.position.set(x, 0.52, 0);
    g.add(leg);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), toonMat(frame));
  bar.rotation.z = Math.PI / 2; bar.position.y = 1.02;
  g.add(bar);
  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.85),
    new THREE.MeshLambertMaterial({ color: 0xbfc4ae, transparent: true, opacity: 0.75, side: THREE.DoubleSide, wireframe: true }),
  );
  net.position.set(0, 0.6, 0.03);
  g.add(net);
  const floats = [-0.34, 0, 0.34];
  for (const fx of floats) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), toonMat(0xe2a13c));
    f.position.set(fx, 0.2, 0.05);
    g.add(f);
  }
  return g;
}

// ── Summit training village ──────────────────────────────────────────────────
// Seolbong's dojo district: the gear a mountain martial-arts school leaves out
// in the snow. Primitive-built so the whole terrace costs almost nothing.

/** A wooden striking post (목인방) — a padded trunk with three strike arms. */
export function makeTrainingPost(): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.7, 8), toonMat(0x7d5a34));
  trunk.position.y = 0.85;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.18, 8), toonMat(0x574024));
  base.position.y = 0.09;
  g.add(trunk, base);
  // Strike arms at staggered heights/angles.
  const arms: [number, number][] = [[1.24, 0], [1.06, 2.1], [0.82, 4.2]];
  for (const [y, a] of arms) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 6), toonMat(0x8f6a3e));
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = a;
    arm.position.y = y;
    g.add(arm);
  }
  // Rope wrap where the strikes land, and a cap of settled snow.
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.34, 8), toonMat(0xd8c39a));
  wrap.position.y = 1.42;
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 8), toonMat(0xf2f7fb));
  snow.position.y = 1.72;
  g.add(wrap, snow);
  return g;
}

/** A straw practice dummy on a stake, snow gathered on its shoulders. */
export function makeStrawDummy(): THREE.Group {
  const g = new THREE.Group();
  const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.1, 6), toonMat(0x6b4e2c));
  stake.position.y = 0.55;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.72, 9), toonMat(0xd9c184));
  body.position.y = 1.16;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7), toonMat(0xe0cb94));
  head.position.y = 1.64;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.09, 9), toonMat(0x9a3c34));
  belt.position.y = 1.1;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), toonMat(0xf4f8fc));
  cap.position.y = 1.66;
  g.add(stake, body, head, belt, cap);
  return g;
}

/** A rack of training staves and practice blades leaning under a small roof. */
export function makeWeaponRack(): THREE.Group {
  const g = new THREE.Group();
  const frame = 0x6f5230;
  for (const x of [-0.55, 0.55]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.25, 0.09), toonMat(frame));
    leg.position.set(x, 0.62, 0);
    g.add(leg);
  }
  for (const y of [1.18, 0.5]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.1), toonMat(frame));
    bar.position.set(0, y, 0);
    g.add(bar);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 0.44), toonMat(0x3f4a58));
  roof.position.set(0, 1.34, 0.06);
  roof.rotation.x = -0.16;
  g.add(roof);
  // Staves and a couple of wooden blades.
  const staves = [-0.42, -0.2, 0.04, 0.28, 0.48];
  staves.forEach((x, i) => {
    const isBlade = i % 3 === 2;
    const w = new THREE.Mesh(
      isBlade ? new THREE.BoxGeometry(0.07, 1.0, 0.03) : new THREE.CylinderGeometry(0.032, 0.032, 1.25, 6),
      toonMat(isBlade ? 0xb98f52 : 0x8d6a3c),
    );
    w.position.set(x, 0.66, 0.12);
    w.rotation.z = 0.1 - i * 0.045;
    g.add(w);
    if (isBlade) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.06), toonMat(0x55402a));
      guard.position.set(x, 0.3, 0.12);
      g.add(guard);
    }
  });
  return g;
}

/** A roped sparring ring: four posts, a hemp rope and a swept-clear floor. */
export function makeSparringRing(size = 3): THREE.Group {
  const g = new THREE.Group();
  const h = size / 2;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(h * 0.98, 24), toonMat(0xb9a685));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.03;
  g.add(floor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(h * 0.99, 0.05, 6, 28), toonMat(0xd8c8a4));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.62;
  g.add(ring);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.86, 7), toonMat(0x6b4e2c));
    post.position.set(Math.cos(a) * h, 0.43, Math.sin(a) * h);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 5), toonMat(0x54402a));
    knob.position.set(post.position.x, 0.9, post.position.z);
    g.add(post, knob);
  }
  return g;
}

/** A tall banner pole with a school pennant that hangs stiff in the cold. */
export function makeSchoolBanner(color = 0x9a3c34): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 3.1, 7), toonMat(0x5f462a));
  pole.position.y = 1.55;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 7), toonMat(0xd8b45a));
  finial.position.y = 3.2;
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.52), toonMat(color));
  cloth.position.set(0.06, 2.2, 0.28);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.54), toonMat(0xf0e6cc));
  trim.position.set(0.06, 1.5, 0.28);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.2, 8), toonMat(0x6d6560));
  base.position.y = 0.1;
  g.add(pole, finial, cloth, trim, base);
  return g;
}

/** A temple bell hung in a timber frame — struck at dawn to start training. */
export function makeBellFrame(): THREE.Group {
  const g = new THREE.Group();
  const timber = 0x6f5230;
  for (const x of [-0.7, 0.7]) {
    for (const z of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.0, 7), toonMat(timber));
      leg.position.set(x, 1.0, z);
      leg.rotation.z = -Math.sign(x) * 0.07;
      g.add(leg);
    }
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.2), toonMat(0x54401f));
  beam.position.y = 2.02;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.5, 4), toonMat(0x3a4b5c));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.34;
  g.add(beam, roof);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.72, 12), toonMat(0x7a6a3c));
  bell.position.y = 1.5;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 14), toonMat(0x5d5030));
  lip.rotation.x = Math.PI / 2; lip.position.y = 1.16;
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 10), toonMat(0x5d5030));
  crown.position.y = 1.9;
  // The striking beam, slung on ropes beside the bell.
  const striker = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.9, 7), toonMat(0x8a6438));
  striker.rotation.z = Math.PI / 2;
  striker.position.set(0.85, 1.5, 0);
  g.add(bell, lip, crown, striker);
  return g;
}

/** A snow-capped meditation boulder with a swept stone apron. */
export function makeMeditationRock(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(0.62, 0);
  geo.scale(1.25, 0.85, 1.1);
  const rock = new THREE.Mesh(geo, toonMat(0x6f6a66));
  rock.position.y = 0.5;
  const snow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), toonMat(0xf4f8fc));
  snow.scale.set(1.2, 0.7, 1.05);
  snow.position.y = 0.86;
  const apron = new THREE.Mesh(new THREE.CircleGeometry(1.0, 18), toonMat(0xa9a29a));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.02;
  g.add(apron, rock, snow);
  return g;
}

/** A stack of split firewood under a plank lid, snow on top. */
export function makeFirewoodStack(): THREE.Group {
  const g = new THREE.Group();
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.9, 7), toonMat(row % 2 ? 0x8a6438 : 0x77552f));
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.09 + row * 0.16, -0.32 + i * 0.16);
      g.add(log);
    }
  }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.9), toonMat(0x5f4a2e));
  lid.position.y = 0.52;
  const snow = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.92), toonMat(0xf2f7fb));
  snow.position.y = 0.57;
  g.add(lid, snow);
  return g;
}

/**
 * An alpine crater lake: deep glacial water rather than a flat blue plane.
 *
 * Three stacked layers sell the depth — an opaque dark base, the animated
 * surface sheet drifting over it, and a pale shallow ring where the water meets
 * the shore — plus a slow sun glitter band. Same interface as makeWater(), so a
 * scene can swap one for the other.
 */
export function makeAlpineLake(width: number, depth: number): { mesh: THREE.Mesh; update(t: number): void } {
  const group = new THREE.Group() as unknown as THREE.Mesh;   // container, used as the "mesh"

  // ── Deep base: a dark teal floor read through the translucent surface. ──
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ color: 0x0e3a5c }),
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.06;
  group.add(base);

  // ── Shallow shelf: a lighter inset ring that fades the shoreline. ──
  const shelfTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 30, 64, 64, 64);
    g.addColorStop(0, 'rgba(120,200,230,0)');
    g.addColorStop(0.72, 'rgba(150,215,235,0.35)');
    g.addColorStop(1, 'rgba(225,245,252,0.85)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const shelf = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: shelfTex, transparent: true, depthWrite: false }),
  );
  shelf.rotation.x = -Math.PI / 2;
  shelf.position.y = -0.03;
  shelf.renderOrder = 2;
  group.add(shelf);

  // ── Surface: the existing animated ripple sheet, tinted colder. ──
  const surface = makeWater(width, depth);
  surface.mesh.position.y = 0.01;
  (surface.mesh.material as THREE.MeshLambertMaterial).color = new THREE.Color(0x9fd8ee);
  (surface.mesh.material as THREE.MeshLambertMaterial).opacity = 0.72;
  group.add(surface.mesh);

  // ── Sun glitter: a soft bright band that drifts across the water. ──
  const glintTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 32;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 32);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.4})`;
      ctx.fillRect(Math.random() * 128, 8 + Math.random() * 16, 2 + Math.random() * 4, 1.5);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const glint = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth * 0.34),
    new THREE.MeshBasicMaterial({
      map: glintTex, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  glint.rotation.x = -Math.PI / 2;
  glint.position.y = 0.03;
  glint.renderOrder = 4;
  group.add(glint);

  return {
    mesh: group,
    update(t: number) {
      surface.update(t);
      glint.position.z = Math.sin(t * 0.16) * depth * 0.22;
      (glint.material as THREE.MeshBasicMaterial).opacity = 0.34 + Math.sin(t * 0.7) * 0.14;
      glintTex.offset.x = t * 0.02;
    },
  };
}

/** A Poké Ball resting on a bench — the classic red/white shell with a lit
 *  centre button, sized for a lab table (about a third of a tile across). */
/** Prof. Song's presentation bench: a lab counter with a felt tray and the
 *  three starter Poké Balls resting on top, at a height a visitor actually
 *  reads from the interior camera. One prop so the set always stays aligned. */
export function makeStarterBenchProp(): THREE.Group {
  const g = new THREE.Group();
  const W = 2.8, D = 1.0, H = 0.62;

  // Hisui Survey Corps seasoned zelkova & cedar crafting/starter presentation table
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(W, H, D),
    toonMat(0x7c502d),
  );
  body.position.y = H / 2;
  body.castShadow = body.receiveShadow = true;
  g.add(body);

  // Hand-planed warm walnut plank worktop with forged brass corner bindings
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.14, 0.09, D + 0.14),
    toonMat(0x9a673b),
  );
  top.position.y = H + 0.045;
  top.castShadow = top.receiveShadow = true;
  g.add(top);

  const brassMat = toonMat(0xe0b24a);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.14), brassMat);
      corner.position.set(sx * (W / 2 + 0.01), H + 0.045, sz * (D / 2 + 0.01));
      g.add(corner);
    }
  }

  // Survey Corps deep-indigo woven cloth presentation runner with gold border
  const trayBorder = new THREE.Mesh(
    new THREE.BoxGeometry(2.08, 0.045, 0.58),
    brassMat,
  );
  trayBorder.position.set(0, H + 0.10, 0.02);
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(1.98, 0.06, 0.50),
    toonMat(0x233960),
  );
  tray.position.set(0, H + 0.112, 0.02);
  g.add(trayBorder, tray);

  for (let i = 0; i < 3; i++) {
    const ball = makePokeBallProp();
    ball.scale.setScalar(1.16);
    ball.position.set(-0.66 + i * 0.66, H + 0.14, 0.02);
    g.add(ball);
  }
  return g;
}

export function makePokeBallProp(): THREE.Group {
  const g = new THREE.Group();
  const R = 0.17;
  // Legends: Arceus handcrafted Hisui Poké Ball: vermilion Tumblestone upper dome + carved zelkova wood lower bowl
  const top = new THREE.Mesh(
    new THREE.SphereGeometry(R, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    toonMat(0xc83a28),
  );
  const bottom = new THREE.Mesh(
    new THREE.SphereGeometry(R, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    toonMat(0x986437),
  );
  // Dark forged iron equatorial seam band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.025, R * 1.025, R * 0.16, 18), toonMat(0x252226));
  // Front hinged brass latch clasp & warm ivory release stud
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(R * 0.44, R * 0.50, R * 0.16), toonMat(0xe0b048));
  clasp.position.set(0, 0, R * 0.96);
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.13, R * 0.13, R * 0.18, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff4d8 }),
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, -R * 0.04, R * 1.02);
  // Signature Hisui top brass steam-vent chimney & dark exhaust bore
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.17, R * 0.22, R * 0.20, 14), toonMat(0xdca946));
  chimney.position.set(0, R * 0.98, 0);
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.085, R * 0.085, R * 0.06, 10), toonMat(0x201d22));
  bore.position.set(0, R * 1.08, 0);

  for (const part of [top, bottom, band, clasp, lens, chimney, bore]) {
    part.position.y += R;
    g.add(part);
  }
  // Dark zelkova wood presentation ring cradle
  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.78, R * 0.90, 0.045, 16), toonMat(0x5c3a20));
  cradle.position.y = 0.022;
  g.add(cradle);
  return g;
}

export type IntegratedDoorStyle =
  | 'lab'
  | 'capitol-gym'
  | 'tidal-gym'
  | 'palace-giwa'
  | 'deptstore'
  | 'forest-shrine'
  | 'alpine-lodge'
  | 'bathhouse'
  | 'home'
  | 'rival';

export interface BuildingEntrance3D {
  group: THREE.Group;
  doorHalfW: number;
  doorH: number;
  update(t: number): void;
}

/**
 * Building-specific architectural 3D doorway sculpted to sit 0.00m flush against
 * its host building's exterior wall (`z = 0` is the wall plane, `-Z` embeds into
 * the wall so curved/sloped meshes never show an air gap, and exterior relief
 * projects only a few centimetres `+Z` with zero detached steps or street clutter).
 */
export function makeBuildingEntrance3D(opts: {
  style: IntegratedDoorStyle;
}): BuildingEntrance3D {
  const g = new THREE.Group();
  g.name = `building-entrance-3d:${opts.style}`;

  const addBox = (
    w: number, h: number, d: number,
    mat: THREE.Material,
    x: number, y: number, z: number,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };

  let doorW = 0.96;
  let doorH = 1.16;
  let pulseMat: THREE.MeshBasicMaterial | null = null;
  const embedD = 0.34; // deep rear sleeve (-Z) into host wall so zero air gap can ever appear

  switch (opts.style) {
    case 'lab': {
      // Modern white & sky-blue Pokémon Research Lab automatic sliding glass entrance
      doorW = 0.98; doorH = 1.18;
      const whiteMetal = toonMat(0xf0f6fc);
      const skyBlue = toonMat(0x3686d4);
      const silver = toonMat(0x9cb3c9);
      const glass = new THREE.MeshBasicMaterial({ color: 0xa4e9ff, transparent: true, opacity: 0.94 });
      const sensor = new THREE.MeshBasicMaterial({ color: 0x7ef6ff, transparent: true, opacity: 0.96 });
      pulseMat = sensor;
      addBox(doorW + 0.16, doorH + 0.12, embedD, whiteMetal, 0, (doorH + 0.12) / 2, -embedD / 2 + 0.04);
      addBox(doorW + 0.18, 0.13, embedD + 0.03, skyBlue, 0, doorH + 0.10, -embedD / 2 + 0.055);
      addBox(0.32, 0.035, 0.04, sensor, 0, doorH + 0.10, 0.075);
      const leafW = doorW / 2 - 0.025;
      for (const s of [-1, 1]) {
        addBox(leafW, doorH - 0.04, 0.04, glass, s * (doorW / 4 + 0.005), doorH / 2, 0.038);
        addBox(leafW - 0.08, 0.09, 0.045, skyBlue, s * (doorW / 4 + 0.005), doorH * 0.46, 0.045);
      }
      addBox(0.035, doorH, 0.05, silver, 0, doorH / 2, 0.046);
      break;
    }

    case 'capitol-gym': {
      // Cobalt-blue & amber-gold stadium portal matching Capitol Gym's exact palette & scale
      doorW = 1.42; doorH = 1.50;
      const cobalt = toonMat(0x1b56a8);
      const navy = toonMat(0x112f63);
      const amber = toonMat(0xe37f1a);
      const glass = new THREE.MeshBasicMaterial({ color: 0x7ecbff, transparent: true, opacity: 0.93 });
      pulseMat = glass;
      addBox(doorW + 0.22, doorH + 0.16, embedD, cobalt, 0, (doorH + 0.16) / 2, -embedD / 2 + 0.045);
      addBox(doorW + 0.26, 0.14, embedD + 0.03, amber, 0, doorH + 0.12, -embedD / 2 + 0.06);
      addBox(doorW, doorH, 0.08, navy, 0, doorH / 2, 0.01);
      const leafW = doorW / 2 - 0.03;
      for (const s of [-1, 1]) {
        const lx = s * (doorW / 4 + 0.008);
        addBox(leafW, doorH - 0.08, 0.04, glass, lx, doorH / 2, 0.042);
        addBox(0.045, 0.30, 0.05, amber, s * 0.10, doorH * 0.48, 0.06);
      }
      addBox(0.04, doorH, 0.05, cobalt, 0, doorH / 2, 0.048);
      break;
    }

    case 'tidal-gym': {
      // Compact seafoam-turquoise & sandy-coral aquatic entrance matching Haean Tidal Gym
      doorW = 0.98; doorH = 1.16;
      const seafoam = toonMat(0x289892);
      const coralSand = toonMat(0xdfa87a);
      const glass = new THREE.MeshBasicMaterial({ color: 0x9ef6ee, transparent: true, opacity: 0.93 });
      pulseMat = glass;
      addBox(doorW + 0.16, doorH + 0.12, embedD, seafoam, 0, (doorH + 0.12) / 2, -embedD / 2 + 0.04);
      addBox(doorW + 0.18, 0.10, embedD + 0.02, coralSand, 0, doorH + 0.09, -embedD / 2 + 0.05);
      const leafW = doorW / 2 - 0.025;
      for (const s of [-1, 1]) {
        addBox(leafW, doorH - 0.06, 0.04, glass, s * (doorW / 4 + 0.005), doorH / 2, 0.038);
        addBox(0.035, 0.22, 0.045, coralSand, s * 0.08, doorH * 0.48, 0.052);
      }
      addBox(0.03, doorH - 0.04, 0.045, seafoam, 0, doorH / 2, 0.044);
      break;
    }

    case 'palace-giwa': {
      // Traditional Korean giwa palace double lattice timber doors with dancheong lintel
      doorW = 1.32; doorH = 1.42;
      const cinnabar = toonMat(0x8c2d22);
      const darkWood = toonMat(0x522117);
      const giwa = toonMat(0x2c3038);
      const celadon = toonMat(0x4c8875);
      const gold = toonMat(0xdbb252);
      const hanji = new THREE.MeshBasicMaterial({ color: 0xffe4aa, transparent: true, opacity: 0.92 });
      pulseMat = hanji;
      addBox(doorW + 0.22, doorH + 0.12, embedD, cinnabar, 0, (doorH + 0.12) / 2, -embedD / 2 + 0.04);
      addBox(doorW + 0.26, 0.09, embedD + 0.02, celadon, 0, doorH + 0.09, -embedD / 2 + 0.05);
      addBox(doorW + 0.34, 0.11, embedD + 0.05, giwa, 0, doorH + 0.18, -embedD / 2 + 0.065);
      const leafW = doorW / 2 - 0.025;
      for (const s of [-1, 1]) {
        const lx = s * (doorW / 4 + 0.006);
        addBox(leafW, doorH - 0.06, 0.04, darkWood, lx, doorH / 2, 0.035);
        addBox(leafW - 0.10, doorH * 0.56, 0.03, hanji, lx, doorH * 0.60, 0.048);
        // Lattice muntin bars across the hanji window
        addBox(leafW - 0.10, 0.025, 0.036, darkWood, lx, doorH * 0.60, 0.053);
        addBox(0.025, doorH * 0.56, 0.036, darkWood, lx, doorH * 0.60, 0.053);
        addBox(0.055, 0.055, 0.045, gold, s * 0.10, doorH * 0.42, 0.058);
      }
      break;
    }

    case 'deptstore': {
      // Sleek cyan-aqua & brushed-silver Department Store automatic glass entrance
      doorW = 1.14; doorH = 1.26;
      const aquaFrame = toonMat(0x2c9bb2);
      const silver = toonMat(0xe4f6fa);
      const glass = new THREE.MeshBasicMaterial({ color: 0x92f1fb, transparent: true, opacity: 0.94 });
      pulseMat = glass;
      addBox(doorW + 0.18, doorH + 0.12, embedD, silver, 0, (doorH + 0.12) / 2, -embedD / 2 + 0.04);
      addBox(doorW + 0.20, 0.12, embedD + 0.03, aquaFrame, 0, doorH + 0.10, -embedD / 2 + 0.055);
      const leafW = doorW / 2 - 0.025;
      for (const s of [-1, 1]) {
        const lx = s * (doorW / 4 + 0.005);
        addBox(leafW, doorH - 0.05, 0.04, glass, lx, doorH / 2, 0.038);
        addBox(0.035, 0.24, 0.05, silver, s * 0.08, doorH * 0.48, 0.054);
      }
      addBox(0.035, doorH, 0.048, aquaFrame, 0, doorH / 2, 0.045);
      break;
    }

    case 'forest-shrine': {
      // Compact, small traditional wooden lattice door tailored to the Ancient Forest Shrine
      doorW = 0.58; doorH = 0.72;
      const agedCedar = toonMat(0x4d3622);
      const mossLintel = toonMat(0x4f7435);
      const hanji = new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.91 });
      pulseMat = hanji;
      addBox(doorW + 0.12, doorH + 0.08, embedD, agedCedar, 0, (doorH + 0.08) / 2, -embedD / 2 + 0.03);
      addBox(doorW + 0.16, 0.07, embedD + 0.02, mossLintel, 0, doorH + 0.07, -embedD / 2 + 0.04);
      const leafW = doorW / 2 - 0.015;
      for (const s of [-1, 1]) {
        const lx = s * (doorW / 4 + 0.004);
        addBox(leafW, doorH - 0.05, 0.03, agedCedar, lx, doorH / 2, 0.028);
        addBox(leafW - 0.06, doorH * 0.58, 0.025, hanji, lx, doorH * 0.56, 0.036);
        addBox(0.018, doorH * 0.58, 0.03, agedCedar, lx, doorH * 0.56, 0.04);
      }
      break;
    }

    case 'alpine-lodge': {
      // Rustic cedar-log & stone alpine chalet single door proportioned to the lodge
      doorW = 0.78; doorH = 1.02;
      const stone = toonMat(0x8e959f);
      const cedar = toonMat(0x824624);
      const burgundy = toonMat(0x742020);
      const warmPane = new THREE.MeshBasicMaterial({ color: 0xffe39f, transparent: true, opacity: 0.93 });
      pulseMat = warmPane;
      addBox(doorW + 0.16, doorH + 0.10, embedD, stone, 0, (doorH + 0.10) / 2, -embedD / 2 + 0.035);
      addBox(doorW + 0.12, 0.08, embedD + 0.02, burgundy, 0, doorH + 0.07, -embedD / 2 + 0.045);
      addBox(doorW, doorH - 0.04, 0.04, cedar, 0, (doorH - 0.04) / 2, 0.036);
      addBox(doorW * 0.48, doorH * 0.28, 0.035, warmPane, 0, doorH * 0.68, 0.048);
      addBox(0.04, 0.09, 0.05, toonMat(0xd9b24c), doorW * 0.30, doorH * 0.46, 0.055);
      break;
    }

    case 'bathhouse': {
      // Gangcheoldo Bathhouse: seasoned timber sliding doors with slate-blue noren curtain header
      doorW = 0.86; doorH = 1.06;
      const timber = toonMat(0x543822);
      const norenBlue = toonMat(0x4a6b86);
      const norenStripe = toonMat(0xe8f1f8);
      const steamGlass = new THREE.MeshBasicMaterial({ color: 0xffe8bd, transparent: true, opacity: 0.92 });
      pulseMat = steamGlass;
      addBox(doorW + 0.14, doorH + 0.09, embedD, timber, 0, (doorH + 0.09) / 2, -embedD / 2 + 0.035);
      const leafW = doorW / 2 - 0.02;
      for (const s of [-1, 1]) {
        const lx = s * (doorW / 4 + 0.004);
        addBox(leafW, doorH - 0.05, 0.035, timber, lx, doorH / 2, 0.034);
        addBox(leafW - 0.07, doorH * 0.56, 0.03, steamGlass, lx, doorH * 0.46, 0.044);
      }
      // Traditional bathhouse noren curtain across the upper doorway
      for (const i of [-1, 0, 1]) {
        addBox(doorW / 3 - 0.03, 0.24, 0.035, norenBlue, i * (doorW / 3), doorH - 0.14, 0.056);
        addBox(doorW / 3 - 0.06, 0.03, 0.04, norenStripe, i * (doorW / 3), doorH - 0.22, 0.06);
      }
      break;
    }

    case 'home': {
      // Protagonist's Home: warm cream stucco & terracotta-red cottage entry with
      // honey-oak paneled door, mullioned 4-pane window, brass knob, house plaque & sill.
      doorW = 0.68; doorH = 0.96;
      const creamStucco = toonMat(0xe4c7a0);
      const terracotta = toonMat(0xc84130);
      const honeyOak = toonMat(0x8c542f);
      const darkOak = toonMat(0x63391e);
      const warmStone = toonMat(0xcfc5b2);
      const brass = toonMat(0xe4bc52);
      const pane = new THREE.MeshBasicMaterial({ color: 0xffe8ad, transparent: true, opacity: 0.94 });
      pulseMat = pane;
      // Cream stucco wall-blend surround + dark-oak inner jamb
      addBox(doorW + 0.20, doorH + 0.12, embedD, creamStucco, 0, (doorH + 0.12) / 2, -embedD / 2 + 0.028);
      addBox(doorW + 0.08, doorH + 0.05, embedD, darkOak, 0, (doorH + 0.05) / 2, -embedD / 2 + 0.036);
      // Terracotta pitched mini-gable hood + timber corbels matching home.glb's red tile roof
      addBox(doorW + 0.30, 0.065, embedD + 0.10, terracotta, 0, doorH + 0.11, -embedD / 2 + 0.075);
      addBox(doorW + 0.20, 0.045, embedD + 0.07, terracotta, 0, doorH + 0.155, -embedD / 2 + 0.06);
      for (const s of [-1, 1]) {
        addBox(0.045, 0.09, 0.09, darkOak, s * (doorW / 2 + 0.07), doorH + 0.05, 0.055);
      }
      // Honey-oak door leaf + recessed lower wainscoting panel + mullioned upper cottage window
      addBox(doorW, doorH - 0.03, 0.038, honeyOak, 0, (doorH - 0.03) / 2 + 0.03, 0.038);
      addBox(doorW * 0.68, doorH * 0.28, 0.018, darkOak, 0, doorH * 0.24, 0.052);
      addBox(doorW * 0.56, doorH * 0.30, 0.022, pane, 0, doorH * 0.69, 0.050);
      addBox(doorW * 0.56, 0.022, 0.028, darkOak, 0, doorH * 0.69, 0.054);
      addBox(0.022, doorH * 0.30, 0.028, darkOak, 0, doorH * 0.69, 0.054);
      // Brass handle + lockplate + cute side wooden nameplate + flush stone sill
      addBox(0.038, 0.085, 0.04, brass, doorW * 0.33, doorH * 0.45, 0.058);
      addBox(0.11, 0.065, 0.02, terracotta, -(doorW / 2 + 0.15), doorH * 0.62, 0.036);
      addBox(0.08, 0.035, 0.024, creamStucco, -(doorW / 2 + 0.15), doorH * 0.62, 0.040);
      addBox(doorW + 0.22, 0.04, 0.12, warmStone, 0, 0.02, 0.035);
      break;
    }

    case 'rival': {
      // Rival's Residence: sleek slate-navy & crisp architectural-white modern entry
      // with cantilevered flat hood, 3 horizontal frosted lites matching rival.glb's
      // horizontal siding, brushed-steel pull bar, intercom plate & dark granite sill.
      doorW = 0.68; doorH = 0.96;
      const archWhite = toonMat(0xe6ebf3);
      const slateNavy = toonMat(0x1e2a46);
      const deepSlate = toonMat(0x141d33);
      const brushedSteel = toonMat(0xbac6d8);
      const darkGranite = toonMat(0x4e5768);
      const skyGlass = new THREE.MeshBasicMaterial({ color: 0xc2e8ff, transparent: true, opacity: 0.94 });
      pulseMat = skyGlass;
      // Crisp white architectural surround + deep-slate inner reveal
      addBox(doorW + 0.20, doorH + 0.12, embedD, archWhite, 0, (doorH + 0.12) / 2, -embedD / 2 + 0.028);
      addBox(doorW + 0.07, doorH + 0.05, embedD, deepSlate, 0, (doorH + 0.05) / 2, -embedD / 2 + 0.036);
      // Modern cantilevered flat slate-navy canopy + thin white fascia + downlight strip
      addBox(doorW + 0.28, 0.06, embedD + 0.11, slateNavy, 0, doorH + 0.115, -embedD / 2 + 0.08);
      addBox(doorW + 0.29, 0.022, 0.03, archWhite, 0, doorH + 0.115, 0.125);
      addBox(doorW * 0.55, 0.016, 0.04, skyGlass, 0, doorH + 0.082, 0.075);
      // Slate-navy contemporary composite door leaf + 3 stacked horizontal frosted glass lites
      addBox(doorW, doorH - 0.03, 0.038, slateNavy, 0, (doorH - 0.03) / 2 + 0.03, 0.038);
      for (const ry of [0.30, 0.52, 0.74]) {
        addBox(doorW * 0.44, 0.10, 0.022, skyGlass, -0.05, doorH * ry, 0.050);
        addBox(doorW * 0.46, 0.016, 0.025, brushedSteel, -0.05, doorH * ry - 0.052, 0.051);
      }
      // Long brushed-steel vertical pull handle + modern intercom plaque + granite sill
      addBox(0.028, doorH * 0.44, 0.045, brushedSteel, doorW * 0.32, doorH * 0.48, 0.060);
      addBox(0.075, 0.11, 0.022, brushedSteel, doorW / 2 + 0.13, doorH * 0.56, 0.038);
      addBox(0.035, 0.025, 0.026, skyGlass, doorW / 2 + 0.13, doorH * 0.585, 0.042);
      addBox(doorW + 0.22, 0.04, 0.12, darkGranite, 0, 0.02, 0.035);
      break;
    }
  }

  return {
    group: g,
    doorHalfW: (doorW + 0.16) / 2,
    doorH,
    update(t: number) {
      if (pulseMat) {
        pulseMat.opacity = 0.87 + 0.11 * (0.5 + 0.5 * Math.sin(t * 2.6));
      }
    },
  };
}

/** Cozy Pokémon-town red & cream wooden mailbox fallback while Blender poke_mailbox.glb streams in. */
export function makeDioramaMailbox(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.10, 12), toonMat(0xcbc2b4));
  base.position.y = 0.05;
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.64, 0.13), toonMat(0x9e6336));
  post.position.y = 0.38;
  const boxLow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.46), toonMat(0xfaefe0));
  boxLow.position.set(0, 0.76, 0.02);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.46, 14, 1, false, 0, Math.PI), toonMat(0xe43b38));
  hood.rotation.z = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.position.set(0, 0.85, 0.02);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.10), toonMat(0xf5c844));
  flag.position.set(0.21, 0.90, 0.06);
  g.add(base, post, boxLow, hood, flag);
  return g;
}

/** Pastel wooden flower & berry cart fallback while Blender poke_flower_cart.glb streams in. */
export function makeDioramaFlowerCart(): THREE.Group {
  const g = new THREE.Group();
  const oakMat = toonMat(0xab6c3b);
  const mintMat = toonMat(0x7fd4b2);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.30, 0.74), mintMat);
  tray.position.y = 0.56;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.80), oakMat);
  rim.position.y = 0.72;
  g.add(tray, rim);
  for (const s of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 16), oakMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(-0.14, 0.24, s * 0.41);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.40, 0.08), oakMat);
    leg.position.set(0.38, 0.20, s * 0.28);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.88, 8), oakMat);
    pole.position.set(s * 0.44, 1.14, -0.26);
    g.add(wheel, leg, pole);
  }
  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.88), toonMat(0xf05c56));
  awning.position.set(0, 1.56, 0);
  awning.rotation.x = 0.14;
  g.add(awning);
  const blooms = [0xff89b5, 0xffd84d, 0x7fd0ff, 0xff9d5c];
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), toonMat(blooms[i % blooms.length]!));
    b.position.set(-0.34 + (i % 4) * 0.23, 0.78, i < 4 ? -0.15 : 0.15);
    g.add(b);
  }
  return g;
}

/** Korean Hongsalmun / mountain-spirit elemental shrine gate with a hovering spirit orb when active. */
export function makeElementalShrineGate(accent = 0x8fd8ff, active = true): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'shrine-fallback-body';
  const stone = toonMat(0xcac3b6);
  const redWood = toonMat(0xc8342b);
  const roofMat = toonMat(0x305850);
  const goldMat = toonMat(0xe8bd48);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.18, 0.86), stone);
  plinth.position.y = 0.09;
  body.add(plinth);
  for (const sx of [-0.54, 0.54]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.18, 10), stone);
    foot.position.set(sx, 0.26, 0);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 1.48, 12), redWood);
    pillar.position.set(sx, 1.04, 0);
    body.add(foot, pillar);
  }
  for (const y of [1.46, 1.72]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.10, 0.13), redWood);
    beam.position.y = y;
    body.add(beam);
  }
  for (let i = -3; i <= 3; i++) {
    const sal = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.28, 6), goldMat);
    sal.position.set(i * 0.14, 1.59, 0);
    body.add(sal);
  }
  const roof = hipRoof(1.88, 0.76, 0.42, 1.78, 0x305850);
  roof.material = roofMat;
  body.add(roof);
  g.add(body);

  if (active) {
    const aura = new THREE.Group();
    aura.name = 'shrine-spirit-aura';
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.20, 1),
      new THREE.MeshBasicMaterial({ color: accent }),
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.34, depthWrite: false }),
    );
    aura.position.set(0, 0.96, 0.04);
    aura.add(core, halo);
    g.add(aura);
  }
  return g;
}

// ── Pokémon Legends: Arceus (Hisui × Onnuri) Frame-0 fallback props ─────────

/** Survey Corps Field Base Camp fallback while Blender arceus_base_camp.glb streams in. */
export function makeArceusBaseCamp(): THREE.Group {
  const g = new THREE.Group();
  const canvasMat = toonMat(0xede3cc);
  const indigoTrim = toonMat(0x2d4368);
  const cedarMat = toonMat(0x6e4a2c);
  const stoneMat = toonMat(0x7c766c);
  const tent = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.18, 4), canvasMat);
  tent.rotation.y = Math.PI / 4;
  tent.scale.set(1.15, 1, 0.92);
  tent.position.set(-0.22, 0.59, -0.18);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.14), indigoTrim);
  ridge.position.set(-0.22, 1.16, -0.18);
  g.add(tent, ridge);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), stoneMat);
    rock.position.set(0.48 + Math.cos(a) * 0.24, 0.06, 0.34 + Math.sin(a) * 0.24);
    g.add(rock);
  }
  const ember = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.26, 7),
    new THREE.MeshBasicMaterial({ color: 0xff8a30 }),
  );
  ember.position.set(0.48, 0.17, 0.34);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.92, 6), cedarMat);
  pole.position.set(0.48, 0.46, 0.12);
  pole.rotation.x = 0.22;
  g.add(ember, pole);
  return g;
}

/** Survey Corps Fast-Travel Waypost Flag fallback while Blender arceus_fast_travel_flag.glb streams in. */
export function makeArceusFastTravelFlag(): THREE.Group {
  const g = new THREE.Group();
  const cedar = toonMat(0x6b472a);
  const indigo = toonMat(0x273f6b);
  const gold = toonMat(0xe2b64c);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.26, 0.16, 8), toonMat(0x7c776e));
  base.position.y = 0.08;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.05, 8), cedar);
  mast.position.y = 1.08;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.06), cedar);
  arm.position.set(0.24, 1.98, 0);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.08, 0.035), indigo);
  banner.position.set(0.25, 1.40, 0);
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), gold);
  crest.scale.set(1, 1, 0.35);
  crest.position.set(0.25, 1.54, 0.025);
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.20, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe29a }),
  );
  lantern.position.set(-0.14, 1.72, 0);
  g.add(base, mast, arm, banner, crest, lantern);
  return g;
}

/** Apricorn & Tumblestone forage outcrop fallback while Blender arceus_apricorn_tumblestone.glb streams in. */
export function makeArceusApricornTumblestone(): THREE.Group {
  const g = new THREE.Group();
  const basalt = toonMat(0x5c5854);
  const crystalMat = toonMat(0xd96b28);
  const leafMat = toonMat(0x4b8748);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), basalt);
  rock.scale.set(1.2, 0.78, 1.05);
  rock.position.set(-0.08, 0.24, 0);
  const shardA = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 6), crystalMat);
  shardA.position.set(-0.10, 0.52, -0.04);
  shardA.rotation.z = 0.18;
  const shardB = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.46, 6), toonMat(0xf09a36));
  shardB.position.set(0.12, 0.40, 0.10);
  shardB.rotation.z = -0.26;
  const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), leafMat);
  bush.position.set(0.26, 0.28, -0.10);
  const apricorn = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), toonMat(0xd9412a));
  apricorn.position.set(0.34, 0.38, 0.04);
  g.add(rock, shardA, shardB, bush, apricorn);
  return g;
}

/** Ancient Wooden Poké Ball Shrine fallback while Blender arceus_wooden_pokeball_shrine.glb streams in. */
export function makeArceusWoodenPokeballShrine(): THREE.Group {
  const g = new THREE.Group();
  const stone = toonMat(0x888378);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.62, 8), stone);
  pedestal.position.y = 0.31;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.76), stone);
  cap.position.y = 0.66;
  const lower = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    toonMat(0x8c5a32),
  );
  const upper = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    toonMat(0xb83b28),
  );
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.05, 14), toonMat(0x2a2622));
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.06), toonMat(0xdfb24a));
  lower.position.y = upper.position.y = band.position.y = 0.94;
  clasp.position.set(0, 0.94, 0.23);
  g.add(pedestal, cap, lower, upper, band, clasp);
  return g;
}

/** Hisui Warden's Timber Watchtower fallback while Blender arceus_wardens_watchtower.glb streams in. */
export function makeArceusWardensWatchtower(): THREE.Group {
  const g = new THREE.Group();
  const cedar = toonMat(0x6b472b);
  const roofMat = toonMat(0x364a46);
  for (const sx of [-0.62, 0.62]) {
    for (const sz of [-0.62, 0.62]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.4, 7), cedar);
      post.position.set(sx, 1.7, sz);
      post.rotation.z = -sx * 0.06;
      post.rotation.x = sz * 0.06;
      g.add(post);
    }
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.62), toonMat(0x8c623c));
  deck.position.y = 2.45;
  const roof = hipRoof(2.05, 2.05, 0.68, 3.35, 0x364a46);
  roof.material = roofMat;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.04), toonMat(0x28416e));
  banner.position.set(0.76, 2.1, 0.68);
  g.add(deck, roof, banner);
  return g;
}

/** Ancient Hisui Wooden & Tumblestone Poké Ball fallback while Blender arceus_hisui_pokeball.glb streams in. */
export function makeArceusHisuiPokeball(): THREE.Group {
  return makePokeBallProp();
}

/** Ancient Celestica Ruin Pillar fallback while Blender arceus_celestica_ruin_pillar.glb streams in. */
export function makeArceusCelesticaRuinPillar(): THREE.Group {
  const g = new THREE.Group();
  const stone = toonMat(0xb8b2a2);
  const darkStone = toonMat(0x8f8a7c);
  const gold = toonMat(0xe6b84c);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 1.1), darkStone);
  plinth.position.y = 0.12;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 1.85, 12), stone);
  shaft.position.y = 1.14;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.18, 0.72), stone);
  cap.position.set(-0.03, 2.12, 0.02);
  cap.rotation.z = 0.09;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 18), gold);
  ring.position.set(0, 2.48, 0);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0x72ebe0 }));
  gem.position.set(0, 2.48, 0);
  g.add(plinth, shaft, cap, ring, gem);
  return g;
}

/** Jubilife Village Lashed-Timber Gate fallback while Blender arceus_jubilife_village_gate.glb streams in. */
export function makeArceusJubilifeVillageGate(): THREE.Group {
  const g = new THREE.Group();
  const cedar = toonMat(0x6e4427);
  const roofMat = toonMat(0x365c54);
  const indigo = toonMat(0x253c64);
  const gold = toonMat(0xe2b44a);
  for (const sx of [-1.32, 1.32]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.26, 10), toonMat(0x888276));
    foot.position.set(sx, 0.13, 0);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.95, 10), cedar);
    col.position.set(sx, 1.65, 0);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.1, 0.04), indigo);
    banner.position.set(sx * 1.18, 1.68, 0.08);
    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.26, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xffe39c }),
    );
    lantern.position.set(sx * 0.76, 2.06, 0.12);
    g.add(foot, col, banner, lantern);
  }
  const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 0.18), cedar);
  tieBeam.position.y = 2.34;
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.22, 0.24), cedar);
  topBeam.position.y = 2.78;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.18, 0.72), roofMat);
  roof.position.y = 3.02;
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.14), gold);
  plaque.position.y = 2.56;
  g.add(tieBeam, topBeam, roof, plaque);
  return g;
}
