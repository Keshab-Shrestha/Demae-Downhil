import { Bike, type Input } from './bike';
import { BOUNDS, RAIL_Z } from './roads';
import { Tower } from './tower';
import { RACE_ENDS, TRIAL_ENDS, Town, ZONE, type Collider, type Place, type Prop } from './town';
import { CAR, TRAIN, Traffic } from './traffic';
import { clamp, random, smooth, turn } from './util';

export type OrderKind = 'normal' | 'rush' | 'fragile' | 'giant' | 'festival';
export interface Order {
  id: string; shop: Place; door: Place; dish: string; kind: OrderKind; trays: number; pay: number; length: number;
  patience: number; timeLeft: number; expires: number; state: 'offer' | 'pickup' | 'carry' | 'delivered' | 'missed'; saved: number; earned: number; tip: number;
}
export const KINDS: Record<OrderKind, { label: string; note: string }> = {
  normal: { label: '', note: '' }, rush: { label: 'Rush', note: 'Short deadline, better pay' }, fragile: { label: 'Fragile', note: 'Hard landings and knocks hit twice as hard' },
  giant: { label: 'Giant tower', note: 'One very tall stack' }, festival: { label: 'Festival', note: 'Double tip' },
};
export type UpgradeId = 'brake' | 'grip' | 'motor' | 'steady';
export const UPGRADES: Record<UpgradeId, { name: string; note: string; costs: number[] }> = {
  brake: { name: 'Brakes', note: 'Stop in a shorter distance', costs: [3000, 7000, 14000] }, grip: { name: 'Tyres', note: 'Hold corners and wet roads', costs: [3000, 7000, 14000] },
  motor: { name: 'Assist motor', note: 'Climb and set off faster', costs: [4000, 9000, 18000] }, steady: { name: 'Tray harness', note: 'The tower sways less', costs: [4000, 9000, 18000] },
};
export const PAINTS = ['#2f6b57', '#c43f2b', '#2b5f9e', '#e0a526', '#e58aa5'];
export const PAINT_COST = 1500;

export interface Save { money: number; rating: number; deliveries: number; bestStreak: number; upgrades: Record<UpgradeId, number>; paint: number; cats: number[]; trials: Record<string, number>; wins: number }
export const newSave = (): Save => ({ money: 0, rating: 3, deliveries: 0, bestStreak: 0, upgrades: { brake: 0, grip: 0, motor: 0, steady: 0 }, paint: 0, cats: [], trials: {}, wins: 0 });
/** Accepts anything found in storage and returns something safe. */
export function readSave(raw: string | null): Save {
  const out = newSave();
  try {
    const s = JSON.parse(raw ?? '{}');
    const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : or);
    out.money = Math.round(num(s.money, 0, 1e9, 0));
    out.rating = num(s.rating, 1, 5, 3);
    out.deliveries = Math.round(num(s.deliveries, 0, 1e6, 0));
    out.bestStreak = Math.round(num(s.bestStreak, 0, 1e6, 0));
    out.wins = Math.round(num(s.wins, 0, 1e6, 0));
    out.paint = Math.round(num(s.paint, 0, PAINTS.length - 1, 0));
    for (const k of Object.keys(out.upgrades) as UpgradeId[]) out.upgrades[k] = Math.round(num(s.upgrades?.[k], 0, 3, 0));
    if (Array.isArray(s.cats)) out.cats = [...new Set((s.cats as unknown[]).filter((c): c is number => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 24))];
    for (const [k, v] of Object.entries(s.trials ?? {})) if (k in TRIAL_ENDS && typeof v === 'number' && v > 0) out.trials[k] = v;
  } catch { /* start fresh */ }
  return out;
}

export interface Run { kind: 'trial' | 'race'; id: string; name: string; gates: { x: number; z: number; heading: number }[]; next: number; time: number; length: number; medals: [number, number, number]; rival: { path: { x: number; z: number }[]; i: number; x: number; z: number; heading: number; speed: number; done: boolean } | null }
export type GameEvent =
  | { type: 'hop' | 'kerb' | 'splash' | 'bump' | 'bell' | 'offer' | 'coin' | 'train' }
  | { type: 'land'; impact: number } | { type: 'hit'; force: number } | { type: 'score'; label: string; points: number }
  | { type: 'drop'; order: string } | { type: 'topple' | 'stand'; prop: Prop } | { type: 'loaded'; orders: Order[] } | { type: 'delivered'; order: Order; perfect: boolean }
  | { type: 'missed'; order: Order } | { type: 'cat'; found: number } | { type: 'menu' } | { type: 'cable'; to: Place }
  | { type: 'say'; text: string; small?: string } | { type: 'finish'; run: Run; result: string; reward: number };

