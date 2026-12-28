/**
 * The stack of trays on the rider's shoulder: a damped spring that tips sideways and forwards.
 * A taller stack is softer, swings slower and tips further for the same push.
 */
export const TIP_LIMIT = 0.5;
const GRACE = 0.7;

export class Tower {
  /** Order id of each tray, bottom first. */
  trays: string[];
  side = 0;
  front = 0;
  /** Below 1 the stack takes less of every push. Set by the steadier-tray upgrade. */
  steady = 1;
  private sideRate = 0;
  private frontRate = 0;
  private grace = 0;

  constructor(trays: string[]) { this.trays = [...trays]; }

  get tilt() { return Math.hypot(this.side, this.front); }
  /** 0 is steady, 1 is falling. */
  get danger() { return this.trays.length ? Math.min(this.tilt / TIP_LIMIT, 1) : 0; }

  count(order: string) { return this.trays.filter((t) => t === order).length; }

  unload(order: string) {
    const n = this.count(order);
    this.trays = this.trays.filter((t) => t !== order);
    return n;
  }

  /** A sudden knock, in radians per second. Taller stacks feel more of it. */
  knock(side: number, front = 0) {
    const scale = (0.55 + 0.11 * this.trays.length) * this.steady;
    this.sideRate += side * scale;
    this.frontRate += front * scale;
  }

  /** Returns the order id of a tray that fell, if any. Accelerations are in m/s², right and forward positive. */
  step(dt: number, right: number, forward: number): string | null {
    const n = this.trays.length;
    if (!n) { this.side = this.front = this.sideRate = this.frontRate = 0; return null; }
    const stiffness = 26 / (1 + 0.28 * n);
    const damping = 2 * 0.2 * Math.sqrt(stiffness);
    const push = (0.22 + 0.03 * n) * this.steady;
    this.sideRate += (-stiffness * this.side - damping * this.sideRate - push * right) * dt;
    this.frontRate += (-stiffness * this.front - damping * this.frontRate - push * forward) * dt;
    this.side += this.sideRate * dt;
    this.front += this.frontRate * dt;
    this.grace = Math.max(0, this.grace - dt);
    if (this.tilt < TIP_LIMIT) return null;
    if (this.grace > 0) {
      const back = TIP_LIMIT / this.tilt;
      this.side *= back; this.front *= back;
      this.sideRate *= 0.5; this.frontRate *= 0.5;
      return null;
    }
    // The top tray goes and takes most of the swing with it.
    this.grace = GRACE;
    this.side *= 0.55; this.front *= 0.55;
    this.sideRate *= 0.2; this.frontRate *= 0.2;
    return this.trays.pop()!;
  }
}
