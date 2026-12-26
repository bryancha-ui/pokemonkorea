import * as THREE from 'three';
import { analyzeLimbs, type LimbLayout } from './CreatureLimbAnalysis';

// ── Distortion-Free 3D Creature Joint Rigging Engine ─────────────────────────
// Eliminates mesh shearing, candy-wrapper shoulder twist, and fused-sculpture
// taffy tearing across all 331 3D Pokémon:
//
//   1. Pure `inner`-space unit-quaternion hierarchy:
//      `GlbModels` normalizes every creature inside `inner = root.children[0]`
//      (`+Y` up, `+Z` true creature front, `+X` creature left, baking `spec.rot`
//      onto `gltf.scene` while `BattleMirror`'s `battleYawOffset` lives on `root`
//      above `inner`). All joint axes are transformed strictly from `inner` down
//      to `bone.parent` via pure unit-quaternion multiplication — never calling
//      `matrixWorld.decompose()` and staying immune to `battleYawOffset`.
//   2. Authored animation clip fidelity:
//      Whenever an authored animation clip is active for the current state
//      (`preserveClipPose === true`), procedural rotations step aside completely
//      so keyframed skeletal animations play with zero bone conflict.
//   3. Twist-free Great-Circle Swing (`swingLimbToward`) on `SkinnedMesh` rigs:
//      Measures each limb's actual bind-pose vector `d_inner` (bone → distal
//      child) in `inner` space and rotates strictly around `d_inner × v_target`
//      so T-posed horizontal arms swing cleanly forward/up/down instead of
//      twisting longitudinally around their own shaft. Weight-bearing quadruped
//      front legs are automatically detected so quadrupeds stride and brace
//      naturally instead of boxing.
//   4. Smooth C2 Volume-Preserving Axial Spine Chain on Static Sculptures:
//      Single-mesh watertight static GLBs (including the 80 `hyper3d-rodin`
//      models) have no separated limb-to-ribcage or upper-to-lower jaw geometry.
//      Instead of lateral slab cuts that tear faces and bellies, they receive a
//      smooth C2 5-bone vertebral chain (`Pelvis → Spine → Chest → Neck → Head`,
//      plus `Tail` when narrow posterior tail geometry extends past `nz < -0.50`)
//      with a 100% rigid `Head` (`ny > 0.68`) and grounded `Pelvis` (`ny < 0.18`).

export type AttackJointStyle =
  | 'claw_punch'
  | 'bite_fang'
  | 'kick_charge'
  | 'tail_strike'
  | 'wing_strike'
  | 'beam_roar'
  | 'combo_rush'
  | 'aerial_dive'
  | 'status_flourish';

interface BoundBone {
  bone: THREE.Bone;
  bindQuat: THREE.Quaternion;
  bindPos: THREE.Vector3;
  /** Unit direction from this bone to its primary distal child in `inner` bind space. */
  limbDirInner?: THREE.Vector3;
  /** True when an upper limb's distal tip rests near the ground (quadruped foreleg). */
  isQuadForeleg?: boolean;
}

