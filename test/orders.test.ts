import { expect, test } from 'vitest';
import { Game, newSave, readSave } from '../src/core/game';
import { Town } from '../src/core/town';

const town = new Town();
const idle = { steer: 0, pedal: false, brake: false, drift: false, hop: false };
const wait = (g: Game, s: number) => { for (let i = 0; i < s * 30; i++) g.step(1 / 30, idle); };

test('new orders keep coming, always reachable, never two for one door', () => {
  const g = new Game(town);
  const seen = new Set<string>(), doors = new Set<string>(), shops = new Set<string>();
  g.save.deliveries = 30;
  g.jobs = [];
  for (let i = 0; i < 400; i++) {
    g.offers.length = 0;
    g.save.rating = 2 + (i % 4); // better couriers are sent further
    // Ask from all over town.
    const p = town.places[i % town.places.length];
    g.bike.put(p.x, p.z, 0);
    g.addOffer(); g.addOffer(); g.addOffer();
    expect(g.offers.length).toBe(3);
    expect(new Set([...g.offers, ...g.jobs].map((o) => o.door.id)).size).toBe(g.offers.length + g.jobs.length);
    for (const o of g.offers) {
      expect(Number.isFinite(o.length) && o.length > 60).toBe(true);
      expect(o.pay).toBeGreaterThan(300);
      // Even at a gentle 25 km/h there is time to get there.
      expect(o.patience).toBeGreaterThan(o.kind === 'rush' ? o.length / 9.5 : o.length / 7);
      seen.add(o.kind); doors.add(o.door.id); shops.add(o.shop.id);
    }
  }
  expect([...seen].sort()).toEqual(['festival', 'fragile', 'giant', 'normal', 'rush']);
  expect(shops.size).toBe(3);
  const all = town.places.filter((p) => p.kind === 'door').length;
  expect(all).toBeGreaterThanOrEqual(24);
  expect(doors.size).toBe(all);
}, 20000);

test('ignoring every order never ends the game', () => {
  const g = new Game(town);
  const before = g.save.rating;
  wait(g, 240);
  expect(g.missed).toBe(1);
  expect(g.save.rating).toBeLessThan(before);
  expect(g.offers.length).toBeGreaterThan(0);
});

test('accept, collect, deliver, get paid', () => {
  const g = new Game(town);
  const first = g.jobs[0];
  g.bike.put(first.door.x, first.door.z, 0);
  wait(g, 2);
  expect(first.state).toBe('delivered');
  expect(g.save.money).toBe(first.earned + first.tip);
  expect(first.tip).toBeGreaterThan(0);
  expect(g.accept(0)).toBe(true);
  const o = g.jobs[0];
  expect(g.goal(o)).toBe(o.shop);
  g.bike.put(o.shop.x, o.shop.z, 0);
  wait(g, 2);
  expect(o.state).toBe('carry');
  expect(g.tower.count(o.id)).toBe(o.trays);
  expect(g.goal(o)).toBe(o.door);
  // A lost tray costs money.
  if (o.trays > 1) g.tower.trays.pop();
  g.bike.put(o.door.x, o.door.z, 0);
  wait(g, 2);
  expect(o.state).toBe('delivered');
  if (o.trays > 1) expect(o.earned).toBeLessThan(o.pay);
});

test('three jobs is the limit', () => {
  const g = new Game(town);
  while (g.jobs.length < 3) { if (!g.offers.length) g.addOffer(); g.accept(0); }
  g.addOffer();
  expect(g.accept(0)).toBe(false);
  expect(g.jobs.length).toBe(3);
});

test('progress survives saving, and damaged saves are harmless', () => {
  const s = newSave();
  Object.assign(s, { money: 5400, rating: 4.2, deliveries: 12, cats: [3, 8], paint: 2, trials: { [town.places.find((p) => p.kind === 'trial')!.id]: 41.5 } });
  s.upgrades.grip = 2;
  expect(readSave(JSON.stringify(s))).toEqual(s);
  for (const bad of [null, '', 'nope', '[]', '42', 'null', '{"money":"lots","rating":99,"cats":[1,1,-4,"x",99],"upgrades":{"brake":12},"trials":{"evil":1},"paint":-3}']) {
    const r = readSave(bad);
    expect(r.rating).toBeLessThanOrEqual(5);
    expect(r.money).toBeGreaterThanOrEqual(0);
    expect(r.cats.every((c) => c >= 0 && c < 24)).toBe(true);
    expect(r.upgrades.brake).toBeLessThanOrEqual(3);
    expect(Object.keys(r.trials)).toEqual([]);
  }
});

test('the cycle shop takes money once and stops at the top level', () => {
  const g = new Game(town);
  expect(g.buy('brake')).toBe(false);
  g.save.money = 50000;
  const before = g.bike.tuning.brake;
  expect([g.buy('brake'), g.buy('brake'), g.buy('brake'), g.buy('brake')]).toEqual([true, true, true, false]);
  expect(g.save.money).toBe(50000 - 24000);
  expect(g.bike.tuning.brake).toBeGreaterThan(before);
  expect(g.buyPaint(1)).toBe(true);
  expect(g.buyPaint(1)).toBe(false);
});
