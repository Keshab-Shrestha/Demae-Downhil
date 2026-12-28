import type { Surface } from './bike';
import { BOUNDS, RAIL_Z, Roads, districtAt, type District, type Edge } from './roads';
import { Hash, clamp, noise, random, smooth } from './util';

export type Style = 'machiya' | 'house' | 'modern' | 'warehouse' | 'farm' | 'shrine' | 'station' | 'pagoda' | 'lighthouse';
/** `rot` turns the front (+z) towards the road, as three.js rotation.y does. */
export interface Building { x: number; z: number; y: number; base: number; rot: number; w: number; d: number; h: number; floors: number; style: Style; seed: number; sign?: string; poi?: string }
export type PropKind = 'pole' | 'lamp' | 'vending' | 'mailbox' | 'cone' | 'works' | 'crate' | 'van' | 'stall' | 'bump' | 'branch' | 'laundry' | 'rail' | 'bench' | 'lantern' | 'torii' | 'hydrangea' | 'boat' | 'tea' | 'planter';
export interface Prop { kind: PropKind; x: number; z: number; y: number; rot: number; size: number; seed: number; road?: Edge; s?: number; down?: number }
export type TreeKind = 'pine' | 'broad' | 'cedar' | 'maple' | 'bush';
export interface Tree { kind: TreeKind; x: number; z: number; y: number; scale: number; spin: number }
export interface Puddle { x: number; z: number; r: number; stretch: number; rot: number; y: number }
export interface Ramp { x: number; z: number; rot: number; y: number }
/** A stopping place by the road. */
export interface Place { id: string; name: string; japanese: string; kind: 'shop' | 'door' | 'cycle' | 'cable' | 'trial' | 'rival'; x: number; z: number; y: number; side: number; road: Edge; s: number; heading: number; district: District; ownerX: number; ownerZ: number }
export interface Collider { x: number; z: number; rot: number; hw: number; hd: number; round: boolean; bottom: number; top: number; prop?: Prop }

export const RAMP = { rise: 4.5, flat: 1.6, height: 1.2, half: 1.7 };
export const ZONE = 6.5;

const SHOPS: [string, string, string, string, string, number, number][] = [
  ['soba', 'Tsukimi Soba', '月見そば', 't1', 't2', 0.62, 1], ['sushi', 'Sushi Hama', '鮨 はま', 'a2', 'a3', 0.5, -1], ['bento', 'Minato Bento', 'みなと弁当', 'h3', 'h4', 0.45, 1],
];
const SPECIAL: [string, string, string, Place['kind'], string, string, number, number][] = [
  ['cycle', 'Wakaba Cycle', '若葉サイクル', 'cycle', 'a3', 'a4', 0.5, 1], ['cable-low', 'Cable car, harbour', '港駅', 'cable', 'h4', 'h5', 0.5, -1], ['cable-high', 'Cable car, hilltop', '山上駅', 'cable', 't3', 't4', 0.45, 1],
  ['trial-hill', 'Hill to harbour', '坂下り', 'trial', 't2', 't3', 0.3, -1], ['trial-tea', 'Tea field run', '茶畑', 'trial', 'v4', 'v5', 0.5, 1], ['trial-lanes', 'Back lanes', '路地裏', 'trial', 'm1', 'm2', 0.4, -1], ['trial-sea', 'Sea front', '海岸通り', 'trial', 'h1', 'h2', 0.35, 1],
  ['rival-hill', 'Hayate, rival courier', '疾風', 'rival', 'u3', 'u4', 0.5, 1], ['rival-sea', 'Hayate, rival courier', '疾風', 'rival', 'l4', 'l5', 0.5, -1],
];
export const TRIAL_ENDS: Record<string, [string, string, number]> = { 'trial-hill': ['h3', 'h4', 0.15], 'trial-tea': ['l5', 'l6', 0.6], 'trial-lanes': ['u2', 'u3', 0.5], 'trial-sea': ['h5', 'h6', 0.7] };
export const RACE_ENDS: Record<string, [string, string, number]> = { 'rival-hill': ['l3', 'l4', 0.5], 'rival-sea': ['v3', 'v4', 0.5] };
const PEOPLE: [string, string][] = [
  ['Grandmother Sato', '佐藤さん'], ['Fishing crew', '漁師の皆さん'], ['Teacher Mori', '森先生'], ['Carpenter Oda', '小田さん'], ['Aoi the student', '葵ちゃん'], ['Kimura family', '木村家'],
  ['Dr. Hayashi', '林先生'], ['Kawa Inn', '旅館かわ'], ['Barber Ito', '伊藤さん'], ['Painter Nagai', '長井さん'], ['Priest Ueda', '上田さん'], ['Bathhouse Matsu', '松の湯'],
  ['Tea farmer Endo', '遠藤さん'], ['Officer Honda', '本田さん'], ['Baker Yuki', '由紀さん'], ['Potter Noda', '野田さん'], ['Harbour office', '港事務所'], ['Fish market', '魚市場'],
  ['Librarian Kondo', '近藤さん'], ['Granddad Abe', '阿部さん'], ['Twins Rin and Ran', '凛と蘭'], ['Tailor Fujii', '藤井さん'], ['Photographer Sakai', '酒井さん'], ['Tea house Midori', '茶房みどり'],
  ['Boat builder Goto', '後藤さん'], ['Nurse Ishida', '石田さん'], ['Drummer Kuro', '黒さん'], ['Station master Hara', '原駅長'], ['Gardener Sugi', '杉さん'], ['Lighthouse keeper', '灯台守'],
];

