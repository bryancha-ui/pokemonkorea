import * as THREE from 'three';

/** Build a broken granite ridge inside the collision footprint. A shared ring
 * defines the rock/snow seam, so the cap never floats over its peak. */
export function makeMountainRange(width: number, depth: number, snow = false, seed = 0) {
  const group = new THREE.Group();
  const points: number[] = [],
    colors: number[] = [];
  let state = (seed + 83) | 0;
  const random = () => ((state = Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  type Point = [number, number, number];
  const stone = new THREE.Color(snow ? 0x77849c : 0x978174);
  const dark = new THREE.Color(snow ? 0x44536d : 0x564d55);
  const base = new THREE.Color(snow ? 0xc0d4e6 : 0x779459);
  const ice = new THREE.Color(0xe3f3ff);

  function peak(cx: number, cz: number, rx: number, rz: number, h: number, cap: boolean) {
    const rows: Point[][] = [];
    const segments = 13;
    const tilt = (random() - 0.5) * 0.51;
    const facets = Array.from({ length: segments }, () => 0.79 + random() * 0.21);
    const snowline = facets.map(() => (snow ? 0.43 : 0.71) + (random() - 0.5) * 0.24);
    for (let j = 0; j < 6; j++) {
      const ring: Point[] = [];
      for (let i = 0; i < segments; i++) {
        const theta = (2 * Math.PI * i) / segments;
        const r = facets[i] * [1, 0.93, 0.72, 0.53, 0.29, 0][j];
        const level = [
          -0.09,
          0.115 + random() * 0.06,
          0.29 + random() * 0.032,
          snowline[i],
          0.856 + random() * 0.042,
          1,
        ][j];
        ring.push([
          cx + rx * (Math.cos(theta) * r + tilt * Math.max(0, level)),
          level * h,
          cz + rz * Math.sin(theta) * r,
        ]);
      }
      rows.push(ring);
    }
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < segments; i++) {
        const k = (i + 1) % segments;
        const c =
          cap && j >= 3 ? ice.clone() : j === 0 ? base.clone() : dark.clone().lerp(stone, 0.35 + random() * 0.65);
        c.multiplyScalar(0.87 + random() * 0.21);
        const tri = (a: Point, b: Point, d: Point) => {
          points.push(...a, ...b, ...d);
          for (let v = 0; v < 3; v++) colors.push(c.r, c.g, c.b);
        };
        tri(rows[j][i], rows[j + 1][i], rows[j][k]);
        if (j < 4) tri(rows[j][k], rows[j + 1][i], rows[j + 1][k]);
      }
  }

  const horizontal = width >= depth;
  const length = Math.max(width, depth),
    breadth = Math.min(width, depth);
  const count = Math.ceil(length / 3.35),
    step = length / count;
  for (let i = 0; i < count; i++) {
    const center = (i + 0.5) * step - length / 2;
    const radius = Math.min(breadth * 0.48, 2.6);
    const h = Math.min(4.4, 1.08 + radius * 1.36) * (0.71 + random() * 0.4);
    const hill = (x: number, z: number, r: number, d: number, height: number, cap: boolean) => {
      if (horizontal) peak(x, z, r, d, height, cap);
      else peak(z, x, d, r, height, cap);
    };
    hill(center, 0, step * 0.71, radius, h, true);
    for (const side of [-1, 1]) {
      for (let n = 0; n < 3; n++) {
        const x = center + step * (n - 1) * 0.31;
        hill(
          x,
          side * breadth * (0.26 + random() * 0.08),
          step * (0.22 + random() * 0.14),
          radius * 0.42,
          h * (0.15 + random() * 0.28),
          snow,
        );
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 })));
  group.name = 'granite-ridge';
  return group;
}
