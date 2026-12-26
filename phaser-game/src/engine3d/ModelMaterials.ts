import * as THREE from 'three';
import { daylight } from './Daylight';

type Surface = 'fur' | 'feather' | 'cloth' | 'leaf' | 'wood' | 'metal' | 'eye' | 'spectral' | 'skin';

interface DetailPair {
  color: THREE.CanvasTexture;
  height: THREE.CanvasTexture;
}

const detailCache = new Map<Surface, DetailPair>();

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/**
 * Inject Pokémon Legends: Arceus (Hisui) sumi-e brush-ink grazing silhouette contour,
 * soft cel-stepped watercolor luminance diffusion, and warm sunlit hanji-parchment rim
 * into Three.js MeshPhysicalMaterial while preserving skinning, morphs, vertex colours,
 * and authored base-colour textures.
 */
function attachHisuiWatercolorShader(
  material: THREE.MeshPhysicalMaterial,
  opts: {
    contourStrength: number;
    rimStrength: number;
    celQuantize: number;
    cacheKey: string;
    /** Grounded base by day; street-lamp wash and lit glass after dark. */
    building?: boolean;
  },
): void {
  const contourS = opts.contourStrength.toFixed(3);
  const rimS = opts.rimStrength.toFixed(3);
  const celQ = opts.celQuantize.toFixed(3);

  material.onBeforeCompile = (shader) => {
    if (opts.building) {
      shader.uniforms.uPkNight = daylight.night;
      shader.vertexShader = 'varying vec3 vPkWorld;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vPkWorld = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
        #else
          vPkWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        #endif`);
      shader.fragmentShader = 'uniform float uPkNight;\nvarying vec3 vPkWorld;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `{
        float h = max( 0.0, vPkWorld.y );
        outgoingLight *= mix( 0.74, 1.0, smoothstep( 0.05, 1.1, h ) );
        float up = inverseTransformDirection( normal, viewMatrix ).y;
        // Lamps stand below the eaves: walls and roof undersides catch them, tiles do not
        float wash = ( 0.62 * exp( -h * 0.42 ) + 0.10 * exp( -h * 0.10 ) ) * clamp( 0.85 - up, 0.0, 1.25 );
        outgoingLight += diffuseColor.rgb * vec3( 1.0, 0.60, 0.27 ) * wash * uPkNight;
        // Teal glazing glows from inside, floor by floor
        vec3 a = diffuseColor.rgb;
        float glass = smoothstep( 1.25, 1.7, min( a.g, a.b ) / max( 0.02, a.r ) ) * smoothstep( 0.72, 0.9, a.g / max( 0.02, a.b ) )
          * smoothstep( 0.12, 0.3, a.g ) * ( 1.0 - smoothstep( 0.3, 0.7, abs( up ) ) );
        vec3 room = floor( vPkWorld * vec3( 1.1, 1.3, 1.1 ) );
        float lit = 0.45 + 0.55 * smoothstep( 0.2, 0.9, fract( sin( dot( room, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5 ) );
        outgoingLight += mix( a, vec3( 1.0, 0.80, 0.48 ), 0.30 ) * glass * lit * 0.34 * uPkNight;
      }
      #include <opaque_fragment>`);
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float pkNdotV = clamp( dot( geometryNormal, geometryViewDir ), 0.0, 1.0 );
      float pkRim = 1.0 - pkNdotV;
      float pkLum = dot( outgoingLight, vec3( 0.299, 0.587, 0.114 ) );
      float pkSteppedLum = mix( pkLum, floor( pkLum * 4.5 + 0.35 ) / 4.5, ${celQ} );
      outgoingLight *= ( pkLum > 0.001 ) ? mix( 1.0, clamp( pkSteppedLum / pkLum, 0.80, 1.16 ), 0.62 ) : 1.0;
      float pkUpBias = clamp( geometryNormal.y * 0.55 + 0.55, 0.0, 1.0 );
      float pkWarmRim = pow( pkRim, 2.35 ) * pkUpBias * ${rimS};
      outgoingLight += mix( diffuseColor.rgb, vec3( 1.0, 0.945, 0.80 ), 0.64 ) * pkWarmRim;
      float pkSumiEdge = smoothstep( 0.70, 0.94, pkRim ) * ${contourS};
      outgoingLight = mix( outgoingLight, vec3( 0.082, 0.098, 0.135 ), pkSumiEdge );
      #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => opts.cacheKey;
}

function makeDetails(surface: Surface): DetailPair {
  const cached = detailCache.get(surface);
  if (cached) return cached;
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  const heightCanvas = document.createElement('canvas');
  colorCanvas.width = colorCanvas.height = heightCanvas.width = heightCanvas.height = size;
  const color = colorCanvas.getContext('2d')!;
  const height = heightCanvas.getContext('2d')!;
  color.fillStyle = '#f5f2ea'; color.fillRect(0, 0, size, size);
  height.fillStyle = '#808080'; height.fillRect(0, 0, size, size);
  const random = seeded(surface.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0));

  if (surface === 'cloth') {
    for (let p = 0; p < size; p += 5) {
      color.strokeStyle = p % 10 ? 'rgba(255,252,244,.16)' : 'rgba(24,30,42,.09)';
      height.strokeStyle = p % 10 ? 'rgba(225,225,225,.28)' : 'rgba(42,42,42,.24)';
      color.beginPath(); color.moveTo(p, 0); color.lineTo(p, size); color.stroke();
      color.beginPath(); color.moveTo(0, p); color.lineTo(size, p); color.stroke();
      height.beginPath(); height.moveTo(p, 0); height.lineTo(p, size); height.stroke();
      height.beginPath(); height.moveTo(0, p); height.lineTo(size, p); height.stroke();
    }
  } else if (surface === 'fur' || surface === 'feather') {
    const count = surface === 'fur' ? 1900 : 900;
    for (let i = 0; i < count; i++) {
      const x = random() * size, y = random() * size;
      const len = (surface === 'fur' ? 2 : 5) + random() * (surface === 'fur' ? 6 : 12);
      const bend = (random() - 0.5) * 2.5;
      color.strokeStyle = `rgba(${random() > 0.5 ? 255 : 34},${random() > 0.5 ? 250 : 38},${random() > 0.5 ? 238 : 46},${surface === 'fur' ? 0.05 : 0.07})`;
      height.strokeStyle = random() > 0.48 ? 'rgba(235,235,235,.22)' : 'rgba(30,30,30,.14)';
      for (const ctx of [color, height]) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + bend, y + len * 0.5, x + bend * 0.5, y + len); ctx.stroke();
      }
    }
  } else if (surface === 'leaf') {
    for (let x = -size; x < size * 2; x += 26) {
      color.strokeStyle = 'rgba(255,255,210,.085)'; height.strokeStyle = 'rgba(225,225,225,.2)';
      for (const ctx of [color, height]) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + size * 0.55, size); ctx.stroke();
        for (let y = 24; y < size; y += 30) {
          const vx = x + y * 0.55;
          ctx.beginPath(); ctx.moveTo(vx, y); ctx.lineTo(vx - 20, y + 18); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(vx, y); ctx.lineTo(vx + 20, y + 18); ctx.stroke();
        }
      }
    }
  } else if (surface === 'wood') {
    for (let y = 0; y < size; y += 7) {
      const wave = Math.sin(y * 0.12) * 7;
      color.strokeStyle = y % 14 ? 'rgba(255,220,160,.08)' : 'rgba(45,22,8,.10)';
      height.strokeStyle = y % 14 ? 'rgba(220,220,220,.19)' : 'rgba(38,38,38,.17)';
      for (const ctx of [color, height]) {
        ctx.beginPath();
        for (let x = 0; x <= size; x += 8) {
          const yy = y + Math.sin(x * 0.08 + y) * 2 + wave * Math.sin(x * 0.016);
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
    }
  } else {
    for (let i = 0; i < 1300; i++) {
      const x = random() * size, y = random() * size, alpha = 0.018 + random() * 0.032;
      color.fillStyle = random() > 0.5 ? `rgba(255,252,242,${alpha})` : `rgba(24,28,36,${alpha})`;
      height.fillStyle = random() > 0.5 ? 'rgba(210,210,210,.12)' : 'rgba(46,46,46,.1)';
      color.fillRect(x, y, 1.2, 1.2); height.fillRect(x, y, 1.2, 1.2);
    }
  }

  const finish = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(surface === 'cloth' ? 7 : surface === 'fur' ? 5 : 3.5, surface === 'cloth' ? 9 : surface === 'fur' ? 7 : 4.5);
    texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.userData.pkSharedDetailTexture = true;
    texture.needsUpdate = true;
    return texture;
  };
  const pair = { color: finish(colorCanvas, true), height: finish(heightCanvas, false) };
  detailCache.set(surface, pair);
  return pair;
}

