import { clamp, lerp, noise, random, smooth, turn } from './util';

/** The town is a square centred on 0, 0. North (-z) is the hilltop, south (+z) is the sea. */
export const HALF_SIZE = 850;
export const CELL = 2;
const N = (HALF_SIZE * 2) / CELL + 1;
export const BOUNDS = { x: 775, north: -745, south: 583 };
export const RAIL_Z = 385;
export const RAIL_Y = 5.4;

export type RoadClass = 'main' | 'lane' | 'steps' | 'arcade';
export type District = 'shrine' | 'lanes' | 'arcade' | 'tea' | 'harbour';
export const HALF_WIDTH: Record<RoadClass, number> = { main: 4.5, lane: 3.5, steps: 2.5, arcade: 4 };
export const PAVEMENT: Record<RoadClass, number> = { main: 1.9, lane: 0.9, steps: 0.5, arcade: 2 };

export interface Node { id: string; x: number; z: number; y: number; edges: Edge[] }
export interface Point { x: number; z: number; y: number; heading: number; curvature: number }
export interface Edge { index: number; a: Node; b: Node; kind: RoadClass; half: number; pavement: number; length: number; points: Point[] }
/** Where a place lies on the nearest road. `edge` is the distance to the kerb, negative on the road. */
export interface RoadSpot { road: Edge; s: number; d: number; edge: number; heading: number; curvature: number; junction: number }

const NODES: Record<string, [number, number]> = {
  h1: [-620, 470], h2: [-380, 495], h3: [-140, 480], h4: [100, 495], h5: [340, 480], h6: [600, 455],
  q1: [-150, 560], q2: [110, 562],
  l1: [-640, 295], l2: [-400, 305], l3: [-150, 298], l4: [90, 306], l5: [330, 296], l6: [620, 270],
  m1: [-560, 140], m2: [-330, 150], m3: [-110, 160], m4: [130, 150], m5: [390, 130], m6: [650, 90],
  a1: [-420, -5], a2: [-220, 5], a3: [-20, 0], a4: [180, -8], a5: [420, -40],
  b1: [-470, -120], b2: [-235, -110], b3: [-20, -112], b4: [195, -122],
  u1: [-640, -200], u2: [-390, -270], u3: [-130, -262], u4: [90, -285], u5: [330, -250], u6: [630, -190],
  v1: [-540, -420], v2: [-265, -430], v3: [0, -425], v4: [245, -440], v5: [540, -400],
  t1: [-370, -590], t2: [-110, -610], t3: [125, -615], t4: [390, -585],
};
const EDGES: [string, string, RoadClass, [number, number][]?][] = [
  ['h1', 'h2', 'main'], ['h2', 'h3', 'main'], ['h3', 'h4', 'main'], ['h4', 'h5', 'main'], ['h5', 'h6', 'main'],
  ['h2', 'q1', 'lane', [[-330, 552]]], ['q1', 'h3', 'lane'], ['q1', 'q2', 'lane'], ['q2', 'h4', 'lane'], ['q2', 'h5', 'lane', [[290, 552]]],
  ['h1', 'l1', 'main'], ['h2', 'l2', 'main'], ['h4', 'l4', 'main'], ['h6', 'l6', 'main'],
  ['l1', 'l2', 'main'], ['l2', 'l3', 'main'], ['l3', 'l4', 'main'], ['l4', 'l5', 'main'], ['l5', 'l6', 'main'],
  ['l1', 'm1', 'lane'], ['l2', 'm2', 'steps'], ['l3', 'm3', 'main'], ['l4', 'm4', 'steps'], ['l5', 'm5', 'lane'], ['l6', 'm6', 'main'],
  ['m1', 'm2', 'lane'], ['m2', 'm3', 'lane'], ['m3', 'm4', 'main'], ['m4', 'm5', 'lane'], ['m5', 'm6', 'lane'],
  ['m1', 'a1', 'lane'], ['m2', 'a2', 'lane'], ['m3', 'a3', 'main'], ['m4', 'a4', 'steps'], ['m5', 'a5', 'main'],
  ['a1', 'a2', 'main'], ['a2', 'a3', 'arcade'], ['a3', 'a4', 'arcade'], ['a4', 'a5', 'main'],
  ['b1', 'b2', 'lane'], ['b2', 'b3', 'lane'], ['b3', 'b4', 'lane'], ['a1', 'b1', 'lane'], ['a2', 'b2', 'lane'], ['a3', 'b3', 'arcade'], ['a4', 'b4', 'lane'], ['b4', 'a5', 'lane'],
  ['m6', 'u6', 'main', [[705, -50]]], ['b1', 'u1', 'lane'], ['b1', 'u2', 'steps'], ['b2', 'u3', 'main', [[-205, -190]]], ['b4', 'u4', 'steps'], ['b4', 'u5', 'main', [[290, -170]]], ['a5', 'u6', 'lane'],
  ['u1', 'u2', 'lane'], ['u2', 'u3', 'main'], ['u3', 'u4', 'main'], ['u4', 'u5', 'main'], ['u5', 'u6', 'main'],
  ['u1', 'v1', 'main', [[-650, -330]]], ['u2', 'v2', 'steps'], ['u3', 'v3', 'main', [[-45, -335]]], ['u5', 'v4', 'lane', [[320, -350]]], ['u6', 'v5', 'main', [[640, -310]]],
  ['v1', 'v2', 'main'], ['v2', 'v3', 'main'], ['v3', 'v4', 'main'], ['v4', 'v5', 'main'],
  ['v1', 't1', 'lane', [[-490, -530]]], ['v2', 't1', 'main'], ['v3', 't2', 'steps'], ['v3', 't3', 'lane'], ['v4', 't4', 'main', [[350, -500]]], ['v5', 't4', 'lane'],
  ['t1', 't2', 'main'], ['t2', 't3', 'main'], ['t3', 't4', 'main'],
];