interface SemanticBoneSet {
  pelvis?: BoundBone;
  spine?: BoundBone;
  chest?: BoundBone;
  neck?: BoundBone;
  head?: BoundBone;
  jaw?: BoundBone;
  armL?: BoundBone;
  foreL?: BoundBone;
  armR?: BoundBone;
  foreR?: BoundBone;
  wingL?: BoundBone;
  wingR?: BoundBone;
  legL?: BoundBone;
  shinL?: BoundBone;
  legR?: BoundBone;
  shinR?: BoundBone;
  tail: BoundBone[];
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

function smoothC2(a: number, b: number, x: number): number {
  if (Math.abs(b - a) < 1e-6) return x >= b ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  // Quintic C2 Perlin smootherstep: zero 1st & 2nd derivatives at both endpoints
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Classify any Pokémon move into a distinct anatomical joint choreography. */
export function classifyAttackJointStyle(
  category: 'physical' | 'special' | 'status',
  moveName = '',
  moveType = 'normal',
): AttackJointStyle {
  const n = moveName.toLowerCase().replace(/[-_]+/g, ' ').trim();
  const tp = moveType.toLowerCase();

  if (category === 'status') return 'status_flourish';

  if (/\b(bite|crunch|fang|jaw|leech life|hyper fang|super fang|chomp|gnaw)\b/.test(n)) {
    return 'bite_fang';
  }
  if (/\b(tail|slam|whip|wrap|bind|constrict|coil)\b/.test(n)) {
    return 'tail_strike';
  }
  if (/\b(wing|air slash|brave bird|gust|hurricane|acrobatics|aerial ace|peck|drill peck|pluck|feather|roost|sky)\b/.test(n)
    || (tp === 'flying' && category === 'physical')) {
    return 'wing_strike';
  }
  if (/\b(claw|slash|scratch|punch|chop|cut|blade|fist|swipe|fury|arm|hammer|cross|palm|slap|pound|knock off|x scissor|metal claw|night slash|shadow claw|dragon claw|psycho cut|brick break|drain punch|mach punch|bullet punch|ice punch|fire punch|thunder punch)\b/.test(n)) {
    return 'claw_punch';
  }
  if (/\b(kick|stomp|tackle|take down|double edge|charge|headbutt|ram|rush|lunge|body slam|rollout|bulldoze|high horsepower|horn|thrash|giga impact|quick attack|extreme speed|flame wheel|flare blitz|volt tackle|wild charge|waterfall|aqua jet)\b/.test(n)) {
    return 'kick_charge';
  }

  if (category === 'special') return 'beam_roar';
  if (tp === 'fighting' || tp === 'dark' || tp === 'ghost') return 'claw_punch';
  if (tp === 'dragon' || tp === 'water') return 'bite_fang';
  return 'kick_charge';
}

/** Rig data of one sculpture, reused by every later clone that shares its geometry. */
interface SculptureRig {
  layout: LimbLayout | null;
  hasDistinctTail: boolean;
  skinned: Map<THREE.BufferGeometry, THREE.BufferGeometry>;
}
const sculptureRigs = new WeakMap<THREE.BufferGeometry, SculptureRig>();

const enum AxialBoneIdx {
  Pelvis = 0,
  Spine = 1,
  Chest = 2,
  Neck = 3,
  Head = 4,
  Tail = 5,
}

/**
 * Upgrade watertight static `THREE.Mesh` models into a smooth C2 volume-preserving
 * axial vertebral `THREE.SkinnedMesh` (`Pelvis → Spine → Chest → Neck → Head`, plus
 * optional `Tail`), keeping `Head` 100% rigid and `Pelvis` grounded so fused faces,
 * shells, bellies, and limbs never tear or shear.
 */
function autoRigStaticCreature(root: THREE.Object3D): {
  rigRoot: THREE.Object3D;
  bones: SemanticBoneSet;
  wingLike: boolean;
  articulated: boolean;
} | null {
  const inner = (root.children[0] as THREE.Object3D | undefined) ?? root;
  root.updateMatrixWorld(true);

  const staticMeshes: THREE.Mesh[] = [];
  let hasSkinned = false;
  inner.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
    else if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      const pos = m.geometry?.getAttribute?.('position');
      if (pos && pos.count >= 3 && m.visible !== false) staticMeshes.push(m);
    }
  });
  if (hasSkinned || staticMeshes.length === 0) return null;

  const invInner = new THREE.Matrix4().copy(inner.matrixWorld).invert();
  const meshToInner = staticMeshes.map((m) =>
    new THREE.Matrix4().multiplyMatrices(invInner, m.matrixWorld),
  );

  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let mIdx = 0; mIdx < staticMeshes.length; mIdx++) {
    const pos = staticMeshes[mIdx].geometry.getAttribute('position');
    const mat = meshToInner[mIdx];
    const step = Math.max(1, Math.floor(pos.count / 4000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        box.expandByPoint(v);
      }
    }
  }
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (size.y < 1e-4 || size.x < 1e-4 || size.z < 1e-4) return null;

  const halfX = size.x * 0.5;
  const halfZ = size.z * 0.5;
  const minY = box.min.y;
  const H = size.y;

  // Detect genuine narrow posterior tail extending behind the torso
  let rearTailSamples = 0;
  let rearBroadSamples = 0;
  const cached = sculptureRigs.get(staticMeshes[0].geometry);
  for (let mIdx = 0; mIdx < (cached ? 0 : staticMeshes.length); mIdx++) {
    const pos = staticMeshes[mIdx].geometry.getAttribute('position');
    const mat = meshToInner[mIdx];
    const step = Math.max(1, Math.floor(pos.count / 2500));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      const ny = (v.y - minY) / H;
      const nz = (v.z - center.z) / Math.max(1e-4, halfZ);
      const ax = Math.abs(v.x - center.x) / Math.max(1e-4, halfX);
      if (nz < -0.52 && ny > 0.12 && ny < 0.78) {
        if (ax < 0.44) rearTailSamples++;
        else rearBroadSamples++;
      }
    }
  }
  const rigData: SculptureRig = cached ?? {
    layout: analyzeLimbs(staticMeshes.map((m, i) => ({ geometry: m.geometry, matrix: meshToInner[i] })), box),
    hasDistinctTail: rearTailSamples >= 14 && rearTailSamples > rearBroadSamples * 1.35,
    skinned: new Map(),
  };
  if (!cached) sculptureRigs.set(staticMeshes[0].geometry, rigData);
  const layout = rigData.layout;
  const limbs = layout?.limbs ?? [];
  const hasTailLimb = limbs.some(l => l.kind === 'tail');
  const hasDistinctTail = rigData.hasDistinctTail && !hasTailLimb;

  const mkBone = (name: string, x: number, y: number, z: number, parent?: THREE.Object3D): THREE.Bone => {
    const b = new THREE.Bone();
    b.name = name;
    if (parent && (parent as THREE.Bone).isBone) {
      const pAbs = (parent.userData.__absPos as THREE.Vector3) ?? new THREE.Vector3();
      b.position.set(x - pAbs.x, y - pAbs.y, z - pAbs.z);
    } else {
      b.position.set(x, y, z);
    }
    b.userData.__absPos = new THREE.Vector3(x, y, z);
    if (parent) parent.add(b);
    return b;
  };

  const pelvis = mkBone('Auto_Pelvis', center.x, minY + H * 0.18, center.z, inner);
  const spine  = mkBone('Auto_Spine',  center.x, minY + H * 0.34, center.z, pelvis);
  const chest  = mkBone('Auto_Chest',  center.x, minY + H * 0.50, center.z + halfZ * 0.04, spine);
  const neck   = mkBone('Auto_Neck',   center.x, minY + H * 0.64, center.z + halfZ * 0.08, chest);
  const head   = mkBone('Auto_Head',   center.x, minY + H * 0.74, center.z + halfZ * 0.12, neck);
  const tail   = mkBone('Auto_Tail',   center.x, minY + H * 0.32, center.z - halfZ * 0.42, pelvis);

  const boneArray: THREE.Bone[] = [pelvis, spine, chest, neck, head, tail];
  // Two bones per discovered limb. Hind legs and tail hang off the pelvis;
  // forelegs, arms, wings and head follow the chest.
  const limbBones = limbs.map((l, i) => {
    const parent = l.kind === 'leg' || l.kind === 'tail' ? pelvis : chest;
    const up = mkBone(`Auto_${l.kind}${i}_upper`, l.root.x, l.root.y, l.root.z, parent);
    const low = mkBone(`Auto_${l.kind}${i}_lower`, l.mid.x, l.mid.y, l.mid.z, up);
    boneArray.push(up, low);
    return { up, low };
  });
  inner.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneArray);

  const boneCount = boneArray.length;
  const wBuf = new Float32Array(boneCount);
  const limbW: [number, number] = [0, 0];
  const topIdx = [0, 0, 0, 0];
  const topW = [1, 0, 0, 0];

  for (let mIdx = 0; mIdx < staticMeshes.length; mIdx++) {
    const srcMesh = staticMeshes[mIdx];
    const parent = srcMesh.parent;
    if (!parent) continue;

    const srcGeo = srcMesh.geometry;
    let skinnedGeo = rigData.skinned.get(srcGeo);
    if (!skinnedGeo) {
    const pos = srcGeo.getAttribute('position');
    const vCount = pos.count;
    const matToInner = meshToInner[mIdx];

    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);

    for (let i = 0; i < vCount; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matToInner);
      const nx = (v.x - center.x) / Math.max(1e-4, halfX);
      const ny = Math.max(0, Math.min(1, (v.y - minY) / Math.max(1e-4, H)));
      const nz = (v.z - center.z) / Math.max(1e-4, halfZ);
      const ax = Math.abs(nx);

      // Smooth C2 axial partition of unity along height `ny`:
      //   • ny <= 0.16: 100% grounded Pelvis (feet never slide or tear)
      //   • ny >= 0.46: 100% rigid upper torso/face (eyes, snout, mouth, horns never deform!)
      const s1 = smoothC2(0.16, 0.32, ny);
      const s2 = smoothC2(0.30, 0.46, ny);
      const s3 = 0;
      const s4 = 0;

      let wPelvis = 1 - s1;
      let wSpine  = s1 - s2;
      let wChest  = s2 - s3;
      let wNeck   = s3 - s4;
      let wHead   = s4;
      let wTail   = 0;

      if (hasDistinctTail) {
        const tailZone = smoothC2(-0.46, -0.78, nz)
          * (1 - smoothC2(0.38, 0.62, ax))
          * smoothC2(0.10, 0.24, ny)
          * (1 - smoothC2(0.62, 0.76, ny))
          * 0.68;
        if (tailZone > 1e-4) {
          const trunkScale = 1 - tailZone;
          wPelvis *= trunkScale;
          wSpine  *= trunkScale;
          wChest  *= trunkScale;
          wNeck   *= trunkScale;
          wHead   *= trunkScale;
          wTail    = tailZone;
        }
      }

      wBuf[AxialBoneIdx.Pelvis] = wPelvis;
      wBuf[AxialBoneIdx.Spine]  = wSpine;
      wBuf[AxialBoneIdx.Chest]  = wChest;
      wBuf[AxialBoneIdx.Neck]   = wNeck;
      wBuf[AxialBoneIdx.Head]   = wHead;
      wBuf[AxialBoneIdx.Tail]   = wTail;
      if (layout) {
        let sum = 0;
        for (let l = 0; l < limbs.length; l++) {
          layout.sample(l, v, limbW);
          wBuf[6 + l * 2] = Math.max(0, limbW[0] - limbW[1]);
          wBuf[7 + l * 2] = limbW[1];
          sum += limbW[0];
        }
        const norm = sum > 1 ? 1 / sum : 1;
        const trunk = 1 - Math.min(1, sum);
        for (let b = 0; b < 6; b++) wBuf[b] *= trunk;
        if (norm < 1) for (let b = 6; b < boneCount; b++) wBuf[b] *= norm;
      }

      topIdx[0] = 0; topIdx[1] = 0; topIdx[2] = 0; topIdx[3] = 0;
      topW[0] = 0;   topW[1] = 0;   topW[2] = 0;   topW[3] = 0;
      for (let b = 0; b < boneCount; b++) {
        const w = wBuf[b];
        if (w <= topW[3]) continue;
        let slot = 3;
        while (slot > 0 && w > topW[slot - 1]) {
          topW[slot] = topW[slot - 1];
          topIdx[slot] = topIdx[slot - 1];
          slot--;
        }
        topW[slot] = w;
        topIdx[slot] = b;
      }
      const wSum = topW[0] + topW[1] + topW[2] + topW[3];
      const base = i * 4;
      if (wSum > 1e-6) {
        const inv = 1 / wSum;
        for (let k = 0; k < 4; k++) {
          skinIndices[base + k] = topIdx[k];
          skinWeights[base + k] = topW[k] * inv;
        }
      } else {
        skinIndices[base] = AxialBoneIdx.Pelvis;
        skinWeights[base] = 1;
      }
    }

    skinnedGeo = new THREE.BufferGeometry();
    for (const attrName of Object.keys(srcGeo.attributes)) {
      skinnedGeo.setAttribute(attrName, srcGeo.getAttribute(attrName));
    }
    if (srcGeo.index) skinnedGeo.setIndex(srcGeo.index);
    if (srcGeo.groups?.length) {
      for (const grp of srcGeo.groups) skinnedGeo.addGroup(grp.start, grp.count, grp.materialIndex);
    }
    skinnedGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    skinnedGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    if (srcGeo.boundingBox) skinnedGeo.boundingBox = srcGeo.boundingBox.clone();
    if (srcGeo.boundingSphere) skinnedGeo.boundingSphere = srcGeo.boundingSphere.clone();
    rigData.skinned.set(srcGeo, skinnedGeo);
    const owned = skinnedGeo;
    srcGeo.addEventListener('dispose', () => owned.dispose());
    }

    const skinned = new THREE.SkinnedMesh(skinnedGeo, srcMesh.material);
    skinned.name = srcMesh.name || 'auto-rigged-creature';
    skinned.position.copy(srcMesh.position);
    skinned.quaternion.copy(srcMesh.quaternion);
    skinned.scale.copy(srcMesh.scale);
    skinned.castShadow = srcMesh.castShadow;
    skinned.receiveShadow = srcMesh.receiveShadow;
    skinned.frustumCulled = false;
    skinned.userData = { ...srcMesh.userData, sharedGeo: true, sharedMat: true };

    const idxInParent = parent.children.indexOf(srcMesh);
    parent.remove(srcMesh);
    parent.add(skinned);
    if (idxInParent >= 0 && parent.children.length > 1) {
      parent.children.splice(parent.children.length - 1, 1);
      parent.children.splice(idxInParent, 0, skinned);
    }
    skinned.updateMatrixWorld(true);
    skinned.bind(skeleton, skinned.matrixWorld);
  }

  const wrap = (b: THREE.Bone): BoundBone => ({
    bone: b,
    bindQuat: b.quaternion.clone(),
    bindPos: b.position.clone(),
  });

  const bones: SemanticBoneSet = {
    pelvis: wrap(pelvis),
    spine: wrap(spine),
    chest: wrap(chest),
    neck: wrap(neck),
    tail: hasDistinctTail ? [wrap(tail)] : [],
  };
  limbs.forEach((l, i) => {
    const up = wrap(limbBones[i].up), low = wrap(limbBones[i].low);
    up.limbDirInner = l.mid.clone().sub(l.root).normalize();
    low.limbDirInner = l.tip.clone().sub(l.mid).normalize();
    const left = l.side > 0;
    switch (l.kind) {
      case 'leg': if (left) { bones.legL = up; bones.shinL = low; } else { bones.legR = up; bones.shinR = low; } break;
      case 'foreleg': up.isQuadForeleg = true; // falls through: forelegs use the arm slots
      case 'arm': if (left) { bones.armL = up; bones.foreL = low; } else { bones.armR = up; bones.foreR = low; } break;
      case 'wing': if (left) { bones.wingL = up; bones.foreL = low; } else { bones.wingR = up; bones.foreR = low; } break;
      case 'tail': bones.tail = [up, low]; break;
      case 'head': bones.head = up; break;
    }
  });

  return {
    rigRoot: inner,
    bones,
    wingLike: limbs.some(l => l.kind === 'wing'),
    articulated: limbs.some(l => l.kind !== 'head' && l.kind !== 'tail'),
  };
}

/** Compute a node's position in `rigRoot` (`inner`) coordinate space. */
function posInRigRoot(node: THREE.Object3D, invRigRoot: THREE.Matrix4, out = new THREE.Vector3()): THREE.Vector3 {
  return out.setFromMatrixPosition(node.matrixWorld).applyMatrix4(invRigRoot);
}

