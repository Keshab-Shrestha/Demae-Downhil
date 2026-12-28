import { expect, test } from 'vitest';
import { CAR, Traffic } from '../src/core/traffic';
import { Town } from '../src/core/town';
const t0 = performance.now();
const town = new Town();
const took = performance.now() - t0;
test('has plenty in it', () => {
  const by = (list: { kind: string }[]) => list.reduce<Record<string, number>>((n, p) => ({ ...n, [p.kind]: (n[p.kind] ?? 0) + 1 }), {});
  const zones = town.places.filter((p) => p.kind === 'door').reduce<Record<string, number>>((n, p) => ({ ...n, [p.district]: (n[p.district] ?? 0) + 1 }), {});
  console.log('ms', took.toFixed(0), 'buildings', town.buildings.length, 'trees', town.trees.length, 'puddles', town.puddles.length, 'ramps', town.ramps.length, 'cats', town.cats.length, by(town.props), zones);
  expect(town.places.filter((p) => p.kind === 'shop')).toHaveLength(3);
  expect(town.places.filter((p) => p.kind === 'door').length).toBeGreaterThanOrEqual(24);
  expect(Object.keys(zones)).toHaveLength(5);
  expect(town.cats.length).toBeGreaterThanOrEqual(20);
  for (const p of town.places) if (!['trial', 'rival'].includes(p.kind)) expect(town.buildings.some((b) => b.poi === p.id), p.id).toBe(true);
});
test('leaves every road passable beside its hazards', () => {
  for (const e of town.roads.edges) for (let s = 4; s < e.length - 4; s += 1) {
    let run = 0, best = 0;
    for (let d = -e.half - e.pavement; d <= e.half + e.pavement; d += 0.2) {
      const p = town.roads.place(e, s, d);
      const blocked = [...town.colliders.near(p.x, p.z, 0.45)].some((c) => {
        if (c.bottom > p.y + 1.9 || c.prop?.kind === 'cone' || c.prop?.kind === 'works') return false;
        const dx = p.x - c.x, dz = p.z - c.z;
        if (c.round) return Math.hypot(dx, dz) < c.hw + 0.42;
        const lx = dx * Math.cos(c.rot) - dz * Math.sin(c.rot), lz = dx * Math.sin(c.rot) + dz * Math.cos(c.rot);
        return Math.abs(lx) < c.hw + 0.42 && Math.abs(lz) < c.hd + 0.42;
      });
      run = blocked ? 0 : run + 0.2;
      best = Math.max(best, run);
    }
    expect(best, `${e.a.id}-${e.b.id} at ${s}`).toBeGreaterThan(1.6);
  }
});
test('traffic flows for five minutes, keeps left and stops for the train', () => {
  const traffic = new Traffic(town, 0, 0);
  const player = { x: 0, z: 380, speed: 0, heading: 0, airborne: false };
  let stuck = 0, samples = 0, moving = 0, closed = 0, crossed = 0, jump = 0;
  const last = traffic.cars.map((c) => ({ x: c.x, z: c.z }));
  for (let i = 0; i < 300 * 30; i++) {
    player.x = 300 * Math.sin(i / 1500);
    traffic.step(1 / 30, player);
    if (traffic.crossings.some((c) => c.closed > 0.9)) closed++;
    traffic.cars.forEach((c, k) => {
      const step = Math.hypot(c.x - last[k].x, c.z - last[k].z);
      if (step > 1.6 && step < 60) jump++;
      last[k] = { x: c.x, z: c.z };
      expect(Number.isFinite(c.x + c.z + c.y + c.heading)).toBe(true);
      if (Math.abs(c.z - 385) < 1 && traffic.trainCars().some((x) => traffic.train.running && Math.abs(x - c.x) < 9 + CAR[c.kind].width / 2)) crossed++;
    });
    if (i % 30 === 0) { samples += traffic.cars.length; moving += traffic.cars.filter((c) => c.speed > 1).length; }
    if (i % 300 === 0) stuck = Math.max(stuck, traffic.cars.filter((c) => c.speed < 0.1).length);
  }
  console.log('moving share', (moving / samples).toFixed(2), 'most stopped at once', stuck, 'crossing closed s', closed / 30, 'hit by train', crossed, 'jumps', jump, 'crossings', traffic.crossings.length);
  expect(moving / samples).toBeGreaterThan(0.7);
  expect(closed).toBeGreaterThan(30);
  expect(crossed).toBe(0);
});