const PROFILE: [number, number][] = [
  [-1000, 150], [-760, 106], [-640, 93], [-520, 89], [-440, 83], [-250, 57], [-110, 40], [60, 35], [140, 27], [300, 11], [345, 6.2],
  [364, RAIL_Y], [408, RAIL_Y], [440, 4.2], [575, 2.8], [592, 2.4], [604, -5], [900, -9],
];
function profile(z: number) {
  if (z <= PROFILE[0][0]) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) {
    const [z1, y1] = PROFILE[i];
    if (z > z1) continue;
    const [z0, y0] = PROFILE[i - 1];
    return lerp(y0, y1, (z - z0) / (z1 - z0));
  }
  return PROFILE[PROFILE.length - 1][1];
}
/** The land before any road is cut into it. Mountains close the town in on three sides. */
export function natural(x: number, z: number) {
  const inland = smooth(345, 240, z);
  const bent = z + 22 * inland * noise(x / 230 + 3.1, 0.5);
  let y = (profile(bent - 14) + 2 * profile(bent) + profile(bent + 14)) / 4;
  if (z > 340) y = profile(z);
  y += inland * (4.5 * noise(x / 170, z / 170) + 1.2 * noise(x / 60 + 9, z / 60));
  const out = Math.max(Math.abs(x) - 770, -735 - z, 0);
  if (out > 0) {
    const land = smooth(640, 520, z);
    y += land * out * (0.55 + 0.3 * noise(x / 190 + 5, z / 190)) * smooth(0, 120, out) + land * 26 * smooth(30, 300, out) * noise(x / 110, z / 110);
  }
  return y;
}

export function districtAt(x: number, z: number): District {
  if (z > 345) return 'harbour';
  if (z < -500) return 'shrine';
  if (x > 270 && z > -500) return 'tea';
  if (z < 75 && z > -175 && x > -300) return 'arcade';
  if (z < -345 && x > -200) return 'shrine';
  return 'lanes';
}

/** Evenly spaced points of a smooth curve through the given ones. */
function curve(through: [number, number][]): [number, number][] {
  const fine: [number, number][] = [];
  const p = (i: number) => through[clamp(i, 0, through.length - 1)];
  for (let i = 0; i < through.length - 1; i++) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    for (let k = 0; k < 60; k++) {
      const t = k / 60;
      const at = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      fine.push([at(0), at(1)]);
    }
  }
  fine.push(through[through.length - 1]);
  const run = [0];
  for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = run[run.length - 1];
  const count = Math.round(total);
  const out: [number, number][] = [];
  let j = 0;
  for (let i = 0; i <= count; i++) {
    const want = (total * i) / count;
    while (j < run.length - 2 && run[j + 1] < want) j++;
    const t = (want - run[j]) / Math.max(run[j + 1] - run[j], 1e-6);
    out.push([lerp(fine[j][0], fine[j + 1][0], t), lerp(fine[j][1], fine[j + 1][1], t)]);
  }
  return out;
}

export class Roads {
  readonly nodes: Record<string, Node> = {};
  readonly edges: Edge[] = [];
  readonly height = new Float32Array(N * N);
  /** Distance from the nearest kerb, negative on the road. */
  readonly kerb = new Float32Array(N * N).fill(99);
  private readonly owner = new Int32Array(N * N).fill(-1);

