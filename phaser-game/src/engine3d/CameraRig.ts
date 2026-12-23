import { ground, obstruction } from '../data/TravelWorld';
import * as THREE from 'three';

// ── Camera rigs (Unified Exterior & Interior Exploration Framing) ────────────
// Uses one consistent third-person behind-the-back viewpoint (48° FOV, ~15.3°
// horizon pitch, plus `V` tactical overhead toggle and `Q`/`E` horizontal orbit)
// across both outdoor maps and indoor buildings so entering or leaving any
// building preserves the exact same camera angle and character screen framing.

export type RigMode = 'overworld' | 'interior' | 'battle';

const PRESET = {
  // Unified 3rd-person exploration framing (outdoor & indoor default):
  street:    { back: 6.12, up: 3.18, lookAhead: 2.22, lookUp: 0.90, fov: 48, damp: 7.4 },
  // Classic elevated tactical overview (toggled anytime with `V` / `시점 V`):
  overworld: { back: 6.05, up: 8.45, lookAhead: 1.12, lookUp: 0.45, fov: 40, damp: 5.4 },
} as const;

export class CameraRig {
  private cam: THREE.PerspectiveCamera;
  private framing = 1;
  private mode: RigMode = 'overworld';
  private pos = new THREE.Vector3(0, 8, 8);
  private look = new THREE.Vector3(0, 0, 0);
  private hasSnapped = false;

  /** Optional horizontal orbit yaw (radians) on overworld & interior maps (`Q`/`E` or drag). */
  private orbitYaw = 0;

  // Battle camera state + free Q/E / drag 3D camera orbit
  private battleBase = new THREE.Vector3(-2.52, 2.78, 6.46);
  private battleLook = new THREE.Vector3(0.22, 0.50, -0.64);
  private battleOrbitYaw = 0;
  private battleOrbitPitch = 0;
  private focus = new THREE.Vector3();
  private desired = new THREE.Vector3();
  private desiredLook = new THREE.Vector3();
  private battleFrame = new THREE.Vector3();
  private battleLookFrame = new THREE.Vector3();
  private toward = new THREE.Vector3();
  private focusAmt = 0;                // 0..1 punch-in toward focus point
  private shake = 0;
  private t = 0;

  // World clamping
  private boundsMin = new THREE.Vector3(-Infinity, 0, -Infinity);
  private boundsMax = new THREE.Vector3(Infinity, 0, Infinity);

  constructor(cam: THREE.PerspectiveCamera) {
    this.cam = cam;
  }

  setMode(mode: RigMode, framing = 1): void {
    if (this.framing !== framing) this.hasSnapped = false;
    this.framing = framing;
    if (this.mode !== mode) {
      const wasExploration = this.mode === 'overworld' || this.mode === 'interior';
      const nextExploration = mode === 'overworld' || mode === 'interior';
      this.mode = mode;
      if (!wasExploration || !nextExploration) {
        this.orbitYaw = 0;
      }
      this.battleOrbitYaw = 0;
      this.battleOrbitPitch = 0;
      this.hasSnapped = false;
    }
  }

  setBattleOrbit(yaw: number, pitch: number): void {
    this.battleOrbitYaw = Number.isFinite(yaw) ? yaw : 0;
    this.battleOrbitPitch = Number.isFinite(pitch) ? THREE.MathUtils.clamp(pitch, -0.35, 0.48) : 0;
  }

  setWorldBounds(minX: number, minZ: number, maxX: number, maxZ: number): void {
    this.hasSnapped = false;
    this.orbitYaw = 0;
    this.boundsMin.set(minX, 0, minZ);
    this.boundsMax.set(maxX, 0, maxZ);
  }

  addOrbitYaw(deltaRad: number): void {
    if (this.mode === 'battle') return;
    this.orbitYaw += deltaRad;
  }

  resetOrbitYaw(): void {
    this.orbitYaw = 0;
  }

  getOrbitYaw(): number {
    return this.orbitYaw;
  }

