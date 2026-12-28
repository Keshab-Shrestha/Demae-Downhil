import { network, routeDistance, type Street, type StreetId } from './road';
import { Tower } from './tower';

export interface Input { steer: number; pedal: boolean; brake: boolean; drift: boolean; hop: boolean }

export interface OrderSpec {
  id: string; customer: string; japanese: string; dish: string; note: string;
  street: StreetId; s: number; side: 1 | -1; trays: number; patience: number; pay: number;
}
export interface Order extends OrderSpec {
  status: 'waiting' | 'delivered' | 'missed'; timeLeft: number; saved: number; earned: number; tip: number;
}
export interface Obstacle { kind: 'barrier' | 'van'; street: StreetId; s: number; d: number; halfWidth: number; halfLength: number }

/** Listed in riding order. */
export const ORDERS: OrderSpec[] = [
  { id: 'sato', customer: 'Grandmother Sato', japanese: '佐藤のおばあちゃん', dish: '2 × zaru soba', note: 'Patient. Tips well if nothing spills.',
    street: 'hill', s: 300, side: 1, trays: 2, patience: 75, pay: 1400 },
  { id: 'minato', customer: 'Fishing crew', japanese: '港の漁師たち', dish: '4 × tempura soba', note: 'Hungry. A big, wobbly order.',
    street: 'harbour', s: 315, side: -1, trays: 4, patience: 120, pay: 3200 },
];

export const OBSTACLES: Obstacle[] = [
  { kind: 'van', street: 'hill', s: 175, d: -3, halfWidth: 0.85, halfLength: 1.8 },
  { kind: 'barrier', street: 'hill', s: 385, d: 1, halfWidth: 2.2, halfLength: 0.25 },
  { kind: 'van', street: 'main', s: 60, d: 2.3, halfWidth: 0.85, halfLength: 1.8 },
  { kind: 'barrier', street: 'main', s: 330, d: 0, halfWidth: 3.5, halfLength: 0.25 },
  { kind: 'barrier', street: 'stairs', s: 165, d: 0, halfWidth: 2.5, halfLength: 0.25 },
  { kind: 'van', street: 'harbour', s: 95, d: 2.6, halfWidth: 0.85, halfLength: 1.8 },
  { kind: 'barrier', street: 'harbour', s: 215, d: -1, halfWidth: 2.4, halfLength: 0.25 },
];

export type SimEvent =
  | { type: 'score'; label: string; points: number }
  | { type: 'drop'; order: string }
  | { type: 'hit' } | { type: 'hop' } | { type: 'land'; impact: number }
  | { type: 'delivered'; order: Order } | { type: 'missed'; order: Order };

export const ZONE = 7;
/** Slow enough to hand over. Above walking-back speed, so backing up to a door works. */
const STOPPED = 1.8;
const MISSED_BY = 45;
const HANDOVER = 1.1;
const GRAVITY = 9.8;
const HOP_SPEED = 4.6;
const BARRIER_HEIGHT = 0.55;

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

export class Sim {
  street: Street = network.hill;
  s = 6;
  d = 0;
  speed = 0;
  /** Heading relative to the street, right positive. */
  psi = 0;
  height = 0;
  climb = 0;
  steer = 0;
  /** 0 to 1, how far the back wheel is sliding out. */
  slide = 0;
  sideForce = 0;
  time = 0;
  style = 0;
  dropped = 0;
  phase: 'riding' | 'handover' | 'done' = 'riding';
  serving: Order | null = null;
  readonly orders: Order[];
  readonly tower: Tower;

  private events: SimEvent[] = [];
  private handover = 0;
  private walkBack = false;
  private brakeHeld = false;
  private hopHeld = false;
  private slideScore = 0;
  private hitCooldown = 0;
  private stepTravel = 0;
  private seed = 7;
  private readonly passed = new Set<Obstacle>();

  constructor(orderIds: string[]) {
    this.orders = ORDERS.filter((o) => orderIds.includes(o.id))
      .map((o) => ({ ...o, status: 'waiting', timeLeft: o.patience, saved: 0, earned: 0, tip: 0 }));
    // First delivery goes on top of the stack.
    this.tower = new Tower([...this.orders].reverse().flatMap((o) => Array<string>(o.trays).fill(o.id)));
  }

