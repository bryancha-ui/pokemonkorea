import * as THREE from 'three';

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
  for (let mIdx = 0; mIdx < staticMeshes.length; mIdx++) {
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
  const hasDistinctTail = rearTailSamples >= 14 && rearTailSamples > rearBroadSamples * 1.35;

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
  inner.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneArray);

  const wBuf = new Float32Array(6);
  const topIdx = [0, 0, 0, 0];
  const topW = [1, 0, 0, 0];

  for (let mIdx = 0; mIdx < staticMeshes.length; mIdx++) {
    const srcMesh = staticMeshes[mIdx];
    const parent = srcMesh.parent;
    if (!parent) continue;

    const srcGeo = srcMesh.geometry;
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

      topIdx[0] = 0; topIdx[1] = 0; topIdx[2] = 0; topIdx[3] = 0;
      topW[0] = 0;   topW[1] = 0;   topW[2] = 0;   topW[3] = 0;
      for (let b = 0; b < 6; b++) {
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

    const skinnedGeo = new THREE.BufferGeometry();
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
    head: wrap(head),
    tail: hasDistinctTail ? [wrap(tail)] : [],
  };

  return { rigRoot: inner, bones, wingLike: false };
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
  readonly isAutoRigged: boolean;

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
      return new CreatureJointRig(auto.rigRoot, auto.bones, auto.wingLike, true);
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
    // Keep face, head, neck, and jaw completely rigid so facial features never distort;
    // only body, limb, and tail joints articulate procedurally.
    if (bound === this.bones.head || bound === this.bones.neck || bound === this.bones.jaw) return;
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
        const sideSign = bound === this.bones.armL || bound === this.bones.wingL ? -1 : 1;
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

  /** Natural idle breathing, gentle head glance, subtle wing/tail life. */
  applyIdle(t: number, phase: number, preserveClipPose = false): void {
    if (preserveClipPose) return;
    this.resetPose();
    const b = this.bones;
    const breath = Math.sin(t * 2.2 + phase);
    const lookYaw = Math.sin(t * 1.1 + phase * 1.3) * (this.isAutoRigged ? 0.045 : 0.075);
    const lookPitch = Math.cos(t * 1.6 + phase) * (this.isAutoRigged ? 0.025 : 0.038);

    this.rotateInnerAxis(b.spine, AXIS_X, breath * (this.isAutoRigged ? 0.022 : 0.028));
    this.rotateInnerAxis(b.chest, AXIS_X, -breath * (this.isAutoRigged ? 0.026 : 0.034));
    this.rotateInnerAxis(b.neck, AXIS_Y, lookYaw * 0.45);
    this.rotateInnerAxis(b.head, AXIS_Y, lookYaw * 0.55);
    this.rotateInnerAxis(b.head, AXIS_X, lookPitch);

    if (!this.isAutoRigged) {
      this.rotateInnerAxis(b.jaw, AXIS_X, Math.max(0, breath) * 0.035);
      if (b.wingL || b.wingR) {
        const flap = Math.sin(t * 3.1 + phase) * 0.14;
        this.swingLimbOffset(b.wingL, 0, flap, 0, 0.14);
        this.swingLimbOffset(b.wingR, 0, flap, 0, 0.14);
      } else {
        const armSway = Math.sin(t * 2.2 + phase + 0.6) * 0.06;
        if (!b.armL?.isQuadForeleg) this.swingLimbOffset(b.armL, 0, -0.04 + armSway * 0.5, armSway, 0.09);
        if (!b.armR?.isQuadForeleg) this.swingLimbOffset(b.armR, 0, -0.04 + armSway * 0.5, -armSway, 0.09);
      }
    }

    for (let i = 0; i < b.tail.length; i++) {
      const sway = Math.sin(t * 2.5 + phase - i * 0.5) * (this.isAutoRigged ? 0.07 : 0.10 + i * 0.02);
      const lift = Math.cos(t * 1.8 + phase - i * 0.35) * 0.035;
      this.rotateInnerAxis(b.tail[i], AXIS_Y, sway);
      this.rotateInnerAxis(b.tail[i], AXIS_X, lift);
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

    // Smooth C2 static-sculpture vertebral motion: subtle, cohesive, zero tearing
    if (this.isAutoRigged) {
      const wind = k < 0.28 ? Math.sin((k / 0.28) * Math.PI * 0.5) : 0;
      const strike = k >= 0.26 && k < 0.72 ? Math.sin(((k - 0.26) / 0.46) * Math.PI) : 0;
      if (style === 'tail_strike') {
        const spin = (-0.09 * wind + 0.18 * strike) * p;
        this.rotateInnerAxis(b.spine, AXIS_Y, spin * 0.5);
        this.rotateInnerAxis(b.chest, AXIS_Y, spin * 0.55);
        this.rotateInnerAxis(b.head, AXIS_Y, -spin * 0.45);
        for (const tb of b.tail) this.rotateInnerAxis(tb, AXIS_Y, spin * 1.4);
      } else if (style === 'combo_rush') {
        const env = Math.sin(Math.min(1, k / 0.18) * Math.PI * 0.5)
          * (k > 0.82 ? Math.cos(((k - 0.82) / 0.18) * Math.PI * 0.5) : 1);
        const weave = Math.sin(k * Math.PI * 8) * env * 0.11 * p;
        this.rotateInnerAxis(b.spine, AXIS_Y, weave * 0.55);
        this.rotateInnerAxis(b.chest, AXIS_Y, weave * 0.75);
        this.rotateInnerAxis(b.chest, AXIS_X, 0.08 * env * p);
        this.rotateInnerAxis(b.head, AXIS_Y, -weave * 0.5);
      } else if (style === 'beam_roar') {
        const charge = k < 0.40 ? Math.sin((k / 0.40) * Math.PI * 0.5) : 0;
        const fire = k >= 0.38 ? Math.sin(((k - 0.38) / 0.62) * Math.PI) : 0;
        const flex = (-0.09 * charge + 0.12 * fire) * p;
        this.rotateInnerAxis(b.spine, AXIS_X, flex * 0.55);
        this.rotateInnerAxis(b.chest, AXIS_X, flex * 0.75);
        this.rotateInnerAxis(b.neck, AXIS_X, flex * 0.65);
      } else if (style === 'status_flourish') {
        const wave = Math.sin(k * Math.PI * 2) * 0.10;
        const lift = Math.sin(k * Math.PI) * 0.08;
        this.rotateInnerAxis(b.chest, AXIS_Y, wave);
        this.rotateInnerAxis(b.chest, AXIS_X, -lift);
        this.rotateInnerAxis(b.neck, AXIS_X, -lift * 0.6);
      } else {
        const flex = (-0.08 * wind + 0.14 * strike) * p;
        const twist = (style === 'claw_punch' ? (-0.07 * wind + 0.13 * strike) : 0) * p;
        this.rotateInnerAxis(b.spine, AXIS_X, flex * 0.55);
        this.rotateInnerAxis(b.chest, AXIS_X, flex * 0.75);
        this.rotateInnerAxis(b.neck, AXIS_X, flex * 0.55);
        if (twist) {
          this.rotateInnerAxis(b.spine, AXIS_Y, twist * 0.5);
          this.rotateInnerAxis(b.chest, AXIS_Y, twist * 0.7);
          this.rotateInnerAxis(b.head, AXIS_Y, -twist * 0.4);
        }
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    // Authored SkinnedMesh skeletons: twist-free great-circle limb swings + anatomical caps
    const quadFore = Boolean(b.armL?.isQuadForeleg || b.armR?.isQuadForeleg);

    if (style === 'claw_punch' && !quadFore) {
      const wind = k < 0.28 ? Math.sin((k / 0.28) * Math.PI * 0.5) : 0;
      const strike = k >= 0.28 && k < 0.70 ? Math.sin(((k - 0.28) / 0.42) * Math.PI) : 0;
      const twist = (-0.16 * wind + 0.26 * strike) * p;
      const lean = (-0.08 * wind + 0.16 * strike) * p;

      this.rotateInnerAxis(b.spine, AXIS_Y, twist * 0.45);
      this.rotateInnerAxis(b.chest, AXIS_Y, twist * 0.55);
      this.rotateInnerAxis(b.chest, AXIS_X, lean);
      this.rotateInnerAxis(b.head, AXIS_Y, -twist * 0.4);
      this.rotateInnerAxis(b.jaw, AXIS_X, strike * 0.16 * p);

      const armRNode = b.armR ?? b.wingR;
      const armLNode = b.armL ?? b.wingL;
      // Wind right arm up & slightly back (-Z, +Y), then swing forward & across (+Z, +X, -Y)
      this.swingLimbOffset(
        armRNode,
        0.32 * strike,
        0.35 * wind - 0.22 * strike,
        -0.28 * wind + 0.65 * strike,
        0.36 * p,
      );
      this.swingLimbOffset(b.foreR, 0.22 * strike, 0.20 * wind, 0.42 * (wind * 0.5 + strike), 0.28 * p);
      this.swingLimbOffset(armLNode, 0, -0.10 * strike, 0.22 * wind - 0.30 * strike, 0.22 * p);
      this.swingLimbOffset(b.legR, 0, 0, -0.15 * wind + 0.26 * strike, 0.22 * p);
      this.swingLimbOffset(b.legL, 0, 0, 0.12 * wind - 0.22 * strike, 0.20 * p);
      for (let i = 0; i < b.tail.length; i++) {
        this.rotateInnerAxis(b.tail[i], AXIS_Y, -twist * 0.45);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'bite_fang') {
      const open = k < 0.36 ? Math.sin((k / 0.36) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.36) / 0.16);
      const snap = k >= 0.30 && k < 0.72 ? Math.sin(((k - 0.30) / 0.42) * Math.PI) : 0;

      this.rotateInnerAxis(b.spine, AXIS_X, (-0.09 * open + 0.16 * snap) * p);
      this.rotateInnerAxis(b.chest, AXIS_X, (-0.11 * open + 0.18 * snap) * p);
      this.rotateInnerAxis(b.neck, AXIS_X, (-0.14 * open + 0.22 * snap) * p);
      this.rotateInnerAxis(b.head, AXIS_X, (-0.16 * open + 0.18 * snap) * p);
      this.rotateInnerAxis(b.jaw, AXIS_X, (0.34 * open - 0.06 * snap) * p);

      this.swingLimbOffset(b.armL ?? b.wingL, 0, 0.12 * open, -0.18 * snap, 0.20 * p);
      this.swingLimbOffset(b.armR ?? b.wingR, 0, 0.12 * open, -0.18 * snap, 0.20 * p);
      this.swingLimbOffset(b.legL, 0, 0, -0.20 * snap, 0.18 * p);
      this.swingLimbOffset(b.legR, 0, 0, -0.20 * snap, 0.18 * p);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'tail_strike') {
      const coil = k < 0.26 ? Math.sin((k / 0.26) * Math.PI * 0.5) : 0;
      const whip = k >= 0.24 && k < 0.76 ? Math.sin(((k - 0.24) / 0.52) * Math.PI) : 0;
      const spin = (-0.20 * coil + 0.42 * whip) * p;

      this.rotateInnerAxis(b.pelvis, AXIS_Y, spin * 0.40);
      this.rotateInnerAxis(b.spine, AXIS_Y, spin * 0.45);
      this.rotateInnerAxis(b.chest, AXIS_Y, spin * 0.30);
      this.rotateInnerAxis(b.head, AXIS_Y, -spin * 0.45);

      for (let i = 0; i < b.tail.length; i++) {
        this.rotateInnerAxis(b.tail[i], AXIS_Y, (-0.24 * coil + 0.46 * whip) * p);
        this.rotateInnerAxis(b.tail[i], AXIS_X, (-0.08 * coil + 0.16 * whip) * p);
      }
      if (b.tail.length === 0) {
        this.swingLimbOffset(b.legR, 0.16 * whip, 0.20 * whip, 0.45 * whip, 0.34 * p);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'wing_strike' || style === 'aerial_dive') {
      const gather = k < 0.32 ? Math.sin((k / 0.32) * Math.PI * 0.5) : 0;
      const downbeat = k >= 0.30 && k < 0.76 ? Math.sin(((k - 0.30) / 0.46) * Math.PI) : 0;
      const wL = b.wingL ?? b.armL;
      const wR = b.wingR ?? b.armR;

      this.swingLimbOffset(wL, 0, 0.55 * gather - 0.52 * downbeat, -0.22 * gather + 0.34 * downbeat, 0.38 * p);
      this.swingLimbOffset(wR, 0, 0.55 * gather - 0.52 * downbeat, -0.22 * gather + 0.34 * downbeat, 0.38 * p);
      this.swingLimbOffset(b.foreL, 0, 0.30 * gather - 0.32 * downbeat, 0.20 * downbeat, 0.24 * p);
      this.swingLimbOffset(b.foreR, 0, 0.30 * gather - 0.32 * downbeat, 0.20 * downbeat, 0.24 * p);

      this.rotateInnerAxis(b.chest, AXIS_X, (-0.12 * gather + 0.18 * downbeat) * p);
      this.rotateInnerAxis(b.neck, AXIS_X, (-0.08 * gather + 0.14 * downbeat) * p);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'combo_rush') {
      const active = Math.sin(Math.min(1, k / 0.18) * Math.PI * 0.5)
        * (k > 0.82 ? Math.cos(((k - 0.82) / 0.18) * Math.PI * 0.5) : 1);
      const flurry = Math.sin(k * Math.PI * 8) * active;

      this.rotateInnerAxis(b.spine, AXIS_Y, flurry * 0.18 * p);
      this.rotateInnerAxis(b.chest, AXIS_Y, flurry * 0.22 * p);
      this.rotateInnerAxis(b.chest, AXIS_X, 0.12 * active * p);
      this.rotateInnerAxis(b.head, AXIS_Y, -flurry * 0.18 * p);

      if (!quadFore) {
        this.swingLimbOffset(b.armR ?? b.wingR, 0.14 * Math.max(0, flurry), 0.10 * active, (0.28 + Math.max(0, flurry) * 0.42) * active, 0.34 * p);
        this.swingLimbOffset(b.armL ?? b.wingL, -0.14 * Math.max(0, -flurry), 0.10 * active, (0.28 + Math.max(0, -flurry) * 0.42) * active, 0.34 * p);
      } else {
        this.swingLimbOffset(b.armR, 0, 0, flurry * 0.28, 0.24 * p);
        this.swingLimbOffset(b.armL, 0, 0, -flurry * 0.28, 0.24 * p);
      }
      this.swingLimbOffset(b.legR, 0, 0, -flurry * 0.22, 0.20 * p);
      this.swingLimbOffset(b.legL, 0, 0, flurry * 0.22, 0.20 * p);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'beam_roar') {
      const charge = k < 0.40 ? Math.sin((k / 0.40) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.40) / 0.14);
      const fire = k >= 0.38 ? Math.sin(((k - 0.38) / 0.62) * Math.PI) : 0;

      this.rotateInnerAxis(b.spine, AXIS_X, (-0.11 * charge + 0.15 * fire) * p);
      this.rotateInnerAxis(b.chest, AXIS_X, (-0.13 * charge + 0.18 * fire) * p);
      this.rotateInnerAxis(b.neck, AXIS_X, (-0.12 * charge + 0.18 * fire) * p);
      this.rotateInnerAxis(b.head, AXIS_X, (-0.14 * charge + 0.10 * fire) * p);
      this.rotateInnerAxis(b.jaw, AXIS_X, (0.08 * charge + 0.32 * fire) * p);

      if (!quadFore) {
        this.swingLimbOffset(b.armL ?? b.wingL, -0.18 * charge + 0.28 * fire, 0.20 * fire, 0.28 * charge - 0.18 * fire, 0.28 * p);
        this.swingLimbOffset(b.armR ?? b.wingR, 0.18 * charge - 0.28 * fire, 0.20 * fire, 0.28 * charge - 0.18 * fire, 0.28 * p);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    if (style === 'status_flourish') {
      const wave = Math.sin(k * Math.PI * 2);
      const lift = Math.sin(k * Math.PI);
      this.rotateInnerAxis(b.chest, AXIS_Y, wave * 0.15);
      this.rotateInnerAxis(b.chest, AXIS_X, -lift * 0.10);
      this.rotateInnerAxis(b.head, AXIS_X, -lift * 0.12);
      this.rotateInnerAxis(b.jaw, AXIS_X, lift * 0.16);
      if (!quadFore) {
        this.swingLimbOffset(b.armL ?? b.wingL, 0, lift * 0.32, 0, 0.26);
        this.swingLimbOffset(b.armR ?? b.wingR, 0, lift * 0.32, 0, 0.26);
      }
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    // Default 'kick_charge' (and quadruped physical charge/slash): grounded crouch → explosive stride drive
    const crouch = k < 0.26 ? Math.sin((k / 0.26) * Math.PI * 0.5) : 0;
    const drive = k >= 0.24 && k < 0.70 ? Math.sin(((k - 0.24) / 0.46) * Math.PI) : 0;

    this.rotateInnerAxis(b.spine, AXIS_X, (0.08 * crouch + 0.16 * drive) * p);
    this.rotateInnerAxis(b.chest, AXIS_X, (0.10 * crouch + 0.16 * drive) * p);
    this.rotateInnerAxis(b.neck, AXIS_X, (-0.10 * crouch + 0.18 * drive) * p);
    this.rotateInnerAxis(b.head, AXIS_X, (-0.12 * crouch + 0.14 * drive) * p);

    if (quadFore) {
      // Quadruped bounding gallop stride: forelegs reach forward, hindlegs push back
      this.swingLimbOffset(b.armL, 0, 0.12 * drive, -0.22 * crouch + 0.38 * drive, 0.28 * p);
      this.swingLimbOffset(b.armR, 0, 0.12 * drive, -0.18 * crouch + 0.32 * drive, 0.26 * p);
      this.swingLimbOffset(b.legL, 0, 0, 0.20 * crouch - 0.36 * drive, 0.26 * p);
      this.swingLimbOffset(b.legR, 0, 0, 0.18 * crouch - 0.32 * drive, 0.26 * p);
    } else {
      this.swingLimbOffset(b.armL ?? b.wingL, 0, 0, 0.18 * crouch - 0.32 * drive, 0.24 * p);
      this.swingLimbOffset(b.armR ?? b.wingR, 0, 0, 0.18 * crouch - 0.32 * drive, 0.24 * p);
      this.swingLimbOffset(b.legR, 0, 0.14 * drive, -0.16 * crouch + 0.42 * drive, 0.30 * p);
      this.swingLimbOffset(b.legL, 0, 0, -0.16 * crouch - 0.26 * drive, 0.24 * p);
    }
    for (let i = 0; i < b.tail.length; i++) {
      this.rotateInnerAxis(b.tail[i], AXIS_X, -0.14 * drive * p);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /** Clean flinch reaction when struck. */
  applyHit(k: number, power = 1, preserveClipPose = false): void {
    if (preserveClipPose) return;
    this.resetPose();
    const flinch = Math.sin(Math.min(1, k / 0.22) * Math.PI * 0.5) * (1 - k);
    const p = Math.max(0.6, Math.min(1.25, power));
    const b = this.bones;

    if (this.isAutoRigged) {
      const shudder = Math.sin(k * Math.PI * 6) * (1 - k) * 0.07 * p;
      this.rotateInnerAxis(b.spine, AXIS_X, -0.09 * flinch * p);
      this.rotateInnerAxis(b.chest, AXIS_X, -0.11 * flinch * p);
      this.rotateInnerAxis(b.chest, AXIS_Y, shudder);
      this.rotateInnerAxis(b.neck, AXIS_X, -0.08 * flinch * p);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    const shudder = Math.sin(k * Math.PI * 7) * (1 - k) * 0.10 * p;
    this.rotateInnerAxis(b.spine, AXIS_X, -0.16 * flinch * p);
    this.rotateInnerAxis(b.chest, AXIS_Y, shudder);
    this.rotateInnerAxis(b.neck, AXIS_X, -0.18 * flinch * p);
    this.rotateInnerAxis(b.head, AXIS_X, -0.20 * flinch * p);
    this.rotateInnerAxis(b.jaw, AXIS_X, 0.18 * flinch * p);

    if (!b.armL?.isQuadForeleg) {
      this.swingLimbOffset(b.armL ?? b.wingL, -0.15 * flinch, 0.22 * flinch, 0.35 * flinch, 0.28 * p);
      this.swingLimbOffset(b.armR ?? b.wingR, 0.15 * flinch, 0.22 * flinch, 0.35 * flinch, 0.28 * p);
    }
    this.rigRoot.updateMatrixWorld(true);
  }

  /** Clean joint relaxation on fainting without mesh crumpling. */
  applyFaint(k: number, preserveClipPose = false): void {
    if (preserveClipPose) return;
    this.resetPose();
    const fall = smoothC2(0, 1, k);
    const b = this.bones;

    if (this.isAutoRigged) {
      this.rotateInnerAxis(b.spine, AXIS_X, 0.10 * fall);
      this.rotateInnerAxis(b.chest, AXIS_X, 0.11 * fall);
      this.rotateInnerAxis(b.neck, AXIS_X, 0.12 * fall);
      this.rigRoot.updateMatrixWorld(true);
      return;
    }

    this.rotateInnerAxis(b.spine, AXIS_X, 0.18 * fall);
    this.rotateInnerAxis(b.chest, AXIS_X, 0.16 * fall);
    this.rotateInnerAxis(b.neck, AXIS_X, 0.22 * fall);
    this.rotateInnerAxis(b.head, AXIS_X, 0.22 * fall);

    this.swingLimbOffset(b.armL ?? b.wingL, 0, -0.35 * fall, 0, 0.24 * fall);
    this.swingLimbOffset(b.armR ?? b.wingR, 0, -0.35 * fall, 0, 0.24 * fall);
    this.swingLimbOffset(b.legL, 0, 0.20 * fall, 0.25 * fall, 0.24 * fall);
    this.swingLimbOffset(b.legR, 0, 0.20 * fall, 0.25 * fall, 0.24 * fall);
    this.rigRoot.updateMatrixWorld(true);
  }
}
