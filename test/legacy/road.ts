import { CatmullRomCurve3, Vector3 } from 'three';

export type StreetId = 'hill' | 'main' | 'stairs' | 'harbour';

/** Where a street hands over to the next one. `offset` is the next centre line's lateral position, in metres. */
export interface Link { to: StreetId; offset: number }

interface StreetSpec {
  id: StreetId;
  name: string;
  points: [number, number, number][];
  width: (s: number, length: number) => number;
  links: Link[];
  steps?: [number, number][];
}

/** One sample of the centre line. Heading 0 faces -Z and grows when turning right. */
export interface Frame { pos: Vector3; heading: number; curvature: number; slope: number }

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Street {
  readonly id: StreetId;
  readonly name: string;
  readonly links: Link[];
  readonly steps: [number, number][];
  readonly length: number;
  readonly frames: Frame[] = [];
  private readonly spacing: number;
  private readonly widthFn: StreetSpec['width'];

  constructor(spec: StreetSpec) {
    this.id = spec.id;
    this.name = spec.name;
    this.links = spec.links;
    this.steps = spec.steps ?? [];
    this.widthFn = spec.width;
    const curve = new CatmullRomCurve3(spec.points.map((p) => new Vector3(...p)), false, 'centripetal');
    curve.arcLengthDivisions = 2000;
    this.length = curve.getLength();
    const count = Math.round(this.length);
    this.spacing = this.length / count;
    for (let i = 0; i <= count; i++) {
      const t = curve.getTangentAt(i / count);
      this.frames.push({
        pos: curve.getPointAt(i / count),
        heading: Math.atan2(t.x, -t.z),
        curvature: 0,
        slope: -t.y,
      });
    }
    // Smooth curvature over a few metres so steering forces do not spike.
    const reach = 4;
    for (let i = 0; i <= count; i++) {
      const a = Math.max(0, i - reach);
      const b = Math.min(count, i + reach);
      this.frames[i].curvature =
        angleDelta(this.frames[a].heading, this.frames[b].heading) / ((b - a) * this.spacing);
    }
  }

  width(s: number) { return this.widthFn(s, this.length); }

  onSteps(s: number) { return this.steps.some(([a, b]) => s >= a && s <= b); }

  at(s: number): Frame {
    const x = Math.min(Math.max(s / this.spacing, 0), this.frames.length - 1);
    const i = Math.min(Math.floor(x), this.frames.length - 2);
    const f = x - i;
    const a = this.frames[i];
    const b = this.frames[i + 1];
    return {
      pos: a.pos.clone().lerp(b.pos, f),
      heading: a.heading + angleDelta(a.heading, b.heading) * f,
      curvature: a.curvature + (b.curvature - a.curvature) * f,
      slope: a.slope + (b.slope - a.slope) * f,
    };
  }

  /** World position of a point `d` metres right of the centre line. */
  place(s: number, d: number, height = 0): Vector3 {
    const f = this.at(s);
    return f.pos.add(new Vector3(Math.cos(f.heading) * d, height, Math.sin(f.heading) * d));
  }
}

const ease = (x: number) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };
export const FORK_OFFSET = 4;

const specs: StreetSpec[] = [
  {
    id: 'hill', name: 'Shop hill',
    points: [[0, 112, 0], [0, 110, -30], [0, 106, -80], [30, 100, -140], [38, 94, -200], [5, 87, -265],
      [-25, 81, -325], [-20, 75, -385], [-20, 72, -420], [-20, 70, -450]],
    width: (s, len) => 9 + 5 * ease((s - (len - 70)) / 50),
    links: [{ to: 'main', offset: -FORK_OFFSET }, { to: 'stairs', offset: FORK_OFFSET }],
  },
  {
    id: 'main', name: 'Main road',
    points: [[-24, 70, -450], [-24, 68.5, -470], [-26, 67, -490], [-60, 62, -530], [-115, 57, -555],
      [-140, 53, -600], [-110, 47, -640], [-75, 42, -665], [-50, 37, -700], [-27, 32.5, -740],
      [-24, 30.2, -760], [-24, 28, -780]],
    width: () => 7,
    links: [{ to: 'harbour', offset: FORK_OFFSET }],
  },
  {
    id: 'stairs', name: 'Temple steps',
    points: [[-16, 70, -450], [-16, 67.8, -470], [-16, 65, -490], [-4, 58, -540], [8, 50, -600],
      [4, 42, -660], [-12, 34, -720], [-16, 30.2, -760], [-16, 28, -780]],
    width: () => 5,
    links: [{ to: 'harbour', offset: -FORK_OFFSET }],
    steps: [[80, 135], [195, 250]],
  },
  {
    id: 'harbour', name: 'Harbour street',
    points: [[-20, 28, -780], [-20, 26, -800], [-10, 22, -850], [25, 17, -900], [40, 12, -960],
      [15, 8, -1020], [-5, 5, -1070], [-5, 3.8, -1110], [-5, 3, -1150]],
    width: (s) => 14 - 5 * ease((s - 20) / 50),
    links: [],
  },
];

export type Network = Record<StreetId, Street>;
export const network = Object.fromEntries(specs.map((s) => [s.id, new Street(s)])) as Network;

/** Riding distance from one place to another, or null when it is behind or on a branch not taken. */
export function routeDistance(from: StreetId, s: number, to: StreetId, target: number): number | null {
  if (from === to) return target - s;
  const street = network[from];
  let best: number | null = null;
  for (const link of street.links) {
    const rest = routeDistance(link.to, 0, to, target);
    if (rest !== null && (best === null || rest < best)) best = rest;
  }
  return best === null ? null : best + street.length - s;
}
