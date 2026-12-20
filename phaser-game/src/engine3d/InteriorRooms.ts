import { buildCapitolShrine3D } from './CapitolShrine3D';
import { InteriorKit, cream, gold, ink, jade, oak, rose, walnut } from './InteriorKit';
import { buildPlayerRoom3D } from './PlayerRoom3D';
import { bed, bicycle, column, hearth, pool, stall, study, terminal } from './RoomFurniture';

interface Lot {
  x: number;
  z: number;
  w: number;
  d: number;
}
interface Plan {
  x: number;
  z: number;
  w: number;
  d: number;
  lots: Lot[];
  variant: string;
  entry: number;
  opening: number;
  north: number;
}

// Use the same occupied rectangles as the movement code. The centre aisle
// painted through several Jeju fixtures actually splits the solid in two.
export function tileLots(map: number[][], tile: number): Lot[] {
  const lots: Lot[] = [];
  const free = map.map((row) => row.map((c) => c === tile));
  for (let r = 0; r < map.length; r++)
    for (let c = 0; c < map[r].length; c++) {
      if (!free[r][c]) continue;
      let w = 1,
        d = 1;
      while (free[r][c + w]) w++;
      while (free[r + d]?.slice(c, c + w).every(Boolean)) d++;
      for (let j = r; j < r + d; j++) free[j].fill(false, c, c + w);
      lots.push({ x: c + w / 2, z: r + d / 2, w, d });
    }
  return lots;
}

const accents: Record<string, number> = {
  CapitolPalaceScene: 0xab3a36,
  CapitolLibraryScene: 0x347777,
  CapitolMarketScene: 0xb64d43,
  CapitolAssemblyScene: 0x376a54,
  CapitolTowerScene: 0x496e9c,
  PineNeedleStudioScene: 0x476998,
  NurseryScene: 0x86aa50,
  SeolbongInnScene: 0x3b8681,
  HamhungNaengmyeonScene: 0xc34a41,
  'nampo-tavern': 0x365d85,
  'wonsan-cafe': 0x47aab0,
  'hamhung-bathhouse': 0x638db4,
  'chongjin-inn': 0x53678e,
  'sinuiju-post': 0x518f6f,
  'samjiyon-lodge': 0x984339,
  lodge: 0x974337,
  baths: 0x448b9d,
  market: 0x5783a2,
  skateshop: 0x3c84af,
  JejuMarketScene: 0x388980,
  JejuLibraryScene: 0x375f84,
  HaenyeoHotSpringScene: 0x378181,
  HarborTavernScene: 0x325876,
  SanbangsanShrineScene: 0xbb493b,
  ForestShrineScene: jade,
  BikeShopScene: 0x358779,
  ConvenienceStoreScene: 0x4a8da8,
  SudoLabScene: 0x3f879a,
};