/** Semantic bone matcher for authored `SkinnedMesh` GLBs (`pokemon-3d-api`, Rodin Rigging API, etc.). */
function bindExistingSkeleton(root: THREE.Object3D): {
  rigRoot: THREE.Object3D;
  bones: SemanticBoneSet;
  wingLike: boolean;
} | null {
  const rigRoot = (root.children[0] as THREE.Object3D | undefined) ?? root;
  root.updateMatrixWorld(true);

  const allBones: THREE.Bone[] = [];
  rigRoot.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      (obj as THREE.SkinnedMesh).frustumCulled = false;
    }
    if ((obj as THREE.Bone).isBone) allBones.push(obj as THREE.Bone);
  });
  if (allBones.length === 0) return null;

  const invRigRoot = new THREE.Matrix4().copy(rigRoot.matrixWorld).invert();
  const rigBox = new THREE.Box3().setFromObject(rigRoot);
  // Transform bounds into `rigRoot` local space (usually minY ≈ 0, height ≈ 1)
  const minYLocal = 0;
  const heightLocal = Math.max(0.25, rigBox.getSize(new THREE.Vector3()).y);

  const wrap = (b: THREE.Bone, measureLimb = false): BoundBone => {
    const bound: BoundBone = {
      bone: b,
      bindQuat: b.quaternion.clone(),
      bindPos: b.position.clone(),
    };
    if (measureLimb) {
      const childBones = b.children.filter((c): c is THREE.Bone => (c as THREE.Bone).isBone);
      if (childBones.length > 0) {
        const pSelf = posInRigRoot(b, invRigRoot, new THREE.Vector3());
        let bestChild = childBones[0];
        let bestLen = -1;
        const tmp = new THREE.Vector3();
        for (const ch of childBones) {
          const d = posInRigRoot(ch, invRigRoot, tmp).distanceTo(pSelf);
          if (d > bestLen) {
            bestLen = d;
            bestChild = ch;
          }
        }
        if (bestLen > 1e-4) {
          const pChild = posInRigRoot(bestChild, invRigRoot, new THREE.Vector3());
          bound.limbDirInner = pChild.clone().sub(pSelf).normalize();
          // Walk down primary child chain to check if tip touches ground (quadruped foreleg)
          let tip: THREE.Bone = bestChild;
          let guard = 0;
          while (guard++ < 5) {
            const next = tip.children.find((c): c is THREE.Bone => (c as THREE.Bone).isBone);
            if (!next) break;
            tip = next;
          }
          const pTip = posInRigRoot(tip, invRigRoot, tmp);
          if (pTip.y < minYLocal + heightLocal * 0.24 && pSelf.y < minYLocal + heightLocal * 0.62) {
            bound.isQuadForeleg = true;
          }
        }
      }
    }
    return bound;
  };

  const used = new Set<THREE.Bone>();
  const pick = (patterns: RegExp[]): BoundBone | undefined => {
    for (const re of patterns) {
      const found = allBones.find((b) => !used.has(b) && re.test(b.name));
      if (found) {
        used.add(found);
        return wrap(found, false);
      }
    }
    return undefined;
  };

  const isLeft = (n: string) => /(?:^|[._\s-])l(?:$|[._\s-]|[A-Z0-9])|left/i.test(n);
  const isRight = (n: string) => /(?:^|[._\s-])r(?:$|[._\s-]|[A-Z0-9])|right/i.test(n);
  const pickSide = (side: 'L' | 'R', partRe: RegExp, excludeRe?: RegExp, measureLimb = true): BoundBone | undefined => {
    const checkSide = side === 'L' ? isLeft : isRight;
    const found = allBones.find((b) =>
      !used.has(b)
      && checkSide(b.name)
      && partRe.test(b.name)
      && (!excludeRe || !excludeRe.test(b.name)),
    );
    if (found) {
      used.add(found);
      return wrap(found, measureLimb);
    }
    return undefined;
  };

  const pelvis = pick([/^(?:waist|pelvis|hips|hip|body|cog)$/i, /waist|pelvis|hips/i]);
  const spine  = pick([/^spine0?1?$/i, /spine/i]);
  const chest  = pick([/^spine0?2$/i, /^chest$/i, /chest|upper_?body|torso/i]);
  const neck   = pick([/^neck0?1?$/i, /neck/i]);
  const head   = pick([/^head$/i, /(?:^|[_.\s-])head(?:$|0?1)/i]);
  const jaw    = pick([/jaw|mouth|chin|lower_?lip|mandible|beak_?low/i]);

  const wingL  = pickSide('L', /wing/i, /tip|feather|end|0[3-9]/i);
  const wingR  = pickSide('R', /wing/i, /tip|feather|end|0[3-9]/i);

  const armL   = pickSide('L', /arm|shoulder|upper_?arm|front_?leg|fore_?leg/i, /clavicle|fore_?arm|lower|hand|finger|thumb|wrist|elbow/i);
  const foreL  = pickSide('L', /fore_?arm|lower_?arm|elbow/i, /hand|wrist|finger|thumb/i);
  const armR   = pickSide('R', /arm|shoulder|upper_?arm|front_?leg|fore_?leg/i, /clavicle|fore_?arm|lower|hand|finger|thumb|wrist|elbow/i);
  const foreR  = pickSide('R', /fore_?arm|lower_?arm|elbow/i, /hand|wrist|finger|thumb/i);

  const legL   = pickSide('L', /thigh|up_?leg|upper_?leg|leg|hip/i, /lower|shin|calf|knee|foot|toe|ankle|front|fore/i);
  const shinL  = pickSide('L', /shin|calf|knee|lower_?leg|leg_?0?2/i, /foot|toe/i);
  const legR   = pickSide('R', /thigh|up_?leg|upper_?leg|leg|hip/i, /lower|shin|calf|knee|foot|toe|ankle|front|fore/i);
  const shinR  = pickSide('R', /shin|calf|knee|lower_?leg|leg_?0?2/i, /foot|toe/i);

  const tailBones = allBones
    .filter((b) => !used.has(b) && /tail/i.test(b.name) && !/feeler|whisker|hair/i.test(b.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .slice(0, 5)
    .map((b) => { used.add(b); return wrap(b, true); });

  const matchedCount = [
    pelvis, spine, chest, neck, head, jaw,
    armL, foreL, armR, foreR, wingL, wingR,
    legL, shinL, legR, shinR,
  ].filter(Boolean).length + tailBones.length;

  if (matchedCount === 0) return null;

  return {
    rigRoot,
    bones: {
      pelvis, spine, chest, neck, head, jaw,
      armL, foreL, armR, foreR, wingL, wingR,
      legL, shinL, legR, shinR,
      tail: tailBones,
    },
    wingLike: Boolean(wingL || wingR),
  };
}

export class CreatureJointRig {
  private readonly rigRoot: THREE.Object3D;
  private readonly bones: SemanticBoneSet;
  readonly wingLike: boolean;
  /** Trunk-only motion: a sculpture in which no limb could be told apart. */
  readonly isAutoRigged: boolean;
  /** Skeleton was derived from the shape rather than authored in the GLB. */
  sculpture = false;

  private readonly parentInnerQuat = new THREE.Quaternion();
  private readonly localAxis = new THREE.Vector3();
  private readonly swingAxisInner = new THREE.Vector3();
  private readonly targetDirInner = new THREE.Vector3();
  private readonly deltaQuat = new THREE.Quaternion();
  private readonly chainScratch: THREE.Object3D[] = [];

  private constructor(
    rigRoot: THREE.Object3D,
    bones: SemanticBoneSet,
    wingLike: boolean,
    isAutoRigged: boolean,
  ) {
    this.rigRoot = rigRoot;
    this.bones = bones;
    this.wingLike = wingLike;
    this.isAutoRigged = isAutoRigged;
  }

  /** Attach a joint rig to any normalized creature clone (`LoadedModel.group`). */
  static attach(root: THREE.Object3D): CreatureJointRig | null {
    const existing = bindExistingSkeleton(root);
    if (existing) {
      return new CreatureJointRig(existing.rigRoot, existing.bones, existing.wingLike, false);
    }
    const auto = autoRigStaticCreature(root);
    if (auto) {
      const rig = new CreatureJointRig(auto.rigRoot, auto.bones, auto.wingLike, !auto.articulated);
      rig.sculpture = true;
      return rig;
    }
    return null;
  }

  /** Reset every controlled bone back to its exact bind pose. */
  resetPose(): void {
    const b = this.bones;
    const list: Array<BoundBone | undefined> = [
      b.pelvis, b.spine, b.chest, b.neck, b.head, b.jaw,
      b.armL, b.foreL, b.armR, b.foreR, b.wingL, b.wingR,
      b.legL, b.shinL, b.legR, b.shinR, ...b.tail,
    ];
    for (const item of list) {
      if (!item) continue;
      item.bone.quaternion.copy(item.bindQuat);
      item.bone.position.copy(item.bindPos);
    }
  }

  /**
   * Pure unit-quaternion product from `rigRoot` (`inner`) down to `bone.parent`.
   * Never touches `matrixWorld.decompose()`, so it is 100% immune to any parent
   * scale and ignores `BattleMirror`'s outer `battleYawOffset` while respecting
   * `gltf.scene.rotation` (`spec.rot`).
   */
  private computeParentInnerQuat(bone: THREE.Bone, out: THREE.Quaternion): THREE.Quaternion {
    out.identity();
    this.chainScratch.length = 0;
    let cur: THREE.Object3D | null = bone.parent;
    while (cur && cur !== this.rigRoot) {
      this.chainScratch.push(cur);
      cur = cur.parent;
    }
    for (let i = this.chainScratch.length - 1; i >= 0; i--) {
      out.multiply(this.chainScratch[i].quaternion);
    }
    return out.normalize();
  }

  /**
   * Rotate an axial/central bone (spine, chest, neck, head, jaw, tail) around an
   * `inner`-space axis (`+X` creature-left, `+Y` up, `+Z` creature-front).
   */
  private rotateInnerAxis(
    bound: BoundBone | undefined,
    innerAxis: THREE.Vector3,
    angleRad: number,
  ): void {
    if (!bound || Math.abs(angleRad) < 1e-5 || !Number.isFinite(angleRad)) return;
    // The jaw stays shut (few models paint an inside of the mouth). Head and neck
    // turn as rigid pieces through poseHead(), so facial features never distort.
    if (bound === this.bones.jaw) return;
    if (this.sculpture && innerAxis === AXIS_X && (bound === this.bones.spine || bound === this.bones.chest)) {
      // A long horizontal back folds in half long before an upright one does.
      angleRad *= this.bones.armL?.isQuadForeleg || this.bones.armR?.isQuadForeleg ? 0.38 : 0.7;
    }
    const bone = bound.bone;
    this.computeParentInnerQuat(bone, this.parentInnerQuat);
    this.localAxis.copy(innerAxis).applyQuaternion(this.parentInnerQuat.invert());
    const lenSq = this.localAxis.lengthSq();
    if (lenSq < 1e-8) return;
    this.localAxis.multiplyScalar(1 / Math.sqrt(lenSq));
    this.deltaQuat.setFromAxisAngle(this.localAxis, angleRad);
    bone.quaternion.premultiply(this.deltaQuat);
  }

  /**
   * Twist-free Great-Circle Swing for appendicular limbs (arms, wings, legs):
   * Nudges the limb's bind-pose direction `d_inner` toward `d_inner + offset`
   * along the shortest great-circle arc (`axis = normalize(d_inner × target)`),
   * capped by `maxAngleRad`. Because `axis ⊥ d_inner`, longitudinal candy-wrapper
   * twisting around the limb shaft is mathematically zero!
   */
  private swingLimbOffset(
    bound: BoundBone | undefined,
    offX: number,
    offY: number,
    offZ: number,
    maxAngleRad: number,
  ): void {
    if (!bound || maxAngleRad <= 1e-5) return;
    const d = bound.limbDirInner;
    if (!d) {
      // Fallback when bone has no child bone to define shaft vector
      if (Math.abs(offZ) > 1e-4) this.rotateInnerAxis(bound, AXIS_X, -THREE.MathUtils.clamp(offZ, -maxAngleRad, maxAngleRad));
      if (Math.abs(offY) > 1e-4) {
        const sideSign = bound === this.bones.armL
          || bound === this.bones.foreL
          || bound === this.bones.wingL
          || bound === this.bones.legL
          || bound === this.bones.shinL
          ? -1
          : 1;
        this.rotateInnerAxis(bound, AXIS_Z, sideSign * THREE.MathUtils.clamp(offY, -maxAngleRad, maxAngleRad));
      }
      return;
    }
    this.targetDirInner.set(d.x + offX, d.y + offY, d.z + offZ);
    const tLen = this.targetDirInner.length();
    if (tLen < 1e-6) return;
    this.targetDirInner.multiplyScalar(1 / tLen);

    this.swingAxisInner.crossVectors(d, this.targetDirInner);
    const sinTheta = this.swingAxisInner.length();
    if (sinTheta < 1e-5) return;
    this.swingAxisInner.multiplyScalar(1 / sinTheta);
    const dot = THREE.MathUtils.clamp(d.dot(this.targetDirInner), -1, 1);
    const angle = Math.min(maxAngleRad, Math.atan2(sinTheta, dot));
    this.rotateInnerAxis(bound, this.swingAxisInner, angle);
  }

  // ── Head acting ────────────────────────────────────────────────────────────
  /** Aim the head: +pitch looks down, +yaw toward creature-left, roll is a tilt. */
  private poseHead(pitch: number, yaw: number, roll: number): void {
    const { neck, head } = this.bones;
    if (!head) return;
    const lim = THREE.MathUtils.clamp;
    const p = lim(pitch, -0.42, 0.36), y = lim(yaw, -0.5, 0.5), r = lim(roll, -0.24, 0.24);
    // A sculpture's trunk "neck" bone carries no skin; its head pivots at the real neck.
    const share = neck && !this.sculpture ? 0.4 : 0;
    if (share) {
      this.rotateInnerAxis(neck, AXIS_X, p * share);
      this.rotateInnerAxis(neck, AXIS_Y, y * share);
    }
    this.rotateInnerAxis(head, AXIS_X, p * (1 - share));
    this.rotateInnerAxis(head, AXIS_Y, y * (1 - share));
    this.rotateInnerAxis(head, AXIS_Z, r);
  }

  /** Curious look-around: quick turn, hold, quick return, on an irregular beat. */
  private glance(t: number, phase: number): { yaw: number; tilt: number } {
    const beat = t / 3.1 + phase;
    const n = Math.floor(beat), f = beat - n;
    const rnd = (k: number) => { const q = Math.sin(k * 127.1 + phase * 31.7) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; };
    const target = (k: number) => (Math.abs(rnd(k)) < 0.38 ? 0 : rnd(k + 0.5) * 0.34);
    const k = smoothC2(0, 0.14, f);
    return {
      yaw: THREE.MathUtils.lerp(target(n - 1), target(n), k),
      tilt: THREE.MathUtils.lerp(target(n - 1.25), target(n - 0.25), k) * 0.3,
    };
  }

  // ── Overlapping action ─────────────────────────────────────────────────────
  private springs = new Map<THREE.Bone, { q: THREE.Quaternion; w: THREE.Vector3; hz: number; damp: number }>();
  private readonly springErr = new THREE.Quaternion();
  private readonly springAxis = new THREE.Vector3();

  /**
   * Call once per frame after an apply*() pose. Every joint chases the posed
   * target on its own damped spring: the trunk leads, limbs follow, wrists,
   * shins and tail tips arrive last and overshoot a little. The same springs
   * carry momentum across state changes, so attack → idle never snaps.
   */
  settle(dt: number): void {
    const b = this.bones;
    if (!this.springs.size) {
      const add = (item: BoundBone | undefined, hz: number, damp: number) => {
        if (item) this.springs.set(item.bone, { q: item.bone.quaternion.clone(), w: new THREE.Vector3(), hz, damp });
      };
      for (const x of [b.pelvis, b.spine, b.chest]) add(x, 38, 0.9);
      for (const x of [b.armL, b.armR, b.legL, b.legR, b.wingL, b.wingR]) add(x, 34, 0.72);
      for (const x of [b.foreL, b.foreR, b.shinL, b.shinR]) add(x, 26, 0.55);
      add(b.neck, 28, 0.75);
      add(b.head, 24, 0.6);
      b.tail.forEach((x, i) => add(x, Math.max(9, 19 - i * 3.5), 0.42));
      return;
    }
    const time = Math.min(0.1, Math.max(0, dt));
    const n = Math.max(1, Math.ceil(time / (1 / 90)));
    const h = time / n;
    for (const [bone, s] of this.springs) {
      for (let i = 0; i < n; i++) {
        // error = target · current⁻¹, as a rotation vector
        this.springErr.copy(s.q).invert().premultiply(bone.quaternion);
        if (this.springErr.w < 0) this.springErr.set(-this.springErr.x, -this.springErr.y, -this.springErr.z, -this.springErr.w);
        const sin = Math.hypot(this.springErr.x, this.springErr.y, this.springErr.z);
        const angle = 2 * Math.atan2(sin, this.springErr.w);
        const gain = sin > 1e-7 ? angle / sin : 2;
        const k = s.hz * s.hz, c = 2 * s.damp * s.hz;
        s.w.x += (this.springErr.x * gain * k - s.w.x * c) * h;
        s.w.y += (this.springErr.y * gain * k - s.w.y * c) * h;
        s.w.z += (this.springErr.z * gain * k - s.w.z * c) * h;
        const speed = s.w.length();
        if (speed > 1e-6) {
          this.springAxis.copy(s.w).multiplyScalar(1 / speed);
          s.q.premultiply(this.deltaQuat.setFromAxisAngle(this.springAxis, speed * h)).normalize();
        }
      }
      bone.quaternion.copy(s.q);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /** Forget spring momentum (slot reuse, or an authored clip took over the bones). */
  resetSprings(): void { this.springs.clear(); }

  /** Natural idle breathing, weight shift, secondary joint poise, and organic tail S-wave. */
  applyIdle(t: number, phase: number, preserveClipPose = false): void {
    if (preserveClipPose) return;
    this.resetPose();
    const b = this.bones;
    const breath = Math.sin(t * 2.3 + phase);
    const weightShift = Math.sin(t * 1.15 + phase * 1.4);
    const look = this.glance(t, phase);
    this.poseHead(-breath * 0.035 + Math.sin(t * 0.7 + phase) * 0.03, look.yaw, look.tilt);

    this.rotateInnerAxis(b.pelvis, AXIS_Y, weightShift * (this.isAutoRigged ? 0.015 : 0.032));
    this.rotateInnerAxis(b.spine, AXIS_X, breath * (this.isAutoRigged ? 0.024 : 0.034));
    this.rotateInnerAxis(b.chest, AXIS_X, -breath * (this.isAutoRigged ? 0.028 : 0.042));
    this.rotateInnerAxis(b.chest, AXIS_Y, -weightShift * (this.isAutoRigged ? 0.018 : 0.038));

    if (!this.isAutoRigged) {
      const quadFore = Boolean(b.armL?.isQuadForeleg || b.armR?.isQuadForeleg);
      if (b.wingL || b.wingR) {
        const flap = Math.sin(t * 3.4 + phase) * 0.18;
        const wristTrail = Math.cos(t * 3.4 + phase) * 0.10;
        this.swingLimbOffset(b.wingL, 0, flap, 0.03 * breath, 0.18);
        this.swingLimbOffset(b.wingR, 0, flap, 0.03 * breath, 0.18);
        this.swingLimbOffset(b.foreL, 0, wristTrail, 0, 0.12);
        this.swingLimbOffset(b.foreR, 0, wristTrail, 0, 0.12);
      } else if (quadFore) {
        const pawShift = weightShift * 0.045;
        this.swingLimbOffset(b.armL, 0, 0, pawShift, 0.06);
        this.swingLimbOffset(b.armR, 0, 0, -pawShift, 0.06);
        this.swingLimbOffset(b.foreL, 0, 0, -pawShift * 0.6, 0.05);
        this.swingLimbOffset(b.foreR, 0, 0, pawShift * 0.6, 0.05);
      } else {
        const armSway = Math.sin(t * 2.3 + phase + 0.6) * 0.085;
        const elbowFlex = 0.06 + Math.max(0, breath) * 0.045;
        this.swingLimbOffset(b.armL, -0.02, -0.04 + armSway * 0.55, armSway, 0.11);
        this.swingLimbOffset(b.armR, 0.02, -0.04 + armSway * 0.55, -armSway, 0.11);
        this.swingLimbOffset(b.foreL, 0, elbowFlex * 0.5, elbowFlex, 0.10);
        this.swingLimbOffset(b.foreR, 0, elbowFlex * 0.5, elbowFlex, 0.10);
      }

      // Subtle knee/stance settle synchronized with breathing & weight shift
      const kneeBreath = Math.max(0, -breath) * 0.055;
      this.swingLimbOffset(b.legL, 0, 0, kneeBreath + weightShift * 0.03, 0.07);
      this.swingLimbOffset(b.legR, 0, 0, kneeBreath - weightShift * 0.03, 0.07);
      this.swingLimbOffset(b.shinL, 0, 0, -kneeBreath * 1.15, 0.08);
      this.swingLimbOffset(b.shinR, 0, 0, -kneeBreath * 1.15, 0.08);
    }

    for (let i = 0; i < b.tail.length; i++) {
      const sway = Math.sin(t * 2.8 + phase - i * 0.62) * (0.15 + i * 0.05) * (0.7 + 0.3 * Math.sin(t * 0.43 + phase));
      const lift = Math.cos(t * 2.0 + phase - i * 0.45) * (this.isAutoRigged ? 0.038 : 0.052 + i * 0.012);
      this.rotateInnerAxis(b.tail[i], AXIS_Y, sway);
      this.rotateInnerAxis(b.tail[i], AXIS_X, lift);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /**
   * Lifelike field locomotion & alert posture for companion and wild roaming Pokémon
   * (inspired by *Pokémon LEGENDS: Arceus* field gaits: diagonal-pair quadruped trot,
   * winged flight beat, biped contralateral walk/run with knee & elbow flexion, and
   * multi-bone tail S-wave, keeping head/neck/jaw 100% rigid).
   */
  applyLocomotion(
    t: number,
    walkPhase: number,
    gait01: number,
    alert01 = 0,
    preserveClipPose = false,
  ): void {
    if (preserveClipPose) return;
    const g = THREE.MathUtils.clamp(gait01, 0, 1);
    const al = THREE.MathUtils.clamp(alert01, 0, 1);
    if (g <= 0.02 && al <= 0.02) {
      this.applyIdle(t, walkPhase, false);
      return;
    }

    this.resetPose();
    const b = this.bones;
    const cyc = walkPhase;
    const s = Math.sin(cyc);
    const c = Math.cos(cyc);
    const doubleStep = Math.sin(cyc * 2);
    const breath = Math.sin(t * (2.4 + al * 1.4) + walkPhase * 0.2);

    // Counter the stride so the gaze stays level; an alarmed creature lifts its head.
    this.poseHead(-doubleStep * 0.05 * g - al * 0.16, -s * 0.05 * g + Math.sin(t * 2.6) * 0.12 * al * (1 - g), c * 0.03 * g);

    if (this.isAutoRigged) {
      // Smooth C2 lower-vertebral stride roll & pitch (upper torso/face ny >= 0.46 stays 100% rigid)
      this.rotateInnerAxis(b.pelvis, AXIS_Y, s * 0.045 * g);
      this.rotateInnerAxis(b.spine, AXIS_X, (doubleStep * 0.032 * g) + (breath * 0.024 * (1 - g * 0.5)) + (al * 0.035));
      this.rotateInnerAxis(b.chest, AXIS_Y, -s * 0.055 * g);
      this.rotateInnerAxis(b.chest, AXIS_X, (-doubleStep * 0.028 * g) - (al * 0.03));
      for (let i = 0; i < b.tail.length; i++) {
        const tailWave = Math.sin(cyc - i * 0.65) * (0.14 * g + 0.07) + Math.sin(t * 3.8) * 0.06 * al;
        this.rotateInnerAxis(b.tail[i], AXIS_Y, tailWave);
        this.rotateInnerAxis(b.tail[i], AXIS_X, (0.06 * g) + (0.08 * al));
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    const quadFore = Boolean(b.armL?.isQuadForeleg || b.armR?.isQuadForeleg);

    if (b.wingL || b.wingR) {
      // Winged aerial / gliding locomotion: expressive upbeat/downbeat + trailing wrist & tucked legs
      const wingRate = cyc * 1.15;
      const flap = Math.sin(wingRate) * (0.18 + 0.26 * g + 0.10 * al);
      const wrist = Math.cos(wingRate) * (0.10 + 0.16 * g);
      this.swingLimbOffset(b.wingL, 0, flap, 0.08 * g, 0.38);
      this.swingLimbOffset(b.wingR, 0, flap, 0.08 * g, 0.38);
      this.swingLimbOffset(b.foreL, 0, wrist, 0.06 * g, 0.24);
      this.swingLimbOffset(b.foreR, 0, wrist, 0.06 * g, 0.24);
      this.rotateInnerAxis(b.spine, AXIS_X, 0.06 * g + Math.sin(wingRate) * 0.03);
      this.rotateInnerAxis(b.chest, AXIS_X, 0.07 * g - Math.cos(wingRate) * 0.035);
      this.swingLimbOffset(b.legL, 0, 0.08 * g, -0.18 * g, 0.20);
      this.swingLimbOffset(b.legR, 0, 0.08 * g, -0.18 * g, 0.20);
      this.swingLimbOffset(b.shinL, 0, 0, -0.16 * g, 0.18);
      this.swingLimbOffset(b.shinR, 0, 0, -0.16 * g, 0.18);
    } else if (quadFore) {
      // Quadruped diagonal-pair trot (FL + HR move forward together while FR + HL push back)
      const stride = (0.52 * g) + (0.04 * al);
      const liftA = Math.max(0, c) * 0.34 * g;
      const liftB = Math.max(0, -c) * 0.34 * g;

      this.rotateInnerAxis(b.pelvis, AXIS_Y, s * 0.05 * g);
      this.rotateInnerAxis(b.spine, AXIS_X, doubleStep * 0.045 * g + al * 0.04);
      this.rotateInnerAxis(b.chest, AXIS_X, -doubleStep * 0.04 * g - al * 0.05);
      this.rotateInnerAxis(b.chest, AXIS_Y, -s * 0.05 * g);

      // Front-left & Hind-right diagonal pair
      this.swingLimbOffset(b.armL, 0, liftA * 0.65, s * stride, 0.50);
      this.swingLimbOffset(b.foreL, 0, 0, -liftA * 1.15, 0.38);
      this.swingLimbOffset(b.legR, 0, liftA * 0.55, s * stride * 0.95, 0.50);
      this.swingLimbOffset(b.shinR, 0, 0, -liftA * 1.25, 0.40);

      // Front-right & Hind-left diagonal pair
      this.swingLimbOffset(b.armR, 0, liftB * 0.65, -s * stride, 0.50);
      this.swingLimbOffset(b.foreR, 0, 0, -liftB * 1.15, 0.38);
      this.swingLimbOffset(b.legL, 0, liftB * 0.55, -s * stride * 0.95, 0.50);
      this.swingLimbOffset(b.shinL, 0, 0, -liftB * 1.25, 0.40);
    } else {
      // Biped contralateral walk/run: counter-rotating hips & chest, knee flexion, and pumped elbows
      const legStride = 0.54 * g;
      const armSwing = 0.46 * g;
      const liftL = Math.max(0, c) * 0.28 * g;
      const liftR = Math.max(0, -c) * 0.28 * g;

      this.rotateInnerAxis(b.pelvis, AXIS_Y, -s * 0.075 * g);
      this.rotateInnerAxis(b.spine, AXIS_X, (0.05 * g) + (doubleStep * 0.03 * g) + (0.04 * al));
      this.rotateInnerAxis(b.chest, AXIS_Y, s * 0.095 * g);
      this.rotateInnerAxis(b.chest, AXIS_X, (0.04 * g) - (0.05 * al));

      this.swingLimbOffset(b.legL, 0, liftL * 0.5, s * legStride + al * 0.06, 0.52);
      this.swingLimbOffset(b.shinL, 0, 0, -liftL * 1.35 - al * 0.08, 0.30);
      this.swingLimbOffset(b.legR, 0, liftR * 0.5, -s * legStride - al * 0.06, 0.52);
      this.swingLimbOffset(b.shinR, 0, 0, -liftR * 1.35 - al * 0.08, 0.30);

      this.swingLimbOffset(b.armL, -0.04 * al, -0.04 + 0.08 * al, -s * armSwing + 0.12 * al, 0.28);
      this.swingLimbOffset(b.foreL, 0, 0.10 * g + 0.12 * al, 0.18 * g + Math.max(0, -s) * 0.14 * g + 0.16 * al, 0.26);
      this.swingLimbOffset(b.armR, 0.04 * al, -0.04 + 0.08 * al, s * armSwing + 0.12 * al, 0.28);
      this.swingLimbOffset(b.foreR, 0, 0.10 * g + 0.12 * al, 0.18 * g + Math.max(0, s) * 0.14 * g + 0.16 * al, 0.26);
    }

    for (let i = 0; i < b.tail.length; i++) {
      const sway = Math.sin(cyc - i * 0.65) * (0.14 * g + 0.08 * (1 - g)) + Math.sin(t * 4.5 - i * 0.5) * 0.09 * al;
      const lift = (0.07 * g) + (0.10 * al) + Math.cos(cyc * 2 - i * 0.4) * 0.04 * g;
      this.rotateInnerAxis(b.tail[i], AXIS_Y, sway);
      this.rotateInnerAxis(b.tail[i], AXIS_X, -lift);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /**
   * *Pokémon LEGENDS: Arceus* battle send-out / wild appearance flourish (`k ∈ [0..1]`):
   * Landing crouch → dynamic chest/limb/wing roar expansion → ready combat stance.
   */
  applyEntrance(k: number, isAlpha = false, preserveClipPose = false): void {
    if (preserveClipPose) return;
    this.resetPose();
    const b = this.bones;
    const boost = isAlpha ? 1.24 : 1.0;

    const crouch = k < 0.28 ? Math.sin((k / 0.28) * Math.PI) : 0;
    const roar = k >= 0.22 && k < 0.78 ? Math.sin(((k - 0.22) / 0.56) * Math.PI) : 0;
    this.poseHead(0.24 * crouch - 0.36 * roar * boost, Math.sin(k * 38) * 0.05 * roar, 0);

    if (this.isAutoRigged) {
      this.rotateInnerAxis(b.spine, AXIS_X, (0.07 * crouch - 0.10 * roar) * boost);
      this.rotateInnerAxis(b.chest, AXIS_X, (0.08 * crouch - 0.12 * roar) * boost);
      for (let i = 0; i < b.tail.length; i++) {
        this.rotateInnerAxis(b.tail[i], AXIS_Y, Math.sin(k * Math.PI * 3 - i * 0.5) * 0.14 * roar * boost);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    const quadFore = Boolean(b.armL?.isQuadForeleg || b.armR?.isQuadForeleg);
    this.rotateInnerAxis(b.spine, AXIS_X, (0.10 * crouch - 0.14 * roar) * boost);
    this.rotateInnerAxis(b.chest, AXIS_X, (0.12 * crouch - 0.18 * roar) * boost);

    if (b.wingL || b.wingR) {
      // Dramatic full wingspan flare on send-out cry
      this.swingLimbOffset(b.wingL, -0.14 * roar, -0.20 * crouch + 0.52 * roar, -0.12 * roar, 0.38 * boost);
      this.swingLimbOffset(b.wingR, 0.14 * roar, -0.20 * crouch + 0.52 * roar, -0.12 * roar, 0.38 * boost);
      this.swingLimbOffset(b.foreL, 0, 0.26 * roar, 0, 0.24 * boost);
      this.swingLimbOffset(b.foreR, 0, 0.26 * roar, 0, 0.24 * boost);
    } else if (quadFore) {
      this.swingLimbOffset(b.armL, -0.06 * roar, 0, -0.16 * crouch + 0.22 * roar, 0.22 * boost);
      this.swingLimbOffset(b.armR, 0.06 * roar, 0, -0.16 * crouch + 0.22 * roar, 0.22 * boost);
      this.swingLimbOffset(b.foreL, 0, 0, -0.16 * crouch, 0.18 * boost);
      this.swingLimbOffset(b.foreR, 0, 0, -0.16 * crouch, 0.18 * boost);
    } else {
      // Biped battle-cry stance: arms & elbows flare outward and up, knees brace
      this.swingLimbOffset(b.armL, -0.24 * roar, -0.12 * crouch + 0.32 * roar, 0.16 * crouch - 0.14 * roar, 0.32 * boost);
      this.swingLimbOffset(b.armR, 0.24 * roar, -0.12 * crouch + 0.32 * roar, 0.16 * crouch - 0.14 * roar, 0.32 * boost);
      this.swingLimbOffset(b.foreL, -0.10 * roar, 0.22 * roar, 0.24 * (crouch + roar * 0.6), 0.26 * boost);
      this.swingLimbOffset(b.foreR, 0.10 * roar, 0.22 * roar, 0.24 * (crouch + roar * 0.6), 0.26 * boost);
    }

    this.swingLimbOffset(b.legL, -0.05 * roar, 0, 0.20 * crouch - 0.08 * roar, 0.22 * boost);
    this.swingLimbOffset(b.legR, 0.05 * roar, 0, 0.20 * crouch - 0.08 * roar, 0.22 * boost);
    this.swingLimbOffset(b.shinL, 0, 0, -0.24 * crouch, 0.22 * boost);
    this.swingLimbOffset(b.shinR, 0, 0, -0.24 * crouch, 0.22 * boost);

    for (let i = 0; i < b.tail.length; i++) {
      this.rotateInnerAxis(b.tail[i], AXIS_Y, Math.sin(k * Math.PI * 3 - i * 0.55) * 0.18 * roar * boost);
      this.rotateInnerAxis(b.tail[i], AXIS_X, -0.16 * roar * boost);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /** Distortion-free attack joint articulation (`k ∈ [0..1]`). */
  applyAttack(
    style: AttackJointStyle,
    k: number,
    power = 1,
    preserveClipPose = false,
  ): void {
    if (preserveClipPose) return;
    this.resetPose();
    const b = this.bones;
    const p = Math.max(0.7, Math.min(1.25, power));
    const coil = k < 0.28 ? Math.sin((k / 0.28) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.28) / 0.1);
    const burst = k >= 0.28 && k < 0.8 ? Math.sin(((k - 0.28) / 0.52) * Math.PI) : 0;
    switch (style) {
      case 'bite_fang': this.poseHead((-0.34 * coil + 0.34 * burst) * p, 0, Math.sin(k * 30) * 0.12 * burst); break;
      case 'beam_roar': this.poseHead((-0.30 * coil + 0.10 * burst) * p, Math.sin(k * 60) * 0.025 * burst, 0); break;
      case 'tail_strike': this.poseHead(0, (0.30 * coil - 0.36 * burst) * p, 0); break;
      case 'claw_punch': this.poseHead(0.10 * burst, (0.22 * coil - 0.20 * burst) * p, 0); break;
      case 'status_flourish': this.poseHead(-0.20 * Math.sin(k * Math.PI), 0, Math.sin(k * Math.PI * 4) * 0.14); break;
      case 'combo_rush': this.poseHead(0.10, -Math.sin(k * Math.PI * 8) * 0.14, 0); break;
      default: this.poseHead((0.10 * coil + 0.22 * burst) * p, 0, 0);
    }

    // Smooth C2 static-sculpture vertebral motion: subtle, cohesive, zero tearing
    if (this.isAutoRigged) {
      const wind = k < 0.28 ? Math.sin((k / 0.28) * Math.PI * 0.5) : 0;
      const strike = k >= 0.26 && k < 0.72 ? Math.sin(((k - 0.26) / 0.46) * Math.PI) : 0;
      if (style === 'tail_strike') {
        const spin = (-0.09 * wind + 0.18 * strike) * p;
        this.rotateInnerAxis(b.spine, AXIS_Y, spin * 0.5);
        this.rotateInnerAxis(b.chest, AXIS_Y, spin * 0.55);
        for (const tb of b.tail) this.rotateInnerAxis(tb, AXIS_Y, spin * 1.4);
      } else if (style === 'combo_rush') {
        const env = Math.sin(Math.min(1, k / 0.18) * Math.PI * 0.5)
          * (k > 0.82 ? Math.cos(((k - 0.82) / 0.18) * Math.PI * 0.5) : 1);
        const weave = Math.sin(k * Math.PI * 8) * env * 0.11 * p;
        this.rotateInnerAxis(b.spine, AXIS_Y, weave * 0.55);
        this.rotateInnerAxis(b.chest, AXIS_Y, weave * 0.75);
        this.rotateInnerAxis(b.chest, AXIS_X, 0.08 * env * p);
      } else if (style === 'beam_roar') {
        const charge = k < 0.40 ? Math.sin((k / 0.40) * Math.PI * 0.5) : 0;
        const fire = k >= 0.38 ? Math.sin(((k - 0.38) / 0.62) * Math.PI) : 0;
        const flex = (-0.09 * charge + 0.12 * fire) * p;
        this.rotateInnerAxis(b.spine, AXIS_X, flex * 0.55);
        this.rotateInnerAxis(b.chest, AXIS_X, flex * 0.75);
      } else if (style === 'status_flourish') {
        const wave = Math.sin(k * Math.PI * 2) * 0.10;
        const lift = Math.sin(k * Math.PI) * 0.08;
        this.rotateInnerAxis(b.chest, AXIS_Y, wave);
        this.rotateInnerAxis(b.chest, AXIS_X, -lift);
      } else {
        const flex = (-0.08 * wind + 0.14 * strike) * p;
        const twist = (style === 'claw_punch' ? (-0.07 * wind + 0.13 * strike) : 0) * p;
        this.rotateInnerAxis(b.spine, AXIS_X, flex * 0.55);
        this.rotateInnerAxis(b.chest, AXIS_X, flex * 0.75);
        if (twist) {
          this.rotateInnerAxis(b.spine, AXIS_Y, twist * 0.5);
          this.rotateInnerAxis(b.chest, AXIS_Y, twist * 0.7);
        }
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    // Authored SkinnedMesh skeletons: twist-free great-circle limb swings + secondary joints
    const quadFore = Boolean(b.armL?.isQuadForeleg || b.armR?.isQuadForeleg);

    if (style === 'claw_punch' && !quadFore) {
      const wind = k < 0.26 ? Math.sin((k / 0.26) * Math.PI * 0.5) : 0;
      const strike = k >= 0.26 && k < 0.72 ? Math.sin(((k - 0.26) / 0.46) * Math.PI) : 0;
      const twist = (-0.18 * wind + 0.30 * strike) * p;
      const lean = (-0.09 * wind + 0.18 * strike) * p;

      this.rotateInnerAxis(b.pelvis, AXIS_Y, twist * 0.32);
      this.rotateInnerAxis(b.spine, AXIS_Y, twist * 0.48);
      this.rotateInnerAxis(b.chest, AXIS_Y, twist * 0.58);
      this.rotateInnerAxis(b.chest, AXIS_X, lean);

      const armRNode = b.armR ?? b.wingR;
      const armLNode = b.armL ?? b.wingL;
      // Wind right arm up & back (-Z, +Y), then snap shoulder + forearm slash across (+Z, +X, -Y)
      this.swingLimbOffset(
        armRNode,
        0.34 * strike,
        0.38 * wind - 0.24 * strike,
        -0.30 * wind + 0.70 * strike,
        0.38 * p,
      );
      this.swingLimbOffset(b.foreR, 0.24 * strike, 0.24 * wind - 0.10 * strike, 0.46 * (wind * 0.55 + strike), 0.32 * p);
      this.swingLimbOffset(armLNode, -0.10 * strike, -0.10 * strike, 0.24 * wind - 0.32 * strike, 0.24 * p);
      this.swingLimbOffset(b.foreL, 0, 0.12 * wind, 0.22 * (wind + strike * 0.4), 0.20 * p);
      this.swingLimbOffset(b.legR, 0, 0, -0.16 * wind + 0.30 * strike, 0.24 * p);
      this.swingLimbOffset(b.shinR, 0, 0, -0.20 * wind - 0.14 * strike, 0.22 * p);
      this.swingLimbOffset(b.legL, 0, 0, 0.14 * wind - 0.24 * strike, 0.22 * p);
      this.swingLimbOffset(b.shinL, 0, 0, -0.16 * strike, 0.18 * p);
      for (let i = 0; i < b.tail.length; i++) {
        this.rotateInnerAxis(b.tail[i], AXIS_Y, -twist * (0.45 + i * 0.08));
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'bite_fang') {
      const open = k < 0.34 ? Math.sin((k / 0.34) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.34) / 0.16);
      const snap = k >= 0.28 && k < 0.74 ? Math.sin(((k - 0.28) / 0.46) * Math.PI) : 0;

      this.rotateInnerAxis(b.spine, AXIS_X, (-0.11 * open + 0.18 * snap) * p);
      this.rotateInnerAxis(b.chest, AXIS_X, (-0.13 * open + 0.20 * snap) * p);

      this.swingLimbOffset(b.armL ?? b.wingL, -0.08 * open, 0.16 * open, -0.14 * open + 0.24 * snap, 0.24 * p);
      this.swingLimbOffset(b.armR ?? b.wingR, 0.08 * open, 0.16 * open, -0.14 * open + 0.24 * snap, 0.24 * p);
      this.swingLimbOffset(b.foreL, 0, 0.12 * open, 0.22 * snap, 0.20 * p);
      this.swingLimbOffset(b.foreR, 0, 0.12 * open, 0.22 * snap, 0.20 * p);
      this.swingLimbOffset(b.legL, 0, 0, 0.16 * open - 0.26 * snap, 0.22 * p);
      this.swingLimbOffset(b.legR, 0, 0, 0.16 * open - 0.26 * snap, 0.22 * p);
      this.swingLimbOffset(b.shinL, 0, 0, -0.22 * open, 0.20 * p);
      this.swingLimbOffset(b.shinR, 0, 0, -0.22 * open, 0.20 * p);
      for (let i = 0; i < b.tail.length; i++) {
        this.rotateInnerAxis(b.tail[i], AXIS_X, (-0.10 * open + 0.16 * snap) * p);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'tail_strike') {
      const coil = k < 0.26 ? Math.sin((k / 0.26) * Math.PI * 0.5) : 0;
      const whip = k >= 0.24 && k < 0.78 ? Math.sin(((k - 0.24) / 0.54) * Math.PI) : 0;
      const spin = (-0.22 * coil + 0.46 * whip) * p;

      this.rotateInnerAxis(b.pelvis, AXIS_Y, spin * 0.45);
      this.rotateInnerAxis(b.spine, AXIS_Y, spin * 0.48);
      this.rotateInnerAxis(b.chest, AXIS_Y, spin * 0.32);

      for (let i = 0; i < b.tail.length; i++) {
        const segBoost = 1 + i * 0.12;
        this.rotateInnerAxis(b.tail[i], AXIS_Y, (-0.26 * coil + 0.50 * whip) * segBoost * p);
        this.rotateInnerAxis(b.tail[i], AXIS_X, (-0.10 * coil + 0.18 * whip) * p);
      }
      if (b.tail.length === 0) {
        this.swingLimbOffset(b.legR, 0.18 * whip, 0.22 * whip, 0.48 * whip, 0.36 * p);
        this.swingLimbOffset(b.shinR, 0, 0, -0.28 * coil + 0.16 * whip, 0.26 * p);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'wing_strike' || style === 'aerial_dive') {
      const gather = k < 0.32 ? Math.sin((k / 0.32) * Math.PI * 0.5) : 0;
      const downbeat = k >= 0.30 && k < 0.76 ? Math.sin(((k - 0.30) / 0.46) * Math.PI) : 0;
      const wL = b.wingL ?? b.armL;
      const wR = b.wingR ?? b.armR;

      this.swingLimbOffset(wL, -0.10 * gather, 0.58 * gather - 0.56 * downbeat, -0.24 * gather + 0.38 * downbeat, 0.40 * p);
      this.swingLimbOffset(wR, 0.10 * gather, 0.58 * gather - 0.56 * downbeat, -0.24 * gather + 0.38 * downbeat, 0.40 * p);
      this.swingLimbOffset(b.foreL, 0, 0.34 * gather - 0.36 * downbeat, 0.24 * downbeat, 0.28 * p);
      this.swingLimbOffset(b.foreR, 0, 0.34 * gather - 0.36 * downbeat, 0.24 * downbeat, 0.28 * p);
      this.swingLimbOffset(b.legL, 0, 0.14 * gather, -0.24 * downbeat, 0.22 * p);
      this.swingLimbOffset(b.legR, 0, 0.14 * gather, -0.24 * downbeat, 0.22 * p);
      this.swingLimbOffset(b.shinL, 0, 0, -0.22 * gather, 0.20 * p);
      this.swingLimbOffset(b.shinR, 0, 0, -0.22 * gather, 0.20 * p);

      this.rotateInnerAxis(b.spine, AXIS_X, (-0.10 * gather + 0.14 * downbeat) * p);
      this.rotateInnerAxis(b.chest, AXIS_X, (-0.14 * gather + 0.20 * downbeat) * p);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'combo_rush') {
      const active = Math.sin(Math.min(1, k / 0.18) * Math.PI * 0.5)
        * (k > 0.82 ? Math.cos(((k - 0.82) / 0.18) * Math.PI * 0.5) : 1);
      const flurry = Math.sin(k * Math.PI * 8) * active;

      this.rotateInnerAxis(b.pelvis, AXIS_Y, flurry * 0.14 * p);
      this.rotateInnerAxis(b.spine, AXIS_Y, flurry * 0.20 * p);
      this.rotateInnerAxis(b.chest, AXIS_Y, flurry * 0.24 * p);
      this.rotateInnerAxis(b.chest, AXIS_X, 0.14 * active * p);

      if (!quadFore) {
        const rDrive = Math.max(0, flurry);
        const lDrive = Math.max(0, -flurry);
        this.swingLimbOffset(b.armR ?? b.wingR, 0.16 * rDrive, 0.10 * active, (0.30 + rDrive * 0.46) * active, 0.36 * p);
        this.swingLimbOffset(b.foreR, 0.10 * rDrive, 0.12 * active, (0.24 + rDrive * 0.34) * active, 0.28 * p);
        this.swingLimbOffset(b.armL ?? b.wingL, -0.16 * lDrive, 0.10 * active, (0.30 + lDrive * 0.46) * active, 0.36 * p);
        this.swingLimbOffset(b.foreL, -0.10 * lDrive, 0.12 * active, (0.24 + lDrive * 0.34) * active, 0.28 * p);
      } else {
        this.swingLimbOffset(b.armR, 0, Math.max(0, flurry) * 0.14, flurry * 0.32, 0.28 * p);
        this.swingLimbOffset(b.foreR, 0, 0, -Math.max(0, flurry) * 0.24, 0.22 * p);
        this.swingLimbOffset(b.armL, 0, Math.max(0, -flurry) * 0.14, -flurry * 0.32, 0.28 * p);
        this.swingLimbOffset(b.foreL, 0, 0, -Math.max(0, -flurry) * 0.24, 0.22 * p);
      }
      this.swingLimbOffset(b.legR, 0, 0, -flurry * 0.26, 0.22 * p);
      this.swingLimbOffset(b.shinR, 0, 0, -Math.max(0, -flurry) * 0.22, 0.20 * p);
      this.swingLimbOffset(b.legL, 0, 0, flurry * 0.26, 0.22 * p);
      this.swingLimbOffset(b.shinL, 0, 0, -Math.max(0, flurry) * 0.22, 0.20 * p);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'beam_roar') {
      const charge = k < 0.38 ? Math.sin((k / 0.38) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.38) / 0.14);
      const fire = k >= 0.36 ? Math.sin(((k - 0.36) / 0.64) * Math.PI) : 0;

      this.rotateInnerAxis(b.spine, AXIS_X, (-0.12 * charge + 0.16 * fire) * p);
      this.rotateInnerAxis(b.chest, AXIS_X, (-0.15 * charge + 0.20 * fire) * p);

      if (!quadFore) {
        this.swingLimbOffset(b.armL ?? b.wingL, -0.20 * charge + 0.30 * fire, 0.24 * fire, 0.30 * charge - 0.20 * fire, 0.30 * p);
        this.swingLimbOffset(b.armR ?? b.wingR, 0.20 * charge - 0.30 * fire, 0.24 * fire, 0.30 * charge - 0.20 * fire, 0.30 * p);
        this.swingLimbOffset(b.foreL, 0, 0.18 * charge, 0.26 * charge + 0.12 * fire, 0.24 * p);
        this.swingLimbOffset(b.foreR, 0, 0.18 * charge, 0.26 * charge + 0.12 * fire, 0.24 * p);
      } else {
        this.swingLimbOffset(b.armL, 0, 0, -0.16 * charge + 0.18 * fire, 0.20 * p);
        this.swingLimbOffset(b.armR, 0, 0, -0.16 * charge + 0.18 * fire, 0.20 * p);
      }
      this.swingLimbOffset(b.legL, 0, 0, 0.14 * charge - 0.14 * fire, 0.18 * p);
      this.swingLimbOffset(b.legR, 0, 0, 0.14 * charge - 0.14 * fire, 0.18 * p);
      this.swingLimbOffset(b.shinL, 0, 0, -0.18 * charge, 0.18 * p);
      this.swingLimbOffset(b.shinR, 0, 0, -0.18 * charge, 0.18 * p);
      for (let i = 0; i < b.tail.length; i++) {
        this.rotateInnerAxis(b.tail[i], AXIS_X, -0.16 * fire * p);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'status_flourish') {
      const wave = Math.sin(k * Math.PI * 2);
      const lift = Math.sin(k * Math.PI);
      this.rotateInnerAxis(b.pelvis, AXIS_Y, -wave * 0.08);
      this.rotateInnerAxis(b.chest, AXIS_Y, wave * 0.16);
      this.rotateInnerAxis(b.chest, AXIS_X, -lift * 0.12);
      if (!quadFore) {
        this.swingLimbOffset(b.armL ?? b.wingL, -0.12 * lift, lift * 0.36, 0, 0.28);
        this.swingLimbOffset(b.armR ?? b.wingR, 0.12 * lift, lift * 0.36, 0, 0.28);
        this.swingLimbOffset(b.foreL, 0, lift * 0.22, lift * 0.16, 0.22);
        this.swingLimbOffset(b.foreR, 0, lift * 0.22, lift * 0.16, 0.22);
      }
      for (let i = 0; i < b.tail.length; i++) {
        this.rotateInnerAxis(b.tail[i], AXIS_Y, Math.sin(k * Math.PI * 2 - i * 0.5) * 0.18);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    // Default 'kick_charge' (and quadruped physical charge/slash): grounded crouch → explosive stride drive
    const crouch = k < 0.24 ? Math.sin((k / 0.24) * Math.PI * 0.5) : 0;
    const drive = k >= 0.22 && k < 0.72 ? Math.sin(((k - 0.22) / 0.50) * Math.PI) : 0;

    this.rotateInnerAxis(b.spine, AXIS_X, (0.09 * crouch + 0.18 * drive) * p);
    this.rotateInnerAxis(b.chest, AXIS_X, (0.11 * crouch + 0.18 * drive) * p);

    if (quadFore) {
      // Quadruped bounding gallop stride: forelegs & carpi reach forward, hindlegs & hocks drive back
      this.swingLimbOffset(b.armL, 0, 0.16 * drive, -0.24 * crouch + 0.42 * drive, 0.32 * p);
      this.swingLimbOffset(b.foreL, 0, 0, -0.24 * crouch + 0.14 * drive, 0.24 * p);
      this.swingLimbOffset(b.armR, 0, 0.14 * drive, -0.20 * crouch + 0.36 * drive, 0.30 * p);
      this.swingLimbOffset(b.foreR, 0, 0, -0.20 * crouch + 0.12 * drive, 0.24 * p);
      this.swingLimbOffset(b.legL, 0, 0, 0.22 * crouch - 0.40 * drive, 0.30 * p);
      this.swingLimbOffset(b.shinL, 0, 0, -0.26 * crouch + 0.12 * drive, 0.26 * p);
      this.swingLimbOffset(b.legR, 0, 0, 0.20 * crouch - 0.36 * drive, 0.30 * p);
      this.swingLimbOffset(b.shinR, 0, 0, -0.24 * crouch + 0.12 * drive, 0.26 * p);
    } else {
      this.swingLimbOffset(b.armL ?? b.wingL, -0.06 * drive, 0, 0.20 * crouch - 0.36 * drive, 0.26 * p);
      this.swingLimbOffset(b.armR ?? b.wingR, 0.06 * drive, 0, 0.20 * crouch - 0.36 * drive, 0.26 * p);
      this.swingLimbOffset(b.foreL, 0, 0.10 * crouch, 0.22 * (crouch + drive * 0.5), 0.22 * p);
      this.swingLimbOffset(b.foreR, 0, 0.10 * crouch, 0.22 * (crouch + drive * 0.5), 0.22 * p);
      this.swingLimbOffset(b.legR, 0, 0.18 * drive, -0.18 * crouch + 0.46 * drive, 0.34 * p);
      this.swingLimbOffset(b.shinR, 0, 0, -0.28 * crouch + 0.18 * drive, 0.26 * p);
      this.swingLimbOffset(b.legL, 0, 0, 0.14 * crouch - 0.30 * drive, 0.26 * p);
      this.swingLimbOffset(b.shinL, 0, 0, -0.22 * crouch, 0.22 * p);
    }
    for (let i = 0; i < b.tail.length; i++) {
      this.rotateInnerAxis(b.tail[i], AXIS_X, -0.16 * drive * p);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /** Clean flinch & defensive limb brace when struck. */
  applyHit(k: number, power = 1, preserveClipPose = false): void {
    if (preserveClipPose) return;
    this.resetPose();
    const flinch = Math.sin(Math.min(1, k / 0.20) * Math.PI * 0.5) * (1 - k);
    const p = Math.max(0.6, Math.min(1.3, power));
    const b = this.bones;
    this.poseHead(-0.34 * flinch * p, Math.sin(k * 24) * 0.22 * (1 - k) * p, 0.12 * flinch);

    if (this.isAutoRigged) {
      const shudder = Math.sin(k * Math.PI * 6) * (1 - k) * 0.075 * p;
      this.rotateInnerAxis(b.spine, AXIS_X, -0.10 * flinch * p);
      this.rotateInnerAxis(b.chest, AXIS_X, -0.12 * flinch * p);
      this.rotateInnerAxis(b.chest, AXIS_Y, shudder);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    const shudder = Math.sin(k * Math.PI * 7) * (1 - k) * 0.11 * p;
    this.rotateInnerAxis(b.pelvis, AXIS_Y, -shudder * 0.5);
    this.rotateInnerAxis(b.spine, AXIS_X, -0.18 * flinch * p);
    this.rotateInnerAxis(b.chest, AXIS_X, -0.14 * flinch * p);
    this.rotateInnerAxis(b.chest, AXIS_Y, shudder);

    if (!b.armL?.isQuadForeleg) {
      this.swingLimbOffset(b.armL ?? b.wingL, -0.16 * flinch, 0.24 * flinch, 0.36 * flinch, 0.30 * p);
      this.swingLimbOffset(b.armR ?? b.wingR, 0.16 * flinch, 0.24 * flinch, 0.36 * flinch, 0.30 * p);
      this.swingLimbOffset(b.foreL, 0.08 * flinch, 0.18 * flinch, 0.28 * flinch, 0.24 * p);
      this.swingLimbOffset(b.foreR, -0.08 * flinch, 0.18 * flinch, 0.28 * flinch, 0.24 * p);
    } else {
      this.swingLimbOffset(b.armL, 0, 0, 0.18 * flinch, 0.20 * p);
      this.swingLimbOffset(b.armR, 0, 0, 0.18 * flinch, 0.20 * p);
      this.swingLimbOffset(b.foreL, 0, 0, -0.20 * flinch, 0.18 * p);
      this.swingLimbOffset(b.foreR, 0, 0, -0.20 * flinch, 0.18 * p);
    }
    this.swingLimbOffset(b.legL, 0, 0, 0.16 * flinch, 0.20 * p);
    this.swingLimbOffset(b.legR, 0, 0, -0.14 * flinch, 0.20 * p);
    this.swingLimbOffset(b.shinL, 0, 0, -0.22 * flinch, 0.20 * p);
    this.swingLimbOffset(b.shinR, 0, 0, -0.18 * flinch, 0.20 * p);
    for (let i = 0; i < b.tail.length; i++) {
      this.rotateInnerAxis(b.tail[i], AXIS_Y, shudder * 1.2);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /** Clean joint relaxation on fainting without mesh crumpling. */
  applyFaint(k: number, preserveClipPose = false): void {
    if (preserveClipPose) return;
    this.resetPose();
    const fall = smoothC2(0, 1, k);
    const b = this.bones;
    this.poseHead(-0.22 * Math.sin(Math.min(1, k / 0.45) * Math.PI) + 0.34 * fall, 0, 0.18 * fall);

    if (this.isAutoRigged) {
      this.rotateInnerAxis(b.spine, AXIS_X, 0.10 * fall);
      this.rotateInnerAxis(b.chest, AXIS_X, 0.11 * fall);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    this.rotateInnerAxis(b.spine, AXIS_X, 0.18 * fall);
    this.rotateInnerAxis(b.chest, AXIS_X, 0.16 * fall);

    this.swingLimbOffset(b.armL ?? b.wingL, 0, -0.35 * fall, 0, 0.24 * fall);
    this.swingLimbOffset(b.armR ?? b.wingR, 0, -0.35 * fall, 0, 0.24 * fall);
    this.swingLimbOffset(b.foreL, 0, -0.18 * fall, 0.12 * fall, 0.18 * fall);
    this.swingLimbOffset(b.foreR, 0, -0.18 * fall, 0.12 * fall, 0.18 * fall);
    this.swingLimbOffset(b.legL, 0, 0.20 * fall, 0.25 * fall, 0.24 * fall);
    this.swingLimbOffset(b.legR, 0, 0.20 * fall, 0.25 * fall, 0.24 * fall);
    this.swingLimbOffset(b.shinL, 0, 0, -0.22 * fall, 0.20 * fall);
    this.swingLimbOffset(b.shinR, 0, 0, -0.22 * fall, 0.20 * fall);
    for (let i = 0; i < b.tail.length; i++) {
      this.rotateInnerAxis(b.tail[i], AXIS_X, 0.10 * fall);
    }
    this.rigRoot.updateMatrixWorld(true);
  }
}
