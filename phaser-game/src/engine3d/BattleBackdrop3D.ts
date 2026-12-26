import { daylight } from './Daylight';
import * as THREE from 'three';
import type { BattleArenaTheme } from './BattleArenaThemes';
import type { OutdoorBattleTheme } from './BattleGeography';

const assetUrl = (path: string): string =>
  typeof document !== 'undefined' ? new URL(path, document.baseURI).toString() : path;

export type BattleBackdropBiome =
  | 'meadow'
  | 'forest'
  | 'coast'
  | 'autumn'
  | 'snow'
  | 'cave'
  | 'volcano'
  | 'icecave'
  | 'ruins'
  | 'haunted'
  | 'stadium'
  | 'idol'
  | 'northern';

const BACKDROP_VERSION = '2026-12-20d';
const BACKDROP_URLS: Record<BattleBackdropBiome, string> = {
  meadow:   `assets/battle/battle_bg_meadow.webp?v=${BACKDROP_VERSION}`,
  forest:   `assets/battle/battle_bg_forest.webp?v=${BACKDROP_VERSION}`,
  coast:    `assets/battle/battle_bg_coast.webp?v=${BACKDROP_VERSION}`,
  autumn:   `assets/battle/battle_bg_autumn.webp?v=${BACKDROP_VERSION}`,
  snow:     `assets/battle/battle_bg_snow.webp?v=${BACKDROP_VERSION}`,
  cave:     `assets/battle/battle_bg_cave.webp?v=${BACKDROP_VERSION}`,
  volcano:  `assets/battle/battle_bg_volcano.webp?v=${BACKDROP_VERSION}`,
  icecave:  `assets/battle/battle_bg_icecave.webp?v=${BACKDROP_VERSION}`,
  ruins:    `assets/battle/battle_bg_ruins.webp?v=${BACKDROP_VERSION}`,
  haunted:  `assets/battle/battle_bg_haunted.webp?v=${BACKDROP_VERSION}`,
  stadium:  `assets/battle/battle_bg_stadium.webp?v=${BACKDROP_VERSION}`,
  idol:     `assets/battle/battle_bg_idol.webp?v=${BACKDROP_VERSION}`,
  northern: `assets/battle/battle_bg_northern.webp?v=${BACKDROP_VERSION}`,
};

// CameraRig battle sightline (-2.42, 2.90, 6.32) -> (0.22, 0.48, -0.60) points
// ~20.9° toward (+X, -Z). Rotating the curved dome by -0.32 rad centers the
// 21:9 Nano Banana focal composition right behind the opposing Pokémon.
const BATTLE_SIGHTLINE_YAW = -0.32;

const textureCache = new Map<BattleBackdropBiome, THREE.Texture>();
const textureLoader = new THREE.TextureLoader();

function loadBackdropTexture(biome: BattleBackdropBiome): THREE.Texture {
  const cached = textureCache.get(biome);
  if (cached) return cached;
  const tex = textureLoader.load(assetUrl(BACKDROP_URLS[biome]));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  textureCache.set(biome, tex);
  return tex;
}

/** Build an inward-facing 3D curved dome-cyclorama geometry (arc around -Z) whose
 *  upper band curves gently overhead like a planetarium dome for true 3D depth. */
function buildCurvedDomeGeometry(
  radius: number,
  height: number,
  arcRad: number,
  segU = 72,
  segV = 24,
): THREE.BufferGeometry {
  const thetaStart = Math.PI - arcRad * 0.5;
  const geo = new THREE.CylinderGeometry(radius, radius, height, segU, segV, true, thetaStart, arcRad);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const halfH = height * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const vNorm = (y + halfH) / Math.max(0.001, height);
    const domeT = Math.max(0, (vNorm - 0.45) / 0.55);
    const shrink = 1 - 0.28 * domeT * domeT;
    pos.setXYZ(i, x * shrink, y, z * shrink);
    uv.setX(i, 1 - uv.getX(i));
  }
  geo.computeVertexNormals();
  return geo;
}

