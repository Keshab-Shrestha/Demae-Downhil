import type { RoadSpot } from './roads';
import type { Tower } from './tower';
import { clamp, turn } from './util';

export interface Input { steer: number; pedal: boolean; brake: boolean; drift: boolean; hop: boolean }

/** What the wheels are on. The town answers these; tests can answer with a plain slope. */
export interface Surface {
  height(x: number, z: number): number;
  road(x: number, z: number): RoadSpot | null;
  /** 1 is dry road. Puddles and rain are lower. */
  grip(x: number, z: number): number;
}
export interface Tuning { brake: number; grip: number; motor: number }
export type BikeEvent = { type: 'hop' } | { type: 'land'; impact: number; air: number } | { type: 'drift'; points: number } | { type: 'kerb' };

export const GRAVITY = 9.8;
export const HOP_SPEED = 4.6;

/** The bicycle. Every number that shapes the ride is the one approved in v0.1. */
export class Bike {
  x = 0; z = 0; y = 0;
  /** 0 faces north (-z) and grows clockwise. */
  heading = 0;
  speed = 0;
  /** Vertical speed while in the air. */
  climb = 0;
  airborne = false;
  steer = 0;
  slide = 0;
  sideForce = 0;
  forwardForce = 0;
  slope = 0;
  spot: RoadSpot | null = null;
  tuning: Tuning = { brake: 1, grip: 1, motor: 1 };
  events: BikeEvent[] = [];
  private walkBack = false;
  private brakeHeld = false;
  private hopHeld = false;
  private slideScore = 0;
  private airTime = 0;
  private stepTravel = 0;
  private onKerb = false;
  private seed = 7;

  constructor(private readonly surface: Surface) {}

  get height() { return Math.max(0, this.y - this.surface.height(this.x, this.z)); }

  put(x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.y = this.surface.height(x, z);
    this.speed = this.climb = this.steer = this.slide = this.sideForce = 0;
    this.airborne = false;
    this.spot = this.surface.road(x, z);
    this.onKerb = !!this.spot && this.spot.edge > 0;
  }

