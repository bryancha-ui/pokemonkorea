import { InteriorKit, cream, gold, ink, jade, oak, rose, walnut } from './InteriorKit';

export function stall(k: InteriorKit, x: number, z: number, w: number, d: number, index: number, produce = true) {
  const a = [0xe27942, 0x439481, 0x538ac0, rose][index % 4];
  k.desk(x, z, w - 0.1, d - 0.12, 0.64, a);
  const back = z - d / 2 + 0.2;
  for (const s of [-1, 1]) k.disc(x + s * (w / 2 - 0.23), back, 0.96, 0.1, 0.1, 1.88, walnut);
  const stripes = 2 * Math.floor(w) + 1;
  for (let i = 0; i < stripes; i++) {
    const xx = x - w / 2 + ((i + 0.5) * w) / stripes,
      color = i % 2 ? cream : a;
    k.part('block', xx, back + 0.22, 1.84, w / stripes, 0.82, 0.09, color, 0, 0, 0.28);
    k.ball(xx, back + 0.61, 1.7, w / stripes, 0.11, 0.27, color);
  }
  if (d > 2) {
    k.box(x, z - 0.27, 0.69, w * 0.85, 0.45, 0.09, oak);
    for (let j = 0; j < 5; j++) {
      const xx = x + (j - 2) * w * 0.15;
      k.soft(xx, z - 0.27, 0.89, w * 0.12, 0.41, 0.33, cream);
      k.box(xx, z - 0.27, 0.9, 0.07, 0.42, 0.35, a);
      k.box(xx, z - 0.27, 0.9, w * 0.12 + 0.01, 0.065, 0.36, a);
    }
  }
  for (let j = 0; j < 3; j++) {
    const cx = x + (j - 1) * w * 0.3,
      cz = z + d * 0.22;
    k.soft(cx, cz, 0.715, w * 0.28, 0.72, 0.16, oak);
    k.box(cx, cz, 0.797, w * 0.28 - 0.08, 0.63, 0.018, walnut);
    for (let i = 0; i < 6; i++) {
      const xx = cx + ((i % 3) - 1) * w * 0.078,
        zz = cz + (i < 3 ? -0.14 : 0.14);
      const c = [0xff9133, 0xe45654, 0x9abe50, 0x745599][(j + index) % 4];
      if (produce || index === 1) {
        k.ball(xx, zz, 0.9, 0.23, 0.23, 0.23, c);
        k.ball(xx + 0.05, zz, 1.01, 0.14, 0.065, 0.05, jade, 0.45);
      } else if (index === 0) {
        k.disc(xx, zz, 0.945, 0.2, 0.2, 0.31, jade);
        k.disc(xx, zz, 0.96, 0.21, 0.21, 0.1, cream);
        k.disc(xx, zz, 1.13, 0.13, 0.13, 0.07, gold);
      } else if (index === 2) {
        k.disc(xx, zz, 0.84, 0.26, 0.26, 0.09, 0x97dbff);
        k.disc(xx, zz, 0.89, 0.11, 0.11, 0.016, ink);
      } else {
        k.ball(xx, zz, 0.91, 0.25, 0.25, 0.25, cream);
        k.ball(xx, zz, 0.96, 0.254, 0.254, 0.18, rose);
        k.disc(xx, zz, 0.922, 0.26, 0.26, 0.03, ink);
      }
    }
  }
}

export function pool(k: InteriorKit, x: number, z: number, w: number, d: number) {
  k.soft(x, z, 0.12, w - 0.05, d - 0.05, 0.24, 0x52767c);
  k.soft(x, z, 0.25, w - 0.21, d - 0.21, 0.06, 0x4cc8c5);
  for (const s of [-1, 1]) {
    for (let i = 0; i < w; i++)
      k.soft(x - w / 2 + i + 0.5, z + s * (d / 2 - 0.19), 0.23, 0.98, 0.37, 0.36, i % 2 ? 0x95847c : 0xc2b5a0);
    for (let i = 0; i < d - 1; i++)
      k.soft(x + s * (w / 2 - 0.19), z - d / 2 + i + 1, 0.23, 0.37, 0.94, 0.36, i % 2 ? 0xb0a095 : 0xd2bea0);
  }
  for (let i = 0; i < Math.ceil(w * d * 0.45); i++) {
    const xx = x + Math.sin(i * 43) * 0.45 * (w - 1.25),
      zz = z + Math.cos(i * 37) * 0.45 * (d - 1.25);
    k.part('hoop', xx, zz, 0.282, 0.34, 0.04, 0.2, i % 3 ? 0xaff8e6 : 0x219ca4, 0, 0, Math.PI / 2);
  }
  k.plant(x - w / 2 + 0.24, z - d / 2 + 0.26, 0.41, 0.79);
  for (let i = 0; i < 3; i++)
    k.soft(x + w / 2 - 0.36, z + d / 2 - 0.27, 0.46 + i * 0.095, 0.58, 0.35, 0.1, i === 1 ? 0xef9e94 : cream);
}

