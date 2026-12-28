import { expect, test } from 'vitest';
import { Game, type GameEvent } from '../src/core/game';
import { RAIL_Z } from '../src/core/roads';
import { Town, type PropKind } from '../src/core/town';
import { Bot, play } from './bot';

const town = new Town();
const go = { steer: 0, pedal: true, brake: false, drift: false, hop: false };
const idle = { ...go, pedal: false };
function clear(g: Game) { g.traffic.cars.length = 0; g.traffic.walkers.length = 0; }
function ride(g: Game, seconds: number, input = go) { const out: GameEvent[] = []; for (let i = 0; i < seconds * 120; i++) { g.step(1 / 120, input); out.push(...g.takeEvents()); } return out; }
/** Rides straight at the nth obstacle of a kind. */
function meet(kind: PropKind, trays: number, back = 9, speed = 9) {
  const g = new Game(town); clear(g);
  g.tower.trays = Array(trays).fill(g.jobs[0].id);
  const p = town.props.find((q) => q.kind === kind && q.road && q.s! > 20 && q.s! < q.road.length - 20)!;
  const h = town.roads.place(p.road!, p.s!, 0).heading;
  g.bike.put(p.x - Math.sin(h) * back, p.z + Math.cos(h) * back, h);
  g.bike.speed = speed;
  const events = ride(g, 1.6);
  town.props.forEach((q) => { q.down = 0; });
  return { g, events, types: events.map((e) => e.type) };
}

test('each obstacle does what it should', () => {
  const cone = meet('cone', 2);
  expect(cone.types).toContain('topple');
  const works = meet('works', 2);
  expect(works.types).toContain('topple');
  const force = (m: typeof cone, kind: PropKind) => {
    const i = m.events.findIndex((e) => e.type === 'topple' && e.prop.kind === kind), hit = m.events[i - 1];
    return hit?.type === 'hit' ? hit.force : 0;
  };
  expect(force(cone, 'cone')).toBeGreaterThan(1);
  expect(force(works, 'works')).toBeGreaterThan(force(cone, 'cone') * 1.5);
  expect(meet('van', 2).types).toContain('hit');
  expect(meet('bump', 2).types).toContain('bump');
  // Overhead things catch a tall tower and let a small one through.
  for (const kind of ['branch', 'laundry'] as const) {
    expect(meet(kind, 8).events.some((e) => e.type === 'say' && e.text === 'Low clearance!')).toBe(true);
    expect(meet(kind, 2).events.some((e) => e.type === 'say' && e.text === 'Low clearance!')).toBe(false);
  }
});

test('nothing solid lets the bike through, and rescue always finds the road', () => {
  for (let i = 0; i < 60; i++) {
    const g = new Game(town); clear(g);
    const b = town.buildings[(i * 29) % town.buildings.length];
    const x = b.x + Math.sin(b.rot) * (b.d / 2 + 4), z = b.z + Math.cos(b.rot) * (b.d / 2 + 4);
    g.bike.put(x, z, Math.atan2(b.x - x, -(b.z - z)));
    g.bike.speed = 16;
    ride(g, 1);
    const dx = g.bike.x - b.x, dz = g.bike.z - b.z, lx = dx * Math.cos(b.rot) - dz * Math.sin(b.rot), lz = dx * Math.sin(b.rot) + dz * Math.cos(b.rot);
    expect(Math.abs(lx) < b.w / 2 - 0.05 && Math.abs(lz) < b.d / 2 - 0.05).toBe(false);
    const jobs = g.jobs.length, trays = g.tower.trays.length;
    g.rescue();
    expect(town.roads.kerbDistance(g.bike.x, g.bike.z)).toBeLessThan(0);
    expect([g.jobs.length, g.tower.trays.length]).toEqual([jobs, trays]);
  }
});

test('closed barriers stop the bike, open ones do not', () => {
  for (const closed of [1, 0]) {
    const g = new Game(town); clear(g);
    const x = g.traffic.crossings[0];
    g.traffic.train.running = closed === 1; g.traffic.train.x = x.x - 40; g.traffic.train.way = 1;
    x.closed = closed;
    const at = town.roads.closest(x.x, RAIL_Z - 14)!, q = town.roads.place(at.road, at.s, 0);
    g.bike.put(q.x, q.z, Math.atan2(x.x - q.x, -(RAIL_Z - q.z)));
    g.bike.speed = 7;
    if (!closed) { g.traffic.train.running = false; g.traffic.train.rest = 99; }
    ride(g, 1.6);
    if (closed) expect(g.bike.z).toBeLessThan(RAIL_Z - 4); else expect(g.bike.z).toBeGreaterThan(RAIL_Z - 4);
  }
});

test('ramps give air and points', () => {
  let flew = 0;
  for (const r of town.ramps) {
    const g = new Game(town); clear(g);
    g.bike.put(r.x - Math.sin(r.rot) * 8, r.z + Math.cos(r.rot) * 8, r.rot);
    g.bike.speed = 14;
    if (ride(g, 2.6).some((e) => e.type === 'land')) flew++;
  }
  expect(flew).toBe(town.ramps.length);
});

test('every lucky cat can be found once', () => {
  const g = new Game(town); clear(g);
  for (const c of town.cats) { g.bike.put(c.x, c.z, 0); ride(g, 0.05, idle); ride(g, 0.05, idle); }
  expect(g.save.cats.length).toBe(24);
  expect(g.save.money).toBeGreaterThanOrEqual(12000);
});

test('the cable car links harbour and hilltop', () => {
  const g = new Game(town); clear(g);
  const low = town.places.find((p) => p.id === 'cable-low')!, high = town.places.find((p) => p.id === 'cable-high')!;
  g.bike.put(low.x, low.z, 0);
  ride(g, 0.1, idle);
  expect(g.act()).toBe(true);
  expect(Math.hypot(g.bike.x - high.x, g.bike.z - high.z)).toBeLessThan(1);
});

test.each(town.places.filter((p) => p.kind === 'trial' || p.kind === 'rival').map((p) => [p.id]))('%s can be ridden to the finish', (id) => {
  const g = new Game(town);
  const p = town.places.find((q) => q.id === id)!;
  g.bike.put(p.x, p.z, p.heading);
  ride(g, 0.05, idle);
  expect(g.act()).toBe(true);
  const left = g.jobs[0].timeLeft;
  const bot = new Bot(12, false);
  for (let i = 0; i < 260 && g.run; i++) play(g, 1, bot);
  expect(g.run).toBeNull();
  expect(p.kind === 'trial' ? g.save.trials[id] > 0 : g.time > 5).toBe(true);
  // Orders wait while a challenge is on.
  expect(left - g.jobs[0]?.timeLeft).toBeLessThan(2);
}, 40000);