  get next(): Order | null { return this.orders.find((o) => o.status === 'waiting') ?? null; }
  get airborne() { return this.height > 0 || this.climb > 0; }
  get earnings() { return this.orders.reduce((sum, o) => sum + o.earned + o.tip, 0); }

  distanceTo(o: OrderSpec) { return routeDistance(this.street.id, this.s, o.street, o.s); }

  takeEvents() { const e = this.events; this.events = []; return e; }

  step(dt: number, input: Input) {
    if (this.phase === 'done') return;
    this.time += dt;
    for (const o of this.orders) if (o.status === 'waiting') o.timeLeft = Math.max(0, o.timeLeft - dt);

    if (this.phase === 'handover') {
      this.speed = 0;
      this.tower.step(dt, 0, 0);
      this.handover -= dt;
      if (this.handover <= 0) this.completeDelivery();
      return;
    }
    this.move(dt, input);
    this.checkObstacles();
    this.checkCustomers();
  }

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private score(label: string, points: number) {
    this.style += points;
    this.events.push({ type: 'score', label, points });
  }

  private move(dt: number, input: Input) {
    const f = this.street.at(this.s);
    const grounded = !this.airborne;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    const wanted = clamp(input.steer, -1, 1);
    this.steer += (wanted - this.steer) * Math.min(1, dt * (wanted === 0 ? 9 : 6));

    // Sliding holds a much tighter line but bleeds speed and throws the stack around.
    const sliding = grounded && input.drift && Math.abs(wanted) > 0.1 && this.speed > 6;
    this.slide += ((sliding ? 1 : 0) - this.slide) * Math.min(1, dt * 6);
    if (sliding) this.slideScore += dt * this.speed * 7;
    else if (this.slideScore > 0) {
      if (this.slideScore > 40) this.score('Drift', Math.round(this.slideScore / 10) * 10);
      this.slideScore = 0;
    }

    // Speed along the street.
    if (input.brake && !this.brakeHeld && this.speed < 0.3) this.walkBack = true;
    if (!input.brake) this.walkBack = false;
    this.brakeHeld = input.brake;
    let accel = 0;
    if (this.walkBack) {
      accel = (-1.6 - this.speed) * 4;
    } else if (grounded) {
      const drag = input.pedal ? 0.0019 : 0.0032;
      accel = GRAVITY * f.slope - 0.15 - drag * this.speed * this.speed - this.slide * 1.8;
      if (input.pedal) accel += 2.6 * clamp((13 - this.speed) / 6, 0, 1);
      if (input.brake) accel -= 6.2;
    }
    const before = this.speed;
    this.speed += accel * dt;
    if (!this.walkBack) this.speed = Math.max(0, this.speed);
    const forwardForce = (this.speed - before) / dt;

    // Turning, limited by tyre grip.
    const grip = 6 + 4.5 * this.slide;
    const maxYaw = Math.min(1.5, grip / Math.max(this.speed, 3)) * clamp(Math.abs(this.speed) / 2, 0, 1);
    const roadYaw = f.curvature * this.speed;
    const yaw = grounded ? clamp(this.steer * maxYaw + roadYaw * 0.5, -maxYaw * 1.15, maxYaw * 1.15) : 0;
    this.sideForce = yaw * this.speed;

    const ds = (this.speed * Math.cos(this.psi)) / Math.max(0.3, 1 - this.d * f.curvature);
    this.psi += (yaw - f.curvature * ds) * dt;
    if (Math.abs(wanted) < 0.05 && grounded) this.psi -= this.psi * Math.min(1, dt * 1.3);
    this.psi = clamp(this.psi, -0.9, 0.9);
    this.s = Math.max(0, this.s + ds * dt);
    this.d += this.speed * Math.sin(this.psi) * dt;

    // Hopping.
    if (input.hop && !this.hopHeld && grounded && this.speed > 2) {
      this.climb = HOP_SPEED;
      this.events.push({ type: 'hop' });
    }
    this.hopHeld = input.hop;
    if (this.climb !== 0 || this.height > 0) {
      this.climb -= GRAVITY * dt;
      this.height += this.climb * dt;
      if (this.height <= 0) {
        const impact = -this.climb;
        this.height = 0;
        this.climb = 0;
        const lean = Math.sign(this.tower.side || this.steer || 1);
        this.tower.knock(lean * impact * 0.11, impact * 0.05);
        this.events.push({ type: 'land', impact });
      }
    }

    // Stone steps rattle the stack once per step, harder at speed.
    if (this.street.onSteps(this.s) && !this.airborne) {
      this.stepTravel += Math.abs(this.speed) * dt;
      if (this.stepTravel > 1.2) {
        this.stepTravel = 0;
        const force = 0.05 * Math.min(this.speed, 18);
        this.tower.knock((this.random() * 2 - 1) * force, (this.random() * 2 - 1) * force * 0.6);
      }
    }

    // Kerbs.
    const edge = this.street.width(this.s) / 2 - 0.45;
    if (Math.abs(this.d) > edge) {
      const side = Math.sign(this.d);
      const into = Math.max(0, side * Math.sin(this.psi) * this.speed);
      this.d = side * edge;
      if (into > 0) {
        this.psi = -side * 0.04;
        if (into > 1.2) {
          this.speed = Math.max(0, this.speed - into * 0.9);
          this.tower.knock(side * Math.min(into, 6) * 0.22);
          if (this.hitCooldown === 0) { this.events.push({ type: 'hit' }); this.hitCooldown = 0.5; }
        }
      }
    }

    const fallen = this.tower.step(dt, this.sideForce, forwardForce);
    if (fallen) { this.dropped++; this.events.push({ type: 'drop', order: fallen }); }

    if (this.s >= this.street.length) this.changeStreet();
  }