  private random() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  step(dt: number, input: Input, tower: Tower) {
    const spot = (this.spot = this.surface.road(this.x, this.z));
    const grounded = !this.airborne;
    const dirX = Math.sin(this.heading), dirZ = -Math.cos(this.heading);
    const reach = 1.4;
    this.slope = (this.surface.height(this.x - dirX * reach, this.z - dirZ * reach) - this.surface.height(this.x + dirX * reach, this.z + dirZ * reach)) / (2 * reach);

    const wanted = clamp(input.steer, -1, 1);
    this.steer += (wanted - this.steer) * Math.min(1, dt * (wanted === 0 ? 9 : 6));

    // Sliding holds a much tighter line but bleeds speed and throws the stack around.
    const sliding = grounded && input.drift && Math.abs(wanted) > 0.1 && this.speed > 6;
    this.slide += ((sliding ? 1 : 0) - this.slide) * Math.min(1, dt * 6);
    if (sliding) this.slideScore += dt * this.speed * 7;
    else if (this.slideScore > 0) {
      if (this.slideScore > 40) this.events.push({ type: 'drift', points: Math.round(this.slideScore / 10) * 10 });
      this.slideScore = 0;
    }

    if (input.brake && !this.brakeHeld && this.speed < 0.3) this.walkBack = true;
    if (!input.brake) this.walkBack = false;
    this.brakeHeld = input.brake;
    let accel = 0;
    if (this.walkBack) accel = (-1.6 - this.speed) * 4;
    else if (grounded) {
      const drag = input.pedal ? 0.0019 : 0.0032;
      const pull = GRAVITY * Math.sin(Math.atan(this.slope));
      accel = pull - 0.15 - drag * this.speed * this.speed - this.slide * 1.8;
      if (input.pedal) accel += 2.6 * this.tuning.motor * clamp((13 - this.speed) / 6, 0, 1);
      if (input.brake) accel -= 6.2 * this.tuning.brake;
      // Grass and gravel are slow going, but never a trap.
      if (spot ? spot.edge > spot.road.pavement + 0.6 : true) accel -= clamp(this.speed - 3.5, 0, 6) * 0.9;
    }
    const before = this.speed;
    this.speed += accel * dt;
    if (!this.walkBack) this.speed = Math.max(0, this.speed);
    this.forwardForce = (this.speed - before) / dt;

    // Turning, limited by tyre grip, with a light pull along the road.
    const grip = (6 + 4.5 * this.slide) * this.tuning.grip * this.surface.grip(this.x, this.z);
    const maxYaw = Math.min(1.5, grip / Math.max(this.speed, 3)) * clamp(Math.abs(this.speed) / 2, 0, 1);
    let roadYaw = 0, psi = 0;
    if (spot && spot.edge < 1 && spot.junction > 9) {
      const along = turn(spot.heading, this.heading);
      const forwards = Math.abs(along) < Math.PI / 2;
      psi = forwards ? along : turn(spot.heading + Math.PI, this.heading);
      if (Math.abs(psi) < 0.6) roadYaw = spot.curvature * this.speed * (forwards ? 1 : -1);
      else psi = 0;
    }
    const yaw = grounded ? clamp(this.steer * maxYaw + roadYaw * 0.5, -maxYaw * 1.15, maxYaw * 1.15) : 0;
    this.sideForce = yaw * this.speed;
    this.heading += yaw * dt;
    if (Math.abs(wanted) < 0.05 && grounded) this.heading -= psi * Math.min(1, dt * 1.3);
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z -= Math.cos(this.heading) * this.speed * dt;

    // Ground, hops and jumps.
    const floor = this.surface.height(this.x, this.z);
    if (this.airborne) {
      this.climb -= GRAVITY * dt;
      this.y += this.climb * dt;
      this.airTime += dt;
      if (this.y <= floor) {
        const impact = Math.max(0, -(this.climb + this.speed * this.slope));
        this.y = floor;
        this.climb = 0;
        this.airborne = false;
        const lean = Math.sign(tower.side || this.steer || 1);
        tower.knock(lean * impact * 0.11, impact * 0.05);
        this.events.push({ type: 'land', impact, air: this.airTime });
      }
    } else {
      const rise = clamp((floor - this.y) / dt, -12, 9);
      this.airTime = 0;
      if (input.hop && !this.hopHeld && this.speed > 2) {
        this.airborne = true;
        this.climb = -this.slope * this.speed + HOP_SPEED;
        this.events.push({ type: 'hop' });
      } else if (this.climb > 1.8 && this.climb - rise > 1.5) {
        // The ground dropped away at the lip of a ramp.
        this.airborne = true;
        this.y += this.climb * dt;
      } else {
        this.y = floor;
        this.climb = rise;
      }
    }
    this.hopHeld = input.hop;

    if (grounded && !this.airborne && spot) {
      // Stone steps rattle the stack once per step, harder at speed.
      if (spot.road.kind === 'steps' && spot.edge < 0 && spot.junction > 12) {
        this.stepTravel += Math.abs(this.speed) * dt;
        if (this.stepTravel > 1.2) {
          this.stepTravel = 0;
          const force = 0.05 * Math.min(this.speed, 18);
          tower.knock((this.random() * 2 - 1) * force, (this.random() * 2 - 1) * force * 0.6);
        }
      }
      const up = spot.edge > 0;
      if (up !== this.onKerb && spot.road.kind !== 'arcade' && spot.junction > 8) {
        const jolt = Math.min(this.speed, 14) * 0.022;
        tower.knock((this.random() < 0.5 ? -1 : 1) * jolt, jolt * 0.7);
        if (this.speed > 4) this.events.push({ type: 'kerb' });
      }
      this.onKerb = up;
    }
  }
}