function surfaceFor(materialName: string, meshName: string): Surface {
  const name = `${materialName} ${meshName}`.toLowerCase();
  if (/wisp|smoke|spirit|glow|ember/.test(name)) return 'spectral';
  if (/eye|iris|pupil|catchlight/.test(name)) return 'eye';
  // Avoid matching organic parts like beaks, golden fur/feathers, or leaf blades as chrome.
  if (/staff_tip/.test(name)) return 'metal';
  if (/pipe|wood|acorn|staff|bowl/.test(name)) return 'wood';
  if (/robe|cloth|collar|bow|band|ribbon/.test(name)) return 'cloth';
  if (/leaf|tail|green/.test(name)) return 'leaf';
  if (/feather|wing|plume|mane|crest|beak/.test(name)) return 'feather';
  if (/fur|tiger|orange|stripe|body|head|arm|leg|paw/.test(name)) return 'fur';
  return 'skin';
}

function productionMaterial(source: THREE.MeshStandardMaterial, meshName: string): THREE.MeshStandardMaterial {
  const surface = surfaceFor(source.name, meshName);
  if (surface === 'spectral') {
    const spectral = source.clone();
    spectral.transparent = true;
    spectral.depthWrite = false;
    spectral.roughness = 0.22;
    spectral.metalness = 0;
    spectral.envMapIntensity = 1.1;
    spectral.userData.pkProductionMaterial = true;
    return spectral;
  }
  const detail = makeDetails(surface);
  // Higgsfield image-to-3D exports carry the Pokémon's painted colours in an
  // embedded base-colour texture. Keep every authored GLB map and use our
  // procedural texture only when the source truly has no map.
  const authoredBump = !!source.bumpMap;
  // Vertex-coloured sculpture meshes carry their colour in COLOR_0 and ship NO UVs.
  const vertexColoured = source.vertexColors === true && !source.map;
  const detailColor = vertexColoured ? null : detail.color;
  const detailBump = vertexColoured ? null : detail.height;
  const isMetal = surface === 'metal';
  const sharedPackedRoughness = !isMetal && !!source.metalnessMap && source.roughnessMap === source.metalnessMap;
  const parameters: THREE.MeshPhysicalMaterialParameters = {
    name: source.name,
    color: source.color.clone(),
    emissive: source.emissive.clone(),
    emissiveIntensity: source.emissiveIntensity,
    opacity: source.opacity,
    transparent: source.transparent,
    alphaTest: source.alphaTest,
    depthWrite: source.depthWrite,
    side: source.side,
    vertexColors: source.vertexColors,
    map: source.map ?? detailColor,
    alphaMap: source.alphaMap,
    aoMap: source.aoMap,
    aoMapIntensity: source.aoMapIntensity,
    emissiveMap: source.emissiveMap,
    lightMap: source.lightMap,
    lightMapIntensity: source.lightMapIntensity,
    metalnessMap: isMetal ? source.metalnessMap : null,
    normalMap: source.normalMap,
    normalScale: source.normalScale.clone(),
    roughnessMap: sharedPackedRoughness ? null : source.roughnessMap,
    bumpMap: source.bumpMap ?? detailBump,
    bumpScale: source.bumpScale,
    roughness: source.roughness,
    metalness: source.metalness,
    envMapIntensity: surface === 'eye' ? 1.35 : isMetal ? 0.85 : 0.48,
  };
  const material = new THREE.MeshPhysicalMaterial(parameters);
  material.userData.pkProductionMaterial = true;
  material.userData.pkAuthoredBaseColorMap = !!source.map;

  if (surface === 'eye') {
    material.roughness = 0.08; material.metalness = 0; if (!authoredBump) material.bumpScale = 0.002;
    material.clearcoat = 1; material.clearcoatRoughness = 0.035; material.specularIntensity = 1;
  } else if (surface === 'metal') {
    material.roughness = 0.40; material.metalness = 0.42; if (!authoredBump) material.bumpScale = 0.008;
    material.clearcoat = 0.12; material.clearcoatRoughness = 0.34;
    attachHisuiWatercolorShader(material, {
      contourStrength: 0.32,
      rimStrength: 0.22,
      celQuantize: 0.24,
      cacheKey: 'pk-hisui-creature-metal-v1',
    });
  } else if (surface === 'cloth') {
    material.roughness = 0.86; material.metalness = 0; if (!authoredBump) material.bumpScale = 0.035;
    material.sheen = 0.22; material.sheenColor.copy(source.color).lerp(new THREE.Color(0xfff5dc), 0.32);
    material.sheenRoughness = 0.84; material.specularIntensity = 0.36;
    attachHisuiWatercolorShader(material, {
      contourStrength: 0.42,
      rimStrength: 0.20,
      celQuantize: 0.34,
      cacheKey: 'pk-hisui-creature-body-v1',
    });
  } else if (surface === 'fur' || surface === 'feather') {
    material.roughness = surface === 'fur' ? 0.78 : 0.72; material.metalness = 0;
    if (!authoredBump) material.bumpScale = surface === 'fur' ? 0.024 : 0.032;
    material.sheen = surface === 'fur' ? 0.24 : 0.28;
    material.sheenColor.copy(source.color).lerp(new THREE.Color(0xfff6e2), 0.36);
    material.sheenRoughness = 0.76; material.specularIntensity = 0.38;
    attachHisuiWatercolorShader(material, {
      contourStrength: 0.42,
      rimStrength: 0.20,
      celQuantize: 0.34,
      cacheKey: 'pk-hisui-creature-body-v1',
    });
  } else if (surface === 'leaf') {
    material.roughness = 0.66; material.metalness = 0; if (!authoredBump) material.bumpScale = 0.028;
    material.clearcoat = 0.04; material.clearcoatRoughness = 0.58; material.specularIntensity = 0.42;
    attachHisuiWatercolorShader(material, {
      contourStrength: 0.42,
      rimStrength: 0.20,
      celQuantize: 0.34,
      cacheKey: 'pk-hisui-creature-body-v1',
    });
  } else if (surface === 'wood') {
    material.roughness = 0.70; material.metalness = 0.02; if (!authoredBump) material.bumpScale = 0.038;
    material.clearcoat = 0.03; material.clearcoatRoughness = 0.62; material.specularIntensity = 0.40;
    attachHisuiWatercolorShader(material, {
      contourStrength: 0.42,
      rimStrength: 0.20,
      celQuantize: 0.34,
      cacheKey: 'pk-hisui-creature-body-v1',
    });
  } else {
    material.roughness = THREE.MathUtils.clamp(Math.max(0.64, source.roughness), 0.64, 0.86);
    material.metalness = Math.min(0.03, source.metalness);
    if (!authoredBump) material.bumpScale = 0.01;
    material.clearcoat = 0;
    material.clearcoatRoughness = 0.72;
    material.specularIntensity = 0.38;
    material.sheen = 0.08;
    material.sheenColor.copy(source.color).lerp(new THREE.Color(0xfff5df), 0.40);
    material.sheenRoughness = 0.82;
    attachHisuiWatercolorShader(material, {
      contourStrength: 0.42,
      rimStrength: 0.20,
      celQuantize: 0.34,
      cacheKey: 'pk-hisui-creature-body-v1',
    });
  }
  return material;
}