function furnish(k: InteriorKit, key: string, plan: Plan) {
  const { lots, w, d, entry, north, opening, variant } = plan;
  const bath = variant === 'baths' || variant === 'hamhung-bathhouse';
  k.shell(w, d, entry, north, 1, bath, key === 'CapitolTowerScene', opening, variant);
  if (key === 'CapitolLibraryScene') k.rug(9, 7.5, 6.2, 5.6, 0xad4844);
  else if (key !== 'CapitolMarketScene' && key !== 'SeolbongInnScene') k.rug(w / 2, d * 0.62, 2.6, d * 0.62);
  switch (key) {
    case 'CapitolMarketScene':
      lots.forEach(({ x, z, w, d }, i) => stall(k, x, z, w, d, i, false));
      break;
    case 'CapitolLibraryScene':
      for (const { x, z, w, d } of lots) {
        if (w === 1) study(k, x, z, w, d);
        else k.shelf(x, z, w, d, true, z < 3 ? 3 : 2);
      }
      break;
    case 'CapitolAssemblyScene':
      for (const { x, z, w, d } of lots) {
        if (w === 1) column(k, x, z, 1.14);
        else if (w === 4) {
          k.desk(x, z, w, d, 0.8, walnut);
          k.desk(x, z, 1.6, 0.85, 1.11, oak);
          k.part('hoop', x, z + 0.47, 1, 0.28, 0.28, 0.28, gold);
          for (const s of [-1, 1]) k.plant(x + s * 1.45, z, 0.8, 0.74);
        } else {
          k.shadow(x, z, w, d);
          k.soft(x, z, 0.25, w - 0.1, 0.8, 0.32, oak);
          k.soft(x, z - 0.32, 0.61, w - 0.08, 0.24, 0.6, k.accent);
          for (const i of [-1, 0, 1]) k.soft(x + i * 0.94, z + 0.09, 0.45, 0.92, 0.66, 0.14, k.accent);
        }
      }
      break;
    case 'CapitolPalaceScene':
      for (const { x, z, w } of lots) {
        if (w === 1) column(k, x, z, 1.42);
        else if (w > 2) {
          for (let j = 0; j < 3; j++)
            k.soft(x, z, 0.11 + j * 0.2, w - j, 2.9 - j * 0.42, 0.21, j === 1 ? gold : walnut);
          k.soft(x, z, 0.77, 2, 1.5, 0.38, rose);
          k.soft(x, z - 0.62, 1.32, 2, 0.28, 1.54, rose);
          k.part('hoop', x, z - 0.44, 1.56, 0.73, 0.73, 0.73, gold);
          for (const s of [-1, 1]) {
            k.soft(x + s * 0.94, z, 1.02, 0.17, 1.6, 0.36, gold);
            k.ball(x + s * 0.94, z - 0.6, 2.02, 0.27, 0.27, 0.27, gold);
            k.plant(x + s * 2.5, z, 0.62, 1.12);
          }
        } else {
          k.desk(x, z, 1.9, 1.9, 0.7, walnut);
          if (x < 9) {
            k.ball(x, z, 1.04, 0.68, 0.68, 0.78, jade);
            k.disc(x, z, 1.41, 0.41, 0.41, 0.21, jade);
            k.disc(x, z, 1.52, 0.48, 0.48, 0.045, gold);
          } else {
            k.part('block', x, z, 1.24, 0.15, 0.1, 1.3, cream, 0, -0.56);
            k.part('block', x - 0.19, z, 1, 0.55, 0.14, 0.09, gold, 0, -0.56);
          }
        }
      }
      break;
    case 'CapitolTowerScene':
      k.box(8, 1.36, 0.71, 14, 0.13, 0.13, gold);
      for (let i = 1; i < 15; i++) k.disc(i + 0.5, 1.35, 0.36, 0.07, 0.07, 0.72, ink);
      for (const x of [2, 14]) {
        k.desk(x, 4.5, 1.94, 2.85);
        terminal(k, x, 4.5, 0.74);
      }
      k.disc(8, 2.4, 0.13, 1.54, 1.54, 0.24, ink);
      k.disc(8, 2.4, 0.66, 0.19, 0.19, 1.2, gold);
      k.part('drum', 8, 2.4, 1.35, 0.49, 0.49, 1.75, cream, 0, -1.12);
      k.part('drum', 8.72, 2.4, 1.7, 0.58, 0.58, 0.22, ink, 0, -1.12);
      k.part('drum', 7.21, 2.4, 0.97, 0.22, 0.22, 0.38, ink, 0, -1.12);
      for (const x of [6, 10]) k.rug(x, 10, 1.8, 1.7, ink);
      break;
    case 'SeolbongInnScene':
      pool(k, 11, 5.5, 6, 7);
      k.desk(3.5, 1.5, 3, 1);
      k.plant(2.48, 1.5, 0.74, 0.65);
      for (const z of [5, 7.5]) k.rug(4.4, z, 4.4, 1.95, 0xc19954);
      break;
    case 'NurseryScene':
      k.desk(8, 4.68, 6, 0.58);
      for (const x of [3.5, 12.5]) {
        k.rug(x, 7.5, 3, 3, 0x78ac67);
        k.ball(x, 7.7, 0.073, 1.84, 1.28, 0.11, 0xf8d780);
        for (let i = 0; i < 14; i++) {
          const a = (i * Math.PI) / 7;
          k.ball(x + 0.79 * Math.sin(a), 7.7 + 0.51 * Math.cos(a), 0.13, 0.33, 0.31, 0.16, i % 2 ? 0xe2a24c : 0xf9c866);
        }
        k.ball(x - 0.8, 6.63, 0.19, 0.35, 0.35, 0.35, rose);
        k.disc(x - 0.8, 6.63, 0.19, 0.36, 0.36, 0.08, cream);
        k.disc(x + 0.9, 8.34, 0.094, 0.57, 0.57, 0.16, cream);
        k.disc(x + 0.9, 8.34, 0.18, 0.48, 0.48, 0.02, 0x74cdd1);
        k.plant(x < 8 ? 5.53 : 10.47, 4.68, 0.74, 0.61);
      }
      k.shadow(8, 8, 2, 2);
      k.disc(8, 8, 0.19, 1.75, 1.75, 0.38, cream);
      k.disc(8, 8, 0.39, 1.81, 1.81, 0.1, 0xee975f);
      k.ball(8, 8, 0.47, 1.7, 1.7, 0.28, 0xffcf62);
      k.ball(8, 8, 1, 0.9, 0.9, 1.19, 0xfff5dd);
      for (let i = 0; i < 7; i++)
        k.ball(
          8 + 0.39 * Math.cos(i * 2.7),
          8 + 0.39 * Math.sin(i * 2.7),
          0.92 + 0.18 * Math.sin(i * 4),
          0.23,
          0.23,
          0.25,
          jade,
        );
      break;
    case 'PineNeedleStudioScene':
      k.desk(3, 5.55, 1.98, 0.83);
      k.picture(3, 4.42, 1.34, 1.78, false);
      for (const s of [-1, 1]) k.part('block', 3 + s * 0.52, 4.47, 1, 0.1, 0.12, 2.23, oak, 0, s * 0.14);
      for (let i = 0; i < 6; i++)
        k.disc(2.3 + 0.27 * i, 5.55, 0.8, 0.21, 0.21, 0.13, [rose, gold, jade, ink, cream, 0x798aca][i]);
      for (let i = 0; i < 4; i++) {
        k.box(13, 5.5, 0.16 + i * 0.34, 1.95, 2.84, 0.09, oak);
        k.box(13, 5.5, 0.23 + i * 0.34, 1.7, 2.6, 0.06, cream, i * 0.03);
      }
      for (const x of [12.12, 13.88]) for (const z of [4.22, 6.78]) k.box(x, z, 0.6, 0.1, 0.1, 1.2, walnut);
      k.rug(12.5, 9, 3, 2, 0x81a959);
      break;
    default:
      hospitality(k, lots, variant);
  }
}

