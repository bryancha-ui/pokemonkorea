import * as THREE from 'three';

// ── What a character is made of ──────────────────────────────────────────────
// Every joint is one baked mesh, so the material of each part travels as a vertex
// attribute. One shader then weaves cloth, warms skin, runs a highlight along hair
// strands and polishes leather, eyes and metal, at a single draw call per joint.

export const Surf = { cloth: 0, skin: 1, hair: 2, leather: 3, eye: 4, metal: 5, knit: 6 } as const;
export type SurfKind = (typeof Surf)[keyof typeof Surf];

let palette: Map<number, SurfKind> | null = null;

/** Name the material of the flat colours used until `endSurfaces()`. */
export function beginSurfaces(entries: Iterable<readonly [number | undefined, SurfKind]>): void {
  palette = new Map(METALS.map((c) => [c, Surf.metal] as const));
  for (const [color, kind] of entries) if (color !== undefined) palette.set(color, kind);
}
export function endSurfaces(): void { palette = null; }

/** Kind of one part, or null outside a character build. */
export function surfaceOf(mesh: THREE.Mesh, color: THREE.Color): SurfKind | null {
  if (!palette) return null;
  return (mesh.userData.surf as SurfKind | undefined) ?? palette.get(color.getHex()) ?? Surf.cloth;
}

const METALS = [0x9aa4b2, 0x8e96a2, 0x9ca6b2, 0xd7dce0, 0xd0d6de, 0xffd074, 0xe8b842, 0xf6ce58, 0xe4bc4c, 0xc8a858, 0xd8e0e8, 0x485260, 0x3c4048];

export function characterMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => 'character-surface-2';
  return mat;
}

