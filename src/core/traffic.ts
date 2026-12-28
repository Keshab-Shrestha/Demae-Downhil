import { RAIL_Z, type Edge, type Node } from './roads';
import { RAMP, type Prop, type Town } from './town';
import { clamp, lerp, random, turn } from './util';

export type CarKind = 'kei' | 'hatch' | 'taxi' | 'van' | 'bus' | 'cycle';
export const CAR: Record<CarKind, { length: number; width: number; height: number; speed: number }> = {
  kei: { length: 3.4, width: 1.48, height: 1.8, speed: 9 }, hatch: { length: 3.9, width: 1.62, height: 1.5, speed: 10.5 }, taxi: { length: 4.4, width: 1.66, height: 1.5, speed: 11 },
  van: { length: 4.2, width: 1.66, height: 1.95, speed: 9.5 }, bus: { length: 8.2, width: 2.2, height: 2.9, speed: 8.5 }, cycle: { length: 1.7, width: 0.6, height: 1.7, speed: 4.6 },
};
interface Pose { x: number; z: number; heading: number }
export interface Car extends Pose {
  id: number; kind: CarKind; y: number; pitch: number; speed: number; tint: number; braking: boolean;
  road: Edge; way: 1 | -1; s: number; bend: { from: Pose; to: Pose; u: number; length: number; road: Edge; way: 1 | -1; s: number } | null;
  wait: number; ghost: number; close: number; hit: number;
  /** Metres right of the middle of the road. */
  d: number;
}
/** Something standing in the road: where it is, half its width and half its length. */
interface Block { s: number; d: number; wide: number; long: number; prop?: Prop }
export interface Walker { id: number; cat: boolean; x: number; z: number; y: number; heading: number; road: Edge; s: number; d: number; to: number; way: 1 | -1; pace: number; tint: number; dodge: number; leap: number; moving: boolean }

export const TRAIN = { cars: 3, length: 18, gap: 0.8, half: 1.45, speed: 21, span: 980 };
const total = TRAIN.cars * (TRAIN.length + TRAIN.gap);
const KINDS: CarKind[] = ['kei', 'hatch', 'hatch', 'taxi', 'van', 'cycle', 'kei', 'bus', 'cycle', 'hatch'];
const CARS = 34, WALKERS = 40;

export class Traffic {
  readonly cars: Car[] = [];
  readonly walkers: Walker[] = [];
  readonly crossings: { x: number; half: number; road: Edge; closed: number }[] = [];
  train = { x: -TRAIN.span, way: 1 as 1 | -1, rest: 18, running: false };
  private readonly rnd = random(77);
  private readonly blocks = new Map<Edge, Block[]>();

  constructor(private readonly town: Town, x: number, z: number) {
    for (const road of town.roads.edges) for (const p of road.points) if (Math.abs(p.z - RAIL_Z) < 0.51) { this.crossings.push({ x: p.x, half: road.half, road, closed: 0 }); break; }
    const block = (road: Edge, s: number, x: number, z: number, wide: number, long: number, prop?: Prop) => {
      const p = town.roads.place(road, s, 0), list = this.blocks.get(road) ?? [];
      list.push({ s, d: (x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading), wide, long, prop });
      this.blocks.set(road, list);
    };
    const SIZE: Record<string, [number, number]> = { van: [0.8, 1.75], cone: [0.2, 0.2], crate: [0.55, 0.55], stall: [0.75, 1.3], works: [0, 0.2] };
    for (const p of town.props) { const q = SIZE[p.kind]; if (q && p.road) block(p.road, p.s!, p.x, p.z, p.kind === 'works' ? p.size : q[0], q[1], p); }
    for (const r of town.ramps) { const n = town.roads.closest(r.x, r.z); if (n) block(n.road, n.s, r.x, r.z, RAMP.half, RAMP.rise + RAMP.flat / 2); }
    for (let i = 0; i < CARS; i++) { const c = { id: i, kind: KINDS[i % KINDS.length], tint: this.rnd() } as Car; this.placeCar(c, x, z, 25); this.cars.push(c); }
    for (let i = 0; i < WALKERS; i++) { const w = { id: i, cat: i % 7 === 6, tint: this.rnd() } as Walker; this.placeWalker(w, x, z, 12); this.walkers.push(w); }
  }