function hospitality(k: InteriorKit, lots: Lot[], variant: string) {
  const [counter, ...tables] = lots;
  const { x, z, w, d } = counter;
  k.desk(x, z, w, d);
  for (const s of [-1, 1]) {
    k.plant(x + s * (w / 2 - 0.5), z, 0.74, 0.94);
    for (let i = 0; i < 3; i++) k.tea(x + s * (1.8 + i * 0.7), z + 0.35, 0.74, variant === 'HamhungNaengmyeonScene');
  }
  tables.forEach(({ x, z, w, d }, i) => {
    switch (variant) {
      case 'baths':
      case 'hamhung-bathhouse':
        pool(k, x, z, w, d);
        break;
      case 'market':
      case 'sinuiju-post':
        stall(k, x, z, w, d, i);
        break;
      case 'skateshop':
        k.desk(x, z, w, d, 0.48, ink);
        for (const side of [-1, 1]) {
          const cx = x + side * 0.61;
          k.soft(cx, z, 0.62, 0.99, 0.08, 0.14, 0xabc7da);
          k.soft(cx, z, 0.84, 0.98, 0.45, 0.34, cream);
          k.soft(cx - 0.24, z, 1.06, 0.5, 0.45, 0.51, cream);
          for (let j = 0; j < 3; j++) k.box(cx - 0.11, z + 0.23, 0.9 + j * 0.115, 0.21, 0.04, 0.05, k.accent);
        }
        break;
      case 'chongjin-inn':
        bed(k, x, z, w, d);
        break;
      case 'lodge':
      case 'samjiyon-lodge':
        if (i === 0) hearth(k, x, z, w);
        else k.cafe(x, z, w);
        break;
      default:
        k.cafe(x, z, w, variant !== 'wonsan-cafe');
    }
  });
}