function patch(s: THREE.WebGLProgramParametersWithUniforms): void {
  s.vertexShader = `attribute float aSurf;\nvarying float vSurf; varying vec3 vBind, vBindN, vDown;\n` + s.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSurf = aSurf; vBind = position; vBindN = normal;
      // Hair falls from the crown: strand direction is "down" laid onto the surface
      vec3 dn = vec3(0., -1., 0.); dn = dn - normal * dot(dn, normal);
      if (dot(dn, dn) < .02) dn = vec3(normal.z, 0., -normal.x) + vec3(0., 0., .1);
      vDown = normalMatrix * dn;`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
    varying float vSurf; varying vec3 vBind, vBindN, vDown;
    float cH(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
    float cN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(mix(cH(i),cH(i+vec3(1,0,0)),f.x),mix(cH(i+vec3(0,1,0)),cH(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(cH(i+vec3(0,0,1)),cH(i+vec3(1,0,1)),f.x),mix(cH(i+vec3(0,1,1)),cH(i+vec3(1,1,1)),f.x),f.y),f.z); }
    bool isS(float k){ return abs(vSurf - k) < .5; }
    // Coordinate running around the limb, and along it
    vec2 cloth2(){ vec3 a=abs(vBindN); return a.y > .8 ? vBind.xz : vec2(a.x > a.z ? vBind.z : vBind.x, vBind.y); }
    float fade2(vec2 q){ vec2 w=fwidth(q); return 1. - smoothstep(.25, .75, max(w.x, w.y)); }
    vec3 bump(vec3 n, float h, float amt){
      vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition), r1=cross(dy,n), r2=cross(n,dx);
      float d=dot(dx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);
      return normalize(abs(d)*n - amt*g);
    }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float weave = 0., strand = 0.;
      vec3 baseC = diffuseColor.rgb;
      if (isS(0.) || isS(6.)) {
        vec2 q = cloth2() * (isS(6.) ? 120. : 330.);
        float f = fade2(q);
        // Twill: diagonal ribs crossed by the weft; knit: rows of small loops
        weave = isS(6.) ? abs(sin(q.x*3.1416 + sin(q.y*6.283)*.9)) * (.6+.4*sin(q.y*6.283))
                        : sin((q.x+q.y)*3.1416) * .7 + sin(q.x*6.283)*sin(q.y*6.283)*.3;
        weave *= f;
        float worn = cN(vBind*38.) * .6 + cN(vBind*13.) * .4;
        diffuseColor.rgb *= .95 + .075*weave + .13*(worn-.45);
      } else if (isS(1.)) {
        // Blood close to the surface: uneven, warmer blush instead of one flat tone
        float b = cN(vBind*17.);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.05,.93,.89), .25+.45*b);
      } else if (isS(2.)) {
        float around = atan(vBind.x, vBind.z + .02);
        float px = length(fwidth(vBind)) * 7.;
        // Fine strands dissolve into their average before they can shimmer
        strand = mix(cN(vec3(around*22., vBind.y*5., 2.)), .5, smoothstep(.02, .3, px*22.*.3)) * .55
               + mix(cN(vec3(around*58., vBind.y*8., 7.)), .5, smoothstep(.02, .3, px*58.*.3)) * .45;
        diffuseColor.rgb *= .66 + .68*strand;
      } else if (isS(3.)) {
        diffuseColor.rgb *= .9 + .2*cN(vBind*60.);
      }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = isS(1.) ? .56 : isS(2.) ? .62 : isS(3.) ? .42 : isS(4.) ? .12 : isS(5.) ? .28 : .9;`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = isS(5.) ? .75 : 0.;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 smoothN = normal;
      if (isS(0.) || isS(6.)) {
        // Soft creases: broad folds in the fabric plus the weave itself
        float folds = cN(vec3(vBind.x*16., vBind.y*30., vBind.z*16.)) * .5 + cN(vec3(vBind.x*34., vBind.y*52., vBind.z*34.)) * .2;
        normal = bump(normal, folds, .0125);
      }`)
    .replace('#include <opaque_fragment>', `
      vec3 Vn = normalize(vViewPosition);
      float nv = clamp(abs(dot(Vn, smoothN)), 0., 1.);
      float lit = clamp(dot(reflectedLight.directDiffuse, vec3(.333)) / max(.02, dot(diffuseColor.rgb, vec3(.333))), 0., 1.4);
      if (isS(1.)) {
        // Light bleeding through skin: the shadow edge turns warm, not grey
        float edgeL = lit * (1. - lit * .72) * 2.4;
        outgoingLight += baseC * vec3(.30,.085,.05) * clamp(edgeL, 0., 1.);
        outgoingLight = mix(outgoingLight, baseC, .13);
        outgoingLight += baseC * vec3(1.,.72,.6) * pow(1.-nv, 3.) * .16;
      } else if (isS(2.)) {
        vec3 T = normalize(vDown);
        float shift = (strand - .5) * .34;
        #if NUM_DIR_LIGHTS > 0
          vec3 Hh = normalize(directionalLights[0].direction + Vn);
          float a = dot(normalize(T + smoothN*(shift+.12)), Hh), b = dot(normalize(T + smoothN*(shift-.16)), Hh);
          float s1 = pow(max(0., 1.-a*a), 46.), s2 = pow(max(0., 1.-b*b), 14.);
          outgoingLight += ((baseC*1.6 + .045)*s1 + baseC*1.1*s2*(.3+strand)) * directionalLights[0].color * .2 * smoothstep(.0, .5, lit) * smoothstep(-.1, .5, dot(smoothN, Hh));
        #endif
        outgoingLight = mix(outgoingLight, baseC, .1);
        outgoingLight += (baseC*.7 + .012) * pow(1.-nv, 3.) * .45;
      } else if (isS(4.)) {
        outgoingLight = mix(outgoingLight, baseC, .5);
      } else if (isS(0.) || isS(6.)) {
        // Fuzz catches light at grazing angles
        outgoingLight += (baseC*.8 + .035) * pow(1.-nv, 2.6) * (.22 + .4*min(lit, 1.));
        outgoingLight = mix(outgoingLight, baseC, .1);
      }
      if (!isS(4.)) outgoingLight *= mix(.6, 1., smoothstep(.02, .2, nv));
      #include <opaque_fragment>`);
}