/**
 * Fallback runtime architectural vertex painter for any future Blender GLB
 * exported without material slots or `COLOR_0` attributes.
 */
export function paintUntexturedArchitecture(root: THREE.Object3D, propId: string): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const hasTextureOrVertexColor = !!mesh.geometry.getAttribute('color') || mats.some((m) => {
      const std = m as THREE.MeshStandardMaterial | undefined;
      return !!(std && (std.map || std.emissiveMap || (m instanceof THREE.MeshBasicMaterial)));
    });
    const isDefaultMetallicWhite = mats.every((m) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return false;
      return !m.map && !m.metalnessMap && m.metalness >= 0.95 && m.color.r > 0.95 && m.color.g > 0.95 && m.color.b > 0.95;
    });
    if (!hasTextureOrVertexColor && isDefaultMetallicWhite) meshes.push(mesh);
  });
  if (!meshes.length) return;

  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const bounds = new THREE.Box3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  const meshMatrices = meshes.map((mesh) => {
    const toRoot = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
    const pos = mesh.geometry.getAttribute('position');
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
        bounds.expandByPoint(v);
      }
    }
    return toRoot;
  });

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);
  if (size.y < 1e-4) return;

  const archMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.04,
    clearcoat: 0.04,
    clearcoatRoughness: 0.64,
    envMapIntensity: 0.72,
  });
  attachHisuiWatercolorShader(archMat, {
    contourStrength: 0.34,
    rimStrength: 0.15,
    celQuantize: 0.28,
    cacheKey: 'pk-hisui-arch-v2',
    building: true,
  });
  archMat.userData.pkArchMaterial = true;

  const cOut = new THREE.Color();
  const isJongmyo = /jongmyo/i.test(propId);
  const isStation = /station|soolstation/i.test(propId);

  meshes.forEach((mesh, idx) => {
    const geo = mesh.geometry.clone();
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const toRoot = meshMatrices[idx];
    const normalMat = new THREE.Matrix3().getNormalMatrix(toRoot);
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
      if (norm) n.fromBufferAttribute(norm, i).applyMatrix3(normalMat).normalize();
      else n.set(0, 1, 0);

      const ny = THREE.MathUtils.clamp((v.y - bounds.min.y) / size.y, 0, 1);
      const nx = (v.x - center.x) / Math.max(1e-4, size.x * 0.5);
      const nz = (v.z - center.z) / Math.max(1e-4, size.z * 0.5);

      if (isJongmyo) {
        if (ny < 0.21) cOut.setHex(n.y > 0.65 ? 0xe5dfd3 : 0xd2cabd);
        else if (ny >= 0.58 || (ny > 0.48 && n.y > 0.42)) {
          const rib = 0.5 + 0.5 * Math.sin(nx * 46.0);
          cOut.setHex(0x33484c).lerp(new THREE.Color(0x466366), rib * 0.45);
        } else if (ny >= 0.50) {
          cOut.setHex(Math.abs(Math.sin(nx * 24.0)) > 0.55 ? 0x458e76 : 0xdba84f);
        } else {
          cOut.setHex(Math.abs(Math.sin(nx * 20.0)) > 0.56 || Math.abs(nx) > 0.88 ? 0xc84335 : 0xf4e6cb);
        }
      } else if (isStation) {
        const radial = Math.hypot(nx * 0.92, nz * 0.95);
        if (ny < 0.13) cOut.setHex(n.y > 0.6 ? 0xe2dcd0 : 0xcbc3b5);
        else if (ny > 0.89 && radial < 0.24) cOut.setHex(0xe8bd55);
        else if ((ny > 0.56 && radial < 0.38) || (ny > 0.68 && radial < 0.48)) {
          const domeRib = 0.5 + 0.5 * Math.sin(Math.atan2(nz, nx) * 16.0);
          cOut.setHex(0x59a694).lerp(new THREE.Color(0x7ac4b1), domeRib * 0.4);
        } else if (ny > 0.57 && n.y > 0.38) cOut.setHex(0x46586e);
        else {
          const stoneCourse = Math.abs(ny - 0.28) < 0.032 || Math.abs(ny - 0.49) < 0.034
            || Math.abs(Math.sin(nx * 15.0)) > 0.82;
          const windowBay = !stoneCourse && ny > 0.20 && ny < 0.46
            && Math.abs(Math.sin(nx * 15.0)) < 0.34 && Math.abs(n.z) > 0.55;
          cOut.setHex(windowBay ? 0xffe59e : stoneCourse ? 0xf2e7d3 : 0xc85a49);
        }
      } else {
        cOut.setHex(ny < 0.15 ? 0xd5cec2 : ny > 0.62 ? 0x4b749f : 0xf4ead8);
      }

      const ao = 0.90 + 0.14 * ny + 0.04 * Math.max(0, n.y);
      colors[i * 3] = Math.min(1, cOut.r * ao);
      colors[i * 3 + 1] = Math.min(1, cOut.g * ao);
      colors[i * 3 + 2] = Math.min(1, cOut.b * ao);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mesh.geometry = geo;
    mesh.material = archMat;
  });
}