const DISHES: Record<string, string[]> = {
  soba: ['Zaru soba', 'Tempura soba', 'Kitsune udon', 'Duck soba'], sushi: ['Nigiri set', 'Chirashi bowl', 'Tuna rolls', 'Inari pockets'], bento: ['Grilled fish bento', 'Karaage bento', 'Onigiri box', 'Unagi bento'],
};
const MAX_TRAYS = 9, MAX_ORDERS = 3, HANDOVER = 1.1, STOPPED = 1.8;
export const DAY_LENGTH = 540;

export class Game {
  readonly town: Town;
  readonly bike: Bike;
  readonly tower = new Tower([]);
  readonly traffic: Traffic;
  readonly save: Save;
  offers: Order[] = [];
  jobs: Order[] = [];
  /** Index into jobs, or -1 to follow the nearest. */
  chosen = -1;
  waypoint: { x: number; z: number } | null = null;
  run: Run | null = null;
  time = 0;
  style = 0;
  streak = 0;
  earned = 0;
  delivered = 0;
  missed = 0;
  /** 0 to 1 through the day. 0.35 is a bright late morning. */
  clock = 0.35;
  rain = 0;
  serving: { place: Place; left: number } | null = null;
  /** The place the player has stopped at, if E does something there. */
  prompt: Place | null = null;
  /** Stopped at the right shop, but the next stack will not fit on this one. */
  full = false;
  events: GameEvent[] = [];
  private raining = false;
  private weather = 190;
  private offerTimer = 6;
  private hitRest = 0;
  private wetRest = 0;
  private bumped = new Set<Prop>();
  private toppled: { prop: Prop; left: number }[] = [];
  private closeCars = new Set<number>();
  private safe = { x: 0, z: 0, heading: 0 };
  private safeRest = 0;
  private serial = 0;
  private rnd: () => number;

  constructor(town: Town, save: Save = newSave(), seed = 5) {
    this.town = town;
    this.save = save;
    this.rnd = random(seed);
    this.bike = new Bike(town);
    // The town is shared between shifts, so tidy up after the last one.
    town.wet = 0;
    for (const p of town.props) if (p.down) { p.down = 0; this.emit({ type: 'stand', prop: p }); }
    const soba = this.place('soba');
    this.bike.put(soba.x, soba.z, soba.heading);
    this.safe = { x: soba.x, z: soba.z, heading: soba.heading };
    this.traffic = new Traffic(town, soba.x, soba.z);
    this.applyUpgrades();
    // The first order is already waiting on the counter.
    const near = this.doors().filter((d) => { const l = this.length(soba, d); return l > 260 && l < 620; });
    const first = this.makeOrder(soba, near[0] ?? this.doors()[0], 'normal', 2);
    first.state = 'carry';
    this.jobs.push(first);
    this.tower.trays = Array(first.trays).fill(first.id);
    // Set off facing the first customer.
    const ahead = town.roads.route(soba.x, soba.z, first.door.x, first.door.z)?.path[4];
    if (ahead && (ahead.x - soba.x) * Math.sin(soba.heading) - (ahead.z - soba.z) * Math.cos(soba.heading) < 0) this.bike.put(soba.x, soba.z, soba.heading + Math.PI);
    this.addOffer();
    this.addOffer();
  }

