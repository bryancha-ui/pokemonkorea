import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const oak = 0xc08350,
  walnut = 0x693e2a,
  cream = 0xf8ebd0,
  gold = 0xe4b64e;
export const jade = 0x3b7d6e,
  rose = 0xc84335,
  ink = 0x20314f;
const shapes = {
  stone: () => new THREE.DodecahedronGeometry(0.5, 0),
  sprig: () => new THREE.ConeGeometry(0.5, 1, 5),
  crag: () => new THREE.CylinderGeometry(0.48, 0.59, 1, 7),
  gem: () => new THREE.CylinderGeometry(0.5, 0.45, 1, 6),
  tip: () => new THREE.ConeGeometry(0.5, 1, 6),
  block: () => new THREE.BoxGeometry(),
  soft: () => new RoundedBoxGeometry(1, 1, 1, 1, 0.12),
  bead: () => new THREE.SphereGeometry(0.5, 10, 7),
  drum: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
  pot: () => new THREE.CylinderGeometry(0.5, 0.36, 1, 12),
  hoop: () => new THREE.TorusGeometry(0.44, 0.06, 6, 20),
  light: () => new THREE.SphereGeometry(0.5, 12, 8),
  shade: () => new THREE.PlaneGeometry(),
};
type Shape = keyof typeof shapes;

// Room-local tile coordinates. Primitives use (x, z, centre height), then width,
// depth and height. Batch by shape, including differently coloured instances.
export class InteriorKit {
  private batches = new Map<Shape, { matrix: THREE.Matrix4; color: THREE.Color }[]>();
  private transform = new THREE.Object3D();

  constructor(
    readonly accent: number,
    readonly timber = walnut,
  ) {}

  part(
    shape: Shape,
    x: number,
    z: number,
    y: number,
    w: number,
    d: number,
    h: number,
    color: number,
    yaw = 0,
    tilt = 0,
    pitch = 0,
  ) {
    const obj = this.transform;
    obj.position.set(x, y, z);
    obj.rotation.set(pitch, yaw, tilt, 'YXZ');
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    if (!this.batches.has(shape)) this.batches.set(shape, []);
    this.batches.get(shape)!.push({ matrix: obj.matrix.clone(), color: new THREE.Color(color) });
  }