  private changeStreet() {
    const { links, length } = this.street;
    if (!links.length) { this.finish(); return; }
    const link = links.reduce((a, b) => (Math.abs(b.offset - this.d) < Math.abs(a.offset - this.d) ? b : a));
    this.s -= length;
    this.d -= link.offset;
    this.street = network[link.to];
  }

  private checkObstacles() {
    for (const o of OBSTACLES) {
      if (o.street !== this.street.id || this.passed.has(o)) continue;
      const ahead = o.s - this.s;
      const gap = Math.abs(this.d - o.d) - o.halfWidth;
      if (ahead < -o.halfLength - 0.5) {
        this.passed.add(o);
        if (this.speed < 8) continue;
        if (o.kind === 'van' && gap < 1.3) this.score('Close one', 100);
        if (o.kind === 'barrier' && gap < 0.3) this.score('Over the barrier', 200);
        continue;
      }
      if (Math.abs(ahead) > o.halfLength + 0.5 || gap > 0.3) continue;
      if (o.kind === 'barrier' && this.height > BARRIER_HEIGHT) continue;
      this.passed.add(o);
      this.tower.knock(Math.sign(this.d - o.d || 1) * 0.9, 0.12 * this.speed);
      this.speed *= 0.3;
      if (o.kind === 'van') this.d = o.d + Math.sign(this.d - o.d || 1) * (o.halfWidth + 0.5);
      this.events.push({ type: 'hit' });
      this.hitCooldown = 0.5;
    }
  }

  private checkCustomers() {
    for (const o of this.orders) {
      if (o.status !== 'waiting') continue;
      const distance = this.distanceTo(o);
      if (distance === null || distance < -MISSED_BY) {
        o.status = 'missed';
        this.tower.unload(o.id);
        this.events.push({ type: 'missed', order: o });
        continue;
      }
      if (o.street === this.street.id && Math.abs(distance) < ZONE && Math.abs(this.speed) < STOPPED && !this.airborne) {
        this.phase = 'handover';
        this.handover = HANDOVER;
        this.serving = o;
        this.speed = 0;
        this.walkBack = false;
        return;
      }
    }
    if (!this.next) this.finish();
  }

  private completeDelivery() {
    const o = this.serving!;
    o.saved = this.tower.unload(o.id);
    o.status = 'delivered';
    const share = o.saved / o.trays;
    o.earned = Math.round((o.pay * share) / 10) * 10;
    // Hot food tips well; a spilled order only gets half the tip.
    const warmth = clamp((o.timeLeft / o.patience) * 1.6, 0, 1);
    o.tip = o.saved ? Math.round((o.pay * 0.5 * warmth * (share === 1 ? 1 : 0.5 * share)) / 10) * 10 : 0;
    this.serving = null;
    this.phase = 'riding';
    this.events.push({ type: 'delivered', order: o });
    if (!this.next) this.finish();
  }

  private finish() {
    for (const o of this.orders) {
      if (o.status !== 'waiting') continue;
      o.status = 'missed';
      this.events.push({ type: 'missed', order: o });
    }
    this.phase = 'done';
  }
}