  private randomSpot(x: number, z: number, near: number, far: number, ok: (e: Edge) => boolean) {
    const edges = this.town.roads.edges;
    for (let i = 0; i < 300; i++) {
      const e = edges[Math.floor(this.rnd() * edges.length)];
      if (!ok(e)) continue;
      const s = 12 + this.rnd() * (e.length - 24), p = e.points[Math.round(clamp(s, 0, e.length))];
      const q = Math.hypot(p.x - x, p.z - z);
      if (q > near && q < far && Math.abs(p.z - RAIL_Z) > 16) return { e, s };
    }
    return null;
  }
  private placeCar(c: Car, x: number, z: number, near: number) {
    const pick = () => this.randomSpot(x, z, near, 330, (e) => (e.kind === 'main' || (e.kind === 'lane' && c.kind !== 'bus')) && e.length > 40);
    let spot = pick();
    for (let i = 0; i < 12 && spot && this.blocks.get(spot.e)?.some((b) => Math.abs(b.s - spot!.s) < 14); i++) spot = pick();
    if (!spot) return;
    Object.assign(c, { road: spot.e, s: spot.s, way: this.rnd() < 0.5 ? 1 : -1, speed: 5, bend: null, wait: 0, ghost: 0, close: 0, hit: 0, braking: false, pitch: 0 });
    c.d = this.keep(c);
    if (this.cars.some((o) => o !== c && o.road === c.road && o.way === c.way && Math.abs(o.s - c.s) < 14)) { c.ghost = 4; }
    Object.assign(c, this.lane(c.road, c.way, c.s, c.d));
    c.y = this.town.roads.ground(c.x, c.z);
  }
  /** Traffic keeps left. */
  private keep(c: { road: Edge; way: 1 | -1; kind: CarKind }) { return -c.way * (c.kind === 'cycle' ? c.road.half - 0.7 : c.road.half * 0.48); }
  private lane(road: Edge, way: 1 | -1, s: number, d: number): Pose {
    const p = this.town.roads.place(road, s, d);
    return { x: p.x, z: p.z, heading: way > 0 ? p.heading : p.heading + Math.PI };
  }
  private placeWalker(w: Walker, x: number, z: number, near: number) {
    const spot = this.randomSpot(x, z, near, 150, (e) => e.length > 40) ?? this.randomSpot(x, z, near, 600, (e) => e.length > 40);
    if (!spot) return;
    const d = (this.rnd() < 0.5 ? -1 : 1) * (spot.e.half + spot.e.pavement * 0.5);
    Object.assign(w, { road: spot.e, s: spot.s, d, to: d, way: this.rnd() < 0.5 ? 1 : -1, pace: w.cat ? 1.7 : 0.9 + this.rnd() * 0.6, dodge: 0, leap: 0, moving: true });
    const p = this.town.roads.place(w.road, w.s, w.d);
    w.x = p.x; w.z = p.z; w.y = p.y; w.heading = p.heading;
  }

  /** True while the barriers are down at this crossing. */
  private trainNear(x: number) {
    if (!this.train.running) return false;
    const ahead = (x - this.train.x) * this.train.way;
    return ahead < TRAIN.speed * 7.5 && ahead > -total - 6;
  }