  /** Punch the battle camera toward a world point (attack moments). */
  focusOn(p: THREE.Vector3, strength = 1): void {
    this.focus.copy(p);
    this.focusAmt = Math.min(1, Math.max(this.focusAmt, strength));
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  /** Follow a target (player) in overworld/interior modes with identical framing & FOV. */
  update(dt: number, target: THREE.Vector3 | null, overhead = false): void {
    this.t += dt;
    if (this.mode === 'battle') { this.updateBattle(dt); return; }
    if (!target) return;
    const isStreet = !overhead;
    const p = PRESET[isStreet ? 'street' : 'overworld'];

    const scale = this.framing;
    const yaw = isStreet ? this.orbitYaw : 0;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    const desired = this.desired.set(
      target.x - sinY * p.back * scale,
      target.y + p.up * scale,
      target.z + cosY * p.back * scale,
    );

    // Only clamp wide outdoor scrolling maps horizontally; indoor rooms keep the
    // camera centered directly behind the protagonist so screen composition
    // matches exterior framing without lateral off-center shift.
    if (this.mode === 'overworld' && (!isStreet || Math.abs(yaw) < 0.02)) {
      const pad = isStreet ? 1.5 : 4;
      const cx = Math.min(
        Math.max(desired.x, this.boundsMin.x + pad),
        Math.max(this.boundsMin.x + pad, this.boundsMax.x - pad),
      );
      desired.x = isFinite(cx) ? cx : desired.x;
    }

    const desiredLook = this.desiredLook.set(
      target.x + sinY * p.lookAhead * scale,
      target.y + p.lookUp * scale,
      target.z - cosY * p.lookAhead * scale,
    );

    if (!this.hasSnapped) {
      this.pos.copy(desired);
      this.look.copy(desiredLook);
      this.cam.fov = p.fov;
      this.hasSnapped = true;
    } else {
      const k = 1 - Math.exp(-p.damp * dt);
      this.pos.lerp(desired, k);
      this.look.lerp(desiredLook, k);
      this.cam.fov += ((p.fov - this.cam.fov) * Math.min(1, dt * 3.6));
    }

    this.applyShake(dt);
    this.cam.updateProjectionMatrix();
    this.cam.position.copy(this.pos);
    this.cam.lookAt(this.look);
  }

  /** Orbit around the trainer. Raise the boom when a wall or trunk crosses the sightline. */
  updateTravel(dt: number, target: THREE.Vector3, yaw: number, pitch: number, zoom: number): void {
    const dx = -Math.sin(yaw), dz = Math.cos(yaw);
    const boom = (3.75 + pitch * 2.25) * zoom;
    let run = boom * Math.cos(pitch), lift = boom * Math.sin(pitch);
    const pivot = this.desiredLook.copy(target);
    pivot.y += .96;
    for (let r = .28; r <= run + .24; r += .24) {
      const x = target.x + dx * r, z = target.z + dz * r;
      const obs = obstruction(x, z, .28);
      const y = ground(x, z);
      if (obs && y + obs.h > pivot.y + lift * r / run) {
        lift = Math.max(lift, 3.4);
        run = Math.max(.25, r - .32);
        break;
      }
      lift = Math.max(lift, (y + .48 - pivot.y) * run / r);
    }
    const desired = this.desired.set(dx * run, lift, dz * run);
    const k = this.hasSnapped && this.look.distanceToSquared(pivot) < 36 ? 1 - Math.exp(-dt * 15) : 1;
    this.look.lerp(pivot, k);
    this.pos.lerp(desired.add(this.look), run < 1 ? 1 : k);
    this.hasSnapped = true;
    this.cam.fov = 48;
    this.cam.updateProjectionMatrix();
    this.cam.position.copy(this.pos);
    this.cam.lookAt(this.look);
  }

  private updateBattle(dt: number): void {
    const sway = Math.sin(this.t * 0.36) * 0.54;
    const bob = Math.sin(this.t * 0.24) * 0.12;
    const rawX = (this.battleBase.x + sway) - this.battleLook.x;
    const rawZ = (this.battleBase.z - Math.abs(sway) * 0.32) - this.battleLook.z;
    const cosO = Math.cos(this.battleOrbitYaw);
    const sinO = Math.sin(this.battleOrbitYaw);
    const base = this.battleFrame.set(
      this.battleLook.x + rawX * cosO - rawZ * sinO,
      Math.max(1.15, this.battleBase.y + bob + this.battleOrbitPitch * 4.2),
      this.battleLook.z + rawX * sinO + rawZ * cosO,
    );
    const look = this.battleLookFrame.copy(this.battleLook);

    if (this.focusAmt > 0.01) {
      const toward = this.toward.copy(this.focus).sub(base).multiplyScalar(0.24 * this.focusAmt);
      base.add(toward);
      this.desiredLook.set(this.focus.x, this.focus.y + 0.7, this.focus.z);
      look.lerp(this.desiredLook, 0.46 * this.focusAmt);
      this.focusAmt = Math.max(0, this.focusAmt - dt * 1.1);
    }

    if (!this.hasSnapped) { this.pos.copy(base); this.look.copy(look); this.hasSnapped = true; }
    const k = 1 - Math.exp(-3.4 * dt);
    this.pos.lerp(base, k);
    this.look.lerp(look, k);

    this.applyShake(dt);
    const fovTarget = 41.5 - this.focusAmt * 4.5;
    this.cam.fov += (fovTarget - this.cam.fov) * Math.min(1, dt * 4);
    this.cam.updateProjectionMatrix();
    this.cam.position.copy(this.pos);
    this.cam.lookAt(this.look);
  }

  private applyShake(dt: number): void {
    if (this.shake > 0.001) {
      this.pos.x += (Math.random() - 0.5) * 0.12 * this.shake;
      this.pos.y += (Math.random() - 0.5) * 0.09 * this.shake;
      this.shake = Math.max(0, this.shake - dt * 3.2);
    }
  }
}