  finish(name: string) {
    const group = new THREE.Group();
    group.name = name;
    const satin = new THREE.MeshPhysicalMaterial({
      roughness: 0.54,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.42,
      envMapIntensity: 1.0,
    });
    for (const [shape, parts] of this.batches) {
      let material: THREE.Material = satin;
      if (shape === 'light') {
        material = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffe4a8,
          emissiveIntensity: 0.65,
          roughness: 0.2,
          metalness: 0,
        });
      }
      if (shape === 'shade') {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const ctx = c.getContext('2d')!;
        const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        gradient.addColorStop(0, '#fff9');
        gradient.addColorStop(0.5, '#fff5');
        gradient.addColorStop(1, '#fff0');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 64, 64);
        material = new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(c),
          transparent: true,
          depthWrite: false,
        });
      }
      const mesh = new THREE.InstancedMesh(shapes[shape](), material, parts.length);
      parts.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      mesh.name = name + '/' + shape;
      mesh.castShadow = shape !== 'shade' && shape !== 'light';
      mesh.receiveShadow = shape !== 'shade';
      group.add(mesh);
    }
    return group;
  }

  box(x: number, z: number, y: number, w: number, d: number, h: number, c: number, yaw = 0) {
    this.part('block', x, z, y, w, d, h, c, yaw);
  }
  soft(x: number, z: number, y: number, w: number, d: number, h: number, c: number, yaw = 0) {
    this.part('soft', x, z, y, w, d, h, c, yaw);
  }
  ball(x: number, z: number, y: number, w: number, d: number, h: number, c: number, tilt = 0) {
    this.part('bead', x, z, y, w, d, h, c, 0, tilt);
  }
  disc(x: number, z: number, y: number, w: number, d: number, h: number, c: number) {
    this.part('drum', x, z, y, w, d, h, c);
  }
  shadow(x: number, z: number, w: number, d: number, y = 0.043) {
    this.part('shade', x, z, y, w * 1.68, 1, d * 1.68, 0x48262c, 0, 0, -Math.PI / 2);
  }

  blossom(x: number, z: number, y: number, s: number, c = cream) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      this.ball(x + s * 0.28 * Math.sin(a), z + s * 0.28 * Math.cos(a), y, 0.47 * s, 0.47 * s, 0.07 * s, c);
    }
    this.disc(x, z, y + s * 0.035, 0.3 * s, 0.3 * s, 0.045 * s, gold);
  }

  rug(x: number, z: number, w: number, d: number, c = this.accent) {
    this.soft(x, z, 0.009, w, d, 0.026, c);
    this.soft(x, z, 0.022, w - 0.15, d - 0.15, 0.01, cream);
    this.soft(x, z, 0.029, w - 0.23, d - 0.23, 0.01, c);
    if (w >= 2 && d > 3) {
      // Embroidered border and centre medallion, kept below the actors' feet.
      for (const side of [-1, 1]) {
        for (let i = 0; i < Math.floor(d - 0.7); i++)
          this.box(x + side * (w / 2 - 0.27), z - d / 2 + 0.8 + i, 0.038, 0.105, 0.105, 0.009, gold, Math.PI / 4);
      }
      this.part('hoop', x, z, 0.038, 1.39, 0.022, 1.39, cream, 0, 0, Math.PI / 2);
      this.blossom(x, z, 0.047, 0.85);
    }
    for (const side of [-1, 1]) {
      this.blossom(x, z + side * (d / 2 - 0.42), 0.042, 0.43);
      for (let i = 0; i < Math.floor(w * 6); i++)
        this.box(x - w / 2 + 0.1 + i / 6, z + (side * d) / 2, 0.008, 0.07, 0.16, 0.012, cream);
    }
  }

  plant(x: number, z: number, y = 0, s = 1, color = cream) {
    this.shadow(x, z, s * 0.66, s * 0.66, y + 0.015);
    this.part('pot', x, z, y + s * 0.22, 0.54 * s, 0.54 * s, 0.44 * s, color);
    this.disc(x, z, y + s * 0.4, 0.59 * s, 0.59 * s, 0.08 * s, color);
    this.disc(x, z, y + s * 0.45, 0.49 * s, 0.49 * s, 0.03 * s, walnut);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = i < 4 ? 0.12 : 0.24;
      this.part(
        'bead',
        x + Math.sin(a) * r * s,
        z + Math.cos(a) * r * s,
        y + (i < 4 ? 0.75 : 0.62) * s,
        0.26 * s,
        0.16 * s,
        0.68 * s,
        [0x468769, 0x8fbe69, 0x61aa75][i % 3],
        a,
        0,
        i < 4 ? 0.4 : 1,
      );
    }
    for (const a of [-1, 1]) {
      this.ball(x + a * 0.16 * s, z + 0.12 * s, y + 0.9 * s, 0.23 * s, 0.23 * s, 0.22 * s, a === 1 ? 0xff797c : gold);
    }
    this.blossom(x, z, y + 1.08 * s, 0.36 * s, 0xff9492);
  }

  lantern(x: number, z: number, y: number, s = 1, c = 0xffba56) {
    this.part('light', x, z, y, 0.5 * s, 0.5 * s, 0.62 * s, c);
    for (const a of [-1, 1]) {
      this.disc(x, z, y + a * 0.29 * s, 0.28 * s, 0.28 * s, 0.07 * s, this.timber);
      this.disc(x, z, y + a * 0.17 * s, 0.44 * s, 0.44 * s, 0.025 * s, gold);
    }
    this.disc(x, z, y - 0.42 * s, 0.06 * s, 0.06 * s, 0.22 * s, rose);
  }

  // A framed sun and layered hills, either a scroll or a lattice window.
  picture(x: number, z: number, y: number, w: number, window: boolean) {
    this.soft(x, z, y, w, 0.14, 1.45, this.timber);
    this.box(x, z + 0.08, y, w - 0.14, 0.04, 1.31, window ? 0xace1ef : cream);
    this.part('light', x + w * 0.2, z + 0.115, y + 0.28, 0.37, 0.045, 0.37, window ? 0xffedab : 0xff8467);
    for (const a of [-1, 1])
      this.ball(
        x + a * w * 0.18,
        z + 0.13 + a * 0.012,
        y - 0.37,
        w * 0.57,
        0.052,
        a === 1 ? 0.53 : 0.76,
        a === 1 ? jade : 0x7db4a0,
      );
    for (const a of [-1, 1]) this.box(x, z + 0.16, y + a * 0.7, w + 0.14, 0.18, 0.085, oak);
    if (window) {
      for (const a of [-1, 1]) this.box(x + a * w * 0.26, z + 0.17, y, 0.05, 0.08, 1.35, cream);
      this.box(x, z + 0.17, y + 0.29, w, 0.08, 0.055, cream);
    }
  }

  shell(w: number, d: number, entry: number, north = 1, side = 1, tile = false, dark = false, opening = 2, theme = '') {
    const t = this.timber,
      a = this.accent;
    this.box(w / 2, d / 2, -0.22, w, d, 0.4, t);
    // Small edge shadows under the joinery, including on low-shadow devices.
    for (let i = 1; i < w; i += 2) this.shadow(i, north, 3.6, 1.35, 0.014);
    for (let j = north + 1; j < d; j += 2) for (const x of [side, w - side]) this.shadow(x, j, 1.2, 3.6, 0.014);
    const colors = dark
      ? [0x453b58, 0x504460, 0x473e59]
      : tile
        ? [0xe1eee7, 0xfff0d9, 0xcfe6df]
        : [0xe4ac77, 0xd8996b, 0xe9b07c];
    const step = tile ? 1 : 0.5;
    for (let j = 0; j < d / step; j++) {
      let x = 0;
      for (let i = 0; x < w; i++) {
        const l = Math.min(w - x, tile ? 1 : i === 0 ? 1 + ((j * 7) % 4) : 4);
        this.box(
          x + l / 2,
          j * step + step / 2,
          -0.03,
          l - 0.012,
          step - 0.011,
          0.06,
          colors[tile ? (i + j) % 2 : (j + i * 7) % 3],
        );
        if (!tile && l >= 3 && (j + i) % 3 === 0) {
          this.ball(x + 0.63, j * step + 0.18, 0.001, 0.24, 0.047, 0.004, dark ? 0x38324e : 0xbf855a);
          this.ball(x + 1.36, j * step + 0.24, 0.001, 1.33, 0.017, 0.004, dark ? 0x443651 : 0xc88c5e);
        }
        x += l;
      }
    }
    this.box(w / 2, north - 0.29, 1.44, w, 0.54, 2.88, dark ? 0x514461 : 0xffdcaa);
    for (let x = 0; x < w; x++) this.box(x + 0.5, north, 0.46, 0.97, 0.1, 0.9, a);
    for (const h of [0.13, 0.94, 2.68, 2.9]) this.box(w / 2, north, h, w, 0.25, 0.14, t);
    this.box(w / 2, north + 0.12, 0.86, w, 0.06, 0.05, gold);
    for (const x of [side / 2, w - side / 2]) {
      this.box(x, (d + north) / 2, 0.48, side, d - north, 0.96, a);
      this.box(x, (d + north) / 2, 0.98, side + 0.035, d - north, 0.12, t);
      for (let z = north; z < d; z += 3) {
        this.soft(x, z, 0.61, side + 0.08, 0.45, 1.25, t);
        this.soft(x, z, 1.25, side + 0.13, 0.49, 0.09, gold);
        if (z > north) this.plant(x, z, 1.3, 0.7);
      }
    }
    for (const x of [side, w * 0.33, w * 0.67, w - side]) {
      this.box(x, north, 1.44, 0.24, 0.3, 2.91, t);
      this.box(x, north + 0.17, 2.51, 0.47, 0.35, 0.15, a);
      this.lantern(x, north + 0.38, 2.08, 0.95, dark ? 0xc1a2ff : 0xffba56);
    }
    this.backdrop(w, north, theme);
    // Cutaway south wall. Only the threshold and a very low sill face the camera.
    for (const [l, r] of [
      [0, entry - opening / 2],
      [entry + opening / 2, w],
    ]) {
      if (r <= l) continue;
      this.box((l + r) / 2, d - 0.46, 0.11, r - l, 0.9, 0.22, t);
      this.soft((l + r) / 2, d - 0.46, 0.23, r - l, 0.93, 0.07, oak);
    }
    if (opening > 0) {
      this.soft(entry, d - 0.62, 0.026, opening, 1.12, 0.045, a);
      for (const k of [-1, 1]) this.box(entry + k * 0.14, d - 0.6, 0.06, 0.38, 0.085, 0.025, cream, k * 0.54);
    }
  }

  private backdrop(w: number, z: number, theme: string) {
    const x = w / 2;
    if (theme === 'ship') {
      for (let i = 1; i < w; i++) {
        for (const y of [1.15, 2.47]) this.ball(i, z + 0.06, y, 0.095, 0.09, 0.095, gold);
      }
      for (const cx of [x - 3, x + 3]) {
        this.part('hoop', cx, z + 0.14, 1.82, 1.26, 1, 1.26, gold);
        this.ball(cx, z + 0.13, 1.82, 1.1, 0.12, 1.1, 0x58aacc);
        this.ball(cx - 0.19, z + 0.2, 2.03, 0.32, 0.03, 0.12, cream, 0.58);
      }
      return;
    }
    if (theme === 'CapitolTowerScene') {
      this.box(x, z + 0.03, 1.8, w - 2, 0.09, 1.6, 0x273152);
      for (let i = 0; i < 40; i++) {
        const h = 0.32 + 0.61 * Math.sin(i * 2.7) ** 2,
          cx = 1.2 + i * 0.348;
        this.box(cx, z + 0.1, 1 + h / 2, 0.32, 0.08, h, 0x455581);
        this.box(cx, z + 0.15, 1 + h - 0.14, 0.14, 0.04, 0.085, i % 2 ? gold : cream);
        this.ball(cx, z + 0.11, 2.07 + 0.37 * Math.sin(i * 8), 0.04, 0.05, 0.04, cream);
      }
      this.part('light', x - 3, z + 0.17, 2.12, 0.52, 0.05, 0.52, 0xffdfa3);
      return;
    }
    if (theme === 'lab' || theme === 'CapitolMarketScene') return;
    for (const xx of [w * 0.19, w * 0.81]) {
      this.picture(xx, z + 0.03, 1.74, Math.min(2.6, w * 0.19), true);
      for (const s of [-1, 1]) {
        this.ball(xx + s * 1.09, z + 0.31, 2.03, 0.38, 0.28, 1.07, this.accent, -s * 0.22);
        this.ball(xx + s * 1.18, z + 0.31, 1.28, 0.31, 0.24, 0.61, this.accent, s * 0.14);
        this.disc(xx + s * 1.16, z + 0.32, 1.56, 0.29, 0.26, 0.08, gold);
      }
    }
    if (theme === 'PineNeedleStudioScene' || theme === '') {
      this.picture(x, z + 0.03, 1.74, 2.6, false);
      return;
    }
    const y = 1.78,
      front = z + 0.31;
    this.soft(x, z + 0.09, y, 3.64, 0.21, 1.43, this.timber);
    this.soft(x, z + 0.19, y, 3.51, 0.07, 1.3, cream);
    this.soft(x, z + 0.24, y, 3.41, 0.05, 1.2, this.accent);
    for (const s of [-1, 1]) {
      this.box(x + s * 1.35, front, y, 0.23, 0.067, 0.23, gold);
      this.box(x + s * 1.03, front, y, 0.22, 0.077, 0.05, cream);
    }
    if (/Library|Assembly/.test(theme)) {
      for (const s of [-1, 1]) {
        this.part('block', x + s * 0.38, front, y, 0.75, 0.08, 0.73, cream, 0, s * 0.13);
        for (let j = 0; j < 3; j++)
          this.part('block', x + s * 0.38, front + 0.06, y + 0.14 - j * 0.14, 0.48, 0.03, 0.035, oak, 0, s * 0.13);
      }
    } else if (/Spring|bath|Inn/.test(theme)) {
      this.ball(x, front, y - 0.29, 1.49, 0.09, 0.19, cream);
      for (const i of [-1, 0, 1])
        for (let j = 0; j < 3; j++)
          this.ball(
            x + i * 0.36 + 0.04 * Math.sin(j * 3 + 1),
            front,
            y - 0.06 + j * 0.17,
            0.09,
            0.07,
            0.24,
            cream,
            j % 2 ? 0.48 : -0.48,
          );
    } else if (/cafe|Naengmyeon|avern/.test(theme)) {
      this.part('pot', x, front + 0.05, y - 0.1, 0.9, 0.2, 0.55, cream);
      this.part('hoop', x + 0.46, front, y - 0.08, 0.41, 0.41, 0.41, cream);
      this.ball(x, front + 0.05, y - 0.41, 1.29, 0.23, 0.094, gold);
      for (const i of [-1, 1]) this.ball(x + i * 0.16, front, y + 0.34, 0.075, 0.09, 0.25, cream, 0.3);
    } else if (/Nursery/.test(theme)) {
      this.ball(x, front, y - 0.13, 0.73, 0.14, 0.51, cream);
      for (const s of [-1, 0, 1])
        this.ball(x + s * 0.38, front, y + 0.23 - Math.abs(s) * 0.1, 0.245, 0.14, 0.29, cream);
    } else if (/Bike|skate/.test(theme)) {
      for (const s of [-1, 1]) this.part('hoop', x + s * 0.47, front, y - 0.05, 0.68, 0.45, 0.68, cream);
      this.box(x, front, y + 0.05, 0.85, 0.08, 0.11, gold);
    } else {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        this.ball(x + 0.3 * Math.sin(a), front, y + 0.3 * Math.cos(a), 0.33, 0.11, 0.33, cream);
      }
      this.ball(x, front + 0.07, y, 0.32, 0.13, 0.32, gold);
    }
  }

  desk(x: number, z: number, w: number, d: number, h = 0.74, c = this.accent) {
    this.shadow(x, z, w, d);
    this.soft(x, z, h * 0.47, w - 0.16, d - 0.15, h * 0.89, c);
    this.box(x, z, 0.105, w - 0.11, d - 0.1, 0.115, this.timber);
    this.soft(x, z, h - 0.065, w - 0.02, d - 0.015, 0.13, oak);
    this.box(x, z + d / 2 - 0.055, h - 0.18, w - 0.14, 0.035, 0.045, gold);
    const n = Math.max(1, Math.round(w / 1.2));
    for (let i = 0; i < n; i++) {
      const cx = x - w / 2 + (w * (i + 0.5)) / n;
      this.soft(cx, z + d / 2 - 0.07, h * 0.46, w / n - 0.19, 0.04, h * 0.42, this.timber);
      this.soft(cx, z + d / 2 - 0.04, h * 0.46, w / n - 0.26, 0.04, h * 0.42 - 0.06, c);
      this.ball(cx, z + d / 2 - 0.01, h * 0.55, 0.085, 0.06, 0.07, gold);
    }
  }

  tea(x: number, z: number, y: number, meal = false) {
    this.disc(x, z, y + 0.02, 0.44, 0.44, 0.04, cream);
    this.part('pot', x, z, y + 0.115, 0.34, 0.34, 0.19, meal ? ink : jade);
    this.disc(x, z, y + 0.218, 0.31, 0.31, 0.017, meal ? 0xffdd89 : 0x80442a);
    if (meal) {
      this.ball(x + 0.06, z, y + 0.24, 0.13, 0.14, 0.065, cream);
      this.ball(x + 0.06, z, y + 0.268, 0.075, 0.08, 0.03, gold);
      for (const a of [-0.03, 0.03]) this.box(x - 0.25 + a, z, y + 0.05, 0.025, 0.53, 0.025, walnut, 0.09);
    } else this.part('hoop', x + 0.16, z, y + 0.135, 0.16, 0.14, 0.16, jade);
  }

  cafe(x: number, z: number, w = 2, meal = false) {
    this.shadow(x, z, w, 1.8);
    for (const side of [-1, 1]) {
      const cx = x + side * (w / 2 - 0.24);
      this.disc(cx, z, 0.21, 0.22, 0.22, 0.4, this.timber);
      this.soft(cx, z, 0.42, 0.48, 1, 0.16, this.accent);
    }
    this.disc(x, z, 0.3, 0.44, 0.44, 0.6, this.timber);
    this.soft(x, z, 0.63, w - 0.76, 1.46, 0.14, oak);
    this.box(x, z, 0.71, 0.46, 1.45, 0.02, this.accent);
    for (const a of [-1, 1]) this.tea(x, z + a * 0.36, 0.72, meal);
  }

  shelf(x: number, z: number, w: number, d: number, books = true, levels = 2) {
    this.shadow(x, z, w, d);
    this.box(x, z - d / 2 + 0.09, 0.24 * levels, w - 0.06, 0.14, 0.48 * levels, this.timber);
    for (const side of [-1, 1])
      this.box(x + side * (w / 2 - 0.09), z, 0.24 * levels, 0.13, d - 0.05, 0.48 * levels, oak);
    const n = Math.floor((w - 0.34) / (books ? 0.18 : 0.31));
    for (let j = 0; j <= levels; j++) {
      const y = 0.48 * j + 0.06;
      this.soft(x, z, y, w - 0.02, d, 0.1, j === levels ? oak : this.timber);
      if (j === levels) break;
      for (let i = 0; i < n; i++) {
        const cx = x - w / 2 + 0.17 + ((w - 0.34) * (i + 0.5)) / n,
          cz = z + d / 2 - 0.24;
        const c = [rose, jade, cream, gold, ink, 0x86b4d4, 0xf09675][(i * 3 + j + Math.floor(x)) % 7];
        const h = 0.27 + 0.04 * ((i * 5 + j) % 3);
        if (books) {
          this.box(cx, cz, y + 0.05 + h / 2, 0.164, 0.37, h, c);
          this.box(cx, cz + 0.19, y + 0.13, 0.14, 0.01, 0.025, gold);
        } else {
          this.disc(cx, cz, y + 0.18, 0.22, 0.22, 0.26, c);
          this.disc(cx, cz, y + 0.195, 0.227, 0.227, 0.082, cream);
          this.disc(cx, cz, y + 0.34, 0.15, 0.15, 0.07, c);
        }
      }
    }
    if (w > 1.5) this.plant(x - w * 0.32, z, 0.48 * levels + 0.11, 0.54);
  }
}