  constructor() {
    for (const [id, [x, z]] of Object.entries(NODES)) this.nodes[id] = { id, x, z, y: natural(x, z), edges: [] };
    const r = random(41);
    for (const [from, to, kind, via] of EDGES) {
      const a = this.nodes[from], b = this.nodes[to];
      const span = Math.hypot(b.x - a.x, b.z - a.z);
      const through: [number, number][] = [[a.x, a.z]];
      if (via) through.push(...via);
      else if (kind !== 'steps' && kind !== 'arcade') {
        // A gentle S keeps long roads from looking ruled.
        const sway = Math.min(span * 0.075, 20) * (r() < 0.5 ? -1 : 1);
        for (const [t, k] of [[0.3, 1], [0.7, -0.8]]) through.push([lerp(a.x, b.x, t) - ((b.z - a.z) / span) * sway * k, lerp(a.z, b.z, t) + ((b.x - a.x) / span) * sway * k]);
      }
      through.push([b.x, b.z]);
      const flat = curve(through);
      const edge: Edge = { index: this.edges.length, a, b, kind, half: HALF_WIDTH[kind], pavement: PAVEMENT[kind], length: flat.length - 1, points: [] };
      let ys = flat.map(([x, z]) => natural(x, z));
      for (let pass = 0; pass < 3; pass++) ys = ys.map((_, i) => {
        let sum = 0, n = 0;
        for (let k = Math.max(0, i - 14); k <= Math.min(ys.length - 1, i + 14); k++) { sum += ys[k]; n++; }
        return sum / n;
      });
      const reach = Math.min(60, edge.length / 2);
      const [da, db] = [a.y - ys[0], b.y - ys[ys.length - 1]];
      flat.forEach(([x, z], i) => {
        const y = ys[i] + da * smooth(reach, 5, i) + db * smooth(reach, 5, edge.length - i);
        edge.points.push({ x, z, y, heading: 0, curvature: 0 });
      });
      edge.points.forEach((p, i) => {
        const q = edge.points[Math.max(0, i - 1)], n = edge.points[Math.min(edge.length, i + 1)];
        p.heading = Math.atan2(n.x - q.x, -(n.z - q.z));
      });
      edge.points.forEach((p, i) => {
        const i0 = Math.max(0, i - 4), i1 = Math.min(edge.length, i + 4);
        p.curvature = turn(edge.points[i0].heading, edge.points[i1].heading) / (i1 - i0);
      });
      a.edges.push(edge);
      b.edges.push(edge);
      this.edges.push(edge);
    }
    this.cut();
  }

  /** Presses the roads and the railway into the land. */
  private cut() {
    const weight = new Float64Array(N * N), sum = new Float64Array(N * N);
    const REACH = 17;
    const stamp = (x: number, z: number, y: number, half: number, id: number) => {
      const i0 = Math.max(0, Math.ceil((x - REACH + HALF_SIZE) / CELL)), i1 = Math.min(N - 1, Math.floor((x + REACH + HALF_SIZE) / CELL));
      const j0 = Math.max(0, Math.ceil((z - REACH + HALF_SIZE) / CELL)), j1 = Math.min(N - 1, Math.floor((z + REACH + HALF_SIZE) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const q = (i * CELL - HALF_SIZE - x) ** 2 + (j * CELL - HALF_SIZE - z) ** 2;
        if (q > REACH * REACH) continue;
        const k = j * N + i, w = 1 / (0.5 + q) ** 2;
        weight[k] += w;
        sum[k] += w * y;
        const d = Math.sqrt(q) - half;
        if (d < this.kerb[k]) { this.kerb[k] = d; this.owner[k] = id; }
      }
    };
    for (const e of this.edges) e.points.forEach((p, i) => stamp(p.x, p.z, p.y, e.half, e.index * 4096 + i));
    const track = new Float32Array(N * N).fill(99);
    const j0 = Math.floor((RAIL_Z - 10 + HALF_SIZE) / CELL);
    for (let j = j0; j < j0 + 11; j++) for (let i = 0; i < N; i++) track[j * N + i] = Math.abs(j * CELL - HALF_SIZE - RAIL_Z) - 2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const land = natural(i * CELL - HALF_SIZE, j * CELL - HALF_SIZE);
      let y = weight[k] ? lerp(sum[k] / weight[k], land, smooth(2.5, 11.5, this.kerb[k])) : land;
      if (track[k] < 6) y = lerp(RAIL_Y, y, smooth(1, 6, track[k]));
      this.height[k] = y;
    }
  }

  private sample(field: Float32Array, x: number, z: number) {
    const u = clamp((x + HALF_SIZE) / CELL, 0, N - 1.001), v = clamp((z + HALF_SIZE) / CELL, 0, N - 1.001);
    const i = Math.floor(u), j = Math.floor(v), k = j * N + i;
    return lerp(lerp(field[k], field[k + 1], u - i), lerp(field[k + N], field[k + N + 1], u - i), v - j);
  }
  ground(x: number, z: number) { return this.sample(this.height, x, z); }
  kerbDistance(x: number, z: number) { return this.sample(this.kerb, x, z); }

