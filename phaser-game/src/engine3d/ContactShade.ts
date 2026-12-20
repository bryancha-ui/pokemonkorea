import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** Short-range occlusion in view space. Use the opaque pass's resolved depth
 * so skinned and instanced objects do not need to be drawn a second time.
 * No temporal history to ghost during camera cuts or battle moves. */
export class ContactShade extends ShaderPass {
  constructor(private camera: THREE.PerspectiveCamera) {
    super({
      name: 'ContactShade',
      uniforms: {
        tDiffuse: { value: null },
        depthMap: { value: null },
        lens: { value: new THREE.Vector4() },
        pixel: { value: new THREE.Vector2() },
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

        vec3 positionAt(vec2 q) {
          float depth = texture2D(depthMap, q).r;
          float z = lens.z / (1.0 - lens.w * depth);
          return vec3((q * 2. - 1.) * lens.xy, -1.) * z;
        }

        // Choose the derivative that stays on this surface at silhouettes.
        vec3 tangentAt(vec3 p, vec2 offset) {
          vec3 a = p - positionAt(vUv - offset);
          vec3 b = positionAt(vUv + offset) - p;
          return abs(a.z) < abs(b.z) ? a : b;
        }

        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          float rawDepth = texture2D(depthMap, vUv).r;
          if (rawDepth >= 0.9995) { gl_FragColor = color; return; }
          float centerZ = lens.z / (1.0 - lens.w * rawDepth);
          vec3 p = vec3((vUv * 2. - 1.) * lens.xy, -1.) * centerZ;
          if (p.z < -30.0) { gl_FragColor = color; return; }
          vec3 n = cross(tangentAt(p, vec2(pixel.x,0.)), tangentAt(p, vec2(0.,pixel.y)));
          n *= inversesqrt(max(dot(n,n), 1.e-14));
          vec2 scale = -0.5 / (lens.xy * p.z);
          vec2 v = vec2(0.92978, 0.36812);
          float occ = 0.;
          // 8-tap golden-angle spiral avoids noise on moving grass and hair
          // while cutting depth bandwidth by ~45%.
          for (int i = 0; i < 8; i++) {
            float u = (float(i) + 0.5) / 8.;
            vec2 offset = v * scale * (0.04 + 0.35 * u*u);
            vec2 q = (floor((vUv + offset) / pixel) + 0.5) * pixel;
            vec3 d = positionAt(q) - p;
            float dd = dot(d,d);
            float facing = max(0., dot(n,d) - 0.006) * inversesqrt(dd + 0.0001);
            occ += max(0., facing - 0.09) * max(0., 1. - dd * 3.4);
            v = mat2(-0.73737,0.67549,-0.67549,-0.73737) * v;
          }
          occ = min(occ * 0.168, 0.44) * (1. - smoothstep(15.,30.,-p.z));
          gl_FragColor = vec4(color.rgb * (1. - occ * vec3(1.0,0.97,0.87)), color.a);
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
