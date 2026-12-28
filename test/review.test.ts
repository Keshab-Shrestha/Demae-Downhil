import { expect, test } from 'vitest';
import { Game } from '../src/core/game';
import { Town, type Collider } from '../src/core/town';
import { CAR, Traffic } from '../src/core/traffic';

/** One test for each fault found in the independent review of v0.2. */
const town = new Town();
const idle = { steer: 0, pedal: false, brake: false, drift: false, hop: false };
const everything = () => { const all = new Set<Collider>(); for (let x = -800; x <= 800; x += 40) for (let z = -800; z <= 640; z += 40) for (const c of town.colliders.near(x, z, 30)) all.add(c); return [...all]; };
const calm = () => { const g = new Game(town); g.traffic.cars.length = 0; g.traffic.walkers.length = 0; return g; };
const ride = (g: Game, s: number, input = idle) => { for (let i = 0; i < s * 120; i++) g.step(1 / 120, input); };

test('walking back into a wall stops the bike without turning it', () => {
  for (let i = 0; i < 40; i++) {
    const g = calm(), b = town.buildings[i * 31], x = b.x + Math.sin(b.rot) * (b.d / 2 + 1.2), z = b.z + Math.cos(b.rot) * (b.d / 2 + 1.2);
    const h = Math.atan2(x - b.x, -(z - b.z));
    g.bike.put(x, z, h);
    ride(g, 2, { ...idle, brake: true });
    expect(Math.abs(Math.sin((g.bike.heading - h) / 2))).toBeLessThan(0.12);
  }
});

test('knocked-over things stand up again, and say so', () => {
  const g = calm(), p = town.props.find((q) => q.kind === 'works')!;
  const h = town.roads.place(p.road!, p.s!, 0).heading;
  g.bike.put(p.x - Math.sin(h) * 1.5, p.z + Math.cos(h) * 1.5, h);
  g.bike.speed = 6;
  ride(g, 0.5);
  expect(p.down).toBe(1);
  g.takeEvents();
  g.bike.put(p.x > 0 ? -300 : 300, 0, 0);
  ride(g, 27);
  expect(p.down).toBe(0);
  expect(g.takeEvents().some((e) => e.type === 'stand' && e.prop === p)).toBe(true);
  // A new shift starts with a tidy, dry town.
  p.down = 1; town.wet = 1;
  const next = new Game(town);
  expect([p.down, town.wet]).toEqual([0, 0]);
  expect(next.takeEvents().some((e) => e.type === 'stand' && e.prop === p)).toBe(true);
});

test('posts of overhead things are solid and never warn about clearance', () => {
  for (const c of everything().filter((q) => q.round && q.hw === 0.16)) {
    const g = calm();
    g.bike.put(c.x, c.z + 1.5, 0);
    g.tower.trays.length = 1;
    g.bike.speed = 6;
    ride(g, 0.4);
    expect(g.takeEvents().some((e) => e.type === 'say' && e.text === 'Low clearance!')).toBe(false);
    expect(Math.hypot(g.bike.x - c.x, g.bike.z - c.z)).toBeGreaterThan(0.5);
  }
});

test('a full tower is explained, and no trays means no delivery', () => {
  const g = calm(), shop = town.places.find((p) => p.kind === 'shop')!;
  g.jobs = []; g.tower.trays = []; g.offers = [];
  g.addOffer();
  const o = g.offers[0];
  Object.assign(o, { shop, trays: 7 });
  g.accept(0);
  g.tower.trays = Array(4).fill('other');
  g.bike.put(shop.x, shop.z, 0);
  ride(g, 0.2);
  expect(g.full).toBe(true);
  o.state = 'carry'; g.tower.trays = [];
  g.bike.put(o.door.x, o.door.z, 0);
  ride(g, 2);
  expect(o.state).toBe('delivered');
  expect([g.delivered, g.save.deliveries, g.missed]).toEqual([0, 0, 1]);
});

test('waypoints clear in passing, rescue cancels a handover, challenges hide offers', () => {
  const g = calm(), p = town.roads.place(town.roads.edges[0], 40, 0), q = town.roads.place(town.roads.edges[0], 60, 0);
  g.jobs = [];
  g.waypoint = { x: q.x, z: q.z };
  g.bike.put(p.x, p.z, p.heading);
  g.bike.speed = 10;
  ride(g, 2, { ...idle, pedal: true });
  expect(g.waypoint).toBeNull();

  const h = calm(), door = h.jobs[0].door;
  h.bike.put(door.x, door.z, 0);
  ride(h, 0.1);
  expect(h.serving).not.toBeNull();
  h.rescue();
  expect(h.serving).toBeNull();

  for (const at of town.places.filter((x) => x.kind === 'trial' || x.kind === 'rival')) {
    const r = calm();
    r.bike.put(at.x, at.z, at.heading);
    ride(r, 0.05);
    r.act();
    const before = [r.offers.length, r.jobs.length];
    expect(r.accept(0)).toBe(false);
    r.skip();
    expect([r.offers.length, r.jobs.length]).toEqual(before);
    const g0 = r.run!.gates[0], ahead = town.roads.route(r.bike.x, r.bike.z, g0.x, g0.z)!.path[4];
    expect((ahead.x - r.bike.x) * Math.sin(r.bike.heading) - (ahead.z - r.bike.z) * Math.cos(r.bike.heading)).toBeGreaterThan(0);
  }
});

test('traffic steers round parked vans, road works, stalls and ramps', () => {
  const traffic = new Traffic(town, 0, 0), player = { x: 0, z: 0, speed: 0, heading: 0, airborne: false };
  const touching = new Map<string, number>();
  let samples = 0, moving = 0;
  for (let i = 0; i < 240 * 30; i++) {
    player.x = 320 * Math.sin(i / 1400); player.z = -100 + 260 * Math.cos(i / 1100);
    traffic.step(1 / 30, player);
    if (i % 6) continue;
    for (const c of traffic.cars) {
      samples++; if (c.speed > 1) moving++;
      for (const o of town.colliders.near(c.x, c.z, 5)) {
        if (!o.prop || !['van', 'works', 'cone', 'crate', 'stall'].includes(o.prop.kind)) continue;
        // Any corner or edge point of the car, drawn in slightly, inside the thing.
        for (let u = -1; u <= 1; u += 0.25) for (const v of [-1, 0, 1]) {
          const f = u * (CAR[c.kind].length / 2 - 0.15), w = v * (CAR[c.kind].width / 2 - 0.1);
          const dx = c.x + Math.sin(c.heading) * f + Math.cos(c.heading) * w - o.x, dz = c.z - Math.cos(c.heading) * f + Math.sin(c.heading) * w - o.z;
          if (Math.abs(dx * Math.cos(o.rot) - dz * Math.sin(o.rot)) < o.hw && Math.abs(dx * Math.sin(o.rot) + dz * Math.cos(o.rot)) < o.hd) touching.set(`${c.kind}>${o.prop.kind}@${o.x.toFixed()},${o.z.toFixed()}`, c.speed);
        }
      }
    }
  }
  expect(moving / samples).toBeGreaterThan(0.6);
  expect([...touching.keys()]).toEqual([]);
}, 30000);
