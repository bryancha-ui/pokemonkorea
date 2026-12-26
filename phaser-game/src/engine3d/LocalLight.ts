import * as THREE from 'three';

export function lanternGlass(color: number) {
  const mat = new THREE.MeshStandardMaterial({ color, emissive: 0xffb24c, emissiveIntensity: 0, roughness: 0.32 });
  mat.userData.dioramaLamp = true;
  return mat;
}

/** Pair each fixed light with a camera-facing halo and a pool of reflected
 * colour on the ground. One instanced draw for the entire map, no extra
 * shadow maps. Collect before the terrain gets its world offset/scale. */
export function localLight(root: THREE.Group, minerals: THREE.Vector3[]) {
  const bulbs: THREE.Vector3[] = [];
  const matrix = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  root.traverseVisible((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material.userData?.dioramaLamp || obj.material.userData.noHalo) return;
    if (obj instanceof THREE.InstancedMesh) {
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, matrix);
        bulbs.push(new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(obj.matrixWorld));
      }
    } else bulbs.push(new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld));
  });
  const count = bulbs.length + minerals.length;
  if (!count) return;
  const material = new THREE.ShaderMaterial({
    uniforms: { night: { value: 0 } },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform float night;
      varying vec2 vUv;
      varying vec3 power;
      void main(){
        vUv=uv*2.-1.;
        vec3 center=instanceMatrix[3].xyz;
        bool crystal=instanceColor.b>instanceColor.r;
        bool floorLight=mod(float(gl_InstanceID),2.)<.5;
        float gain=crystal ? .8 : night;
        vec4 mv;
        if(floorLight){
          float radius=crystal ? 2.85 : 3.4+center.y;
          center.y=crystal ? .041 : .12;
          mv=modelViewMatrix*vec4(center+vec3(position.x,0.,position.y)*radius,1.);
        }else{
          mv=modelViewMatrix*vec4(center,1.);
          mv.xy+=position.xy*(crystal?1.8:2.25);
        }
        power=instanceColor*gain*(floorLight?.48:1.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 power;
      void main(){
        float r=dot(vUv,vUv);
        float fade=max(0.,1.-r);
        float glow=fade*fade*(.24+.76*exp(-14.*r));
        gl_FragColor=vec4(power,glow);
        #include <colorspace_fragment>
      }`,
  });
  material.userData.lightField = true;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, count * 2);
  const amber = new THREE.Color(0xffad4b),
    blue = new THREE.Color(0x41cdff);
  [...bulbs, ...minerals].forEach((point, i) => {
    matrix.makeTranslation(point);
    for (const index of [2 * i, 2 * i + 1]) {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, i < bulbs.length ? amber : blue);
    }
  });
  mesh.name = 'lantern-and-crystal-glow';
  mesh.userData.noShadow = true;
  mesh.userData.minerals = minerals.length;
  mesh.frustumCulled = false;
  root.add(mesh);
}