function shops(k: InteriorKit, key: string, map: number[][]) {
  const w = map[0].length,
    d = map.length;
  const shrine = key === 'SanbangsanShrineScene',
    spa = key === 'HaenyeoHotSpringScene';
  k.shell(w, d, w / 2, 1, shrine || spa ? 2 : 1, spa || key === 'ConvenienceStoreScene', false, 2, key);
  const lots = (id: number) => tileLots(map, id);
  switch (key) {
    case 'JejuMarketScene':
      lots(2).forEach(({ x, z, w, d }, i) => stall(k, x, z, w, d, i));
      break;
    case 'JejuLibraryScene':
      for (const { x, z, w, d } of lots(2)) {
        for (const s of [-1, 1]) k.shelf(x, z + (s * d) / 4, w, d / 2, true, s < 0 ? 3 : 2);
      }
      for (const { x, z, w, d } of lots(3)) study(k, x, z, w, d);
      k.rug(10, 8, 2, 12, 0xb95349);
      break;
    case 'HaenyeoHotSpringScene':
      for (const { x, z, w, d } of lots(2)) pool(k, x, z, w, d);
      break;
    case 'HarborTavernScene':
      for (const { x, z, w, d } of lots(3)) k.cafe(x, z, w, true);
      k.shelf(16.5, 2.55, 5, 1.1, false, 3);
      k.desk(16.5, 4.55, 5, 2.9);
      for (let i = 0; i < 4; i++) k.tea(15 + i, 5.45, 0.74);
      k.rug(10.5, 8, 1.1, 12);
      break;
    case 'SanbangsanShrineScene':
      for (const { x, z, w, d } of lots(2)) {
        k.desk(x, z, w, d);
        k.plant(x, z, 0.74, 0.97);
      }
      for (const { x, z } of lots(3)) column(k, x, z);
      for (const { x, z } of lots(5)) {
        k.disc(x, z, 0.33, 0.32, 0.32, 0.66, cream);
        k.part('light', x, z, 0.78, 0.17, 0.17, 0.33, gold);
      }
      for (const z of [7, 11]) k.rug(10, z, 4, 2);
      break;
    case 'BikeShopScene':
      for (const x of [2, 16]) for (const z of [5, 7.65]) bicycle(k, x, z, z === 5 ? jade : rose);
      k.desk(10, 7, 4, 2, 0.36, ink);
      bicycle(k, 10, 7, gold, 0.36);
      k.rug(9, 10, 8, 2);
      break;
    case 'ConvenienceStoreScene':
      for (const { x, z, w } of lots(3)) {
        const n = Math.ceil(w / 3);
        for (let i = 0; i < n; i++) k.shelf(x - w / 2 + ((i + 0.5) * w) / n, z, w / n, 0.97, false, 2);
      }
      for (const z of [3, 5]) {
        k.shelf(2, z, 2, 1.86, false, 3);
        k.box(2, z + 0.87, 1.63, 1.94, 0.12, 0.16, 0xa8f2fe);
      }
      break;
  }
  if (key === 'BikeShopScene' || key === 'ConvenienceStoreScene') {
    for (const { x, z, w } of lots(2)) {
      k.desk(x, z + 0.54, w, 0.91);
      k.plant(x - w / 2 + 0.52, z + 0.54, 0.74, 0.74);
      terminal(k, x + (key === 'BikeShopScene' ? 1 : -1), z + 0.45, 0.74);
    }
  }
}

function ship(k: InteriorKit, key: string, map: number[][]) {
  const passage = key === 'FerryCorridorScene',
    lounge = key === 'FerryRoomAScene';
  const w = map[0].length,
    d = map.length;
  k.shell(w, d, w / 2, lounge ? 2 : 1, 1, false, false, 0, 'ship');
  if (passage) k.rug(w / 2, 4.5, 16, 0.98, rose);
  if (lounge) k.rug(6.5, 5.3, 8, 5, rose);
  for (const [r, row] of map.entries())
    for (const [c, id] of row.entries()) {
      const x = c + 0.5,
        z = r + 0.5;
      if (id === 3 || id === 7) {
        for (let i = 0; i < 4; i++) k.box(x, z - 0.33 + i * 0.22, 0.028, 0.92, 0.13, 0.05, gold);
      } else if (id >= 4 && id <= 6) {
        k.soft(x, 0.99, 1.02, 1.26, 0.22, 2.04, oak);
        k.soft(x, 1.12, 0.97, 1.02, 0.07, 1.89, ink);
        k.ball(x + 0.34, 1.19, 0.76, 0.12, 0.12, 0.12, gold);
        k.soft(x, z, 0.026, 1, 0.79, 0.05, rose);
      } else if (id === 9) {
        k.desk(x, z, 1, 1, 0.56);
        k.tea(x, z, 0.56);
      } else if (id === 10) {
        k.soft(x, z, 0.39, 0.96, 0.96, 0.78, oak);
        for (const s of [-1, 1]) k.box(x + s * 0.29, z, 0.406, 0.11, 0.98, 0.81, walnut);
      } else if (id === 13) {
        k.soft(x, z, 0.41, 0.97, 0.96, 0.82, ink);
        k.disc(x, z, 0.87, 0.62, 0.62, 0.16, oak);
        k.disc(x, z, 0.96, 0.39, 0.39, 0.06, rose);
      }
      if (id === 12 || (id >= 4 && id <= 6)) {
        const zz = id === 12 ? (lounge ? 1.99 : z) : 1.19;
        const y = r === d - 1 ? 0.66 : 1.33;
        k.part('hoop', x, zz, y, 0.62, 0.62, 0.62, gold);
        k.ball(x, zz, y, 0.52, 0.08, 0.52, 0x70cbe8);
      }
      if (id === 2 && r > 1 && r < d - 1 && c > 0 && c < w - 1) k.soft(x, z, 0.5, 1, 1, 1, ink);
    }
  for (const { x, z, w, d } of tileLots(map, 8)) {
    if (lounge) {
      k.soft(x, z, 0.31, 0.97, 0.9, 0.5, rose);
      k.soft(x, z - 0.35, 0.69, 0.97, 0.2, 0.64, rose);
      k.soft(x, z, 0.63, 0.47, 0.37, 0.24, cream);
    } else bed(k, x, z, w, d);
  }
}

