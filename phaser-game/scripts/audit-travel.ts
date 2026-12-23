import { stops, paths, walkable, ground, obstruction, homes, fixtures, towers } from '../src/data/TravelWorld';
import assert from 'node:assert/strict';
const connected = new Set([stops[0]]);
let failures = 0;
for (const path of paths)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * 10);
    for (let s = 0; s <= steps; s++) {
      const x = a.x + ((b.x - a.x) * s) / steps,
        z = a.z + ((b.z - a.z) * s) / steps;
      if (!walkable(x, z) || !Number.isFinite(ground(x, z))) {
        console.log(a.id, b.id, x, z, obstruction(x, z, 0.25));
        failures++;
        break;
      }
    }
  }
for (let i = 0; i < paths.length; i++)
  for (const p of paths) if (p.some((n) => connected.has(n))) p.forEach((n) => connected.add(n));
assert.equal(connected.size, stops.length);
assert.equal(failures, 0);
console.log(stops.length, 'reachable destinations');

import { existsSync, readFileSync } from 'node:fs';
const { props } = JSON.parse(readFileSync('public/assets/models3d/props.json', 'utf8'));
for (const plot of [...homes, ...fixtures, ...towers]) {
  const def = props.find((item: { id: string }) => item.id === plot.model);
  assert(def, plot.model);
  assert(existsSync('public/' + (def.url ?? 'assets/models3d/' + plot.model + '.glb')), plot.model);
  assert(!walkable(plot.x, plot.z), plot.model + ' must block walking');
}
console.log(homes.length + towers.length + fixtures.length, 'plots with local models');