  step(dt: number, player: { x: number; z: number; speed: number; heading: number; airborne: boolean }) {
    const t = this.train;
    if (t.running) {
      t.x += t.way * TRAIN.speed * dt;
      if (t.x * t.way > TRAIN.span + total) { t.running = false; t.rest = 26 + this.rnd() * 24; }
    } else if ((t.rest -= dt) < 0) { t.way = t.way > 0 ? -1 : 1; t.x = -t.way * TRAIN.span; t.running = true; }
    for (const c of this.crossings) c.closed = clamp(c.closed + (this.trainNear(c.x) ? dt : -dt) / 1.8, 0, 1);
    for (const c of this.cars) this.drive(c, dt, player);
    for (const w of this.walkers) this.walk(w, dt, player);
  }

  private gapAhead(c: Car, player: { x: number; z: number; speed: number; heading: number }) {
    const fx = Math.sin(c.heading), fz = -Math.cos(c.heading), size = CAR[c.kind];
    let gap = Infinity;
    const look = (x: number, z: number, long: number, wide: number) => {
      const dx = x - c.x, dz = z - c.z, ahead = dx * fx + dz * fz;
      if (ahead < 0.5 || ahead > 26) return;
      if (Math.abs(dx * -fz + dz * fx) < (size.width + wide) / 2 + 0.35) gap = Math.min(gap, ahead - size.length / 2 - long / 2);
    };
    if (c.ghost <= 0) for (const o of this.cars) {
      if (o === c || Math.abs(o.x - c.x) > 28 || Math.abs(o.z - c.z) > 28) continue;
      if (Math.cos(turn(c.heading, o.heading)) > -0.4) look(o.x, o.z, CAR[o.kind].length, CAR[o.kind].width);
    }
    look(player.x, player.z, 1.8, 0.7);
    for (const w of this.walkers) if (!w.cat && Math.abs(w.d) < w.road.half + 0.2 && Math.abs(w.x - c.x) < 14 && Math.abs(w.z - c.z) < 14) look(w.x, w.z, 0.6, 0.5);
    for (const x of this.crossings) if (x.closed > 0.05 && Math.abs(x.x - c.x) < 12) {
      const stop = RAIL_Z - Math.sign(fz) * 6.5;
      const ahead = (stop - c.z) * Math.sign(fz);
      if (Math.abs(fz) > 0.6 && ahead > -1.2 && ahead < 26) gap = Math.min(gap, ahead - size.length / 2);
    }
    return gap;
  }

  /** Picks a clear line past parked vans, road works and stalls. `room` is how far the car may go before it must wait. */
  private pass(c: Car): { d: number; room: number } {
    const base = this.keep(c), size = CAR[c.kind], ahead: { b: Block; far: number }[] = [];
    for (const b of this.blocks.get(c.road) ?? []) {
      const far = (b.s - c.s) * c.way;
      if (far > -(size.length / 2 + b.long + 0.6) && far < 24 && !b.prop?.down) ahead.push({ b, far });
    }
    if (!ahead.length) return { d: base, room: Infinity };
    const edge = c.road.half - size.width / 2 - 0.1;
    let d = base, least = Infinity;
    for (let q = -edge; q <= edge + 0.01; q += 0.15) {
      let cost = Math.abs(q - base) * 0.12 + Math.abs(q - c.d) * 0.05;
      for (const { b, far } of ahead) { const over = size.width / 2 + b.wide + 0.22 - Math.abs(q - b.d); if (over > 0) cost += (over + 0.6) * 14 / (Math.max(far, 0) + 4); }
      if (cost < least) { least = cost; d = q; }
    }
    let room = Infinity;
    for (const { b, far } of ahead) if (far > 0 && Math.abs(c.d - b.d) < size.width / 2 + b.wide + 0.1) room = Math.min(room, far - b.long - size.length / 2);
    // Let oncoming traffic through before pulling out.
    if (Math.abs(d - base) > 0.7 && Math.abs(c.d - base) < 0.6 && room < 16) for (const o of this.cars) {
      if (o === c || o.road !== c.road || o.way === c.way || o.bend) continue;
      const far = (o.s - c.s) * c.way, waits = Math.abs(o.d - this.keep(o)) < 0.6 && o.id > c.id && o.speed < 0.5;
      if (far > 0 && far < 34 && !waits && Math.abs(o.d - d) < (size.width + CAR[o.kind].width) / 2 + 0.3) return { d: base, room: Math.max(0, room - 5) };
    }
    return { d, room };
  }

