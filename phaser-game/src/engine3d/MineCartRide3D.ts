import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type MineCartPropKind = 'cart' | 'track';

export interface MineCartPropModel3D {
  group: THREE.Group;
  setState(
    speed: number,
    wheelPhase: number,
    braking: number,
    sparks: number,
    dir: number,
    occupied: number,
  ): void;
  update(time: number): void;
}

function makeHeadlampBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255, 232, 162, 0.52)');
  grad.addColorStop(0.45, 'rgba(255, 214, 120, 0.20)');
  grad.addColorStop(1, 'rgba(255, 196, 88, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFloorPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 228, 148, 0.42)');
  g.addColorStop(0.55, 'rgba(255, 196, 94, 0.16)');
  g.addColorStop(1, 'rgba(255, 180, 70, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMineCartProp3D(kind: MineCartPropKind, tiles = 11): MineCartPropModel3D {
  const group = new THREE.Group();
  group.name = `dolmoe-mine:${kind}`;

  const matPolishedSteel = new THREE.MeshPhysicalMaterial({
    color: 0xc9d2dc,
    roughness: 0.20,
    metalness: 0.88,
    clearcoat: 0.25,
  });
  const matForgedIron = new THREE.MeshStandardMaterial({
    color: 0x353941,
    roughness: 0.46,
    metalness: 0.74,
  });
  const matRustedIron = new THREE.MeshStandardMaterial({
    color: 0x563d30,
    roughness: 0.62,
    metalness: 0.56,
  });
  const matWeatheredOak = new THREE.MeshStandardMaterial({
    color: 0x6b4a2e,
    roughness: 0.74,
    metalness: 0.04,
  });
  const matDarkBallast = new THREE.MeshStandardMaterial({
    color: 0x2e2a27,
    roughness: 0.92,
    metalness: 0.04,
  });
  const matBrass = new THREE.MeshPhysicalMaterial({
    color: 0xe3b44c,
    roughness: 0.26,
    metalness: 0.84,
  });
  const matOreCrystal = new THREE.MeshPhysicalMaterial({
    color: 0x7fd2ff,
    emissive: 0x206896,
    emissiveIntensity: 0.42,
    roughness: 0.16,
    metalness: 0.18,
    clearcoat: 0.8,
  });

  if (kind === 'track') {
    const length = Math.max(4, tiles);
    const halfL = length / 2;

    // Crushed granite ballast roadbed
    const ballast = new THREE.Mesh(
      new RoundedBoxGeometry(1.18, 0.055, length + 0.56, 2, 0.02),
      matDarkBallast,
    );
    ballast.position.set(0, 0.025, 0);
    group.add(ballast);

    // Weathered oak sleepers + iron rail tie plates & spikes
    const sleeperGeo = new RoundedBoxGeometry(1.02, 0.062, 0.15, 2, 0.015);
    const plateGeo = new THREE.BoxGeometry(0.11, 0.022, 0.13);
    const sleeperCount = Math.round(length * 2.5);
    for (let i = 0; i <= sleeperCount; i++) {
      const sz = -halfL + (i / sleeperCount) * length;
      const sl = new THREE.Mesh(sleeperGeo, matWeatheredOak);
      sl.position.set(0, 0.062, sz);
      group.add(sl);
      for (const rx of [-0.32, 0.32]) {
        const pl = new THREE.Mesh(plateGeo, matRustedIron);
        pl.position.set(rx, 0.098, sz);
        group.add(pl);
      }
    }

    // Twin raised machined-steel I-beam rails (base flange + web + bright polished crown)
    for (const rx of [-0.32, 0.32]) {
      const baseFlange = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.020, length + 0.36), matRustedIron);
      baseFlange.position.set(rx, 0.106, 0);
      const web = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, length + 0.36), matForgedIron);
      web.position.set(rx, 0.136, 0);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, length + 0.36), matPolishedSteel);
      crown.position.set(rx, 0.168, 0);
      group.add(baseFlange, web, crown);
    }

    // North & South Station Boarding Platforms, Heavy Buffer Stops & Lantern Posts
    const stationLanterns: THREE.MeshStandardMaterial[] = [];
    for (const endSign of [-1, 1]) {
      const bz = endSign * (halfL + 0.16);
      // Heavy riveted buffer beam & twin shock bumpers
      for (const rx of [-0.32, 0.32]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.30, 0.12), matForgedIron);
        strut.position.set(rx, 0.22, bz);
        strut.rotation.x = endSign * -0.22;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12), matBrass);
        pad.rotation.x = Math.PI / 2;
        pad.position.set(rx, 0.28, bz - endSign * 0.07);
        group.add(strut, pad);
      }
      const crossBeam = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.12, 0.10, 2, 0.02), matWeatheredOak);
      crossBeam.position.set(0, 0.28, bz);
      group.add(crossBeam);

      // Timber boarding step platform beside the station stop (west side x = -0.82)
      const platZ = endSign * (halfL - 0.45);
      const deck = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.11, 1.24, 2, 0.02), matWeatheredOak);
      deck.position.set(-0.84, 0.055, platZ);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 1.26), matBrass);
      trim.position.set(-0.56, 0.06, platZ);
      group.add(deck, trim);

      // Station signal lantern post on east side (x = +0.76)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 1.18, 10), matForgedIron);
      post.position.set(0.76, 0.59, platZ);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), matForgedIron);
      arm.position.set(0.66, 1.15, platZ);
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xffe49c,
        emissive: 0xffa630,
        emissiveIntensity: 1.1,
        roughness: 0.25,
      });
      stationLanterns.push(lampMat);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.15, 10), lampMat);
      lamp.position.set(0.57, 1.04, platZ);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.08, 10), matBrass);
      hood.position.set(0.57, 1.14, platZ);
      group.add(post, arm, lamp, hood);
    }

    return {
      group,
      setState() {},
      update(time: number) {
        const pulse = 0.95 + Math.sin(time * 3.4) * 0.14;
        for (const m of stationLanterns) m.emissiveIntensity = pulse;
      },
    };
  }

  // ── Animated 3D Mine Cart ('cart') ──────────────────────────────────────────
  const undercarriage = new THREE.Group();
  group.add(undercarriage);

  // Lower steel chassis rails & bumpers
  const chassisFrame = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.09, 1.24, 2, 0.02), matForgedIron);
  chassisFrame.position.set(0, 0.23, 0);
  undercarriage.add(chassisFrame);

  for (const ez of [-0.64, 0.64]) {
    const coupler = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.08, 0.10, 2, 0.02), matRustedIron);
    coupler.position.set(0, 0.23, ez);
    undercarriage.add(coupler);
  }

  // 4 Rotating Flanged Steel Wheels with visible spokes so rolling motion reads clearly
  const wheels: THREE.Group[] = [];
  for (const az of [-0.36, 0.36]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.76, 10), matForgedIron);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.18, az);
    undercarriage.add(axle);

    for (const wx of [-0.32, 0.32]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.18, az);
      undercarriage.add(wGroup);

      // Outer polished steel tread
      const tread = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.065, 18), matPolishedSteel);
      tread.rotation.z = Math.PI / 2;
      // Inner railway flange disc
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.022, 18), matPolishedSteel);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = wx < 0 ? 0.032 : -0.032;
      // Dark Recessed Hub + 4 Spokes + Brass Cap
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.070, 14), matForgedIron);
      hub.rotation.z = Math.PI / 2;
      wGroup.add(tread, flange, hub);

      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.24, 0.028), matBrass);
        spoke.rotation.x = (sp * Math.PI) / 4;
        wGroup.add(spoke);
      }
      wheels.push(wGroup);
    }
  }

  // Upper Hopper Tub (pivots slightly for rail rattle & braking pitch)
  const hopper = new THREE.Group();
  hopper.position.set(0, 0.27, 0);
  group.add(hopper);

  // Oak floorboard inside the tub (y = 0.04 relative to hopper -> 0.31 world, open center for rider)
  const tubFloor = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.07, 1.14, 2, 0.02), matWeatheredOak);
  tubFloor.position.set(0, 0.035, 0);
  hopper.add(tubFloor);

  // Left & Right sloped timber-and-iron walls (low enough to frame the protagonist's waist/chest!)
  for (const sx of [-1, 1]) {
    const sideWall = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.44, 1.16, 2, 0.02), matWeatheredOak);
    sideWall.position.set(sx * 0.40, 0.25, 0);
    sideWall.rotation.z = sx * -0.08;
    const topRim = new THREE.Mesh(new RoundedBoxGeometry(0.10, 0.055, 1.22, 2, 0.015), matForgedIron);
    topRim.position.set(sx * 0.42, 0.47, 0);
    hopper.add(sideWall, topRim);

    // Riveted vertical iron ribs & brass rivet studs
    for (const rz of [-0.46, 0, 0.46]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.45, 0.065), matForgedIron);
      strap.position.set(sx * 0.405, 0.25, rz);
      strap.rotation.z = sx * -0.08;
      hopper.add(strap);
      for (const ry of [0.11, 0.26, 0.40]) {
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), matBrass);
        rivet.position.set(sx * 0.45, ry, rz);
        hopper.add(rivet);
      }
    }
  }

  // Front & Rear End Walls + Rider Handrail Bars + Compact Crystal Ore Pockets at the ends
  for (const ez of [-1, 1]) {
    const endWall = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.44, 0.075, 2, 0.02), matWeatheredOak);
    endWall.position.set(0, 0.25, ez * 0.56);
    endWall.rotation.x = ez * 0.08;
    const endRim = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.055, 0.10, 2, 0.015), matForgedIron);
    endRim.position.set(0, 0.47, ez * 0.58);
    const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.62, 10), matBrass);
    grabBar.rotation.z = Math.PI / 2;
    grabBar.position.set(0, 0.55, ez * 0.54);
    hopper.add(endWall, endRim, grabBar);

    for (const gx of [-0.28, 0.28]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.10, 8), matForgedIron);
      post.position.set(gx, 0.51, ez * 0.55);
      hopper.add(post);
    }

    // Glistening blue-silver Dolmoe ore nuggets tucked neatly against the front/rear end bulkheads
    // (leaving the center rider bay z = -0.32..+0.32 completely clear for the protagonist's feet!)
    for (const [ox, oy, oz, sc] of [
      [-0.22, 0.14, ez * 0.42, 0.11],
      [0.21, 0.15, ez * 0.43, 0.12],
      [0.02, 0.13, ez * 0.46, 0.10],
    ] as [number, number, number, number][]) {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(sc, 0),
        ox > 0 ? matOreCrystal : matDarkBallast,
      );
      rock.position.set(ox, oy, oz);
      rock.rotation.set(ox * 3, oz * 2, oy * 4);
      hopper.add(rock);
    }
  }

  // Mechanical Hand-Brake Lever on the east wall
  const brakeLever = new THREE.Group();
  brakeLever.position.set(0.47, 0.20, 0.14);
  hopper.add(brakeLever);
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.024, 0.54, 10), matForgedIron);
  leverArm.position.y = 0.24;
  const leverGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.13, 10), matBrass);
  leverGrip.position.y = 0.50;
  brakeLever.add(leverArm, leverGrip);

  // Twin Directional Brass Headlamps + Volumetric Beam Cones (North = -Z, South = +Z)
  const beamTex = makeHeadlampBeamTexture();
  const poolTex = makeFloorPoolTexture();

  const buildHeadlamp = (dirSign: -1 | 1) => {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(0, 0.36, dirSign * 0.62);
    hopper.add(lampGroup);

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.13, 14), matBrass);
    housing.rotation.x = Math.PI / 2;
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xffc857,
      emissiveIntensity: 1.4,
      roughness: 0.12,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.078, 16), lensMat);
    lens.position.z = dirSign * 0.068;
    if (dirSign < 0) lens.rotation.y = Math.PI;
    lampGroup.add(housing, lens);

    // Translucent volumetric beam cone projecting ahead along the track
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xffe49a,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.85, 18, 1, true), beamMat);
    cone.rotation.x = dirSign < 0 ? Math.PI / 2 : -Math.PI / 2;
    cone.position.set(0, -0.14, dirSign * 1.48);
    cone.userData.noShadow = true;
    lampGroup.add(cone);

    // Ground light pool ahead of the cart
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 2.6), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, -0.60, dirSign * 1.65);
    pool.userData.noShadow = true;
    lampGroup.add(pool);

    return { lensMat, cone, pool, beamMat, poolMat };
  };

  const northLamp = buildHeadlamp(-1);
  const southLamp = buildHeadlamp(1);

  // 12 Dynamic Wheel-on-Rail Friction Sparks
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkGeo = new THREE.BoxGeometry(0.028, 0.028, 0.14);
  const sparksList: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Mesh(sparkGeo, sparkMat.clone());
    sp.visible = false;
    sp.userData.noShadow = true;
    group.add(sp);
    sparksList.push(sp);
  }

  let curSpeed = 0;
  let curWheelPhase = 0;
  let curBraking = 0;
  let curSparks = 0;
  let curDir = -1; // -1 = climbing North (row 34 -> 24), +1 = descending South (row 24 -> 34)
  let curOccupied = 0;

  return {
    group,
    setState(speed, wheelPhase, braking, sparks, dir, occupied) {
      curSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
      curWheelPhase = Number.isFinite(wheelPhase) ? wheelPhase : 0;
      curBraking = Number.isFinite(braking) ? THREE.MathUtils.clamp(braking, 0, 1) : 0;
      curSparks = Number.isFinite(sparks) ? THREE.MathUtils.clamp(sparks, 0, 1) : 0;
      curDir = dir >= 0 ? 1 : -1;
      curOccupied = occupied > 0 ? 1 : 0;
    },
    update(time: number) {
      // 1. Rotate all 4 flanged steel wheels accurately with distance traveled along the rails
      for (const w of wheels) {
        w.rotation.x = curWheelPhase;
      }

      // 2. Physical rail-joint clatter, sway, and braking nose-pitch
      const speedNorm = THREE.MathUtils.clamp(curSpeed / 6.5, 0, 1.35);
      const rattleRoll = Math.sin(curWheelPhase * 2.3 + time * 18) * 0.026 * speedNorm;
      const rattleBounce = Math.abs(Math.sin(curWheelPhase * 3.1)) * 0.018 * speedNorm;
      const brakePitch = curBraking * 0.085 * (curDir < 0 ? -1 : 1);
      const accelPitch = (speedNorm * 0.03 * (1 - curBraking)) * (curDir < 0 ? 1 : -1);

      hopper.position.y = 0.27 + rattleBounce;
      hopper.rotation.z = rattleRoll;
      hopper.rotation.x = brakePitch + accelPitch;
      brakeLever.rotation.x = -0.18 + curBraking * 0.62;

      // 3. Directional headlamp beam (active travel direction shines brightly ahead)
      const activeNorth = curDir < 0;
      const beamBoost = curOccupied > 0 ? 1.0 : 0.62;
      northLamp.cone.visible = activeNorth;
      northLamp.pool.visible = activeNorth;
      northLamp.lensMat.emissiveIntensity = activeNorth ? 1.65 * beamBoost : 0.18;
      northLamp.beamMat.opacity = (0.30 + speedNorm * 0.14) * beamBoost;
      northLamp.poolMat.opacity = (0.36 + speedNorm * 0.14) * beamBoost;

      southLamp.cone.visible = !activeNorth;
      southLamp.pool.visible = !activeNorth;
      southLamp.lensMat.emissiveIntensity = !activeNorth ? 1.65 * beamBoost : 0.18;
      southLamp.beamMat.opacity = (0.30 + speedNorm * 0.14) * beamBoost;
      southLamp.poolMat.opacity = (0.36 + speedNorm * 0.14) * beamBoost;

      // 4. Wheel-on-rail orange-gold friction sparks during high speed & braking
      const sparkIntensity = Math.max(curSparks, speedNorm > 0.68 ? (speedNorm - 0.68) * 0.85 : 0);
      for (let i = 0; i < sparksList.length; i++) {
        const sp = sparksList[i];
        if (sparkIntensity <= 0.04) {
          sp.visible = false;
          continue;
        }
        const cycle = (time * (7.5 + (i % 4) * 1.9) + i * 0.31) % 1;
        if (cycle > sparkIntensity * 0.95) {
          sp.visible = false;
          continue;
        }
        sp.visible = true;
        const wheelIdx = i % 4;
        const baseWx = wheelIdx % 2 === 0 ? -0.33 : 0.33;
        const baseWz = wheelIdx < 2 ? -0.36 : 0.36;
        const trailSign = -curDir; // Sparks fly opposite to travel direction!
        const spreadX = Math.sin(i * 17.3 + time * 11) * 0.12 * cycle;
        sp.position.set(
          baseWx + spreadX,
          0.06 + Math.sin(cycle * Math.PI) * (0.14 + (i % 3) * 0.05),
          baseWz + trailSign * (0.08 + cycle * 0.68),
        );
        sp.rotation.x = trailSign * -0.35 * (1 - cycle);
        sp.rotation.y = spreadX * 1.5;
        const mat = sp.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - cycle) * Math.min(1, sparkIntensity * 1.25);
        mat.color.setHex(cycle < 0.32 ? 0xfff0a8 : cycle < 0.7 ? 0xffa630 : 0xff5418);
      }
    },
  };
}