  /** The nearest road, if one is within about 15 metres. */
  spot(x: number, z: number): RoadSpot | null {
    const i = clamp(Math.round((x + HALF_SIZE) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF_SIZE) / CELL), 0, N - 1);
    const id = this.owner[j * N + i];
    if (id < 0) return null;
    const road = this.edges[id >> 12];
    let k = id & 4095, best = Infinity;
    for (let n = Math.max(0, k - 3), end = Math.min(road.length, k + 3); n <= end; n++) {
      const q = (road.points[n].x - x) ** 2 + (road.points[n].z - z) ** 2;
      if (q < best) { best = q; k = n; }
    }
    const p = road.points[k];
    const dx = x - p.x, dz = z - p.z;
    const s = clamp(k + dx * Math.sin(p.heading) - dz * Math.cos(p.heading), 0, road.length);
    const d = dx * Math.cos(p.heading) + dz * Math.sin(p.heading);
    return { road, s, d, edge: Math.max(Math.sqrt(best), Math.abs(d)) - road.half, heading: p.heading, curvature: p.curvature, junction: Math.min(s, road.length - s) };
  }

  /** A place on a road, `d` metres right of its centre line. */
  place(road: Edge, s: number, d = 0) {
    const f = clamp(s, 0, road.length), i = Math.min(Math.floor(f), road.length - 1), t = f - i;
    const p = road.points[i], q = road.points[i + 1];
    const heading = p.heading + turn(p.heading, q.heading) * t;
    const x = lerp(p.x, q.x, t) + Math.cos(heading) * d, z = lerp(p.z, q.z, t) + Math.sin(heading) * d;
    return { x, z, y: this.ground(x, z), heading, curvature: lerp(p.curvature, q.curvature, t) };
  }

  /** Shortest way by road from one place to another, as points about 4 m apart. */
  route(x0: number, z0: number, x1: number, z1: number): { path: { x: number; z: number }[]; length: number } | null {
    const from = this.closest(x0, z0), to = this.closest(x1, z1);
    if (!from || !to) return null;
    const line = (e: Edge, a: number, b: number) => {
      const out: { x: number; z: number }[] = [];
      const step = a < b ? 4 : -4;
      for (let s = a; step > 0 ? s < b : s > b; s += step) out.push(this.place(e, s));
      out.push(this.place(e, b));
      return out;
    };
    let bestLength = from.road === to.road ? Math.abs(to.s - from.s) : Infinity;
    const cost = new Map<Node, number>([[from.road.a, from.s], [from.road.b, from.road.length - from.s]]);
    const back = new Map<Node, { node: Node; edge: Edge }>();
    const open = new Set<Node>([from.road.a, from.road.b]);
    const done = new Set<Node>();
    while (open.size) {
      let node: Node | null = null;
      for (const n of open) if (!node || cost.get(n)! < cost.get(node)!) node = n;
      open.delete(node!);
      done.add(node!);
      for (const e of node!.edges) {
        const next = e.a === node ? e.b : e.a;
        const c = cost.get(node!)! + e.length;
        if (!done.has(next) && c < (cost.get(next) ?? Infinity)) { cost.set(next, c); back.set(next, { node: node!, edge: e }); open.add(next); }
      }
    }
    let end: Node | null = null;
    for (const [n, rest] of [[to.road.a, to.s], [to.road.b, to.road.length - to.s]] as const) {
      const c = (cost.get(n) ?? Infinity) + rest;
      if (c < bestLength) { bestLength = c; end = n; }
    }
    if (!Number.isFinite(bestLength)) return null;
    if (!end) return { path: line(from.road, from.s, to.s), length: bestLength };
    const legs = [line(to.road, end === to.road.a ? 0 : to.road.length, to.s)];
    let node = end;
    for (let step = back.get(node); step; step = back.get(node)) {
      legs.unshift(line(step.edge, step.edge.a === step.node ? 0 : step.edge.length, step.edge.a === step.node ? step.edge.length : 0));
      node = step.node;
    }
    legs.unshift(line(from.road, from.s, node === from.road.a ? 0 : from.road.length));
    return { path: legs.flat(), length: bestLength };
  }

  /** Nearest road to anywhere, however far. */
  closest(x: number, z: number): { road: Edge; s: number } | null {
    const near = this.spot(x, z);
    if (near) return near;
    let best = Infinity, out: { road: Edge; s: number } | null = null;
    for (const road of this.edges) for (let s = 0; s <= road.length; s += 4) {
      const q = (road.points[s].x - x) ** 2 + (road.points[s].z - z) ** 2;
      if (q < best) { best = q; out = { road, s }; }
    }
    return out;
  }
}