function lab(k: InteriorKit) {
  // The cutscene's walkable band runs from 60% to 92% of the 1280×720 canvas.
  k.shell(40, 22, 20, 11, 1, true, false, 2, 'lab');
  k.rug(20, 17.6, 4.6, 6);
  k.desk(20, 12.3, 25, 1.9, 0.84);
  for (const x of [5, 35]) k.shelf(x, 12, 4, 2, true, 4);
  for (const x of [8.4, 31.6]) k.plant(x, 12.4, 0.84, 1.25);
  for (const x of [15, 25]) {
    k.soft(x, 11.29, 1.98, 5.4, 0.17, 1.86, ink);
    k.box(x, 11.4, 1.98, 5.12, 0.07, 1.6, 0x98d4ce);
    for (let i = 0; i < 9; i++) {
      const a = x + Math.sin(i * 5) * 2,
        b = 1.96 + Math.cos(i * 2) * 0.54;
      k.ball(a, 11.44, b, 0.76, 0.07, 0.42, 0xa8bb78);
      k.ball(a, 11.52, b, 0.15, 0.12, 0.15, x < 20 ? rose : ink);
    }
  }
  terminal(k, 20, 12.46, 0.84);
  for (const x of [23.5, 24.5, 25.5]) {
    k.disc(x, 12.74, 0.92, 0.75, 0.75, 0.16, ink);
    k.ball(x, 12.74, 1.26, 0.55, 0.55, 0.55, cream);
    k.ball(x, 12.74, 1.35, 0.55, 0.55, 0.41, rose);
    k.disc(x, 12.74, 1.27, 0.56, 0.56, 0.05, ink);
    k.ball(x, 13, 1.27, 0.13, 0.09, 0.13, cream);
  }
}

