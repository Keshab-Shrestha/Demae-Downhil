import * as THREE from 'three';
import { RAIL_Y, RAIL_Z } from '../core/roads';
import { RAMP, type Prop, type PropKind, type Town } from '../core/town';
import { random } from '../core/util';
import { buildHouse } from './houses';
import { K, Kit, kitMaterial } from './kit';
import { Signs } from './signs';

type V3 = [number, number, number];
/** One of each street thing, facing +z, standing on 0. */
const MAKE: Partial<Record<PropKind, (k: Kit) => void>> = {
  pole(k) {
    k.use(K.plain, '#8c8a86').rod([0, -0.4, 0], [0, 8.4, 0], 0.17, 0.12, 8);
    k.use(K.plain, '#6d6f73').box(2.1, 0.12, 0.12, 0, 7.7, 0).box(1.6, 0.12, 0.12, 0, 7.05, 0).box(0.5, 0.85, 0.45, 0.35, 5.7, 0);
    for (const x of [-0.95, -0.45, 0.45, 0.95]) k.use(K.plain, '#e9e6de').rod([x, 7.82, 0], [x, 8, 0], 0.06, 0.04, 6);
    for (const y of [1, 1.35]) k.use(K.plain, y > 1.1 ? '#e6b32d' : '#2a2b2e').rod([0, y, 0], [0, y + 0.34, 0], 0.178, 0.176, 8, false);
    k.use(K.lamp, '#ffe2a6').box(0.62, 0.1, 0.24, 0, 4.8, 0.95); k.use(K.plain, '#6d6f73').rod([0, 4.95, 0], [0, 4.95, 1.1], 0.03, 0.03, 5);
  },
  lamp(k) {
    k.use(K.plain, '#2c3b39').rod([0, -0.2, 0], [0, 3.7, 0], 0.09, 0.06, 8).rod([0, 0, 0], [0, 0.5, 0], 0.16, 0.12, 8).box(1.2, 0.07, 0.07, 0, 3.4, 0);
    for (const x of [-0.55, 0.55]) k.use(K.lamp, '#ffe2a6').ball(x, 3.1, 0, 0.21, 0.27, 0.21, 8);
  },
  vending(k) {
    k.use(K.plain, '#e8ebee').box(1, 1.85, 0.72); k.use(K.plain, '#c43f2b').box(1.01, 0.26, 0.73, 0, 1.6, 0);
    k.use(K.glow, '#f4fbff').quad([-0.42, 0.85, 0.37], [0.42, 0.85, 0.37], [0.42, 1.55, 0.37], [-0.42, 1.55, 0.37]);
    const c = ['#c43f2b', '#2b5f9e', '#e0a526', '#2f6b57', '#7a4b2c'];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) k.use(K.plain, c[(i * 3 + j) % 5]).box(0.09, 0.24, 0.05, -0.34 + i * 0.136, 0.9 + j * 0.33, 0.39);
    k.use(K.plain, '#2a2d33').box(0.6, 0.18, 0.05, 0, 0.3, 0.36);
  },
  mailbox(k) { k.use(K.plain, '#cf3524').rod([0, 0, 0], [0, 1.15, 0], 0.22, 0.22, 14).ball(0, 1.17, 0, 0.27, 0.13, 0.27, 14); k.use(K.plain, '#2a2d33').box(0.22, 0.04, 0.03, 0, 0.95, 0.215); k.use(K.plain, '#ffffff').box(0.16, 0.18, 0.02, 0, 0.65, 0.22); },
  bench(k) { k.use(K.boards, '#a5764b').box(1.6, 0.07, 0.42, 0, 0.42, 0).box(1.6, 0.34, 0.06, 0, 0.56, -0.2); k.use(K.plain, '#3b4a47'); for (const x of [-0.65, 0.65]) k.box(0.08, 0.42, 0.38, x, 0, 0); },
  planter(k) { k.use(K.plain, '#9a5a3f').rod([0, 0, 0], [0, 0.42, 0], 0.22, 0.32, 10); k.use(K.leafy, '#4d8a3a').ball(0, 0.62, 0, 0.36, 0.34, 0.36, 8); const r = random(4); for (let i = 0; i < 9; i++) { const a = r() * 6.28; k.use(K.plain, i % 3 ? '#e8618c' : '#fff3d6').ball(Math.cos(a) * 0.3, 0.6 + r() * 0.3, Math.sin(a) * 0.3, 0.065, 0.065, 0.065, 5); } },
  lantern(k) { k.use(K.stone, '#a9a598').rod([0, -0.1, 0], [0, 0.2, 0], 0.36, 0.3, 6).rod([0, 0.2, 0], [0, 0.95, 0], 0.13, 0.13, 8).rod([0, 0.95, 0], [0, 1.08, 0], 0.32, 0.32, 6); k.use(K.lamp, '#ffd590').box(0.3, 0.32, 0.3, 0, 1.08, 0); k.use(K.stone, '#8f8b7f').rod([0, 1.4, 0], [0, 1.68, 0], 0.48, 0.08, 6).ball(0, 1.74, 0, 0.09); },
  hydrangea(k) { k.use(K.leafy, '#3c7a34').ball(0, 0.42, 0, 0.78, 0.55, 0.78, 9); const r = random(8); for (let i = 0; i < 15; i++) { const a = r() * 6.28, q = 0.25 + r() * 0.5; k.use(K.leafy, ['#6f8fe0', '#8f7be0', '#c98fdc', '#9fc0f2'][i % 4]).ball(Math.cos(a) * q, 0.98 - q * 0.62, Math.sin(a) * q, 0.18, 0.15, 0.18, 6); } },
  cone(k) { k.use(K.plain, '#2a2d33').box(0.4, 0.05, 0.4); k.use(K.plain, '#ee5a24').rod([0, 0.05, 0], [0, 0.62, 0], 0.16, 0.035, 10); k.use(K.plain, '#ffffff').rod([0, 0.27, 0], [0, 0.42, 0], 0.118, 0.088, 10, false); },
  works(k) { for (let i = 0; i < 8; i++) k.use(K.plain, i % 2 ? '#2a2d33' : '#f3bf2f').box(0.25, 0.24, 0.05, -0.875 + i * 0.25, 0.4, 0); k.use(K.plain, '#d9dbdc'); for (const x of [-0.8, 0.8]) k.box(0.07, 0.66, 0.07, x, 0, 0).box(0.09, 0.05, 0.6, x, 0, 0); k.use(K.lamp, '#ff5a2a').ball(-0.8, 0.74, 0, 0.07, 0.08, 0.07, 6).ball(0.8, 0.74, 0, 0.07, 0.08, 0.07, 6); },
  crate(k) { k.use(K.boards, '#b98a56').box(1.05, 0.5, 0.8).box(0.95, 0.42, 0.75, 0.04, 0.52, 0.02); k.use(K.plain, '#8b6238').box(1.08, 0.06, 0.84, 0, 0.44, 0); for (let i = 0; i < 7; i++) k.use(K.plain, i % 2 ? '#e98a2b' : '#dc5a2c').ball(-0.33 + (i % 4) * 0.22, 0.99, -0.16 + (i >> 2) * 0.28, 0.13, 0.12, 0.13, 6); },
  bump(k) { for (let i = 0; i < 12; i++) k.use(K.plain, i % 2 ? '#f3bf2f' : '#33363c').quad([-1 + i / 6, 0.03, 0.42], [-1 + (i + 1) / 6, 0.03, 0.42], [-1 + (i + 1) / 6, 0.12, 0], [-1 + i / 6, 0.12, 0]).quad([-1 + i / 6, 0.12, 0], [-1 + (i + 1) / 6, 0.12, 0], [-1 + (i + 1) / 6, 0.03, -0.42], [-1 + i / 6, 0.03, -0.42]); },
  branch(k) { k.use(K.boards, '#5e4633').rod([2.3, -0.3, 0], [2, 2.7, 0], 0.2, 0.15, 8).rod([2, 2.6, 0], [-1.4, 2.45, 0], 0.12, 0.05, 7); const r = random(6); for (let i = 0; i < 26; i++) { const q = 0.3 + r() * 0.24; k.use(K.leafy, ['#5a9c3c', '#4a8a35', '#3f7d33'][i % 3]).ball(2.4 - (i / 25) * 3.9, 2.78 + r() * 0.62 * Math.sin((i / 25) * 2.8 + 0.3), (r() - 0.5) * 1.5, q, q * 0.78, q, 9); } for (let i = 0; i < 3; i++) k.use(K.cloth, '#e2492f').quad([-0.9 + i * 0.7, 2.05, 0], [-0.7 + i * 0.7, 2.05, 0], [-0.7 + i * 0.7, 2.4, 0], [-0.9 + i * 0.7, 2.4, 0], [0, 0, 1, 1]); },
  laundry(k) { k.use(K.plain, '#d8dadb').rod([1.7, 0, 0], [1.7, 2.75, 0], 0.05, 0.05, 6).rod([1.75, 2.62, 0], [-1.55, 2.62, 0], 0.035, 0.035, 6); const c = ['#ffffff', '#8fc1e8', '#f0a9b6', '#f6e08c', '#ffffff']; c.forEach((x, i) => k.use(K.cloth, x).quad([1.2 - i * 0.6, 2, 0], [1.68 - i * 0.6, 2, 0], [1.68 - i * 0.6, 2.62, 0], [1.2 - i * 0.6, 2.62, 0], [0, 0, 1, 1])); },
  stall(k) { k.use(K.boards, '#9a6b42').box(2.4, 0.85, 1.1); for (const x of [-1.15, 1.15]) for (const z of [-0.5, 0.5]) k.use(K.plain, '#6b4b34').box(0.08, 2.2, 0.08, x, 0, z); for (let i = 0; i < 8; i++) k.use(K.cloth, i % 2 ? '#fff6e4' : '#cf3524').quad([-1.4 + i * 0.35, 2.05, 0.95], [-1.05 + i * 0.35, 2.05, 0.95], [-1.05 + i * 0.35, 2.55, -0.6], [-1.4 + i * 0.35, 2.55, -0.6], [0, 1, 1, 1]); const c = ['#e2622d', '#7eb344', '#f0c93d', '#b23a48', '#f3e3c8']; for (let i = 0; i < 24; i++) k.use(K.plain, c[Math.floor(i / 5)]).ball(-1 + (i % 12) * 0.18, 0.92, -0.2 + Math.floor(i / 12) * 0.36, 0.1, 0.1, 0.1, 6); for (const x of [-1, 0, 1]) k.use(K.lamp, '#e2492f').ball(x, 1.85, 0.85, 0.13, 0.17, 0.13, 7); },
  van(k) { van(k, '#f2f1ea'); },
  rail(k) { k.use(K.plain, '#e9ebec').box(0.07, 0.28, 4, 0, 0.48, 0); k.use(K.plain, '#aab2b8'); for (const z of [-1.9, 0]) k.box(0.1, 0.78, 0.1, 0.03, 0, z); },
  boat(k) { hull(k, '#f4f6f6', '#2b5f9e'); },
  tea(k) { for (const [y, w, h, c] of [[0, 1.05, 0.42, '#2f6a2c'], [0.4, 1, 0.24, '#5d9c34']] as const) k.use(K.leafy, c).box(3.05, h, w, 0, y, 0); k.use(K.leafy, '#7fbb42').ball(0, 0.6, 0, 1.6, 0.2, 0.5, 8); },
};
function van(k: Kit, color: string) {
  k.use(K.plain, color).box(1.5, 0.95, 3.4, 0, 0.36, 0).box(1.44, 0.7, 2.5, 0, 1.3, 0.35);
  k.use(K.glass, '#2a2d33').quad([-0.66, 1.32, -0.92], [-0.66, 1.92, -0.92], [0.66, 1.92, -0.92], [0.66, 1.32, -0.92], [0, 0, 1, 1]);
  for (const s of [1, -1]) k.quad([0.73 * s, 1.36, -0.7 * s + 0.35], [0.73 * s, 1.36, 0.95 * s + 0.35], [0.73 * s, 1.88, 0.95 * s + 0.35], [0.73 * s, 1.88, -0.7 * s + 0.35], [0, 0, 2, 1]);
  k.use(K.plain, '#26292e'); for (const x of [-0.72, 0.72]) for (const z of [-1.05, 1.1]) k.rod([x - 0.09, 0.32, z], [x + 0.09, 0.32, z], 0.32, 0.32, 12);
  k.use(K.lamp, '#ff5a3a').box(0.2, 0.16, 0.04, -0.6, 0.8, 1.71).box(0.2, 0.16, 0.04, 0.6, 0.8, 1.71); k.use(K.plain, '#fff3c8').box(0.24, 0.18, 0.04, -0.55, 0.8, -1.71).box(0.24, 0.18, 0.04, 0.55, 0.8, -1.71);
}
function hull(k: Kit, a: string, b: string) {
  const ring = (z: number, w: number, y: number): V3[] => [[-w, y, z], [-w * 0.7, 0, z], [w * 0.7, 0, z], [w, y, z]], sections = [ring(3, 0.9, 1), ring(1, 1.15, 0.95), ring(-1.6, 1, 1.1), ring(-3.4, 0.08, 1.6)];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.use(K.plain, j === 1 ? b : a).quad(sections[i][j], sections[i][j + 1], sections[i + 1][j + 1], sections[i + 1][j]);
  k.use(K.boards, '#b98a56').quad([-0.95, 0.7, 2.9], [0.95, 0.7, 2.9], [0.8, 0.8, -1.8], [-0.8, 0.8, -1.8]).quad([-0.9, 0, 3], [0.9, 0, 3], [0.9, 1, 3], [-0.9, 1, 3]);
  k.use(K.plain, a).box(1.2, 1.3, 1.5, 0, 0.7, 0.9); k.use(K.glass, '#26292e').box(1.24, 0.5, 1.54, 0, 1.3, 0.9); k.use(K.plain, b).box(1.4, 0.1, 1.8, 0, 2, 0.9); k.use(K.plain, '#8b9098').rod([0, 2, 0.9], [0, 4, 0.9], 0.04, 0.03, 5);
}