export class Town implements Surface {
  readonly roads = new Roads();
  readonly buildings: Building[] = [];
  readonly props: Prop[] = [];
  readonly trees: Tree[] = [];
  readonly puddles: Puddle[] = [];
  readonly ramps: Ramp[] = [];
  readonly places: Place[] = [];
  readonly cats: { x: number; z: number; y: number; rot: number }[] = [];
  readonly colliders = new Hash<Collider>(8);
  /** 0 dry to 1 soaked. */
  wet = 0;
  private readonly rampHash = new Hash<Ramp>(8);
  private readonly puddleHash = new Hash<Puddle>(8);
  private readonly footprints = new Hash<Building>(16);
  private readonly rnd = random(2026);

  constructor() {
    this.addPlaces();
    this.addBuildings();
    this.addRampsAndPuddles();
    this.addHazards();
    this.addStreetThings();
    this.addTrees();
    this.addCats();
  }

  height(x: number, z: number) {
    let y = this.roads.ground(x, z);
    for (const r of this.rampHash.at(x, z)) {
      const dx = x - r.x, dz = z - r.z;
      const across = Math.abs(dx * Math.cos(r.rot) + dz * Math.sin(r.rot));
      if (across > RAMP.half) continue;
      const along = Math.abs(dx * Math.sin(r.rot) - dz * Math.cos(r.rot)) - RAMP.flat / 2;
      if (along < RAMP.rise) y += RAMP.height * (1 - Math.max(0, along) / RAMP.rise);
    }
    return y;
  }
  road(x: number, z: number) { return this.roads.spot(x, z); }
  puddleAt(x: number, z: number) {
    for (const p of this.puddleHash.at(x, z)) {
      const dx = x - p.x, dz = z - p.z, c = Math.cos(p.rot), s = Math.sin(p.rot);
      const u = (dx * s - dz * c) / (p.r * p.stretch), v = (dx * c + dz * s) / p.r;
      if (u * u + v * v < 0.85) return p;
    }
    return null;
  }
  grip(x: number, z: number) { return (1 - 0.12 * this.wet) * (this.puddleAt(x, z) ? 0.72 : 1); }