/**
 * Give 3D environment buildings, KayKit houses, Blender Legends: Arceus props and
 * Kenney trees a cohesive Hisui sumi-watercolor finish.
 */
export function applyArchitecturalMaterials(root: THREE.Object3D, propId: string): void {
  paintUntexturedArchitecture(root, propId);
  const cache = new Map<THREE.Material, THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const tune = (mat: THREE.Material): THREE.Material => {
      const hit = cache.get(mat);
      if (hit) return hit;
      if (mat.userData?.pkArchMaterial || mat instanceof THREE.MeshBasicMaterial) return mat;
      if (mat instanceof THREE.MeshStandardMaterial) {
        const next = new THREE.MeshPhysicalMaterial({
          name: mat.name,
          color: mat.color.clone(),
          map: mat.map,
          emissive: mat.emissive.clone(),
          emissiveMap: mat.emissiveMap,
          emissiveIntensity: mat.emissiveIntensity,
          normalMap: mat.normalMap,
          normalScale: mat.normalScale.clone(),
          roughnessMap: mat.roughnessMap,
          metalnessMap: mat.metalnessMap,
          aoMap: mat.aoMap,
          aoMapIntensity: mat.aoMapIntensity,
          alphaMap: mat.alphaMap,
          transparent: mat.transparent,
          opacity: mat.opacity,
          alphaTest: mat.alphaTest,
          depthWrite: mat.depthWrite,
          side: mat.side,
          vertexColors: mat.vertexColors,
          roughness: THREE.MathUtils.clamp(mat.roughness, 0.48, 0.78),
          metalness: !mat.metalnessMap && mat.metalness > 0.22 ? 0.04 : mat.metalness,
          clearcoat: 0.04,
          clearcoatRoughness: 0.64,
          envMapIntensity: 0.72,
        });
        if (!next.map && !next.vertexColors) next.color.offsetHSL(0, 0.04, 0.015);
        attachHisuiWatercolorShader(next, {
          contourStrength: 0.34,
          rimStrength: 0.15,
          celQuantize: 0.28,
          cacheKey: 'pk-hisui-arch-v2',
    building: true,
        });
        next.userData.pkArchMaterial = true;
        cache.set(mat, next);
        return next;
      }
      if (mat instanceof THREE.MeshPhongMaterial || mat instanceof THREE.MeshLambertMaterial) {
        const next = new THREE.MeshPhysicalMaterial({
          name: mat.name,
          color: mat.color.clone().offsetHSL(0, 0.05, 0.02),
          map: mat.map,
          transparent: mat.transparent,
          opacity: mat.opacity,
          alphaTest: mat.alphaTest,
          side: mat.side,
          roughness: 0.60,
          metalness: 0.02,
          clearcoat: 0.04,
          clearcoatRoughness: 0.64,
        });
        attachHisuiWatercolorShader(next, {
          contourStrength: 0.34,
          rimStrength: 0.15,
          celQuantize: 0.28,
          cacheKey: 'pk-hisui-arch-v2',
    building: true,
        });
        next.userData.pkArchMaterial = true;
        cache.set(mat, next);
        return next;
      }
      return mat;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(tune) : tune(mesh.material);
  });
}

/** Replace flat GLTF base-color materials with Hisui sumi-watercolor PBR surfaces. */
export function applyProductionMaterials(root: THREE.Object3D): void {
  const materialCache = new Map<THREE.Material, THREE.Material>();
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const upgrade = (material: THREE.Material): THREE.Material => {
      const cached = materialCache.get(material);
      if (cached) return cached;
      if (!(material instanceof THREE.MeshStandardMaterial) || material.userData.pkProductionMaterial) return material;
      const next = productionMaterial(material, mesh.name);
      materialCache.set(material, next);
      return next;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(upgrade) : upgrade(mesh.material);
  });
}

/** Maximise texture clarity after a model reaches a renderer with known GPU limits. */
export function tuneModelTextures(root: THREE.Object3D, maxAnisotropy: number): void {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.Material[];
    for (const material of materials) {
      const standard = material as THREE.MeshStandardMaterial;
      for (const texture of [standard.map, standard.bumpMap, standard.normalMap, standard.roughnessMap]) {
        if (!texture) continue;
        texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
        texture.needsUpdate = true;
      }
    }
  });
}