  private place(id: string) { return this.town.places.find((p) => p.id === id)!; }
  private doors() { return this.town.places.filter((p) => p.kind === 'door'); }
  private readonly known = new Map<string, number>();
  private length(a: { x: number; z: number; id?: string }, b: Place) {
    // Distances between places never change, so each is worked out once.
    const key = a.id && `${a.id}>${b.id}`, old = key ? this.known.get(key) : undefined;
    if (old !== undefined) return old;
    const l = this.town.roads.route(a.x, a.z, b.x, b.z)?.length ?? Infinity;
    if (key) this.known.set(key, l);
    return l;
  }
  private emit(e: GameEvent) { this.events.push(e); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  applyUpgrades() {
    const u = this.save.upgrades;
    this.bike.tuning = { brake: 1 + 0.14 * u.brake, grip: 1 + 0.08 * u.grip, motor: 1 + 0.2 * u.motor };
    this.tower.steady = 1 - 0.1 * u.steady;
  }
  buy(id: UpgradeId) {
    const level = this.save.upgrades[id], cost = UPGRADES[id].costs[level];
    if (cost === undefined || this.save.money < cost) return false;
    this.save.money -= cost;
    this.save.upgrades[id]++;
    this.applyUpgrades();
    return true;
  }
  buyPaint(i: number) {
    if (i === this.save.paint || this.save.money < PAINT_COST) return false;
    this.save.money -= PAINT_COST;
    this.save.paint = i;
    return true;
  }

  // ---- orders ----
  private makeOrder(shop: Place, door: Place, kind: OrderKind, trays: number): Order {
    const length = this.length(shop, door);
    const skill = clamp((this.save.rating - 2) / 3, 0, 1) * 0.6 + clamp(this.save.deliveries / 60, 0, 1) * 0.4;
    const patience = (36 + length / (5.6 + 1.7 * skill)) * (kind === 'rush' ? 0.68 : 1) * (kind === 'giant' ? 1.25 : 1);
    const pay = (350 + length * 1.3 + trays * 210) * (1 + 0.35 * skill) * { normal: 1, rush: 1.5, fragile: 1.45, giant: 1.35, festival: 1.1 }[kind];
    const dishes = DISHES[shop.id];
    return {
      id: `o${this.serial++}`, shop, door, kind, trays, length, patience, timeLeft: patience, pay: Math.round(pay / 10) * 10, expires: 32, state: 'offer', saved: 0, earned: 0, tip: 0,
      dish: dishes[Math.floor(this.rnd() * dishes.length)],
    };
  }
  addOffer() {
    const shops = this.town.places.filter((p) => p.kind === 'shop');
    // Prefer shops that are close, so there is always something nearby to do.
    shops.sort((a, b) => this.length(this.bike, a) * (0.6 + this.rnd()) - this.length(this.bike, b) * (0.6 + this.rnd()));
    const shop = shops[0];
    const reach = 400 + 150 * (this.save.rating - 1) + this.save.deliveries * 12;
    const busy = new Set([...this.jobs, ...this.offers].map((o) => o.door.id));
    const doors = this.doors().filter((d) => !busy.has(d.id) && Math.hypot(d.x - shop.x, d.z - shop.z) > 130);
    const fit = doors.filter((d) => this.length(shop, d) < reach);
    const list = fit.length ? fit : doors;
    if (!list.length) return;
    const door = list[Math.floor(this.rnd() * list.length)];
    const k = this.rnd(), seasoned = this.save.deliveries >= 2;
    const kind: OrderKind = !seasoned || k < 0.55 ? 'normal' : k < 0.7 ? 'rush' : k < 0.82 ? 'fragile' : k < 0.91 ? 'festival' : 'giant';
    const trays = kind === 'giant' ? 7 : 1 + Math.floor(this.rnd() * (seasoned ? 4 : 3));
    this.offers.push(this.makeOrder(shop, door, kind, trays));
    this.emit({ type: 'offer' });
  }
  accept(i = 0) {
    const o = this.offers[i];
    if (!o || this.run) return false;
    if (this.jobs.length >= MAX_ORDERS) { this.emit({ type: 'say', text: 'Hands full', small: 'Deliver an order first' }); return false; }
    this.offers.splice(i, 1);
    o.state = 'pickup';
    // The clock covers the ride to the shop as well.
    const extra = this.length(this.bike, o.shop) / 6;
    o.patience += extra;
    o.timeLeft = o.patience;
    this.jobs.push(o);
    this.offerTimer = Math.min(this.offerTimer, 7);
    return true;
  }
  skip(i = 0) { if (this.run) return; this.offers.splice(i, 1); this.offerTimer = Math.min(this.offerTimer, 4); }

  /** Where this job sends the rider now. */
  goal(o: Order) { return o.state === 'pickup' ? o.shop : o.door; }
  get target(): { x: number; z: number; place: Place | null; order: Order | null } | null {
    if (this.run) { const g = this.run.gates[Math.min(this.run.next, this.run.gates.length - 1)]; return { x: g.x, z: g.z, place: null, order: null }; }
    if (this.waypoint) return { ...this.waypoint, place: null, order: null };
    let order = this.jobs[this.chosen] ?? null;
    if (!order) {
      let best = Infinity;
      for (const o of this.jobs) { const g = this.goal(o), q = Math.hypot(g.x - this.bike.x, g.z - this.bike.z) + (o.state === 'pickup' ? 60 : 0) + o.timeLeft; if (q < best) { best = q; order = o; } }
    }
    if (!order) return null;
    const g = this.goal(order);
    return { x: g.x, z: g.z, place: g, order };
  }
  cycle() {
    if (this.waypoint) { this.waypoint = null; return; }
    if (this.jobs.length) this.chosen = (this.jobs.indexOf(this.target?.order ?? this.jobs[0]) + 1) % this.jobs.length;
  }

  private load(shop: Place) {
    const ready = this.jobs.filter((o) => o.state === 'pickup' && o.shop === shop), taken: Order[] = [];
    for (const o of ready) {
      if (this.tower.trays.length && this.tower.trays.length + o.trays > MAX_TRAYS) { this.emit({ type: 'say', text: 'Tower is full', small: 'Deliver some trays, then come back' }); continue; }
      o.state = 'carry';
      this.tower.trays.push(...Array<string>(o.trays).fill(o.id));
      taken.push(o);
    }
    if (taken.length) this.emit({ type: 'loaded', orders: taken });
  }
  private hand(door: Place) {
    for (const o of this.jobs.filter((j) => j.state === 'carry' && j.door === door)) {
      o.saved = this.tower.unload(o.id);
      const share = o.saved / o.trays, warmth = clamp((o.timeLeft / o.patience) * 1.6, 0, 1), perfect = share === 1 && o.timeLeft > 0;
      o.state = 'delivered';
      o.earned = Math.round((o.pay * share) / 10) * 10;
      this.streak = perfect ? this.streak + 1 : 0;
      this.save.bestStreak = Math.max(this.save.bestStreak, this.streak);
      o.tip = Math.round((o.pay * 0.5 * warmth * (share === 1 ? 1 : share * 0.5) * (o.kind === 'festival' ? 2 : 1) * (1 + 0.1 * Math.min(this.streak, 10))) / 10) * 10;
      this.pay(o.earned + o.tip);
      if (o.saved) { this.save.deliveries++; this.delivered++; } else this.missed++;
      this.rate(perfect ? 0.12 : share >= 0.5 ? -0.02 : -0.2);
      this.dropJob(o);
      this.emit({ type: 'delivered', order: o, perfect });
    }
  }
  private pay(amount: number) { this.save.money += amount; this.earned += amount; }
  private rate(by: number) { this.save.rating = clamp(this.save.rating + by, 1, 5); }
  private dropJob(o: Order) { this.jobs = this.jobs.filter((j) => j !== o); this.chosen = -1; }
  private score(label: string, points: number) {
    this.style += points;
    this.pay(Math.round(points / 50) * 10);
    this.emit({ type: 'score', label, points });
  }

  // ---- activities ----
  /** E at a stopping place. Returns false when there is nothing to do here. */
  act() {
    const p = this.prompt;
    if (!p) return false;
    if (p.kind === 'cycle') this.emit({ type: 'menu' });
    else if (p.kind === 'cable') {
      const to = this.place(p.id === 'cable-low' ? 'cable-high' : 'cable-low');
      this.bike.put(to.x, to.z, to.heading);
      this.waypoint = null;
      this.emit({ type: 'cable', to });
    } else if (p.kind === 'trial' || p.kind === 'rival') this.startRun(p);
    else return false;
    return true;
  }
  private startRun(p: Place) {
    const race = p.kind === 'rival', [a, b, t] = (race ? RACE_ENDS : TRIAL_ENDS)[p.id], e = this.town.edge(a, b);
    const end = this.town.roads.place(e, e.length * t);
    const way = this.town.roads.route(p.x, p.z, end.x, end.z)!;
    const gates: Run['gates'] = [];
    const every = race ? Infinity : 32;
    for (let i = every; i < way.path.length - 12; i += every) { const q = way.path[i - 1], n = way.path[i + 1]; gates.push({ ...way.path[i], heading: Math.atan2(n.x - q.x, -(n.z - q.z)) }); }
    const z = way.path[way.path.length - 1], y = way.path[way.path.length - 4];
    gates.push({ ...z, heading: Math.atan2(z.x - y.x, -(z.z - y.z)) });
    // Line up with the course while the count runs.
    const lead = way.path[4];
    this.bike.put(this.bike.x, this.bike.z, Math.atan2(lead.x - p.x, -(lead.z - p.z)));
    const L = way.length;
    this.run = { kind: race ? 'race' : 'trial', id: p.id, name: p.name, gates, next: 0, time: -3, length: L, medals: [L / 13, L / 11, L / 8.5], rival: race ? { path: way.path, i: 0, x: way.path[0].x, z: way.path[0].z, heading: p.heading, speed: 0, done: false } : null };
    this.waypoint = null;
    this.emit({ type: 'say', text: race ? 'Race Hayate!' : p.name, small: 'Go when the count reaches zero' });
  }
  private stepRun(dt: number) {
    const r = this.run!;
    const before = r.time;
    r.time += dt;
    if (before < 0 && r.time >= 0) this.emit({ type: 'say', text: 'Go!' });
    if (r.time < 0) return;
    const v = r.rival;
    if (v && !v.done) {
      const n = v.path[Math.min(v.i + 2, v.path.length - 1)];
      const want = Math.atan2(n.x - v.x, -(n.z - v.z)), bend = Math.abs(turn(v.heading, want));
      v.speed += clamp((bend > 0.25 ? 7.5 : 10.4 + 0.25 * Math.min(this.save.wins, 8)) - v.speed, -6 * dt, 2.6 * dt);
      v.heading += turn(v.heading, want) * Math.min(1, dt * 6);
      const dx = n.x - v.x, dz = n.z - v.z, far = Math.hypot(dx, dz);
      if (far > 0.01) { const m = Math.min(v.speed * dt, far); v.x += (dx / far) * m; v.z += (dz / far) * m; }
      while (v.i < v.path.length - 1 && Math.hypot(v.path[v.i].x - v.x, v.path[v.i].z - v.z) < 5) v.i++;
      if (Math.hypot(v.path[v.path.length - 1].x - v.x, v.path[v.path.length - 1].z - v.z) < 3) v.done = true;
    }
    const g = r.gates[r.next];
    if (Math.hypot(g.x - this.bike.x, g.z - this.bike.z) < 7.5) {
      r.next++;
      if (r.next < r.gates.length) { this.emit({ type: 'bell' }); return; }
      let result: string, reward = 0;
      if (v) {
        const won = !v.done;
        result = won ? 'You beat Hayate!' : 'Hayate got there first';
        if (won) { reward = 1500 + 250 * Math.min(this.save.wins, 8); this.save.wins++; }
      } else {
        const medal = r.medals.findIndex((m) => r.time <= m), best = this.save.trials[r.id];
        result = medal < 0 ? 'Finished' : `${['Gold', 'Silver', 'Bronze'][medal]} medal`;
        reward = medal < 0 ? 0 : [2000, 1200, 600][medal];
        if (best && r.time >= best) reward = Math.round(reward * 0.25);
        if (!best || r.time < best) this.save.trials[r.id] = r.time;
      }
      this.pay(reward);
      this.run = null;
      this.emit({ type: 'finish', run: r, result, reward });
    } else if (r.time > r.length / 3) { this.run = null; this.emit({ type: 'say', text: 'Out of time', small: r.name }); }
  }
  quitRun() { if (this.run) { this.run = null; this.emit({ type: 'say', text: 'Challenge stopped' }); } }

  /** Puts the rider back on the nearest road, trays and orders intact. */
  rescue() {
    const { x, z } = this.bike, spot = this.town.roads.closest(x, z);
    let at = { ...this.safe };
    if (spot) for (const off of [0, 6, -6, 12, -12, 18, -18, 26, -26]) {
      const s = clamp(spot.s + off, 3, spot.road.length - 3), p = this.town.roads.place(spot.road, s, 0);
      if (Math.abs(p.z - RAIL_Z) < 9 || this.blocked(p.x, p.z, 0.9)) continue;
      at = { x: p.x, z: p.z, heading: Math.cos(turn(p.heading, this.bike.heading)) >= 0 ? p.heading : p.heading + Math.PI };
      break;
    }
    this.bike.put(at.x, at.z, at.heading);
    this.serving = null;
    this.hitRest = 1;
  }
  private blocked(x: number, z: number, r: number) {
    for (const c of this.town.colliders.near(x, z, r)) if (this.touch(c, x, z, r)) return true;
    return this.traffic.cars.some((c) => Math.hypot(c.x - x, c.z - z) < CAR[c.kind].length / 2 + r + 0.5);
  }
  /** Overlap of a circle with a solid thing: how deep, and which way is out. */
  private touch(c: { x: number; z: number; rot: number; hw: number; hd: number; round: boolean }, x: number, z: number, r: number) {
    const dx = x - c.x, dz = z - c.z;
    if (c.round) {
      const d = Math.hypot(dx, dz), deep = c.hw + r - d;
      return deep > 0 ? { deep, nx: d ? dx / d : 1, nz: d ? dz / d : 0 } : null;
    }
    const cos = Math.cos(c.rot), sin = Math.sin(c.rot), lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd);
    let ox = lx - qx, oz = lz - qz, deep: number;
    const d = Math.hypot(ox, oz);
    if (d > r) return null;
    if (d > 1e-6) { ox /= d; oz /= d; deep = r - d; }
    else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) { ox = Math.sign(lx) || 1; oz = 0; deep = c.hw - Math.abs(lx) + r; }
    else { ox = 0; oz = Math.sign(lz) || 1; deep = c.hd - Math.abs(lz) + r; }
    return { deep, nx: ox * cos + oz * sin, nz: -ox * sin + oz * cos };
  }

  private knock(side: number, front = 0) {
    const fragile = this.jobs.some((o) => o.kind === 'fragile' && o.state === 'carry') ? 2 : 1;
    this.tower.knock(side * fragile, front * fragile);
  }
  /** Bounces the bike off something solid. Same response as a v0.1 kerb, or a v0.1 crash when hit head-on. */
  private bounce(t: { deep: number; nx: number; nz: number }, vx = 0, vz = 0) {
    const b = this.bike;
    b.x += t.nx * t.deep;
    b.z += t.nz * t.deep;
    // Walking back into something simply stops the bike.
    if (b.speed < 0) { b.speed = 0; return 0; }
    const dirX = Math.sin(b.heading), dirZ = -Math.cos(b.heading);
    const into = -((dirX * b.speed - vx) * t.nx + (dirZ * b.speed - vz) * t.nz);
    if (into < 0.2) return 0;
    const side = Math.sign(Math.cos(b.heading) * t.nx + Math.sin(b.heading) * t.nz) || 1;
    if (-(dirX * t.nx + dirZ * t.nz) > 0.72) { b.speed *= 0.12; this.knock(side * Math.min(0.9, into * 0.09), 0.1 * into); }
    else {
      // Slide along it.
      const ax = -t.nz, az = t.nx, way = dirX * ax + dirZ * az >= 0 ? 1 : -1;
      b.heading += turn(b.heading, Math.atan2(ax * way, -az * way)) * 0.85;
      if (into > 1.2) { b.speed = Math.max(0, b.speed - into * 0.9); this.knock(side * Math.min(into, 6) * 0.22); }
    }
    if (into > 1.5 && this.hitRest <= 0) { this.hitRest = 0.5; this.emit({ type: 'hit', force: into }); }
    return into;
  }

  private collide() {
    const b = this.bike, r = 0.42;
    for (const c of this.town.colliders.near(b.x, b.z, r) as Set<Collider>) {
      const kind = c.prop?.kind;
      if (c.prop?.down) continue;
      if (kind === 'branch' || kind === 'laundry') {
        // These only catch a tall stack.
        const top = b.y + 1.55 + this.tower.trays.length * 0.17;
        if (top < c.bottom + 0.15 || b.y > c.top || this.bumped.has(c.prop!) || !this.touch(c, b.x, b.z, r)) continue;
        this.bumped.add(c.prop!);
        this.toppled.push({ prop: c.prop!, left: 3 });
        this.knock(Math.sign(this.rnd() - 0.5) * 1.4, -1.1);
        this.emit({ type: 'say', text: 'Low clearance!', small: 'Tall towers catch on this' });
        this.emit({ type: 'hit', force: 4 });
        continue;
      }
      if (b.y > c.top || b.y + 1.7 < c.bottom) continue;
      const t = this.touch(c, b.x, b.z, r);
      if (!t) continue;
      if (kind === 'works' || kind === 'cone' || kind === 'crate') {
        // Light things fall over instead of stopping the bike dead.
        const heavy = kind !== 'cone';
        this.knock((Math.sign(this.rnd() - 0.5) || 1) * (heavy ? 0.9 : 0.35) * Math.min(1, b.speed / 9), (heavy ? 0.12 : 0.03) * b.speed);
        this.emit({ type: 'hit', force: heavy ? b.speed : b.speed * 0.4 });
        b.speed *= heavy ? 0.3 : 0.82;
        c.prop!.down = 1;
        this.toppled.push({ prop: c.prop!, left: 25 });
        this.emit({ type: 'topple', prop: c.prop! });
        continue;
      }
      this.bounce(t);
    }
    for (const c of this.traffic.cars) {
      const size = CAR[c.kind], far = Math.hypot(c.x - b.x, c.z - b.z);
      if (far > size.length / 2 + 2.2) { this.closeCars.delete(c.id); continue; }
      if (b.y > c.y + size.height) continue;
      const t = this.touch({ x: c.x, z: c.z, rot: -c.heading, hw: size.width / 2, hd: size.length / 2, round: false }, b.x, b.z, r);
      if (t) {
        this.bounce(t, Math.sin(c.heading) * c.speed, -Math.cos(c.heading) * c.speed);
        c.hit = 1.4; c.speed = 0;
        this.closeCars.add(c.id);
      } else if (!this.closeCars.has(c.id) && b.speed > 8 && far < size.length / 2 + 1.5) {
        this.closeCars.add(c.id);
        this.score('Close one', 100);
      }
    }
    for (const w of this.traffic.walkers) if (!w.cat && Math.hypot(w.x - b.x, w.z - b.z) < 0.7 && b.speed > 2 && !b.airborne && this.hitRest <= 0) {
      b.speed *= 0.55;
      this.knock(0.5);
      this.rate(-0.05);
      this.hitRest = 1;
      w.leap = 0.7;
      this.emit({ type: 'hit', force: 3 });
      this.emit({ type: 'say', text: 'すみません！', small: 'Sorry! Mind the people' });
    }
    // Railway: barriers stop the bike on the way in, never on the way out.
    for (const x of this.traffic.crossings) if (x.closed > 0.5 && Math.abs(b.x - x.x) < x.half + 2.4) {
      const off = b.z - RAIL_Z, way = -Math.cos(b.heading) * Math.sign(b.speed || 1);
      if (Math.abs(off) > 4.3 && Math.abs(off) < 5.4 && way * off < 0 && b.y < 6.6) this.bounce({ deep: 5.4 - Math.abs(off), nx: 0, nz: Math.sign(off) });
    }
    if (this.traffic.train.running && Math.abs(b.z - RAIL_Z) < TRAIN.half + 0.7 && this.traffic.trainCars().some((x) => Math.abs(b.x - x) < TRAIN.length / 2 + 0.6)) {
      this.rescue();
      this.knock(1.6);
      this.emit({ type: 'hit', force: 9 });
      this.emit({ type: 'say', text: 'Too close to the train!', small: 'Wait for the barriers' });
    }
    // The edge of the town.
    if (b.x > BOUNDS.x) this.bounce({ deep: b.x - BOUNDS.x, nx: -1, nz: 0 });
    if (b.x < -BOUNDS.x) this.bounce({ deep: -BOUNDS.x - b.x, nx: 1, nz: 0 });
    if (b.z > BOUNDS.south) this.bounce({ deep: b.z - BOUNDS.south, nx: 0, nz: -1 });
    if (b.z < BOUNDS.north) this.bounce({ deep: BOUNDS.north - b.z, nx: 0, nz: 1 });
  }

  // ---- one tick ----
  step(dt: number, input: Input) {
    this.time += dt;
    this.hitRest = Math.max(0, this.hitRest - dt);
    this.clock = (this.clock + dt / DAY_LENGTH) % 1;
    this.weather -= dt;
    if (this.weather < 0) { this.raining = !this.raining; this.weather = this.raining ? 55 + this.rnd() * 35 : 150 + this.rnd() * 130; }
    this.rain = clamp(this.rain + (this.raining ? dt : -dt) / 8, 0, 1);
    this.town.wet = clamp(this.town.wet + (this.raining ? dt / 14 : -dt / 55), 0, 1);

    const b = this.bike;
    this.traffic.step(dt, b);
    if (this.run) this.stepRun(dt);
    // A challenge stops the order clocks, so taking one costs nothing.
    if (!this.run) for (const o of [...this.jobs]) {
      o.timeLeft -= dt;
      if (o.timeLeft < -25) {
        o.state = 'missed';
        this.tower.unload(o.id);
        this.dropJob(o);
        this.streak = 0;
        this.missed++;
        this.rate(-0.3);
        this.emit({ type: 'missed', order: o });
      }
    }
    for (const o of [...this.offers]) if ((o.expires -= dt) < 0) this.offers.splice(this.offers.indexOf(o), 1);
    this.offerTimer -= dt;
    if (this.offers.length < 3 && (this.offerTimer < 0 || (!this.offers.length && !this.jobs.length))) { this.addOffer(); this.offerTimer = 9 + this.rnd() * 9; }

    if (this.serving) {
      b.speed = 0;
      this.tower.step(dt, 0, 0);
      this.serving.left -= dt;
      if (this.serving.left <= 0) { const p = this.serving.place; this.serving = null; if (p.kind === 'shop') this.load(p); else this.hand(p); }
      return;
    }
    if (this.run && this.run.time < 0) input = { steer: 0, pedal: false, brake: false, drift: false, hop: false };
    b.step(dt, input, this.tower);
    this.collide();
    if (this.tower.trays.length) {
      const fallen = this.tower.step(dt, b.sideForce, b.forwardForce);
      if (fallen) this.emit({ type: 'drop', order: fallen });
    } else this.tower.step(dt, 0, 0);
    this.surroundings(dt);
    this.stops();

    if (!Number.isFinite(b.x + b.z + b.y + b.speed + b.heading)) { b.put(this.safe.x, this.safe.z, this.safe.heading); }
    if ((this.safeRest -= dt) < 0 && b.spot && b.spot.edge < 0) { this.safeRest = 1; this.safe = { x: b.x, z: b.z, heading: b.heading }; }
  }

  private surroundings(dt: number) {
    const b = this.bike;
    for (const e of b.events) {
      if (e.type === 'hop') this.emit({ type: 'hop' });
      else if (e.type === 'kerb') this.emit({ type: 'kerb' });
      else if (e.type === 'drift') this.score('Drift', e.points);
      else {
        this.emit({ type: 'land', impact: e.impact });
        if (this.jobs.some((o) => o.kind === 'fragile' && o.state === 'carry')) this.tower.knock(0.11 * e.impact);
        if (e.air > 1.02) this.score(e.air > 1.35 ? 'Huge air' : 'Big air', Math.round(e.air * 25) * 10);
      }
    }
    b.events = [];
    this.wetRest -= dt;
    if (!b.airborne && b.speed > 5 && this.wetRest < 0 && this.town.puddleAt(b.x, b.z)) { this.wetRest = 0.35; this.emit({ type: 'splash' }); }
    if (!b.airborne && b.speed > 5 && b.spot) for (const c of this.bumpsNear(b.spot.road)) {
      if (Math.abs(b.spot.s - c.s!) > 0.7 || b.spot.edge > 0) { if (Math.abs(b.spot.s - c.s!) > 4) this.bumped.delete(c); continue; }
      if (this.bumped.has(c)) continue;
      this.bumped.add(c);
      this.knock((this.rnd() < 0.5 ? -1 : 1) * b.speed * 0.045, b.speed * 0.03);
      this.emit({ type: 'bump' });
    }
    for (const t of this.toppled) t.left -= dt;
    for (const t of this.toppled.filter((q) => q.left <= 0)) {
      // Stand things up again only once the rider is well away.
      if (Math.hypot(t.prop.x - b.x, t.prop.z - b.z) < 40) { t.left = 3; continue; }
      if (t.prop.down) { t.prop.down = 0; this.emit({ type: 'stand', prop: t.prop }); }
      this.bumped.delete(t.prop);
      this.toppled.splice(this.toppled.indexOf(t), 1);
    }
    this.town.cats.forEach((c, i) => {
      if (this.save.cats.includes(i) || Math.hypot(c.x - b.x, c.z - b.z) > 2.4) return;
      this.save.cats.push(i);
      this.pay(500);
      this.emit({ type: 'cat', found: this.save.cats.length });
    });
  }
  private bumpIndex: Map<unknown, Prop[]> | null = null;
  private bumpsNear(road: unknown) {
    if (!this.bumpIndex) {
      this.bumpIndex = new Map();
      for (const p of this.town.props) if (p.kind === 'bump') this.bumpIndex.set(p.road, [...(this.bumpIndex.get(p.road) ?? []), p]);
    }
    return this.bumpIndex.get(road) ?? [];
  }

  private stops() {
    const b = this.bike;
    this.prompt = null;
    this.full = false;
    if (this.waypoint && !this.run && Math.hypot(this.waypoint.x - b.x, this.waypoint.z - b.z) < 14) this.waypoint = null;
    if (Math.abs(b.speed) > STOPPED || b.airborne || this.run) return;
    for (const p of this.town.places) {
      if (Math.hypot(p.x - b.x, p.z - b.z) > ZONE) continue;
      const load = p.kind === 'shop' && this.jobs.some((o) => o.state === 'pickup' && o.shop === p && (!this.tower.trays.length || this.tower.trays.length + o.trays <= MAX_TRAYS));
      const hand = p.kind === 'door' && this.jobs.some((o) => o.state === 'carry' && o.door === p);
      if (load || hand) { this.serving = { place: p, left: HANDOVER }; b.speed = 0; return; }
      if (p.kind === 'shop' && this.jobs.some((o) => o.state === 'pickup' && o.shop === p)) this.full = true;
      if (p.kind !== 'shop' && p.kind !== 'door') this.prompt = p;
    }
  }

  /** 1 at noon, 0 at night. */
  get daylight() { return smooth(0.2, 0.3, this.clock) * (1 - smooth(0.68, 0.8, this.clock)); }
}