  private drive(c: Car, dt: number, player: { x: number; z: number; speed: number; heading: number }) {
    if (Math.hypot(c.x - player.x, c.z - player.z) > 360) { this.placeCar(c, player.x, player.z, 170); return; }
    c.ghost = Math.max(0, c.ghost - dt);
    c.close = Math.max(0, c.close - dt);
    c.hit = Math.max(0, c.hit - dt);
    const curve = Math.abs(c.road.points[clamp(Math.round(c.s + c.way * 8), 0, c.road.length)].curvature);
    let want = Math.min(CAR[c.kind].speed * (c.road.kind === 'lane' ? 0.72 : 1), Math.sqrt(3 / Math.max(curve, 0.002)));
    if (c.bend) want = Math.min(want, 5);
    else if ((c.way > 0 ? c.road.length - c.s : c.s) < 22) want = Math.min(want, 6);
    if (c.hit > 0) want = 0;
    const gap = this.gapAhead(c, player);
    want = Math.min(want, Math.max(0, (gap - 1.6) * 0.8));
    let slip = 0;
    if (!c.bend) {
      const line = this.pass(c), off = line.d - c.d;
      if (Math.abs(off) > 0.4) want = Math.min(want, 5);
      want = Math.min(want, Math.max(Math.abs(off) > 0.1 ? 0.8 : 0, line.room * 0.7));
      if (line.room < 0.4 && Math.abs(off) > 0.1) want = 0;
      slip = clamp(off, -1, 1) * Math.min(1, dt * 60) * Math.max(0.5, c.speed * 0.38) * dt;
      if (Math.abs(slip) > Math.abs(off)) slip = off;
      c.d += slip;
    }
    c.braking = want < c.speed - 0.6;
    c.speed += clamp(want - c.speed, -8 * dt, 2.4 * dt);
    if (c.speed < 0.2 && c.hit <= 0) { c.wait += dt; if (c.wait > 7) { c.ghost = 3; c.wait = 0; } } else c.wait = 0;

    const move = c.speed * dt;
    const before = c.y;
    if (c.bend) {
      const b = c.bend;
      b.u += move / b.length;
      if (b.u >= 1) { c.road = b.road; c.way = b.way; c.s = b.s; c.bend = null; c.d = this.keep(c); Object.assign(c, this.lane(c.road, c.way, c.s, c.d)); }
      else {
        const k = b.length * 0.42, u = b.u, v = 1 - u;
        const [p1x, p1z] = [b.from.x + Math.sin(b.from.heading) * k, b.from.z - Math.cos(b.from.heading) * k];
        const [p2x, p2z] = [b.to.x - Math.sin(b.to.heading) * k, b.to.z + Math.cos(b.to.heading) * k];
        const nx = v * v * v * b.from.x + 3 * v * v * u * p1x + 3 * v * u * u * p2x + u * u * u * b.to.x;
        const nz = v * v * v * b.from.z + 3 * v * v * u * p1z + 3 * v * u * u * p2z + u * u * u * b.to.z;
        if (Math.hypot(nx - c.x, nz - c.z) > 1e-4) c.heading = Math.atan2(nx - c.x, -(nz - c.z));
        c.x = nx; c.z = nz;
      }
    } else {
      c.s += c.way * move;
      if ((c.way > 0 ? c.road.length - c.s : c.s) < 9) this.chooseTurn(c);
      else {
        const p = this.lane(c.road, c.way, c.s, c.d), lean = move > 1e-4 ? clamp(Math.atan2(slip * c.way, move), -0.45, 0.45) : 0;
        c.x = p.x; c.z = p.z; c.heading += turn(c.heading, p.heading + lean) * Math.min(1, dt * 8);
      }
    }
    c.y = this.town.roads.ground(c.x, c.z);
    const slope = move > 1e-4 ? clamp((c.y - before) / move, -0.4, 0.4) : c.pitch;
    c.pitch = lerp(c.pitch, slope, Math.min(1, dt * 6));
  }
  private chooseTurn(c: Car) {
    const node: Node = c.way > 0 ? c.road.b : c.road.a;
    const ways = node.edges.filter((e) => e !== c.road && e.length > 24 && (e.kind === 'main' || (e.kind === 'lane' && c.kind !== 'bus')));
    const road = ways.length ? ways[Math.floor(this.rnd() * ways.length)] : c.road;
    const way: 1 | -1 = road === c.road ? (c.way > 0 ? -1 : 1) : road.a === node ? 1 : -1;
    const s = way > 0 ? 9.5 : road.length - 9.5;
    const to = this.lane(road, way, s, this.keep({ road, way, kind: c.kind })), from = { x: c.x, z: c.z, heading: c.heading };
    c.bend = { from, to, u: 0, length: Math.max(6, Math.hypot(to.x - from.x, to.z - from.z) * 1.1), road, way, s };
  }