// These floors carry live puzzle markings, triggers or battle stage effects.
// Keep their original ground texture and add volume only on non-walkable cells.
function stage(k: InteriorKit, key: string, map: number[][], floor: number) {
  if (key === 'NosdanHideoutScene') {
    for (const [r, row] of map.entries())
      for (const [c, t] of row.entries()) {
        if (t !== 0) continue;
        const h = r === 0 ? 1.38 : 0.56;
        k.soft(c + 0.5, r + 0.5, h / 2, 0.99, 0.99, h, ink);
        k.box(c + 0.5, r + 0.5, h, 0.84, 0.84, 0.045, 0x533c61);
        k.box(c + 0.5, r + 0.8, h + 0.03, 0.52, 0.075, 0.04, rose);
      }
  } else if (key === 'FogboundManorScene') {
    for (const { x, z, w, d } of tileLots(map, 1)) {
      k.soft(x, z, 0.35, w, d, 0.7, 0x463859);
      k.box(x, z, 0.71, w, d, 0.07, 0x995967);
    }
    for (const { x, z, w, d } of tileLots(map, 2)) {
      if (w > 1) {
        k.desk(x, z, w, d, 0.78, 0x382840);
        for (let i = 0; i < 13; i++) k.box(x - 0.84 + 0.14 * i, z + 0.24, 0.82, 0.13, 0.38, 0.06, cream);
        for (const i of [1, 2, 4, 5, 6, 8, 9, 11]) k.box(x - 0.91 + 0.14 * i, z + 0.18, 0.86, 0.08, 0.24, 0.06, ink);
      } else k.shelf(x, z, w, d, true, 2);
    }
  } else if (key.startsWith('CapitolGym')) {
    for (const x of [0.48, 15.52]) {
      k.box(x, 7, 0.42, 0.94, 14, 0.84, ink);
      k.box(x, 7, 0.86, 0.81, 14, 0.06, k.accent);
      for (const z of [2, 5, 8, 11, 13]) {
        column(k, x, z, 1.64);
        k.part('hoop', x, z, 1.96, 0.95, 0.95, 0.95, k.accent);
      }
    }
    for (const x of [3.5, 12.5]) {
      k.box(x, 0.5, 1.41, 7, 0.96, 2.82, 0x413053);
      for (const dx of [-2, 0, 2]) {
        k.part('hoop', x + dx, 1, 1.55, 1.55, 1.4, 2.19, k.accent);
        k.ball(x + dx, 1, 1.55, 1.38, 0.08, 1.98, 0x6a5f97);
      }
    }
  } else if (key === 'DeptStoreScene') {
    // The elevator and merchandise are already modelled by floorFixtures().
    k.shell(15, 11, 7.5, 1, 1, true, false, floor === 1 ? 1 : 0, 'department');
    k.plant(3.5, 2.5, 0.55, 0.62);
    terminal(k, 7.25, 2.35, 0.55);
    if (floor === 5) for (const x of [3.5, 6.5, 9.5]) for (const z of [6.5, 8.5]) k.tea(x, z, 0.78);
  } else {
    const north = key === 'NorthernColiseumScene';
    for (const x of [1.5, 16.5]) {
      k.box(x, 9, 0.61, 2.97, 17.95, 1.22, ink);
      k.box(x, 9, 1.24, 2.95, 17.93, 0.07, k.accent);
      for (const z of [2, 5, 8, 11, 14, 17]) {
        column(k, x, z, 2.27);
        k.part('hoop', x, z, 2.56, 1, 1, 1, k.accent);
      }
    }
    for (const x of [4, 14]) {
      k.box(x, 0.47, 1.44, 8, 0.92, 2.88, ink);
      k.box(x, 0.95, 2.65, 8, 0.11, 0.12, k.accent);
      for (const dx of [-1, 1]) k.lantern(x + dx, 1.16, 1.75, 1.32, k.accent);
    }
    if (north) {
      for (const { x, z } of tileLots(map, 6)) column(k, x, z);
      if (floor === 5) {
        k.soft(9, 0.97, 1.37, 3.6, 0.21, 2.74, rose);
        k.part('hoop', 9, 1.14, 1.64, 1.68, 1.68, 1.68, gold);
      }
    }
  }
}

// Keep obstacle silhouettes, timed cues and puzzle paths clear. Use the
// camera bounds rather than repeating the dimensions of the seven arenas.
const arenas: Record<string, number> = {
  BaekduGymScene: 0xce6935,
  DolmoeGymScene: 0xbc8d57,
  ForestGymScene: 0x409755,
  GeumgangGymScene: 0xde628d,
  HaeanGymScene: 0x28b5d5,
  SeoraeGymScene: 0x98d9fd,
  SunriseGymScene: 0xffc644,
};

