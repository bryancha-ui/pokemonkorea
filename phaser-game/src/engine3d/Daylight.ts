import * as THREE from 'three';

/** Outdoor light state shared by every material that behaves differently after dark. */
export const daylight = {
  /** 0 = full day, 1 = street lamps fully lit. Zero indoors, in caves and in battle. */
  night: { value: 0 },
  /** Colour distant scenery dissolves into, following the hour's fog. */
  haze: { value: new THREE.Color(0xe4e8e1) },
  /** Light falling on painted battle backdrops: white by day, amber at dusk, deep blue at night. */
  backdrop: { value: new THREE.Color(0xffffff) },
};

/** GLSL value noise shared by the ground shaders. */
export const GROUND_NOISE = `
  float pkHash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float pkNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(pkHash(i),pkHash(i+vec2(1.,0.)),f.x),mix(pkHash(i+vec2(0.,1.)),pkHash(i+vec2(1.,1.)),f.x),f.y); }`;

/** Large-scale wear for paved ground, so a repeating texture never reads as a grid:
 *  trodden-pale and damp-dark drifts many tiles wide, with grime in between. */
export function weatherGround(mat: THREE.Material): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vPkGround;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vPkGround=(modelMatrix*vec4(transformed,1.)).xyz;',
    );
    shader.fragmentShader = `varying vec3 vPkGround;${GROUND_NOISE}\n` + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec2 p=vPkGround.xz;
        float broad=pkNoise(p*.11)*.6+pkNoise(p*.29+7.)*.4;
        float grime=pkNoise(p*1.7+3.)*.55+pkNoise(p*4.3)*.45;
        diffuseColor.rgb*=mix(vec3(.80,.81,.85),vec3(1.10,1.07,1.01),smoothstep(.22,.78,broad));
        diffuseColor.rgb*=1.-.17*smoothstep(.55,.85,grime);
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'pk-weathered-ground-v1';
}