export function hearth(k: InteriorKit, x: number, z: number, w: number) {
  k.soft(x, z, 0.5, w - 0.1, 1.32, 1, 0x8a5649);
  k.soft(x, z + 0.66, 0.43, w - 0.55, 0.12, 0.76, 0x392836);
  k.soft(x, z, 1.07, w, 1.47, 0.17, oak);
  for (let i = -2; i <= 2; i++) {
    k.part(
      'light',
      x + i * 0.22,
      z + 0.75,
      0.32,
      0.27,
      0.17,
      0.65 - Math.abs(i) * 0.13,
      i % 2 ? 0xff8a36 : 0xffca49,
      0,
      i * 0.12,
    );
    k.disc(x + i * 0.21, z + 0.84, 0.2, 0.05, 0.05, 0.35, ink);
  }
  k.plant(x - w * 0.31, z, 1.16, 0.62);
  k.lantern(x + w * 0.31, z, 1.49, 0.67);
}

export function bed(k: InteriorKit, x: number, z: number, w: number, d: number) {
  k.shadow(x, z, w, d);
  k.soft(x, z, 0.2, w - 0.03, d - 0.04, 0.37, oak);
  k.soft(x, z, 0.46, w - 0.06, d - 0.08, 0.2, cream);
  k.soft(x + w * 0.13, z, 0.55, w * 0.68, d - 0.06, 0.17, k.accent);
  k.soft(x - w * 0.16, z, 0.61, 0.16, d - 0.05, 0.11, cream);
  k.soft(x - w * 0.33, z, 0.645, w * 0.23, d * 0.7, 0.17, 0xfffbeb);
}

export function bicycle(k: InteriorKit, x: number, z: number, color: number, base = 0) {
  for (const s of [-1, 1]) {
    k.part('hoop', x + s * 0.53, z, base + 0.39, 0.75, 0.75, 0.75, ink);
    k.ball(x + s * 0.53, z, base + 0.39, 0.14, 0.12, 0.14, gold);
    for (let i = 0; i < 4; i++)
      k.part('block', x + s * 0.53, z, base + 0.39, 0.025, 0.03, 0.67, cream, 0, (i * Math.PI) / 4);
    k.part('block', x + s * 0.31, z, base + 0.62, 0.075, 0.078, 0.69, color, 0, s * 0.71);
    k.part('block', x + s * 0.137, z, base + 0.62, 0.08, 0.08, 0.57, color, 0, -s * 0.55);
  }
  k.box(x, z, base + 0.84, 0.57, 0.09, 0.08, color);
  k.soft(x - 0.18, z, base + 0.96, 0.34, 0.19, 0.1, walnut);
  k.box(x + 0.26, z, base + 0.96, 0.07, 0.09, 0.31, ink);
  k.soft(x + 0.26, z, base + 1.12, 0.1, 0.5, 0.08, ink);
  k.box(x - 0.26, z, base + 0.39, 0.54, 0.08, 0.065, ink);
  k.ball(x, z, base + 0.39, 0.21, 0.16, 0.21, cream);
}

export function study(k: InteriorKit, x: number, z: number, w: number, d: number) {
  k.desk(x, z, w, d, 0.63, oak);
  for (const s of [-1, 1]) {
    k.box(x + s * 0.165, z + 0.12, 0.656, 0.32, 0.43, 0.05, cream, -s * 0.12);
    for (let i = 0; i < 4; i++) k.box(x + s * 0.165, z + i * 0.07, 0.686, 0.22, 0.014, 0.01, walnut, -s * 0.12);
  }
  k.disc(x + 0.28, z - 0.26, 0.83, 0.055, 0.055, 0.4, gold);
  k.part('pot', x + 0.28, z - 0.26, 1.03, 0.23, 0.23, 0.2, jade);
  k.part('light', x + 0.28, z - 0.26, 0.95, 0.26, 0.26, 0.09, 0xffdc82);
}

export function column(k: InteriorKit, x: number, z: number, h = 1.62) {
  k.shadow(x, z, 0.96, 0.96);
  k.disc(x, z, h / 2, 0.43, 0.43, h, k.accent);
  for (const y of [0.12, h - 0.12]) {
    k.soft(x, z, y, 0.78, 0.78, 0.23, k.timber);
    k.disc(x, z, y, 0.82, 0.82, 0.046, gold);
  }
  k.lantern(x, z, h + 0.24, 0.76);
}

export function terminal(k: InteriorKit, x: number, z: number, y: number) {
  k.soft(x, z, y + 0.05, 0.55, 0.41, 0.1, ink);
  k.box(x, z, y + 0.26, 0.1, 0.1, 0.48, ink);
  k.soft(x, z, y + 0.47, 0.86, 0.19, 0.56, ink);
  k.box(x, z + 0.102, y + 0.47, 0.73, 0.025, 0.41, 0x58ced0);
  for (let i = 0; i < 3; i++) k.box(x - 0.12, z + 0.12, y + 0.55 - i * 0.08, 0.35 - i * 0.06, 0.02, 0.03, cream);
  k.soft(x, z + 0.33, y + 0.045, 0.65, 0.22, 0.09, cream);
}
