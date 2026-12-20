import * as THREE from 'three';
import type { BattleArenaTheme } from './BattleArenaThemes';
import type { OutdoorBattleTheme } from './BattleGeography';

const assetUrl = (path: string): string =>
  typeof document !== 'undefined' ? new URL(path, document.baseURI).toString() : path;

export type BattleBackdropBiome = 'meadow' | 'coast' | 'snow' | 'cave' | 'stadium';

const BACKDROP_VERSION = '2026-12-20b';
const BACKDROP_URLS: Record<BattleBackdropBiome, string> = {
  meadow:  `assets/battle/battle_bg_meadow.webp?v=${BACKDROP_VERSION}`,
  coast:   `assets/battle/battle_bg_coast.webp?v=${BACKDROP_VERSION}`,
  snow:    `assets/battle/battle_bg_snow.webp?v=${BACKDROP_VERSION}`,
  cave:    `assets/battle/battle_bg_cave.webp?v=${BACKDROP_VERSION}`,
  stadium: `assets/battle/battle_bg_stadium.webp?v=${BACKDROP_VERSION}`,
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
  // Cylinder theta=0 points along +Z, theta=PI along -Z. Center the arc on -Z.
  const thetaStart = Math.PI - arcRad * 0.5;
  const geo = new THREE.CylinderGeometry(radius, radius, height, segU, segV, true, thetaStart, arcRad);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const halfH = height * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const vNorm = (y + halfH) / Math.max(0.001, height); // 0 bottom .. 1 top
    // Curve the upper half inward so camera tilts and attack punch-ins see a continuous 3D sky dome.
    const domeT = Math.max(0, (vNorm - 0.45) / 0.55);
    const shrink = 1 - 0.28 * domeT * domeT;
    pos.setXYZ(i, x * shrink, y, z * shrink);
    // Flip horizontal UV for BackSide rendering so landmarks aren't mirrored.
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
      varying vec2 vUv;

      void main() {
        vec4 texel = texture2D(map, vUv);
        vec3 col = mix(texel.rgb, texel.rgb * tint * 1.32, tintMix);
        float horizonBand = exp(-pow((vUv.y - 0.34) / 0.22, 2.0));
        col += glow * (glowMix * horizonBand);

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
      varying vec2 vUv;
      void main() {
        float bell = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        float side = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        float a = pow(bell, 1.6) * side * maxAlpha;
        if (a < 0.004) discard;
        gl_FragColor = vec4(mistColor, a);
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
    case 'coast':
    case 'ocean':
    case 'ferry':
      return { biome: 'coast', tint: 0xffffff, tintMix: 0.03, glow: 0x9ee8ff, glowMix: 0.06, mist: 0xcff2ff, mistOpacity: 0.16 };
    case 'autumnCoast':
      return { biome: 'coast', tint: 0xffc996, tintMix: 0.24, glow: 0xffae62, glowMix: 0.11, mist: 0xf4dcc0, mistOpacity: 0.16 };
    case 'snow':
    case 'snowForest':
    case 'coldPlateau':
      return { biome: 'snow', tint: 0xf4f9ff, tintMix: 0.04, glow: 0xcdeeff, glowMix: 0.07, mist: 0xe8f4ff, mistOpacity: 0.20 };
    case 'volcano':
      return { biome: 'cave', tint: 0xff9a68, tintMix: 0.36, glow: 0xff541c, glowMix: 0.22, mist: 0x8a341e, mistOpacity: 0.22 };
    case 'iceCave':
      return { biome: 'cave', tint: 0x9eeaff, tintMix: 0.38, glow: 0x5fdfff, glowMix: 0.18, mist: 0x8cdcf2, mistOpacity: 0.20 };
    case 'haunted':
      return { biome: 'cave', tint: 0xc89eff, tintMix: 0.32, glow: 0x9e5cff, glowMix: 0.16, mist: 0x5d427c, mistOpacity: 0.22 };
    case 'cave':
      return { biome: 'cave', tint: 0xffffff, tintMix: 0.04, glow: 0x88b4e8, glowMix: 0.07, mist: 0x4b5570, mistOpacity: 0.18 };
    case 'ruins':
    case 'gorge':
    case 'mountain':
      return { biome: 'meadow', tint: 0xf0e6d2, tintMix: 0.10, glow: 0xffe4ad, glowMix: 0.07, mist: 0xdde8dc, mistOpacity: 0.16 };
    default:
      return { biome: 'meadow', tint: 0xffffff, tintMix: 0.02, glow: 0xfff0be, glowMix: 0.06, mist: 0xdff2e4, mistOpacity: 0.15 };
  }
}

/** Add a curved 3D panoramic sky-cyclorama dome + mid-ground atmospheric parallax
 *  mist behind an outdoor/cave 3D battle arena. */
export function addOutdoorBackdrop3D(root: THREE.Group, theme: OutdoorBattleTheme): void {
  const cfg = classifyOutdoorBiome(theme);
  const tex = loadBackdropTexture(cfg.biome);
  const arc = Math.PI * 1.28; // ~230° wrap around the opponent horizon
  // Calibrated to CameraRig battleBase (-2.42, 2.90, 6.32) -> (0.22, 0.48, -0.60)
  // so vUv.y 0.12..0.82 (pagoda, sea cliffs, Baekdu peaks, crystal cavern arches)
  // fills the entire visible horizon window above the R=11 arena rim.
  const domeGeo = buildCurvedDomeGeometry(25.5, 11.4, arc, 72, 24);
  const domeMat = makeCycloramaMaterial(
    tex, cfg.tint, cfg.tintMix, cfg.glow, cfg.glowMix,
    0.09,
    cfg.biome === 'cave' ? 0.97 : 0.93,
  );
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.set(1.8, 2.1, -1.8);
  dome.rotation.y = BATTLE_SIGHTLINE_YAW;
  dome.userData.noShadow = true;
  dome.renderOrder = -2;
  root.add(dome);

  // Mid-ground 3D atmospheric mist ring creates multi-plane parallax between
  // the R=11 3D arena trees/rocks and the R=25.5 curved 3D panorama dome.
  const mist = makeParallaxMistBand(16.2, 2.8, arc * 0.95, cfg.mist, cfg.mistOpacity);
  mist.position.set(1.1, 0.45, -1.2);
  mist.rotation.y = BATTLE_SIGHTLINE_YAW;
  root.add(mist);
}

/** Add a curved 3D championship stadium & Korean palace coliseum dome outside
 *  Gym, Elite Four, and Champion arenas (excluding enclosed research labs). */
export function addStadiumBackdrop3D(root: THREE.Group, theme: BattleArenaTheme): void {
  if (theme.family === 'lab') return;
  const tex = loadBackdropTexture('stadium');
  const arc = Math.PI * 1.26;
  // Calibrated above the 1.48 m stadium parapet so all three illuminated Hanok
  // dancheong spectator tiers, pavilions and stadium floodlights wrap around the match.
  const domeGeo = buildCurvedDomeGeometry(19.6, 8.8, arc, 72, 24);
  const domeMat = makeCycloramaMaterial(
    tex, theme.accent, 0.12, theme.accent, 0.10, 0.08, 0.96,
  );
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.set(1.5, 3.3, -1.5);
  dome.rotation.y = BATTLE_SIGHTLINE_YAW;
  dome.userData.noShadow = true;
  dome.renderOrder = -2;
  root.add(dome);

  const glowBand = makeParallaxMistBand(13.8, 2.1, arc * 0.94, theme.accent, 0.13);
  glowBand.position.set(1.0, 1.35, -1.0);
  glowBand.rotation.y = BATTLE_SIGHTLINE_YAW;
  root.add(glowBand);
}