const CHUNK = 130;
export class Townscape {
  readonly group = new THREE.Group();
  readonly material = kitMaterial({ sway: true });
  private readonly pools: { kind: PropKind; mesh: THREE.InstancedMesh; props: Prop[] }[] = [];
  private readonly booms: { mesh: THREE.Group; side: number }[] = [];
  private readonly lights: THREE.Mesh[] = [];
  private readonly trainCars: THREE.Mesh[] = [];
  private readonly gondolas: THREE.Mesh[] = [];
  private cable: THREE.CatmullRomCurve3;
  private readonly far: { o: THREE.Object3D; x: number; z: number; reach: number }[] = [];

  constructor(private readonly town: Town) {
    const signs = new Signs(), chunks = new Map<string, Kit>();
    const chunk = (x: number, z: number) => { const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`; let k = chunks.get(key); if (!k) chunks.set(key, (k = new Kit())); return k; };
    for (const b of town.buildings) buildHouse(chunk(b.x, b.z), b, signs);
    this.ramps(chunk); this.wires(chunk); this.gates(chunk);
    for (const k of chunks.values()) this.add(k);
    this.group.add(signs.build());

    // Small things are drawn many at a time, gathered by neighbourhood.
    const groups = new Map<string, Prop[]>();
    for (const p of town.props) { if (!MAKE[p.kind]) continue; const key = `${p.kind},${Math.floor(p.x / 170)},${Math.floor(p.z / 170)}`; const l = groups.get(key); if (l) l.push(p); else groups.set(key, [p]); }
    const shapes = new Map<PropKind, THREE.BufferGeometry>();
    for (const props of groups.values()) {
      const kind = props[0].kind;
      if (!shapes.has(kind)) { const k = new Kit(); MAKE[kind]!(k); shapes.set(kind, k.build()); }
      const mesh = new THREE.InstancedMesh(shapes.get(kind)!, this.material, props.length);
      mesh.castShadow = kind !== 'bump' && kind !== 'boat';
      mesh.receiveShadow = true;
      props.forEach((p, i) => this.place(mesh, i, p));
      mesh.computeBoundingSphere();
      this.pools.push({ kind, mesh, props });
      this.group.add(mesh);
      const c = mesh.boundingSphere!.center, reach = { pole: 420, tea: 420, rail: 420, boat: 900, van: 420, stall: 300, lamp: 420 }[kind as string] ?? 230;
      this.far.push({ o: mesh, x: c.x, z: c.z, reach });
    }
    this.railway();
    this.cable = this.cableCar();
  }
  private add(k: Kit) { if (k.empty) return; const m = new THREE.Mesh(k.build(), this.material); m.castShadow = m.receiveShadow = true; this.group.add(m); }

  private readonly dummy = new THREE.Object3D();
  private place(mesh: THREE.InstancedMesh, i: number, p: Prop) {
    const o = this.dummy;
    o.position.set(p.x, p.y, p.z);
    o.rotation.set(0, p.rot, 0, 'YXZ');
    o.scale.setScalar(p.kind === 'hydrangea' || p.kind === 'boat' ? p.size : 1);
    if (p.kind === 'works' || p.kind === 'bump') o.scale.x = p.size;
    if (p.kind === 'rail' || p.kind === 'bump' || p.kind === 'van' || p.kind === 'works') {
      // Lie along the slope of the road.
      const h = this.town.roads, sx = Math.sin(p.rot), cz = Math.cos(p.rot);
      o.rotation.x = -Math.atan2(h.ground(p.x + sx, p.z + cz) - h.ground(p.x - sx, p.z - cz), 2);
      o.position.y = h.ground(p.x, p.z);
    }
    if (p.down) { o.rotation.x += 1.45; o.position.y += 0.12; }
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  /** Redraws a prop after it falls or is stood up again. */
  refresh(p: Prop) {
    const pool = this.pools.find((q) => q.kind === p.kind && q.props.includes(p));
    if (pool) { this.place(pool.mesh, pool.props.indexOf(p), p); pool.mesh.instanceMatrix.needsUpdate = true; }
  }

  private ramps(chunk: (x: number, z: number) => Kit) {
    for (const r of this.town.ramps) {
      const k = chunk(r.x, r.z), h = this.town.roads;
      const at = (across: number, along: number, up: number): V3 => { const x = r.x + Math.cos(r.rot) * across + Math.sin(r.rot) * along, z = r.z + Math.sin(r.rot) * across - Math.cos(r.rot) * along; return [x, h.ground(x, z) + up, z]; };
      k.at(0, 0, 0);
      const L = RAMP.flat / 2, E = L + RAMP.rise, H = RAMP.height, W = RAMP.half;
      for (const s of [1, -1]) {
        for (let i = 0; i < 6; i++) { const a = E - ((E - L) * i) / 6, b = E - ((E - L) * (i + 1)) / 6; k.use(i % 2 ? K.boards : K.plain, i % 2 ? '#e8b23a' : '#cf3524').quad(at(-W, a * s, 0.03 + (H * i) / 6), at(W, a * s, 0.03 + (H * i) / 6), at(W, b * s, 0.03 + (H * (i + 1)) / 6), at(-W, b * s, 0.03 + (H * (i + 1)) / 6)); }
        k.use(K.boards, '#a5764b').quad(at(W * s, -E, 0), at(W * s, E, 0), at(W * s, L, H), at(W * s, -L, H));
      }
      k.use(K.boards, '#c69a5d').quad(at(-W, -L, H + 0.03), at(W, -L, H + 0.03), at(W, L, H + 0.03), at(-W, L, H + 0.03));
    }
  }
  private wires(chunk: (x: number, z: number) => Kit) {
    const byRoad = new Map<unknown, Prop[]>();
    for (const p of this.town.props) if (p.kind === 'pole') byRoad.set(p.road, [...(byRoad.get(p.road) ?? []), p]);
    for (const poles of byRoad.values()) {
      poles.sort((a, b) => a.s! - b.s!);
      for (let i = 1; i < poles.length; i++) {
        const a = poles[i - 1], b = poles[i];
        if (Math.hypot(a.x - b.x, a.z - b.z) > 75) continue;
        const k = chunk(a.x, a.z).at(0, 0, 0).use(K.plain, '#23262d');
        for (const [off, y] of [[-0.95, 8], [-0.45, 8], [0.45, 8], [0.95, 8], [0.1, 6.4]]) {
          const p = (t: number): V3 => [a.x + (b.x - a.x) * t + Math.cos(a.rot) * off, a.y + (b.y - a.y) * t + y - 4 * t * (1 - t) * (y > 7 ? 0.8 : 1.1), a.z + (b.z - a.z) * t - Math.sin(a.rot) * off];
          for (let j = 0; j < 7; j++) k.rod(p(j / 7), p((j + 1) / 7), 0.02, 0.02, 3, false);
        }
      }
    }
  }
  private gates(chunk: (x: number, z: number) => Kit) {
    for (const p of this.town.props) if (p.kind === 'torii') torii(chunk(p.x, p.z).at(p.x, p.y, p.z, p.rot), p.size, 4.9);
  }

  private railway() {
    for (const c of this.town.roads.edges.length ? this.crossingsOf() : []) for (const s of [1, -1]) {
      const z = RAIL_Z + s * 4.9, y = RAIL_Y, side = -s;
      const k = new Kit();
      k.at(c.x + side * (c.half + 0.8), y, z);
      for (let i = 0; i < 6; i++) k.use(K.plain, i % 2 ? '#22252a' : '#f3bf2f').rod([0, i * 0.5, 0], [0, (i + 1) * 0.5, 0], 0.09, 0.09, 8, false);
      k.use(K.plain, '#f3bf2f').box(1.3, 0.16, 0.06, 0, 2.85, s * 0.1); 
      for (const t of [0.7, -0.7]) k.at(c.x + side * (c.half + 0.8), y + 2.95, z + s * 0.12, 0, 0, t).use(K.plain, '#f3bf2f').box(1.4, 0.15, 0.05, 0, -0.07, 0);
      k.at(c.x + side * (c.half + 0.8), y, z).use(K.plain, '#22252a').box(1, 0.34, 0.1, 0, 2.05, s * 0.05);
      this.add(k);
      for (const q of [-0.3, 0.3]) { const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), new THREE.MeshBasicMaterial({ color: 0x4a1510, side: THREE.DoubleSide })); lamp.position.set(c.x + side * (c.half + 0.8) + q, y + 2.22, z + s * 0.12); this.lights.push(lamp); this.group.add(lamp); }
      const boom = new Kit(), long = c.half * 2 + 1.4;
      for (let i = 0; i < 10; i++) boom.use(K.plain, i % 2 ? '#22252a' : '#f3bf2f').rod([(-side * long * i) / 10, 0, 0], [(-side * long * (i + 1)) / 10, 0, 0], 0.06, 0.05, 7);
      const g = new THREE.Group(); g.add(new THREE.Mesh(boom.build(), this.material)); g.position.set(c.x + side * (c.half + 0.6), y + 0.95, z); g.userData.x = c.x;
      this.booms.push({ mesh: g, side }); this.group.add(g);
    }
    const car = new Kit();
    car.use(K.plain, '#f3ead6').box(2.8, 1.25, 18, 0, 1.75, 0); car.use(K.plain, '#c43f2b').box(2.84, 0.85, 18.02, 0, 0.9, 0); car.use(K.plain, '#c43f2b').box(2.84, 0.14, 18.02, 0, 2.94, 0);
    for (const s of [1, -1]) { car.use(K.glass, '#8b2f22').quad([1.43 * s, 1.95, 8.4 * s], [1.43 * s, 1.95, -8.4 * s], [1.43 * s, 2.8, -8.4 * s], [1.43 * s, 2.8, 8.4 * s], [0, 0, 11, 1]); car.quad([-1.1 * s, 1.85, 9.03 * s], [1.1 * s, 1.85, 9.03 * s], [1.1 * s, 2.8, 9.03 * s], [-1.1 * s, 2.8, 9.03 * s], [0, 0, 2, 1]); for (const x of [-0.85, 0.85]) car.use(K.lamp, '#fff1c4').box(0.3, 0.2, 0.06, x, 1.2, 9.02 * s); }
    car.use(K.plain, '#8d949a').box(2.6, 0.2, 17.6, 0, 3.08, 0).box(1.6, 0.35, 3, 0, 3.25, 3).box(1.6, 0.35, 3, 0, 3.25, -4); car.use(K.plain, '#2a2d33').box(2.2, 0.6, 16, 0, 0.35, 0);
    for (const z of [-6.5, -4.5, 4.5, 6.5]) for (const x of [-0.65, 0.65]) car.rod([x - 0.08, 0.42, z], [x + 0.08, 0.42, z], 0.42, 0.42, 12);
    const g = car.build().rotateY(Math.PI / 2);
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(g, this.material); m.castShadow = true; m.frustumCulled = false; this.trainCars.push(m); this.group.add(m); }
    const mast = new Kit();
    for (let x = -840; x < 850; x += 42) { if (this.town.roads.kerbDistance(x, RAIL_Z + 3.4) < 2) continue; mast.at(x, RAIL_Y, RAIL_Z + 3.4).use(K.plain, '#7d858b').rod([0, -0.5, 0], [0, 6.6, 0], 0.13, 0.11, 7).rod([0, 5.9, 0], [0, 6.1, -3.6], 0.05, 0.05, 5); }
    mast.at(0, 0, 0).use(K.plain, '#23262d').rod([-850, RAIL_Y + 5.6, RAIL_Z], [850, RAIL_Y + 5.6, RAIL_Z], 0.022, 0.022, 3, false);
    this.add(mast);
  }
  private crossingsOf() {
    const out: { x: number; half: number }[] = [];
    for (const e of this.town.roads.edges) for (const p of e.points) if (Math.abs(p.z - RAIL_Z) < 0.51) { out.push({ x: p.x, half: e.half }); break; }
    return out;
  }
  private cableCar() {
    const low = this.town.places.find((p) => p.id === 'cable-low')!, high = this.town.places.find((p) => p.id === 'cable-high')!, k = new Kit();
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, x = low.ownerX + (high.ownerX - low.ownerX) * t, z = low.ownerZ + (high.ownerZ - low.ownerZ) * t, y = this.town.roads.ground(x, z), h = i === 0 || i === 9 ? 9 : 21;
      pts.push(new THREE.Vector3(x, y + h, z));
      if (i > 0 && i < 9 && this.town.roads.kerbDistance(x, z) > 2.2) { k.at(x, y, z).use(K.plain, '#d8dcdd'); k.rod([-1.1, -2, 0], [-0.3, h, 0], 0.2, 0.14, 8).rod([1.1, -2, 0], [0.3, h, 0], 0.2, 0.14, 8); k.use(K.plain, '#c43f2b').box(4.6, 0.3, 0.4, 0, h - 0.1, 0); }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    k.at(0, 0, 0).use(K.plain, '#23262d');
    for (const off of [-2, 2]) for (let i = 0; i < 90; i++) { const a = curve.getPoint(i / 90), b = curve.getPoint((i + 1) / 90); k.rod([a.x + off, a.y, a.z], [b.x + off, b.y, b.z], 0.035, 0.035, 4, false); }
    this.add(k);
    const c = new Kit();
    c.use(K.plain, '#c43f2b').box(2, 0.9, 2.8, 0, -3.6, 0).box(2.1, 0.16, 2.9, 0, -1.6, 0); c.use(K.glass, '#f3ead6').box(1.94, 1.1, 2.74, 0, -2.7, 0); c.use(K.plain, '#3b4048').rod([0, -1.5, 0], [0, 0.1, 0], 0.07, 0.07, 6).box(0.3, 0.2, 1, 0, 0, 0);
    const g = c.build();
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(g, this.material); m.castShadow = true; this.gondolas.push(m); this.group.add(m); }
    return curve;
  }

  update(time: number, at: THREE.Vector3, crossings: { x: number; closed: number }[], train: { running: boolean; way: number }, cars: number[], quality: number) {
    for (const f of this.far) f.o.visible = Math.hypot(f.x - at.x, f.z - at.z) < f.reach * quality + 120;
    for (const b of this.booms) { const c = crossings.find((q) => Math.abs(q.x - b.mesh.userData.x) < 1); b.mesh.rotation.z = -b.side * (1 - (c?.closed ?? 0)) * 1.42; }
    this.lights.forEach((l, i) => { const c = crossings.find((q) => Math.abs(q.x - l.position.x) < 9); const on = !!c && c.closed > 0.02 && (Math.floor(time * 2.4) + i) % 2 === 0; (l.material as THREE.MeshBasicMaterial).color.setRGB(on ? 4 : 0.25, on ? 0.35 : 0.06, on ? 0.2 : 0.05); });
    this.trainCars.forEach((m, i) => { m.visible = train.running; m.position.set(cars[i], RAIL_Y + 0.15, RAIL_Z); });
    this.gondolas.forEach((m, i) => { const u = (time * 0.012 + i / 6) % 1, up = u < 0.5, t = up ? u * 2 : 2 - u * 2, p = this.cable.getPoint(t), q = this.cable.getPoint(Math.min(1, t + 0.01)); m.position.set(p.x + (up ? 2 : -2), p.y, p.z); m.rotation.y = Math.atan2(q.x - p.x, q.z - p.z); m.rotation.z = Math.sin(time * 0.9 + i) * 0.03; });
  }
}

/** A vermilion gate `half` metres to each post. */
export function torii(k: Kit, half: number, tall: number) {
  k.use(K.plain, '#d0402a');
  for (const s of [1, -1]) { k.rod([s * half, -0.6, 0], [s * half * 0.95, tall, 0], 0.25, 0.21, 12); }
  k.box(half * 2 + 0.7, 0.26, 0.3, 0, tall - 1.1, 0).box(0.36, 0.95, 0.26, 0, tall - 0.95, 0);
  for (let i = 0; i < 8; i++) { const a = -1 + i / 4, b = a + 0.25, w = half + 1.15, up = (t: number) => tall + 0.42 * t * t; k.use(K.plain, '#d0402a').quad([a * w, up(a), 0.24], [b * w, up(b), 0.24], [b * w, up(b) + 0.36, 0.24], [a * w, up(a) + 0.36, 0.24]).quad([b * w, up(b), -0.24], [a * w, up(a), -0.24], [a * w, up(a) + 0.36, -0.24], [b * w, up(b) + 0.36, -0.24]).quad([b * w, up(b), 0.24], [a * w, up(a), 0.24], [a * w, up(a), -0.24], [b * w, up(b), -0.24]); k.use(K.plain, '#26292f').quad([a * w, up(a) + 0.36, 0.34], [b * w, up(b) + 0.36, 0.34], [b * w, up(b) + 0.56, 0], [a * w, up(a) + 0.56, 0]).quad([b * w, up(b) + 0.36, -0.34], [a * w, up(a) + 0.36, -0.34], [a * w, up(a) + 0.56, 0], [b * w, up(b) + 0.56, 0]); }
}
export { van, hull };