function makeCycloramaMaterial(
  texture: THREE.Texture,
  tintHex: number,
  tintStrength: number,
  glowHex: number,
  glowStrength: number,
  bottomFade = 0.10,
  topFade = 0.94,
  outdoors = false,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      map: { value: texture },
      tint: { value: new THREE.Color(tintHex) },
      tintMix: { value: tintStrength },
      glow: { value: new THREE.Color(glowHex) },
      glowMix: { value: glowStrength },
      bottomEdge: { value: bottomFade },
      topEdge: { value: topFade },
      hourTint: outdoors ? daylight.backdrop : { value: new THREE.Color(0xffffff) },
      night: outdoors ? daylight.night : { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D map;
      uniform vec3 tint;
      uniform float tintMix;
      uniform vec3 glow;
      uniform float glowMix;
      uniform float bottomEdge;
      uniform float topEdge;
      uniform vec3 hourTint;
      uniform float night;
      varying vec2 vUv;

      void main() {
        vec4 texel = texture2D(map, vUv);
        vec3 col = mix(texel.rgb, texel.rgb * tint * 1.32, tintMix);
        float band = (vUv.y - 0.34) / 0.22;
        float horizonBand = exp(-band * band);
        col += glow * (glowMix * horizonBand);
        // Moonlight drains colour before it dims; brighter paint keeps a silver edge
        float value = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, vec3(value), night * 0.55) * hourTint;
        col += night * vec3(0.05, 0.07, 0.12) * smoothstep(0.55, 0.95, value);

        float fadeBot = smoothstep(0.0, bottomEdge, vUv.y);
        float fadeTop = 1.0 - smoothstep(topEdge, 1.0, vUv.y);
        float sideFade = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x));
        float alpha = fadeBot * fadeTop * sideFade;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function makeParallaxMistBand(radius: number, height: number, arcRad: number, colorHex: number, opacity: number): THREE.Mesh {
  const thetaStart = Math.PI - arcRad * 0.5;
  const geo = new THREE.CylinderGeometry(radius, radius, height, 48, 1, true, thetaStart, arcRad);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      mistColor: { value: new THREE.Color(colorHex) },
      maxAlpha: { value: opacity },
      hourTint: daylight.backdrop,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 mistColor;
      uniform float maxAlpha;
      uniform vec3 hourTint;
      varying vec2 vUv;
      void main() {
        float bell = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        float side = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        float a = pow(max(bell, 0.0), 1.6) * side * maxAlpha;
        if (a < 0.004) discard;
        gl_FragColor = vec4(mistColor * hourTint, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.noShadow = true;
  mesh.renderOrder = -1;
  return mesh;
}

function classifyOutdoorBiome(theme: OutdoorBattleTheme): {
  biome: BattleBackdropBiome;
  tint: number;
  tintMix: number;
  glow: number;
  glowMix: number;
  mist: number;
  mistOpacity: number;
} {
  switch (theme.geography) {
    case 'woodland':
    case 'forest':
      return { biome: 'forest', tint: 0xffffff, tintMix: 0.03, glow: 0xc2ffcf, glowMix: 0.07, mist: 0xd0f0d8, mistOpacity: 0.15 };
    case 'coast':
    case 'ocean':
    case 'ferry':
      return { biome: 'coast', tint: 0xffffff, tintMix: 0.03, glow: 0x9ee8ff, glowMix: 0.06, mist: 0xcff2ff, mistOpacity: 0.16 };
    case 'autumnCoast':
    case 'wetland':
      return { biome: 'autumn', tint: 0xffffff, tintMix: 0.04, glow: 0xffc478, glowMix: 0.08, mist: 0xf4dec4, mistOpacity: 0.15 };
    case 'snow':
    case 'snowForest':
    case 'coldPlateau':
      return { biome: 'snow', tint: 0xf4f9ff, tintMix: 0.04, glow: 0xcdeeff, glowMix: 0.07, mist: 0xe8f4ff, mistOpacity: 0.20 };
    case 'volcano':
      return { biome: 'volcano', tint: 0xffffff, tintMix: 0.04, glow: 0xff6224, glowMix: 0.14, mist: 0x8a341e, mistOpacity: 0.18 };
    case 'iceCave':
      return { biome: 'icecave', tint: 0xffffff, tintMix: 0.04, glow: 0x7ae8ff, glowMix: 0.12, mist: 0x8cdcf2, mistOpacity: 0.18 };
    case 'haunted':
      return { biome: 'haunted', tint: 0xffffff, tintMix: 0.04, glow: 0xb678ff, glowMix: 0.10, mist: 0x5d427c, mistOpacity: 0.20 };
    case 'cave':
      return { biome: 'cave', tint: 0xffffff, tintMix: 0.04, glow: 0x88b4e8, glowMix: 0.07, mist: 0x4b5570, mistOpacity: 0.18 };
    case 'ruins':
    case 'gorge':
      return { biome: 'ruins', tint: 0xffffff, tintMix: 0.03, glow: 0xffe4ad, glowMix: 0.07, mist: 0xdde8dc, mistOpacity: 0.15 };
    case 'mountain':
      return { biome: 'meadow', tint: 0xf0e6d2, tintMix: 0.08, glow: 0xffe4ad, glowMix: 0.07, mist: 0xdde8dc, mistOpacity: 0.16 };
    default:
      return { biome: 'meadow', tint: 0xffffff, tintMix: 0.02, glow: 0xfff0be, glowMix: 0.06, mist: 0xdff2e4, mistOpacity: 0.15 };
  }
}

function classifyStadiumBiome(theme: BattleArenaTheme): {
  biome: BattleBackdropBiome;
  tintMix: number;
  glowMix: number;
} {
  if (theme.family === 'northern') {
    return { biome: 'northern', tintMix: 0.08, glowMix: 0.08 };
  }
  switch (theme.motif) {
    case 'idol':
    case 'lantern':
      return { biome: 'idol', tintMix: 0.05, glowMix: 0.10 };
    case 'shadow':
    case 'spirit':
      return { biome: 'haunted', tintMix: 0.08, glowMix: 0.10 };
    case 'forest':
      return { biome: 'forest', tintMix: 0.06, glowMix: 0.08 };
    case 'frost':
    case 'crane':
      return { biome: 'icecave', tintMix: 0.06, glowMix: 0.09 };
    case 'forge':
      return { biome: 'volcano', tintMix: 0.08, glowMix: 0.11 };
    case 'quarry':
    case 'stone':
      return { biome: 'ruins', tintMix: 0.08, glowMix: 0.07 };
    default:
      return { biome: 'stadium', tintMix: 0.10, glowMix: 0.10 };
  }
}

/** Add a curved 3D panoramic sky-cyclorama dome + mid-ground atmospheric parallax
 *  mist behind an outdoor/cave 3D battle arena. */
export function addOutdoorBackdrop3D(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const cfg = classifyOutdoorBiome(theme);
  const tex = loadBackdropTexture(cfg.biome);
  const arc = Math.PI * 0.72;
  const isEnclosedCavern = cfg.biome === 'cave' || cfg.biome === 'volcano' || cfg.biome === 'icecave';
  const domeGeo = buildCurvedDomeGeometry(25.5, 23.8, arc, 72, 24);
  const domeMat = makeCycloramaMaterial(
    tex, cfg.tint, cfg.tintMix, cfg.glow, cfg.glowMix,
    0.09,
    isEnclosedCavern ? 0.97 : 0.93,
    !isEnclosedCavern,
  );
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.set(1.8, -0.45, -1.8);
  dome.rotation.y = BATTLE_SIGHTLINE_YAW;
  dome.userData.noShadow = true;
  dome.renderOrder = -2;
  root.add(dome);

  const mist = makeParallaxMistBand(16.2, 2.8, arc * 0.95, cfg.mist, cfg.mistOpacity);
  mist.position.set(1.1, 0.45, -1.2);
  mist.rotation.y = BATTLE_SIGHTLINE_YAW;
  root.add(mist);
}

/** Add a curved 3D championship stadium / sanctum / fortress coliseum dome outside
 *  Gym, Elite Four, and Champion arenas (excluding enclosed research labs). */
export function addStadiumBackdrop3D(root: THREE.Group, theme: BattleArenaTheme): void {
  if (theme.family === 'lab') return;
  const cfg = classifyStadiumBiome(theme);
  const tex = loadBackdropTexture(cfg.biome);
  const arc = Math.PI * 0.72;
  const domeGeo = buildCurvedDomeGeometry(19.6, 18.3, arc, 72, 24);
  const domeMat = makeCycloramaMaterial(
    tex, theme.accent, cfg.tintMix, theme.accent, cfg.glowMix, 0.08, 0.96,
  );
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.set(1.5, 0.6, -1.5);
  dome.rotation.y = BATTLE_SIGHTLINE_YAW;
  dome.userData.noShadow = true;
  dome.renderOrder = -2;
  root.add(dome);

  const glowBand = makeParallaxMistBand(13.8, 2.1, arc * 0.94, theme.accent, 0.12);
  glowBand.position.set(1.0, 1.35, -1.0);
  glowBand.rotation.y = BATTLE_SIGHTLINE_YAW;
  root.add(glowBand);
}