  private walk(w: Walker, dt: number, player: { x: number; z: number; speed: number; heading: number }) {
    const dx = w.x - player.x, dz = w.z - player.z, far = Math.hypot(dx, dz);
    if (far > 190) { this.placeWalker(w, player.x, player.z, 90); return; }
    const path = w.road.half + w.road.pavement * 0.5;
    w.leap = Math.max(0, w.leap - dt);
    // Everyone jumps clear of a fast bicycle.
    const ahead = dx * Math.sin(player.heading) - dz * Math.cos(player.heading);
    const across = dx * Math.cos(player.heading) + dz * Math.sin(player.heading);
    if (w.leap <= 0 && player.speed > 3 && ahead > 0 && ahead < player.speed * 0.75 + 1 && Math.abs(across) < 1.3) {
      w.leap = 0.7;
      const right = Math.cos(turn(w.road.points[clamp(Math.round(w.s), 0, w.road.length)].heading, player.heading)) > 0 ? 1 : -1;
      w.dodge = (across >= 0 ? 1 : -1) * right * 3.4;
    }
    w.moving = true;
    if (w.leap > 0.15) w.d += w.dodge * dt;
    else if (Math.abs(w.to - w.d) > 0.08) w.d += Math.sign(w.to - w.d) * (w.cat ? 2.6 : 1.4) * dt;
    else {
      w.s += w.way * w.pace * dt;
      if (this.rnd() < dt * (w.cat ? 0.09 : 0.025) && Math.abs(w.road.points[clamp(Math.round(w.s), 0, w.road.length)].z - RAIL_Z) > 14) w.to = -Math.sign(w.d) * path;
      if (w.s < 10 || w.s > w.road.length - 10) { w.way = w.s < 10 ? 1 : -1; w.s = clamp(w.s, 10, w.road.length - 10); }
      if (Math.abs(w.road.points[Math.round(w.s)].z - RAIL_Z) < 11) { w.way = w.way > 0 ? -1 : 1; w.s += w.way * 1.5; }
    }
    w.d = clamp(w.d, -path - 0.5, path + 0.5);
    const p = this.town.roads.place(w.road, w.s, w.d);
    const crossing = Math.abs(w.to - w.d) > 0.08;
    const face = crossing ? p.heading + (w.to > w.d ? Math.PI / 2 : -Math.PI / 2) : w.way > 0 ? p.heading : p.heading + Math.PI;
    w.heading += turn(w.heading, face) * Math.min(1, dt * 7);
    w.x = p.x; w.z = p.z; w.y = p.y;
  }

  trainCars() {
    return Array.from({ length: TRAIN.cars }, (_, i) => this.train.x - this.train.way * (TRAIN.length / 2 + i * (TRAIN.length + TRAIN.gap)));
  }
}