  edge(a: string, b: string) { return this.roads.edges.find((e) => (e.a.id === a && e.b.id === b) || (e.a.id === b && e.b.id === a))!; }
  nearPlace(x: number, z: number, reach: number) { return this.places.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < reach * reach); }

  private addPlace(id: string, name: string, japanese: string, kind: Place['kind'], road: Edge, s: number, side: number) {
    const at = this.roads.place(road, s, side * road.half * 0.45);
    const owner = this.roads.place(road, s, side * (road.half + road.pavement * 0.6));
    this.places.push({ id, name, japanese, kind, x: at.x, z: at.z, y: at.y, side, road, s, heading: at.heading, district: districtAt(at.x, at.z), ownerX: owner.x, ownerZ: owner.z });
  }

  private addPlaces() {
    for (const [id, name, jp, a, b, t, side] of SHOPS) { const e = this.edge(a, b); this.addPlace(id, name, jp, 'shop', e, e.length * t, side); }
    for (const [id, name, jp, kind, a, b, t, side] of SPECIAL) { const e = this.edge(a, b); this.addPlace(id, name, jp, kind, e, e.length * t, side); }
    // Six customers in every district, well apart.
    const count: Partial<Record<District, number>> = {};
    const edges = [...this.roads.edges].sort(() => this.rnd() - 0.5);
    let person = 0;
    for (const spacing of [110, 70]) for (const e of edges) {
      if (e.kind === 'steps' || e.length < 70 || person >= PEOPLE.length) continue;
      const s = e.length * (0.3 + 0.4 * this.rnd());
      const p = e.points[Math.round(s)];
      const zone = districtAt(p.x, p.z);
      if ((count[zone] ?? 0) >= 6 || this.nearPlace(p.x, p.z, spacing) || Math.abs(p.z - RAIL_Z) < 35) continue;
      const side = this.rnd() < 0.5 ? -1 : 1;
      count[zone] = (count[zone] ?? 0) + 1;
      const [name, jp] = PEOPLE[person];
      this.addPlace(`door-${person++}`, name, jp, 'door', e, s, side);
    }
  }

  // ---- buildings ----
  private corners(b: { x: number; z: number; rot: number; w: number; d: number }, grow = 0) {
    const c = Math.cos(b.rot), s = Math.sin(b.rot), out: [number, number][] = [];
    for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) {
      const lx = u * (b.w / 2 + grow), lz = v * (b.d / 2 + grow);
      out.push([b.x + lx * c + lz * s, b.z - lx * s + lz * c]);
    }
    return out;
  }
  private static overlap(a: Building, b: Building, gap: number) {
    for (const [p, q] of [[a, b], [b, a]]) for (const t of [p.rot, p.rot + Math.PI / 2]) {
      const ax = Math.cos(t), az = -Math.sin(t);
      const half = (o: Building) => Math.abs(Math.cos(o.rot) * ax - Math.sin(o.rot) * az) * o.w / 2 + Math.abs(Math.sin(o.rot) * ax + Math.cos(o.rot) * az) * o.d / 2;
      if (Math.abs((q.x - p.x) * ax + (q.z - p.z) * az) > half(p) + half(q) + gap) return false;
    }
    return true;
  }
  private tryBuilding(road: Edge, s: number, side: number, style: Style, w: number, d: number, floors: number, setback: number, forced = false): Building | null {
    const f = this.roads.place(road, s, side * (road.half + road.pavement + setback + d / 2));
    const rot = Math.atan2(-side * Math.cos(f.heading), -side * Math.sin(f.heading));
    const b: Building = { x: f.x, z: f.z, y: 0, base: 0, rot, w, d, h: 0, floors, style, seed: Math.floor(this.rnd() * 1e6) };
    if (Math.abs(b.x) > BOUNDS.x - 4 || b.z < BOUNDS.north + 6 || b.z > BOUNDS.south - 6) return null;
    const ys: number[] = [];
    for (const [x, z] of this.corners(b, 0.35)) {
      if (this.roads.kerbDistance(x, z) < road.pavement * (forced ? 0.5 : 0.9) + 0.15 || Math.abs(z - RAIL_Z) < 7) return null;
      ys.push(this.roads.ground(x, z));
    }
    const reach = Math.hypot(w, d) / 2 + 2;
    for (const o of this.footprints.near(b.x, b.z, reach)) if (Town.overlap(b, o, 0.5)) return null;
    const front = this.roads.place(road, s, side * (road.half + road.pavement)).y;
    b.y = Math.max(front, (Math.min(...ys) + Math.max(...ys)) / 2);
    if (b.y - front > 2.2) b.y = front + 2.2;
    b.base = Math.min(...ys, front) - 0.6;
    b.h = style === 'lighthouse' ? 16 : style === 'pagoda' ? 20 : style === 'warehouse' ? 5.2 : style === 'modern' ? floors * 3.1 + 0.5 : floors * 2.75 + 0.3;
    this.buildings.push(b);
    this.footprints.add(b, b.x, b.z, reach);
    const roof = b.y + b.h + 3;
    this.colliders.add({ x: b.x, z: b.z, rot, hw: w / 2, hd: d / 2, round: false, bottom: b.base, top: roof }, b.x, b.z, reach);
    return b;
  }

  private addBuildings() {
    const r = this.rnd;
    for (const p of [...this.places]) {
      if (p.kind === 'trial' || p.kind === 'rival') continue;
      const style: Style = p.kind === 'cable' ? 'station' : p.kind === 'door' ? this.pickStyle(p.district) : 'machiya';
      const wide = p.kind === 'door' ? 8 : 10;
      for (const [w, d, back] of [[wide, 8, 0.4], [7, 6.5, 0.4], [6, 5, 0.2], [5, 4, 0.1]] as const) {
        const b = this.tryBuilding(p.road, p.s, p.side, style, w, d, p.kind === 'cable' ? 1 : 2, back, true);
        if (b) { b.sign = p.kind === 'door' ? undefined : p.japanese; b.poi = p.id; break; }
      }
      // A customer without a house has nowhere to answer the door.
      if (p.kind === 'door' && !this.buildings.some((b) => b.poi === p.id)) this.places.splice(this.places.indexOf(p), 1);
    }
    // Landmarks you can steer by.
    const top = this.edge('t2', 't3'), west = this.edge('t1', 't2'), quay = this.edge('q2', 'h5');
    this.tryBuilding(top, top.length * 0.5, -1, 'shrine', 15, 11, 1, 6);
    this.tryBuilding(west, west.length * 0.35, -1, 'pagoda', 8, 8, 5, 5);
    this.tryBuilding(quay, quay.length * 0.55, 1, 'lighthouse', 5, 5, 1, 1);
    for (const e of this.roads.edges) for (const side of [-1, 1]) for (let s = 9; s < e.length - 7; ) {
      const p = e.points[Math.round(s)], zone = districtAt(p.x, p.z);
      const fill = { shrine: 0.55, lanes: 0.9, arcade: 0.98, tea: 0.2, harbour: 0.8 }[zone];
      const style = this.pickStyle(zone);
      const w = style === 'warehouse' ? 13 + r() * 7 : style === 'farm' ? 10 + r() * 4 : 6 + r() * 4;
      const d = style === 'warehouse' ? 10 + r() * 4 : 6.5 + r() * 3.5;
      const floors = style === 'modern' ? 2 + Math.floor(r() * 3) : style === 'farm' || style === 'shrine' ? 1 : r() < 0.72 ? 2 : 1;
      const setback = zone === 'arcade' ? 0.15 : zone === 'tea' ? 3 + r() * 5 : 0.4 + r() * 1.8;
      let used = 4;
      if (r() < fill && (this.tryBuilding(e, s + w / 2, side, style, w, d, floors, setback) || this.tryBuilding(e, s + 3, side, style, 5.8, 5.5, floors, 0.3))) used = w;
      s += used + 0.7 + r() * (zone === 'arcade' ? 0.5 : 2.6);
    }
  }
  private pickStyle(zone: District): Style {
    const k = this.rnd();
    if (zone === 'harbour') return k < 0.3 ? 'warehouse' : k < 0.75 ? 'machiya' : 'modern';
    if (zone === 'arcade') return k < 0.62 ? 'machiya' : 'modern';
    if (zone === 'tea') return k < 0.6 ? 'farm' : 'house';
    if (zone === 'shrine') return k < 0.7 ? 'machiya' : 'house';
    return k < 0.75 ? 'house' : k < 0.9 ? 'machiya' : 'modern';
  }
  /** True when nothing is built here. */
  free(x: number, z: number, gap: number) {
    for (const b of this.footprints.near(x, z, gap)) {
      const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot);
      if (Math.abs(dx * c - dz * s) < b.w / 2 + gap && Math.abs(dx * s + dz * c) < b.d / 2 + gap) return false;
    }
    return true;
  }

  // ---- things on and beside the road ----
  private addRampsAndPuddles() {
    const spots: [string, string, number][] = [['t2', 't3', 0.75], ['v2', 'v3', 0.5], ['u3', 'v3', 0.55], ['b2', 'u3', 0.35], ['m3', 'a3', 0.45], ['l3', 'm3', 0.55], ['l2', 'l3', 0.6], ['h2', 'h3', 0.3], ['q1', 'q2', 0.5], ['m6', 'u6', 0.5], ['u6', 'v5', 0.5], ['a4', 'a5', 0.6], ['l6', 'm6', 0.5], ['v1', 'v2', 0.6]];
    for (const [a, b, t] of spots) {
      const e = this.edge(a, b), s = e.length * t;
      const p = this.roads.place(e, s, e.kind === 'main' ? 2.4 : 1.5);
      if (this.nearPlace(p.x, p.z, 24)) continue;
      const ramp = { x: p.x, z: p.z, rot: p.heading, y: p.y };
      this.ramps.push(ramp);
      this.rampHash.add(ramp, p.x, p.z, 7);
    }
    for (const e of this.roads.edges) for (let s = 14 + this.rnd() * 30; s < e.length - 12; s += 28 + this.rnd() * 60) {
      if (e.kind === 'steps') break;
      const r = 1.3 + this.rnd() * 1.7;
      const p = this.roads.place(e, s, (this.rnd() * 2 - 1) * (e.half - r * 0.8));
      if (Math.abs(p.z - RAIL_Z) < 8 || this.rampHash.near(p.x, p.z, 8).size) continue;
      const puddle = { x: p.x, z: p.z, r, stretch: 1.4 + this.rnd() * 1.6, rot: p.heading, y: p.y };
      this.puddles.push(puddle);
      this.puddleHash.add(puddle, p.x, p.z, r * puddle.stretch);
    }
  }

  private addProp(kind: PropKind, road: Edge, s: number, d: number, size = 1, spin = 0): Prop {
    const p = this.roads.place(road, s, d);
    const prop: Prop = { kind, x: p.x, z: p.z, y: p.y, rot: -p.heading + spin, size, seed: this.rnd(), road, s };
    this.props.push(prop);
    return prop;
  }
  private solid(prop: Prop, hw: number, hd: number, height: number, round = false, bottom = -1) {
    this.colliders.add({ x: prop.x, z: prop.z, rot: prop.rot, hw, hd, round, bottom: prop.y + bottom, top: prop.y + height, prop }, prop.x, prop.z, Math.hypot(hw, hd));
  }

  /** True where another road runs so close that something parked here would stand in it. */
  private fork(e: Edge, p: { x: number; z: number }, reach: number) {
    for (const o of new Set([...e.a.edges, ...e.b.edges])) if (o !== e) for (let i = 0; i < o.points.length; i += 2) {
      if (Math.hypot(o.points[i].x - p.x, o.points[i].z - p.z) < o.half + e.half + reach) return true;
    }
    return false;
  }

  private addHazards() {
    const r = this.rnd;
    for (const e of this.roads.edges) {
      if (e.kind === 'steps') continue;
      for (let s = 23 + r() * 14; s < e.length - 23; s += 24 + r() * 26) {
        // Road works are long, so they get room before and after.
        const k = r(), long = k < 0.24 && e.kind !== 'arcade' && !(k < 0.16 && districtAt(e.points[Math.round(s)].x, e.points[Math.round(s)].z) === 'harbour');
        if (long) s += 9;
        if (s > e.length - 32 && long) break;
        const p = e.points[Math.round(s)], zone = districtAt(p.x, p.z);
        if (this.nearPlace(p.x, p.z, 17) || Math.abs(p.z - RAIL_Z) < 22 || this.rampHash.near(p.x, p.z, 12).size || this.fork(e, p, long ? 11 : 5)) continue;
        const side = r() < 0.5 ? -1 : 1;
        if (e.kind === 'arcade' ? k < 0.6 : zone === 'harbour' && k < 0.16) {
          this.solid(this.addProp('stall', e, s, side * (e.half - 0.7), 1, side > 0 ? -Math.PI / 2 : Math.PI / 2), 1.3, 0.75, 2.4);
        } else if (k < 0.24) {
          const half = e.half * 0.5 + 0.1;
          this.solid(this.addProp('works', e, s, side * (e.half - half), half), half, 0.2, 0.62);
          for (const t of [1, 2]) for (const way of [-1, 1]) this.solid(this.addProp('cone', e, s + way * (3 + t * 2.6), side * (e.half - half + (1 - t) * 0.9)), 0.2, 0.2, 0.6, true);
          s += 9;
        } else if (k < 0.42 && e.kind !== 'arcade') {
          this.solid(this.addProp('van', e, s, side * (e.half - 0.95), 1, side > 0 ? Math.PI : 0), 0.8, 1.75, 2);
        } else if (k < 0.58) {
          this.solid(this.addProp('crate', e, s, side * (e.half - 0.6)), 0.55, 0.55, 1);
          if (r() < 0.6) this.solid(this.addProp('crate', e, s + 1.3, side * (e.half - 0.75)), 0.55, 0.55, 1);
        } else if (k < 0.72) {
          this.addProp('bump', e, s, 0, e.half);
        } else if (k < 0.86) {
          const kind = zone === 'lanes' || zone === 'arcade' ? 'laundry' : 'branch';
          const b = this.addProp(kind, e, s, side * (e.half - 1.4), 1, side > 0 ? 0 : Math.PI);
          this.solid(b, 1.5, 0.12, 2.5, false, 2.2);
          const foot = this.roads.place(e, s, side * (e.half - 1.4 + (kind === 'branch' ? 2.2 : 1.7)));
          this.colliders.add({ x: foot.x, z: foot.z, rot: 0, hw: 0.16, hd: 0.16, round: true, bottom: b.y - 1, top: b.y + 2.6 }, foot.x, foot.z, 0.2);
        } else {
          for (let i = -1; i <= 1; i++) this.solid(this.addProp('cone', e, s + i * 5, i * side * e.half * 0.3), 0.2, 0.2, 0.6, true);
        }
      }
    }
  }

  private addStreetThings() {
    const r = this.rnd;
    for (const e of this.roads.edges) {
      const zone = districtAt(e.points[e.length >> 1].x, e.points[e.length >> 1].z);
      const wireSide = e.index % 2 ? 1 : -1;
      const out = e.half + Math.max(0.3, e.pavement - 0.45);
      for (let s = 11; s < e.length - 8; s += 31) if (this.clearSpot(e, s, wireSide * out)) this.solid(this.addProp(e.kind === 'arcade' ? 'lamp' : 'pole', e, s, wireSide * out), 0.17, 0.17, 8, true);
      for (let s = 16 + r() * 14; s < e.length - 10; s += 15 + r() * 24) {
        const side = r() < 0.5 ? -1 : 1, d = side * out, k = r(), spin = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        if (!this.clearSpot(e, s, d) || this.nearPlace(e.points[Math.round(s)].x, e.points[Math.round(s)].z, 9)) continue;
        if (zone === 'tea' || zone === 'shrine') {
          if (k < 0.3 && zone === 'shrine') this.solid(this.addProp('lantern', e, s, d), 0.32, 0.32, 1.7, true);
          else if (k < 0.75) this.addProp('hydrangea', e, s, side * (e.half + e.pavement + 0.5), 0.8 + r() * 0.5);
          else if (k < 0.85) this.solid(this.addProp('bench', e, s, d, 1, spin), 0.8, 0.25, 0.8);
        } else if (k < 0.3) this.solid(this.addProp('vending', e, s, side * (e.half + e.pavement - 0.1), 1, spin), 0.5, 0.36, 1.8);
        else if (k < 0.62) this.solid(this.addProp('planter', e, s, d), 0.35, 0.35, 0.8, true);
        else if (k < 0.72) this.solid(this.addProp('mailbox', e, s, d, 1, spin), 0.22, 0.22, 1.3, true);
        else if (k < 0.82) this.solid(this.addProp('bench', e, s, d, 1, spin), 0.8, 0.25, 0.8);
      }
      // Guard rails where the land falls away beside the road.
      if (e.kind === 'main') for (const side of [-1, 1]) for (let s = 14; s < e.length - 14; s += 4) {
        const d = side * (e.half + e.pavement + 0.35), p = this.roads.place(e, s, d), far = this.roads.place(e, s, side * (e.half + 13));
        if (p.y - far.y < 1.6 || !this.free(p.x, p.z, 0.8) || this.roads.kerbDistance(p.x, p.z) < e.pavement - 0.3) continue;
        this.solid(this.addProp('rail', e, s, d), 0.1, 2, 0.85);
      }
    }
    // Vermilion gates over the shrine roads, and boats along the quay.
    for (const [a, b, t] of [['v3', 't2', 0.12], ['v3', 't2', 0.88], ['t1', 't2', 0.15], ['t2', 't3', 0.82], ['v3', 't3', 0.5]] as const) {
      const e = this.edge(a, b), g = this.addProp('torii', e, e.length * t, 0, e.half + 0.7);
      for (const side of [-1, 1]) {
        const p = this.roads.place(e, e.length * t, side * (e.half + 0.7));
        this.colliders.add({ x: p.x, z: p.z, rot: 0, hw: 0.3, hd: 0.3, round: true, bottom: p.y - 1, top: p.y + 6, prop: g }, p.x, p.z, 0.4);
      }
    }
    for (let x = -700; x < 720; x += 38 + r() * 40) this.props.push({ kind: 'boat', x, z: 600 + r() * 26, y: -0.35, rot: r() * 6.28, size: 0.8 + r() * 0.6, seed: r() });
  }
  private clearSpot(e: Edge, s: number, d: number) {
    const p = this.roads.place(e, s, d);
    return this.free(p.x, p.z, 0.3) && this.roads.kerbDistance(p.x, p.z) > 0.12 && Math.abs(p.z - RAIL_Z) > 9;
  }

  private addTrees() {
    const r = this.rnd;
    for (let gx = -845; gx < 848; gx += 8.5) for (let gz = -845; gz < 590; gz += 8.5) {
      const x = gx + r() * 7, z = gz + r() * 7, k = r(), pick = r(), kerb = this.roads.kerbDistance(x, z);
      const zone = districtAt(x, z), outside = Math.abs(x) > BOUNDS.x || z < BOUNDS.north;
      if (kerb < 3.6 || Math.abs(z - RAIL_Z) < 8 || (outside && z > 520)) continue;
      const wood = 0.5 + 0.5 * noise(x / 90 + 30, z / 90);
      const density = outside ? 0.95 : { shrine: 0.75 * wood + 0.1, lanes: 0.5 * wood, arcade: 0.3, tea: 0.16 * wood, harbour: 0.12 }[zone];
      if (k > density || !this.free(x, z, 2.1)) continue;
      const kind: TreeKind = zone === 'shrine' || outside ? (pick < 0.5 ? 'cedar' : pick < 0.72 ? 'pine' : 'broad') : zone === 'harbour' ? 'pine' : pick < 0.2 ? 'pine' : pick < 0.68 ? 'broad' : pick < 0.8 ? 'maple' : 'bush';
      const tree: Tree = { kind, x, z, y: this.roads.ground(x, z), scale: 0.75 + r() * 0.6, spin: r() * 6.28 };
      this.trees.push(tree);
      if (kerb < 24) this.colliders.add({ x, z, rot: 0, hw: 0.34, hd: 0.34, round: true, bottom: tree.y - 1, top: tree.y + 3 }, x, z, 0.5);
    }
    // Clipped rows of tea along the slopes.
    for (let gz = -495; gz < 340; gz += 2.6) for (let gx = 272; gx < 770; gx += 3) {
      const x = gx + 4 * noise(gz / 30, 3), z = gz + 3 * noise(gx / 45, 8);
      const kerb = this.roads.kerbDistance(x, z);
      if (kerb < 5 || kerb > 46 || noise(x / 75 + 12, z / 75) < -0.12 || !this.free(x, z, 2)) continue;
      this.props.push({ kind: 'tea', x, z, y: this.roads.ground(x, z), rot: 0, size: 1, seed: r() });
      if (kerb < 14) this.colliders.add({ x, z, rot: 0, hw: 1.5, hd: 0.55, round: false, bottom: -99, top: this.roads.ground(x, z) + 0.8 }, x, z, 1.6);
    }
  }

  private addCats() {
    const edges = this.roads.edges.filter((e) => e.length > 60);
    for (let i = 0; this.cats.length < 24 && i < 4000; i++) {
      const e = edges[Math.floor(this.rnd() * edges.length)];
      const side = this.rnd() < 0.5 ? -1 : 1;
      const p = this.roads.place(e, 12 + this.rnd() * (e.length - 24), side * (e.half + e.pavement + 1.4 + this.rnd() * 3.4));
      if (!this.free(p.x, p.z, 1.1) || this.roads.kerbDistance(p.x, p.z) < e.pavement + 0.7 || Math.abs(p.z - RAIL_Z) < 9 || Math.abs(p.x) > BOUNDS.x - 8) continue;
      if (this.cats.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 130)) continue;
      if ([...this.colliders.near(p.x, p.z, 2)].some((c) => Math.hypot(c.x - p.x, c.z - p.z) < Math.max(c.hw, c.hd) + 1.3)) continue;
      this.cats.push({ x: p.x, z: p.z, y: this.height(p.x, p.z), rot: Math.atan2(-side * Math.cos(p.heading), -side * Math.sin(p.heading)) });
    }
  }

  /** How dark-green or built-up a place is, for painting the land. */
  meadow(x: number, z: number) { return smooth(0, 6, this.roads.kerbDistance(x, z)) * clamp(0.6 + 0.4 * noise(x / 28, z / 28), 0, 1); }
}
