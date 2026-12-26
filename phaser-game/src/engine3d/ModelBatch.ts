import * as THREE from 'three';
import { characterMaterial, surfaceOf, type SurfKind } from './CharacterSurface';

/** Bake rigid, flat-colour parts in joint space. Child joints stay independently
 * animatable (including the throwing hand, eyes, and each bicycle wheel). */
export function bakeJoint(joint: THREE.Group, surf?: SurfKind) {
  const parts = joint.children.filter(
    (o): o is THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial> =>
      o instanceof THREE.Mesh && o.material instanceof THREE.MeshToonMaterial && !o.material.map,
  );
  if (!parts.length) return;
  let vertices = 0;
  for (const mesh of parts) vertices += mesh.geometry.attributes.position.count;
  const pos = new Float32Array(vertices * 3),
    normals = new Float32Array(vertices * 3),
    colors = new Float32Array(vertices * 3);
  const indices: number[] = [];
  let start = 0;
  let kinds: Float32Array | null = null;
  for (const mesh of parts) {
    mesh.updateMatrix();
    const geo = mesh.geometry.applyMatrix4(mesh.matrix);
    const count = geo.attributes.position.count;
    pos.set(geo.attributes.position.array, start * 3);
    normals.set(geo.attributes.normal.array, start * 3);
    const kind = surfaceOf(mesh, mesh.material.color);
    if (kind !== null) (kinds ??= new Float32Array(vertices)).fill(surf ?? kind, start, start + count);
    // Parts with their own gradient keep it; the rest are one flat colour
    if (geo.attributes.color) colors.set(geo.attributes.color.array, start * 3);
    else for (let n = 0; n < count; n++) mesh.material.color.toArray(colors, (start + n) * 3);
    if (geo.index) for (const i of geo.index.array) indices.push(start + i);
    else for (let n = 0; n < count; n++) indices.push(start + n);
    start += count;
    joint.remove(mesh);
    geo.dispose();
    mesh.material.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  if (kinds) geometry.setAttribute('aSurf', new THREE.BufferAttribute(kinds, 1));
  joint.add(new THREE.Mesh(geometry, kinds ? characterMaterial() : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })));
}

/** Convert repeated street furniture into instanced batches. Only called
 * on static clones owned by this map, never on interactive or fading models. */
export function batchStreetProps(group: THREE.Group, first: number) {
  const batches = new Map<THREE.BufferGeometry, Map<THREE.Material, THREE.Matrix4[]>>();
  for (const node of group.children.slice(first)) {
    node.updateMatrixWorld(true);
    node.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      let set = batches.get(m.geometry);
      if (!set) batches.set(m.geometry, (set = new Map()));
      let matrices = set.get(m.material);
      if (!matrices) set.set(m.material, (matrices = []));
      matrices.push(m.matrixWorld.clone());
    });
    group.remove(node);
  }
  for (const [geo, set] of batches)
    for (const [mat, matrices] of set) {
      const batch = new THREE.InstancedMesh(geo, mat, matrices.length);
      matrices.forEach((m, i) => batch.setMatrixAt(i, m));
      group.add(batch);
    }
}