function arena(k: InteriorKit, key: string, w: number, d: number) {
  const a = k.accent;
  const wood = key === 'BaekduGymScene' || key === 'ForestGymScene';
  const frame = wood ? walnut : ink;
  for (const x of [0.46, w - 0.46]) {
    k.box(x, d / 2, 0.44, 0.91, d, 0.88, frame);
    k.box(x, d / 2, 0.91, 0.93, d, 0.08, a);
    for (let z = 1.5; z < d - 1; z += 3) {
      if (key === 'ForestGymScene') k.plant(x, z, 0.96, 1.15);
      else if (key === 'SeoraeGymScene' || key === 'DolmoeGymScene') {
        for (const s of [-1, 0, 1])
          k.part('block', x, z + s * 0.31, 1.26, 0.32, 0.32, s === 0 ? 1.19 : 0.69, s === 0 ? a : cream, 0.7, s * 0.14);
      } else if (key === 'HaeanGymScene') {
        k.part('hoop', x, z, 1.38, 0.93, 0.93, 0.93, 0xff765b);
        for (const s of [-1, 1]) k.box(x, z, 1.38 + s * 0.4, 0.18, 0.16, 0.16, cream);
      } else {
        k.disc(x, z, 1.18, 0.16, 0.16, 0.51, frame);
        k.lantern(x, z, 1.64, 1.15, a);
      }
    }
  }
  k.box(w / 2, 0.41, 1.29, w, 0.76, 2.58, frame);
  for (const h of [0.24, 2.36]) k.box(w / 2, 0.83, h, w, 0.13, 0.12, a);
  for (const s of [-1, 1]) {
    for (const dx of [1.6, 4.7]) {
      const x = w / 2 + s * dx;
      k.box(x, 0.83, 1.42, 0.89, 0.14, 1.72, a);
      k.part('hoop', x, 0.94, 1.54, 0.7, 0.7, 0.7, cream);
      k.box(x, 0.94, 0.72, 0.94, 0.12, 0.09, gold);
    }
    // Low brass trim frames the door without blocking the foreground.
    k.box(w / 2 + s * 3.27, d - 0.52, 0.12, 3.4, 0.58, 0.24, frame);
    k.box(w / 2 + s * 3.27, d - 0.52, 0.26, 3.4, 0.39, 0.06, a);
  }
}

const overlays: Record<string, number[]> = {
  FogboundManorScene: [0x86588b],
  NosdanHideoutScene: [rose],
  PokemonLeagueScene: [0x9fe0ff, 0xcfd6e0, 0xa8e6c8, 0xe0b0ff, 0xffd54a],
  NorthernColiseumScene: [0xc9a86a, 0xbfe8ff, 0xced4de, 0xd8b0ff, 0xffd54a],
  DeptStoreScene: [0xb46068, 0x5b94ae, 0x549781, 0x7565a8, 0xcb864a],
};

export function buildInteriorRoom(
  key: string,
  map: number[][] | null,
  plan?: Plan,
  floor = 1,
  bounds?: { width: number; height: number },
) {
  if (key === 'PlayerRoomScene') {
    return { group: buildPlayerRoom3D(), overlay: false };
  }
  if (key === 'CapitolShrineScene') {
    return { group: buildCapitolShrine3D(), overlay: false };
  }
  if (arenas[key] && bounds) {
    const kit = new InteriorKit(arenas[key]);
    arena(kit, key, bounds.width, bounds.height);
    return { group: kit.finish('room:' + key), overlay: true };
  }
  const ferry = /^Ferry(Corridor|Room[ABC])Scene$/.test(key);
  const gym = key.startsWith('CapitolGym');
  const overlay = gym || !!overlays[key];
  if (!overlay && !ferry && !accents[key] && key !== 'NorthernBuildingScene' && key !== 'SeoraeBuildingScene')
    return null;
  if (key === 'DeptStoreScene' && floor === 6) return null;
  const color = overlays[key]?.[floor - 1] ?? accents[plan?.variant ?? key] ?? (gym ? 0xb57cfc : 0x406797);
  const k = new InteriorKit(color, ferry ? ink : walnut);
  if (overlay) stage(k, key, map ?? [], floor);
  else if (plan) furnish(k, key, plan);
  else if (key === 'SudoLabScene') lab(k);
  else if (key === 'ForestShrineScene') {
    k.shell(16, 14, 8);
    k.rug(8, 8.5, 2.84, 7.43);
    for (const x of [5.5, 10.5]) {
      column(k, x, 3.5, 1.94);
      k.desk(x, 2, 1, 2);
      k.plant(x, 1.8, 0.74, 1);
    }
    for (const x of [4.5, 8.5, 12.5]) {
      k.disc(x, 5.5, 0.045, 1.08, 1.08, 0.08, oak);
      k.disc(x, 5.5, 0.1, 0.94, 0.94, 0.04, gold);
    }
  } else if (!map) return null;
  else if (ferry) ship(k, key, map);
  else shops(k, key, map);
  const group = k.finish('room:' + key);
  // These scenes use a 36 px puzzle grid, while the mirror uses 32 px per unit.
  if (gym || key === 'ForestShrineScene') group.scale.setScalar(36 / 32);
  return { group, overlay: overlay && key !== 'DeptStoreScene' };
}
