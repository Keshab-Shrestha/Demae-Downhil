import { describe, expect, test } from 'vitest';
import { Bike, type Input } from '../src/core/bike';
import type { Edge } from '../src/core/roads';
import { Tower } from '../src/core/tower';
import { Street } from './legacy/road';
import { Sim } from './legacy/sim';

// The owner approved how v0.1 rides. The old simulation is kept in test/legacy and both must agree.
const SLOPE = 0.08;
const dt = 1 / 120;
const idle: Input = { steer: 0, pedal: false, brake: false, drift: false, hop: false };

function pair(speed: number, trays = 5) {
  const old = new Sim([]);
  old.street = new Street({ id: 'hill', name: '', links: [], width: () => 400, points: [0, 1, 2, 3, 4].map((i) => [0, 200 - i * 400 * SLOPE, -i * 400]) });
  (old as { tower: unknown }).tower = new Tower(Array(trays).fill('a'));
  (old as unknown as { checkCustomers: () => void }).checkCustomers = () => {};
  (old as unknown as { checkObstacles: () => void }).checkObstacles = () => {};
  old.s = 50; old.speed = speed;
  const road = { kind: 'main', half: 200, pavement: 2 } as Edge;
  const now = new Bike({
    height: (_x, z) => 200 + z * SLOPE, grip: () => 1,
    road: (x, z) => ({ road, s: -z, d: x, edge: Math.abs(x) - 200, heading: 0, curvature: 0, junction: 500 }),
  });
  now.put(0, -50, 0); now.speed = speed;
  return { old, now, tower: new Tower(Array(trays).fill('a')) };
}
function compare(speed: number, script: (t: number) => Partial<Input>, seconds = 4) {
  const { old, now, tower } = pair(speed);
  let gap = { speed: 0, side: 0, heading: 0, tilt: 0, trays: 0, across: 0, height: 0 };
  for (let i = 0; i < seconds / dt; i++) {
    const input = { ...idle, ...script(i * dt) };
    old.step(dt, input);
    now.step(dt, input, tower);
    tower.step(dt, now.sideForce, now.forwardForce);
    gap = {
      speed: Math.max(gap.speed, Math.abs(old.speed - now.speed)), side: Math.max(gap.side, Math.abs(old.sideForce - now.sideForce)),
      heading: Math.max(gap.heading, Math.abs(old.psi - now.heading)), tilt: Math.max(gap.tilt, Math.abs(old.tower.side - tower.side)),
      trays: Math.max(gap.trays, Math.abs(old.tower.trays.length - tower.trays.length)), across: Math.max(gap.across, Math.abs(old.d - now.x)),
      height: Math.max(gap.height, Math.abs(old.height - now.height)),
    };
  }
  return gap;
}
describe('the ride feels like v0.1', () => {
  test.each<[string, number, (t: number) => Partial<Input>]>([
    ['pedalling from a stop', 0, () => ({ pedal: true })],
    ['coasting', 15, () => ({})],
    ['braking', 16, () => ({ brake: true })],
    ['a gentle weave', 13, (t) => ({ steer: Math.sin(t * 2) * 0.5, pedal: true })],
    ['a hard turn', 15, (t) => ({ steer: t < 0.7 ? 1 : 0 })],
    ['a drift', 15, (t) => ({ steer: t < 0.7 ? 1 : 0, drift: t < 0.7 })],
    ['a hop', 13, (t) => ({ hop: t > 0.5 && t < 0.7 })],
    ['walking back', 0, (t) => ({ brake: t > 0.2 })],
  ])('%s', (_name, speed, script) => {
    const gap = compare(speed, script);
    expect(gap.speed).toBeLessThan(0.25);
    expect(gap.side).toBeLessThan(0.3);
    expect(gap.heading).toBeLessThan(0.03);
    expect(gap.tilt).toBeLessThan(0.03);
    expect(gap.height).toBeLessThan(0.06);
    expect(gap.trays).toBe(0);
  });
});
