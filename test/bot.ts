import type { Input } from '../src/core/bike';
import type { Game } from '../src/core/game';
import { CAR } from '../src/core/traffic';
import { clamp, turn } from '../src/core/util';

/** Rides the GPS line: looks ahead, slows for bends and doors, steers round what is in the way. */
export class Bot {
  private path: { x: number; z: number }[] = [];
  private goal = '';
  private still = 0;
  private back = 0;
  private age = 0;
  rescues = 0;
  constructor(private readonly cruise = 11, private readonly takesOrders = true) {}

  input(g: Game, dt: number): Input {
    const b = g.bike;
    if (this.takesOrders) while (g.offers.length && g.jobs.length < 2) g.accept(0);
    const t = g.target;
    const stop: Input = { steer: 0, pedal: false, brake: b.speed > 0.5, drift: false, hop: false };
    if (!t || g.serving) return stop;
    const key = `${t.x.toFixed()},${t.z.toFixed()}`;
    if (key !== this.goal || (this.age += dt) > 4) { this.goal = key; this.age = 0; this.path = g.town.roads.route(b.x, b.z, t.x, t.z)?.path ?? []; }
    if (!this.path.length) return stop;
    let near = 0, best = Infinity;
    this.path.forEach((p, i) => { const q = (p.x - b.x) ** 2 + (p.z - b.z) ** 2; if (q < best) { best = q; near = i; } });
    const left = (this.path.length - 1 - near) * 4 + Math.sqrt(best) * 0.5, direct = Math.hypot(t.x - b.x, t.z - b.z);
    const at = this.path[Math.min(this.path.length - 1, near + 1 + Math.round((3 + b.speed * 0.55) / 4))];
    const n = this.path[Math.min(this.path.length - 1, near + 2)], q0 = this.path[Math.max(0, near)];
    const len = Math.hypot(n.x - q0.x, n.z - q0.z) || 1, rx = -(n.z - q0.z) / len, rz = (n.x - q0.x) / len;
    // Keep left of the line, then look for a clear lane.
    const want = direct < 18 ? 0 : -1.4;
    let lane = want, cost = Infinity;
    for (let d = -4; d <= 4; d += 0.5) {
      let c = Math.abs(d - want) * 0.6;
      for (const k of [1, 2, 3, 4, 5]) {
        const p = this.path[Math.min(this.path.length - 1, near + k)], x = p.x + rx * d, z = p.z + rz * d;
        const y = g.town.height(x, z);
        for (const o of g.town.colliders.near(x, z, 1)) if (o.bottom < y + 1.6 + g.tower.trays.length * 0.17 && !o.prop?.down) {
          const dx = x - o.x, dz = z - o.z, lx = o.round ? dx : dx * Math.cos(o.rot) - dz * Math.sin(o.rot), lz = o.round ? dz : dx * Math.sin(o.rot) + dz * Math.cos(o.rot);
          if (Math.abs(lx) < o.hw + 0.9 && Math.abs(lz) < o.hd + 0.9) c += 14 / k;
        }
        for (const v of g.traffic.cars) if (Math.hypot(v.x - x, v.z - z) < CAR[v.kind].length / 2 + 1.3) c += 9 / k;
        for (const w of g.traffic.walkers) if (Math.hypot(w.x - x, w.z - z) < 1.3) c += 5 / k;
      }
      if (c < cost) { cost = c; lane = d; }
    }
    const aim = Math.atan2(at.x + rx * lane - b.x, -(at.z + rz * lane - b.z));
    const off = turn(b.heading, aim);
    const far = this.path[Math.min(this.path.length - 1, near + 2 + Math.round((b.speed * b.speed) / 9 / 4))];
    const before = this.path[Math.max(0, this.path.indexOf(far) - 1)];
    const bend = Math.abs(turn(b.heading, Math.atan2(far.x - before.x, -(far.z - before.z))));
    let limit = cost > 11 ? 4 : bend > 0.9 ? 5 : bend > 0.45 ? 7.5 : this.cruise;
    if (Math.abs(off) > 1) limit = 2.5;
    const run = !!g.run;
    if (!run) limit = Math.min(limit, Math.sqrt(2 * 3.4 * Math.max(0, Math.min(left, direct + 3) - 2)));
    if (!run && direct < 4) limit = 0;
    for (const x of g.traffic.crossings) if (x.closed > 0.02 && Math.abs(b.x - x.x) < 9) { const gap = Math.abs(b.z - 385); if (gap > 5 && gap < 30 && (385 - b.z) * -Math.cos(b.heading) > 0) limit = Math.min(limit, Math.max(0, (gap - 8) * 0.6)); }

    const waiting = limit < 0.5;
    this.still = b.speed < 0.6 && !waiting ? this.still + dt : 0;
    if (this.still > 2.2) { this.back = 1.6; this.still = 0; }
    if (this.back > 0) { this.back -= dt; if (this.back <= 0) { g.rescue(); this.rescues++; } return { ...stop, brake: this.back < 1.4 }; }
    return { steer: clamp(off * 2.4, -1, 1), pedal: b.speed < limit, brake: b.speed > limit + 0.8 || limit < 0.3, drift: false, hop: false };
  }
}
export function play(g: Game, seconds: number, bot = new Bot(), each?: (g: Game) => void) {
  const dt = 1 / 60, seen: Record<string, number> = {};
  for (let i = 0; i < seconds * 60; i++) {
    const input = bot.input(g, dt);
    g.step(dt / 2, input);
    g.step(dt / 2, input);
    for (const e of g.takeEvents()) seen[e.type] = (seen[e.type] ?? 0) + 1;
    each?.(g);
  }
  return { seen, bot };
}
