import * as THREE from 'three';
import { daylight } from './Daylight';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Pokémon Legends: Arceus (히스이 수묵·수채화) view-space Contact Occlusion,
 * Dual Depth-Laplacian + View-Normal Crease Sumi-e Dry-Brush Contour Pass,
 * and Multi-Band Celadon-Parchment Ink-Wash Aerial Mist.
 *
 * Uses the opaque pass's resolved DepthTexture in a single pass (zero extra
 * geometry draw calls for skinned Pokémon or instanced forests) to compute:
 *  1. 8-tap golden-angle spiral watercolor contact occlusion in cool pine-indigo.
 *  2. Dual 2nd-order Laplacian depth silhouette + view-normal internal crease
 *     sumi-ink outlines modulated by a dry-brush bristle wave.
 *  3. Multi-band Hisui celadon-parchment distance ink-wash misting so far hills
 *     and trees soften into an atmospheric painted scroll.
 */
export class ContactShade extends ShaderPass {
  constructor(private camera: THREE.PerspectiveCamera) {
    super({
      name: 'ContactShade',
      uniforms: {
        tDiffuse: { value: null },
        depthMap: { value: null },
        lens: { value: new THREE.Vector4() },
        pixel: { value: new THREE.Vector2() },
        haze: { value: new THREE.Color() },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDiffuse, depthMap;
        uniform vec4 lens;
        uniform vec2 pixel;
        uniform vec3 haze;

        float linearDepthAt(vec2 q) {
          float depth = texture2D(depthMap, q).r;
          return lens.z / (1.0 - lens.w * depth);
        }

        vec3 positionAt(vec2 q) {
          float z = linearDepthAt(q);
          return vec3((q * 2. - 1.) * lens.xy, -1.) * z;
        }

        // Choose the derivative that stays on this surface at silhouettes.
        vec3 tangentAt(vec2 uv0, vec3 p, vec2 offset) {
          vec3 a = p - positionAt(uv0 - offset);
          vec3 b = positionAt(uv0 + offset) - p;
          return abs(a.z) < abs(b.z) ? a : b;
        }

        vec3 normalAt(vec2 uv0, vec3 p) {
          vec3 n = cross(tangentAt(uv0, p, vec2(pixel.x, 0.)), tangentAt(uv0, p, vec2(0., pixel.y)));
          return n * inversesqrt(max(dot(n, n), 1.e-14));
        }

        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          float rawDepth = texture2D(depthMap, vUv).r;
          if (rawDepth >= 0.9995) { gl_FragColor = vec4(color.rgb, 1.); return; }
          float centerZ = lens.z / (1.0 - lens.w * rawDepth);
          vec3 p = vec3((vUv * 2. - 1.) * lens.xy, -1.) * centerZ;
          if (p.z < -68.0) { gl_FragColor = vec4(color.rgb, 1.); return; }

          vec3 n = normalAt(vUv, p);
          vec2 scale = -0.5 / (lens.xy * p.z);
          vec2 v = vec2(0.92978, 0.36812);
          float occ = 0.;
          // 8-tap golden-angle spiral avoids noise on moving grass and hair.
          for (int i = 0; i < 8; i++) {
            float u = (float(i) + 0.5) / 8.;
            vec2 offset = v * scale * (0.04 + 0.35 * u * u);
            vec2 q = (floor((vUv + offset) / pixel) + 0.5) * pixel;
            vec3 d = positionAt(q) - p;
            float dd = dot(d, d);
            float facing = max(0., dot(n, d) - 0.006) * inversesqrt(dd + 0.0001);
            occ += max(0., facing - 0.09) * max(0., 1. - dd * 3.4);
            v = mat2(-0.73737, 0.67549, -0.67549, -0.73737) * v;
          }
          occ = min(occ * 0.185, 0.46) * (1. - smoothstep(18., 38., -p.z));

          // Organic dry-brush sumi-e bristle modulation (calligraphic thick-to-thin taper)
          float brushWaveA = sin(vUv.x * 212.0 + cos(vUv.y * 164.0) * 2.4);
          float brushWaveB = cos(vUv.y * 310.0 - sin(vUv.x * 240.0) * 1.7);
          float brushGrain = 0.86 + 0.22 * brushWaveA + 0.10 * brushWaveB;
          float strokePx = mix(1.42, 0.76, clamp((centerZ - 3.5) / 30.0, 0.0, 1.0)) * brushGrain;
          vec2 stepX = vec2(pixel.x * strokePx, 0.0);
          vec2 stepY = vec2(0.0, pixel.y * strokePx);

          vec3 pE = positionAt(vUv + stepX);
          vec3 pN = positionAt(vUv + stepY);
          float zN = -pN.z;
          float zS = linearDepthAt(vUv - stepY);
          float zE = -pE.z;
          float zW = linearDepthAt(vUv - stepX);

          // 1) Outer depth-Laplacian silhouette (zero on flat sloped ground planes)
          float lap = ((zN + zS + zE + zW) - 4.0 * centerZ) / max(0.42, centerZ);
          float grazingBoost = mix(1.0, 0.44, abs(n.z));
          float silhouetteEdge = smoothstep(0.048, 0.172, lap * (0.80 + 0.44 * grazingBoost));

          // 2) Internal view-normal crease stroke (gated to same-surface depth continuity
          //    and above near-horizontal flat ground so terrain tiles never grid-line)
          vec3 nE = normalAt(vUv + stepX, pE);
          vec3 nN = normalAt(vUv + stepY, pN);
          float sameSurfE = 1.0 - smoothstep(0.04, 0.16, abs(zE - centerZ) / max(0.5, centerZ));
          float sameSurfN = 1.0 - smoothstep(0.04, 0.16, abs(zN - centerZ) / max(0.5, centerZ));
          float creaseRaw = max((1.0 - dot(n, nE)) * sameSurfE, (1.0 - dot(n, nN)) * sameSurfN);
          float nonFlatMask = smoothstep(0.18, 0.48, length(n.xy));
          float creaseEdge = smoothstep(0.24, 0.56, creaseRaw) * nonFlatMask * 0.58;

          float inkFade = 1.0 - smoothstep(18.0, 46.0, centerZ);
          float dryBrushBreak = smoothstep(-0.85, 0.35, brushWaveA + brushWaveB * 0.5);
          float ink = max(silhouetteEdge, creaseEdge * (0.68 + 0.32 * dryBrushBreak)) * inkFade * 0.17;       // a breath of line around forms; light does the rest

          // Cool indigo-pine watercolor contact shadow + warm charcoal-indigo sumi brush ink
          // Leaves and turf mark themselves with zero alpha: inked outlines there read as grit
          float solid = clamp(color.a, 0., 1.);
          ink *= solid; occ *= mix(.55, 1., solid);
          vec3 shaded = color.rgb * (1. - occ * vec3(0.96, 0.92, 0.81));
          vec3 sumiInkColor = mix(vec3(0.10, 0.13, 0.20), shaded * 0.30, 0.26);
          vec3 outRgb = mix(shaded, sumiInkColor, ink);

          // 3) Multi-band Hisui celadon-parchment scroll aerial mist in mid-to-far distance
          float mistBand1 = smoothstep(20.0, 44.0, centerZ) * 0.10;
          float mistBand2 = smoothstep(36.0, 64.0, centerZ) * 0.14;
          vec3 hisuiScrollMist = haze;
          outRgb = mix(outRgb, mix(outRgb, hisuiScrollMist, 0.65), clamp(mistBand1 + mistBand2, 0.0, 0.22));

          gl_FragColor = vec4(outRgb, 1.);
        }`,
    });
    this.material.depthWrite = this.material.depthTest = false;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    write: THREE.WebGLRenderTarget,
    read: THREE.WebGLRenderTarget,
    delta: number,
    mask: boolean,
  ) {
    const { near, far, projectionMatrix } = this.camera;
    (this.uniforms.haze.value as THREE.Color).copy(daylight.haze.value);
    this.uniforms.depthMap.value = read.depthTexture;
    this.uniforms.lens.value.set(
      1 / projectionMatrix.elements[0],
      1 / projectionMatrix.elements[5],
      near,
      1 - near / far,
    );
    this.uniforms.pixel.value.set(1 / read.width, 1 / read.height);
    super.render(renderer, write, read, delta, mask);
  }
}
