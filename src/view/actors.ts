import * as THREE from 'three';
import { PAINTS, type Game } from '../core/game';
import { CAR, type CarKind } from '../core/traffic';
import type { Town } from '../core/town';
import { clamp, random } from '../core/util';
import { K, Kit, kitMaterial, outline } from './kit';
import { van } from './props';
import { FONT } from './signs';

type V3 = [number, number, number];
const TRAY = 0.17;
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Rings joined into a smooth body: centre y, z, half width, half depth. */
function loft(k: Kit, rings: [number, number, number, number][], sides = 14) {
  const g = new THREE.BufferGeometry(), pos: number[] = [], index: number[] = [];
  rings.forEach(([y, z, rx, rz]) => { for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2; pos.push(Math.cos(a) * rx, y, z + Math.sin(a) * rz); } });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) { const p = j * (sides + 1) + i; index.push(p, p + sides + 1, p + 1, p + 1, p + sides + 1, p + sides + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  k.add(g);
}
function facePicture(rival: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d')!;
  for (const s of [-1, 1]) {
    const cx = 128 + s * 45, iris = rival ? '#8a2f3c' : '#3a6f8f';
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(cx, 126, 20, 25, 0, 0, 7); x.fill();
    const g = x.createLinearGradient(0, 102, 0, 150); g.addColorStop(0, '#1a2230'); g.addColorStop(1, iris); x.fillStyle = g; x.beginPath(); x.ellipse(cx - s * 2, 129, 14, 21, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(cx - 5, 119, 5, 7, 0, 0, 7); x.fill();
    x.strokeStyle = '#2a1c1a'; x.lineCap = 'round'; x.lineWidth = 7; x.beginPath(); x.arc(cx, 131, 28, -2.6, -0.5); x.stroke();
    x.lineWidth = 6; x.beginPath(); x.moveTo(cx - s * 17, rival ? 84 : 80); x.lineTo(cx + s * 19, rival ? 74 : 82); x.stroke();
    x.fillStyle = '#f08a7a66'; x.beginPath(); x.ellipse(cx + s * 9, 164, 14, 8, 0, 0, 7); x.fill();
  }
  x.strokeStyle = '#7a3b30'; x.lineWidth = 5; x.beginPath(); if (rival) { x.moveTo(114, 188); x.lineTo(144, 184); } else x.arc(128, 172, 16, 0.35, 2.8); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function coatPicture(text: string) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d')!; x.fillStyle = '#fbf6ea'; x.beginPath(); x.arc(128, 128, 118, 0, 7); x.fill(); x.fillStyle = '#b8322a'; x.beginPath(); x.arc(128, 128, 104, 0, 7); x.fill();
  x.fillStyle = '#fbf6ea'; x.font = `900 92px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text[0], 128, 84); x.fillText(text[1], 128, 178);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function wheel() {
  const k = new Kit(); k.use(K.plain, '#23262c').add(new THREE.TorusGeometry(0.33, 0.034, 8, 30)); k.use(K.plain, '#e8e4d8').add(new THREE.TorusGeometry(0.3, 0.017, 6, 30)); k.use(K.plain, '#c8ccd0').rod([0, 0, -0.06], [0, 0, 0.06], 0.035, 0.035, 8);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; k.rod([0, 0, i % 2 ? 0.03 : -0.03], [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], 0.005, 0.005, 3, false); }
  return k.build();
}
function frame(color: string) {
  const k = new Kit(), hub: V3 = [0, 0.34, 0.05];
  k.use(K.plain, color).rod([0, 0.36, 0.55], hub, 0.022, 0.022, 7).rod(hub, [0, 0.8, -0.4], 0.034, 0.03, 8).rod([0, 0.46, 0.06], [0, 0.86, -0.4], 0.022, 0.022, 7).rod(hub, [0, 0.82, 0.24], 0.026, 0.024, 8).rod([0, 0.36, 0.55], [0, 0.7, 0.2], 0.018, 0.018, 6).rod([0, 0.98, -0.37], [0, 0.42, -0.53], 0.028, 0.024, 8);
  for (const x of [0.05, -0.05]) k.rod([x, 0.5, -0.52], [x, 0.36, -0.55], 0.014, 0.014, 5);
  k.box(0.045, 0.13, 0.62, 0.07, 0.3, 0.3);
  for (const z of [-0.55, 0.55]) for (let i = 0; i < 9; i++) { const a0 = 0.25 + (i / 9) * 2.6, a1 = 0.25 + ((i + 1) / 9) * 2.6, q = (a: number): V3 => [0, 0.36 + Math.sin(a) * 0.39, z + Math.cos(a) * 0.39]; k.rod(q(a0), q(a1), 0.032, 0.032, 5, false); }
  k.use(K.plain, '#c8ccd0').rod([-0.27, 1.02, -0.24], [-0.1, 1, -0.38], 0.014, 0.014, 6).rod([0.27, 1.02, -0.24], [0.1, 1, -0.38], 0.014, 0.014, 6).rod([-0.1, 1, -0.38], [0.1, 1, -0.38], 0.016, 0.016, 6);
  for (const z of [0.3, 0.5, 0.72]) k.rod([-0.12, 0.78, z], [0.12, 0.78, z], 0.01, 0.01, 4); for (const x of [-0.12, 0.12]) k.rod([x, 0.78, 0.26], [x, 0.78, 0.76], 0.012, 0.012, 4).rod([x, 0.78, 0.6], [x * 0.5, 0.36, 0.55], 0.01, 0.01, 4);
  k.use(K.plain, '#5a3527').ball(0, 0.93, 0.27, 0.11, 0.045, 0.16, 10).rod([-0.29, 1.02, -0.21], [-0.27, 1.02, -0.26], 0.022, 0.022, 7);
  // Basket, lamp and bell.
  k.use(K.boards, '#b98a56'); for (const [x, z, w, d] of [[0, -0.86, 0.36, 0.025], [0, -0.58, 0.36, 0.025], [-0.17, -0.72, 0.025, 0.28], [0.17, -0.72, 0.025, 0.28]]) k.box(w, 0.22, d, x, 0.82, z); k.box(0.34, 0.02, 0.28, 0, 0.82, -0.72);
  k.use(K.lamp, '#fff0bd').ball(0, 0.74, -0.63, 0.055, 0.055, 0.04, 9); k.use(K.lamp, '#ff4a30').box(0.07, 0.045, 0.02, 0, 0.72, 0.79); k.use(K.plain, '#d9a93a').ball(-0.14, 1.06, -0.36, 0.034, 0.03, 0.034, 8);
  return k.build();
}
function tray(red: boolean) {
  const k = new Kit(), body = red ? '#a5271d' : '#2a1d1c', r = random(red ? 1 : 2);
  k.use(K.plain, body).box(0.66, 0.035, 0.48, 0, 0, 0); for (const s of [1, -1]) k.box(0.66, 0.09, 0.025, 0, 0, s * 0.235).box(0.025, 0.09, 0.48, s * 0.32, 0, 0);
  k.use(K.plain, '#d9a93a'); for (const s of [1, -1]) k.box(0.665, 0.014, 0.03, 0, 0.085, s * 0.235).box(0.03, 0.014, 0.485, s * 0.32, 0.085, 0);
  for (const s of [1, -1]) {
    k.use(K.plain, red ? '#f3ede0' : '#2f4f7f').rod([s * 0.15, 0.03, 0], [s * 0.15, 0.115, 0], 0.075, 0.125, 14); k.use(K.plain, red ? '#8b6b45' : '#c98a3c').rod([s * 0.15, 0.1, 0], [s * 0.15, 0.108, 0], 0.112, 0.112, 14);
    for (let i = 0; i < 6; i++) k.use(K.plain, red ? '#cbb089' : '#f2dfae').ball(s * 0.15 + (r() - 0.5) * 0.12, 0.112, (r() - 0.5) * 0.12, 0.05, 0.016, 0.02, 6);
    k.use(K.plain, '#6fb04a').ball(s * 0.15 + 0.03, 0.124, 0.03, 0.022, 0.012, 0.022, 6); k.use(K.plain, '#e98a4a').ball(s * 0.15 - 0.04, 0.124, -0.02, 0.05, 0.02, 0.022, 7);
  }
  k.use(K.plain, '#c43f2b').rod([-0.07, 0.05, 0.18], [0.09, 0.05, 0.18], 0.008, 0.008, 4);
  return k.build();
}

export interface Ride { x: number; y: number; z: number; heading: number; slope: number; speed: number; sideForce: number; steer: number; slide: number; height: number; pedalling: boolean }

/** The delivery rider on their bicycle. */
export class Rider {
  readonly group = new THREE.Group();
  private readonly lean = new THREE.Group();
  private readonly tower = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly wheels: THREE.Mesh[] = [];
  private readonly limbs: Record<string, THREE.Mesh> = {};
  private readonly cranks: THREE.Mesh;
  private body: THREE.Mesh;
  private trays: THREE.Mesh[] = [];
  private stack = '';
  private crank = 0;
  private paint = -1;
  private readonly trayShapes = [tray(true), tray(false)];
  readonly material = kitMaterial({ sway: true });
  roll = 0;

  constructor(private readonly rival = false) {
    const m = this.material, coat = rival ? '#7a2438' : '#27457f', add = (k: Kit, to: THREE.Object3D, line = 0.011) => { const mesh = new THREE.Mesh(k.build(), m); mesh.castShadow = true; to.add(mesh, outline(mesh.geometry, line)); return mesh; };
    const w = wheel();
    for (const z of [-0.55, 0.55]) { const mesh = new THREE.Mesh(w, m); mesh.castShadow = true; const hold = new THREE.Group(); hold.rotation.y = Math.PI / 2; hold.position.set(0, 0.36, z); hold.add(mesh); this.wheels.push(mesh); this.lean.add(hold); }
    this.body = new THREE.Mesh(frame(rival ? '#33363c' : PAINTS[0]), m); this.body.castShadow = true; this.lean.add(this.body);
    const c = new Kit(); c.use(K.plain, '#c8ccd0').rod([0.09, 0, 0], [0.09, 0.17, 0], 0.014, 0.014, 6).rod([-0.09, 0, 0], [-0.09, -0.17, 0], 0.014, 0.014, 6).rod([-0.09, 0, 0], [0.09, 0, 0], 0.02, 0.02, 6); c.use(K.plain, '#23262c').box(0.1, 0.025, 0.08, 0.14, 0.16, 0).box(0.1, 0.025, 0.08, -0.14, -0.185, 0); c.use(K.plain, '#c8ccd0').add(new THREE.TorusGeometry(0.075, 0.01, 5, 18).rotateY(Math.PI / 2));
    this.cranks = new THREE.Mesh(c.build(), m); this.cranks.position.set(0, 0.34, 0.05); this.lean.add(this.cranks);

    // Coat, sash and collar.
    const t = new Kit();
    t.use(K.plain, coat); loft(t, [[0.8, 0.31, 0.235, 0.2], [0.92, 0.27, 0.185, 0.155], [1.04, 0.215, 0.168, 0.132], [1.2, 0.14, 0.192, 0.138], [1.33, 0.075, 0.205, 0.128], [1.42, 0.035, 0.16, 0.1], [1.47, 0.01, 0.075, 0.07]]);
    t.use(K.plain, '#fbf6ea'); loft(t, [[1.0, 0.232, 0.18, 0.143], [1.07, 0.202, 0.18, 0.143]]); loft(t, [[0.795, 0.313, 0.24, 0.205], [0.825, 0.303, 0.23, 0.195]]);
    t.use(K.plain, '#fbf6ea').rod([-0.07, 1.46, 0.03], [-0.03, 1.12, 0.06], 0.026, 0.026, 6).rod([0.07, 1.46, 0.03], [0.03, 1.12, 0.06], 0.026, 0.026, 6);
    t.use(K.plain, '#efc6a4').rod([0, 1.42, 0.02], [0, 1.54, -0.02], 0.058, 0.055, 10);
    t.use(K.plain, coat).ball(-0.19, 1.37, 0.05, 0.085, 0.085, 0.085, 10).ball(0.19, 1.37, 0.05, 0.085, 0.085, 0.085, 10);
    add(t, this.lean);
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.23), new THREE.MeshToonMaterial({ map: coatPicture(rival ? '疾風' : '出前'), transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
    badge.position.set(0, 1.235, 0.279); badge.rotation.x = -0.45; this.lean.add(badge);

    // Head: face, hair and a knotted headband.
    const h = new Kit(), hair = rival ? '#e9e4da' : '#3a2620';
    h.use(K.plain, '#f2cbaa').ball(0, 0, 0, 0.128, 0.148, 0.138, 18).ball(-0.127, -0.01, 0.01, 0.02, 0.034, 0.026, 8).ball(0.127, -0.01, 0.01, 0.02, 0.034, 0.026, 8);
    h.use(K.plain, hair).ball(0, 0.035, 0.026, 0.146, 0.146, 0.142, 16);
    const r = random(rival ? 9 : 4);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832, back = Math.sin(a) > -0.35, y = back ? 0.02 - (i % 3) * 0.045 : 0.1; const from: V3 = [Math.cos(a) * 0.118, y + 0.03, Math.sin(a) * 0.118 + 0.022], len = back ? 0.105 + r() * 0.05 : 0.075; h.rod(from, [from[0] * 1.32, from[1] - len, from[2] * (back ? 1.35 : 1.18)], 0.04, 0.004, 5, false); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.28; h.rod([Math.cos(a) * 0.05, 0.14, Math.sin(a) * 0.05 + 0.02], [Math.cos(a) * 0.12, 0.2 + r() * 0.04, Math.sin(a) * 0.12 + 0.05], 0.045, 0.004, 5, false); }
    h.use(K.plain, rival ? '#26292f' : '#fbf6ea').add(new THREE.TorusGeometry(0.143, 0.018, 7, 26).rotateX(Math.PI / 2).scale(1, 1.5, 1).translate(0, 0.062, 0.014)); h.ball(0, 0.062, 0.165, 0.032, 0.026, 0.024, 8);
    h.use(K.cloth, rival ? '#26292f' : '#fbf6ea').quad([-0.055, -0.13, 0.27], [-0.02, -0.13, 0.27], [0.005, 0.07, 0.165], [-0.02, 0.07, 0.165], [0, 0, 1, 1]).quad([0.03, -0.09, 0.28], [0.065, -0.09, 0.28], [0.025, 0.07, 0.165], [0, 0.07, 0.165], [0, 0, 1, 1]);
    add(h, this.head, 0.009);
    const face = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14, 0, Math.PI, 0.62, 1.75).scale(0.13, 0.15, 0.14).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: facePicture(rival), transparent: true, polygonOffset: true, polygonOffsetFactor: -3 }));
    face.rotation.y = 0; face.position.z = -0.0015; this.head.add(face);
    this.head.position.set(0, 1.655, -0.045); this.lean.add(this.head);

    // Arms and legs are posed every frame.
    const bar = (name: string, color: string, r0: number, r1: number) => { const k = new Kit(); k.use(K.plain, color).rod([0, 0, 0], [0, 1, 0], r0, r1, 10).ball(0, 1, 0, r1, r1 * 1.0, r1, 8); this.limbs[name] = add(k, this.lean, 0.008); };
    for (const s of ['L', 'R']) { bar(`thigh${s}`, '#2b2f3a', 0.088, 0.066); bar(`shin${s}`, '#2b2f3a', 0.062, 0.042); bar(`arm${s}`, coat, 0.072, 0.066); bar(`fore${s}`, '#efc6a4', 0.042, 0.034); const k = new Kit(); k.use(K.plain, '#fbf6ea').ball(0, 0.03, -0.05, 0.045, 0.042, 0.1, 9); k.use(K.plain, '#c43f2b').box(0.085, 0.024, 0.22, 0, -0.022, -0.05); this.limbs[`foot${s}`] = add(k, this.lean, 0.007); }
    const hands = new Kit(); hands.use(K.plain, '#efc6a4').ball(-0.28, 1.035, -0.235, 0.037, 0.033, 0.042, 9).ball(0.33, 1.515, -0.02, 0.05, 0.026, 0.06, 9); add(hands, this.lean, 0.006);
    this.tower.position.set(0.3, 1.55, 0); this.lean.add(this.tower);
    this.group.add(this.lean); this.group.rotation.order = 'YXZ';
    this.pose(0);
    this.limb('armL', vec(-0.2, 1.38, 0.05), vec(-0.32, 1.17, -0.02)); this.limb('foreL', vec(-0.32, 1.17, -0.02), vec(-0.28, 1.04, -0.23));
    this.limb('armR', vec(0.2, 1.38, 0.05), vec(0.43, 1.27, -0.02)); this.limb('foreR', vec(0.43, 1.27, -0.02), vec(0.33, 1.5, -0.02));
  }
  private limb(name: string, a: THREE.Vector3, b: THREE.Vector3) {
    const m = this.limbs[name], d = b.clone().sub(a), long = d.length(), line = this.lean.children[this.lean.children.indexOf(m) + 1];
    for (const o of [m, line]) { o.position.copy(a); o.quaternion.setFromUnitVectors(vec(0, 1, 0), d.clone().normalize()); o.scale.set(1, long, 1); }
  }
  private pose(crank: number) {
    this.cranks.rotation.x = crank;
    for (const [s, x, off] of [['R', 1, 0], ['L', -1, Math.PI]] as const) {
      const hip = vec(x * 0.1, 0.92, 0.24), foot = vec(x * 0.14, 0.39 + Math.cos(crank + off) * 0.17, 0.09 + Math.sin(crank + off) * 0.17);
      const line = foot.clone().sub(hip), far = Math.min(line.length(), 0.838), A = 0.42, B = 0.42, along = (A * A - B * B + far * far) / (2 * far), up = Math.sqrt(Math.max(0, A * A - along * along));
      line.normalize();
      const fwd = vec(x * 0.12, 0.35, -1).addScaledVector(line, -vec(x * 0.12, 0.35, -1).dot(line)).normalize(), knee = hip.clone().addScaledVector(line, along).addScaledVector(fwd, up);
      this.limb(`thigh${s}`, hip, knee); this.limb(`shin${s}`, knee, foot);
      const f = this.limbs[`foot${s}`], o = this.lean.children[this.lean.children.indexOf(f) + 1];
      for (const q of [f, o]) { q.position.copy(foot); q.rotation.set(0.18 * Math.sin(crank + off), 0, 0); }
    }
  }
  top(out: THREE.Vector3) { return (this.trays[this.trays.length - 1] ?? this.tower).getWorldPosition(out); }

  update(b: Ride, tower: { trays: string[]; side: number; front: number } | null, paint: number, dt: number, time: number) {
    if (!this.rival && paint !== this.paint) { this.paint = paint; this.body.geometry.dispose(); this.body.geometry = frame(PAINTS[paint]); }
    this.group.position.set(b.x, b.y, b.z);
    this.group.rotation.set(-Math.atan(b.slope) + Math.min(b.height * 0.13, 0.2), -(b.heading + b.steer * b.slide * 0.45), 0);
    this.roll += (Math.atan2(b.sideForce, 9.8) * 0.85 - this.roll) * Math.min(1, dt * 10);
    this.lean.rotation.z = -this.roll;
    for (const w of this.wheels) w.rotation.z += (b.speed * dt) / 0.36;
    if (b.pedalling) this.crank -= clamp(b.speed, 1.5, 12) * dt * 0.95; else this.crank += (Math.round((this.crank - 1.57) / Math.PI) * Math.PI + 1.57 - this.crank) * Math.min(1, dt * 4);
    this.pose(this.crank);
    this.head.rotation.set(0.05 + Math.sin(time * 1.7) * 0.02, -b.steer * 0.32, this.roll * 0.55);
    if (!tower) return;
    const key = tower.trays.join();
    if (key !== this.stack) {
      this.stack = key;
      this.trays.forEach((x) => x.removeFromParent());
      const ids = [...new Set(tower.trays)];
      this.trays = tower.trays.map((id) => { const x = this.newTray(ids.indexOf(id) % 2 === 0); this.tower.add(x); return x; });
    }
    this.tower.rotation.z = this.roll * 0.7;
    let x = 0, y = 0, z = 0;
    this.trays.forEach((m, i) => {
      const share = 0.35 + (0.9 * (i + 1)) / this.trays.length, roll = tower.side * share, pitch = tower.front * share;
      m.position.set(x, y, z); m.rotation.set(-pitch, 0, -roll);
      x += Math.sin(roll) * TRAY; z -= Math.sin(pitch) * TRAY; y += Math.cos(roll) * Math.cos(pitch) * TRAY;
    });
  }
  newTray(red: boolean) { const m = new THREE.Mesh(this.trayShapes[red ? 0 : 1], this.material); m.castShadow = true; m.add(outline(m.geometry, 0.007)); return m; }
}

function carShape(kind: CarKind) {
  const k = new Kit(), { length: L, width: W, height: H } = CAR[kind], tyre = (z: number, r = 0.31) => { k.use(K.plain, '#26292e'); for (const s of [1, -1]) k.rod([s * (W / 2 - 0.16), r, z], [s * (W / 2 + 0.01), r, z], r, r, 12); k.use(K.plain, '#c8ccd0'); for (const s of [1, -1]) k.rod([s * (W / 2), r, z], [s * (W / 2 + 0.02), r, z], r * 0.5, r * 0.5, 10); };
  const lights = (y: number) => { for (const s of [1, -1]) { k.use(K.lamp, '#fff1c4').box(0.24, 0.15, 0.05, s * (W / 2 - 0.22), y, -L / 2 - 0.01); k.use(K.lamp, '#ff4a30').box(0.2, 0.13, 0.05, s * (W / 2 - 0.2), y, L / 2 + 0.01); } };
  if (kind === 'cycle') {
    const w = wheel(); for (const z of [-0.52, 0.52]) { const g = w.clone().rotateY(Math.PI / 2).translate(0, 0.36, z); k.use(K.plain, '#3b4048').add(g); }
    k.use(K.plain, '#5f8fa8').rod([0, 0.36, 0.52], [0, 0.4, 0], 0.025, 0.025, 6).rod([0, 0.4, 0], [0, 0.95, -0.4], 0.03, 0.03, 6).rod([0, 0.4, 0], [0, 0.9, 0.22], 0.025, 0.025, 6).rod([0, 1, -0.38], [0, 0.36, -0.52], 0.025, 0.025, 6);
    k.use(K.plain, '#f0e6d2'); loft(k, [[0.86, 0.26, 0.19, 0.16], [1.1, 0.16, 0.17, 0.13], [1.36, 0.05, 0.19, 0.12], [1.46, 0.01, 0.07, 0.07]]);
    for (const s of [1, -1]) { k.use(K.plain, '#3b4a6b').rod([s * 0.1, 0.92, 0.2], [s * 0.13, 0.68, -0.18], 0.08, 0.06, 7).rod([s * 0.13, 0.68, -0.18], [s * 0.12, 0.3 + (s > 0 ? 0.2 : 0), 0.05], 0.055, 0.045, 7); k.use(K.plain, '#f0e6d2').rod([s * 0.18, 1.35, 0.05], [s * 0.24, 1.03, -0.3], 0.055, 0.04, 7); }
    k.use(K.plain, '#efc6a4').ball(0, 1.62, -0.03, 0.13, 0.15, 0.14, 12); k.use(K.plain, '#d9b36a').rod([0, 1.7, -0.02], [0, 1.72, -0.02], 0.26, 0.25, 14).ball(0, 1.74, -0.02, 0.145, 0.09, 0.145, 12);
    return k.build();
  }
  if (kind === 'bus') {
    k.use(K.plain, '#fbf6ea').box(W, 2.35, L, 0, 0.4, 0); k.use(K.plain, '#c43f2b').box(W + 0.03, 0.5, L + 0.03, 0, 0.62, 0).box(W + 0.03, 0.12, L + 0.03, 0, 2.55, 0);
    for (const s of [1, -1]) k.use(K.glass, '#3b4048').quad([(W / 2 + 0.02) * s, 1.4, L * 0.46 * s], [(W / 2 + 0.02) * s, 1.4, -L * 0.46 * s], [(W / 2 + 0.02) * s, 2.35, -L * 0.46 * s], [(W / 2 + 0.02) * s, 2.35, L * 0.46 * s], [0, 0, 6, 1]).quad([(-W / 2 + 0.12) * s, 1.25, (L / 2 + 0.02) * s], [(W / 2 - 0.12) * s, 1.25, (L / 2 + 0.02) * s], [(W / 2 - 0.12) * s, 2.35, (L / 2 + 0.02) * s], [(-W / 2 + 0.12) * s, 2.35, (L / 2 + 0.02) * s], [0, 0, 2, 1]);
    k.use(K.glow, '#ffcf70').box(1.2, 0.2, 0.04, 0, 2.42, -L / 2 - 0.02); lights(0.75); tyre(-L * 0.32, 0.42); tyre(L * 0.28, 0.42);
    return k.build();
  }
  if (kind === 'van') { van(k, '#ffffff'); return k.build(); }
  if (kind === 'kei') {
    k.use(K.plain, '#ffffff').box(W, 0.5, L, 0, 0.42, 0).box(W, 0.95, 1.25, 0, 0.85, -L / 2 + 0.68).box(W, 0.3, 0.06, 0, 0.9, L / 2 - 0.03).box(0.06, 0.3, 1.95, W / 2 - 0.03, 0.9, 0.65).box(0.06, 0.3, 1.95, -W / 2 + 0.03, 0.9, 0.65);
    k.use(K.glass, '#26292e').box(W + 0.02, 0.5, 0.85, 0, 1.2, -L / 2 + 0.7).box(W - 0.16, 0.52, 1.28, 0, 1.18, -L / 2 + 0.68); k.use(K.boards, '#b98a56').box(1.1, 0.5, 0.9, 0.05, 0.92, 0.45); k.use(K.leafy, '#6fa843').ball(0, 1.05, 1.25, 0.5, 0.3, 0.32, 8);
    lights(0.7); tyre(-L * 0.32); tyre(L * 0.3); return k.build();
  }
  // Hatchback and taxi.
  const box = (z0: number, z1: number, y0: number, y1: number, in0: number, in1: number, w = W) => { const a: V3[] = [[-w / 2, y0, z0], [w / 2, y0, z0], [w / 2, y0, z1], [-w / 2, y0, z1]], b: V3[] = [[-w / 2 + 0.12, y1, z0 + in0], [w / 2 - 0.12, y1, z0 + in0], [w / 2 - 0.12, y1, z1 - in1], [-w / 2 + 0.12, y1, z1 - in1]]; k.quad(a[1], a[0], b[0], b[1], [0, 0, 1.6, 1]).quad(a[3], a[2], b[2], b[3], [0, 0, 1.6, 1]).quad(a[2], a[1], b[1], b[2], [0, 0, 2, 1]).quad(a[0], a[3], b[3], b[0], [0, 0, 2, 1]); return b; };
  k.use(K.plain, '#ffffff').box(W, 0.52, L, 0, 0.32, 0).box(W - 0.1, 0.1, L - 0.16, 0, 0.84, 0);
  k.use(K.glass, '#33363c'); const roof = box(-L * 0.2, L * (kind === 'taxi' ? 0.3 : 0.44), 0.9, H - 0.06, 0.55, 0.38);
  k.use(K.plain, '#ffffff').quad(roof[3], roof[2], roof[1], roof[0]).box(W - 0.26, 0.05, (roof[2][2] - roof[0][2]), 0, H - 0.07, (roof[2][2] + roof[0][2]) / 2); k.use(K.plain, '#33363c').box(W + 0.02, 0.12, L + 0.04, 0, 0.3, 0);
  if (kind === 'taxi') { k.use(K.glow, '#ffcf70').box(0.5, 0.17, 0.2, 0, H - 0.02, 0.1); k.use(K.plain, '#2f6b57').box(W + 0.015, 0.14, L * 0.98, 0, 0.6, 0); }
  lights(0.62); tyre(-L * 0.31); tyre(L * 0.31);
  return k.build();
}
function personShape(i: number) {
  const k = new Kit(), top = ['#f3f0e6', '#d9574a', '#5f8fc4', '#e9b84a', '#6fae8a'][i], low = ['#33405c', '#7a6a58', '#e8e0d0', '#3d5a50', '#46384c'][i], hair = ['#2a2220', '#3b2a22', '#5a4030', '#24242a', '#c9c4ba'][i], skirt = i === 1 || i === 3;
  k.use(K.plain, top); loft(k, [[0.78, 0, 0.19, 0.13], [0.95, 0, 0.165, 0.12], [1.2, 0, 0.2, 0.13], [1.34, 0, 0.15, 0.1], [1.4, 0, 0.06, 0.06]], 10);
  if (skirt) { k.use(K.plain, low); loft(k, [[0.4, 0, 0.27, 0.23], [0.85, 0, 0.18, 0.13]], 10); }
  for (const s of [1, -1]) { k.limb = s; k.use(K.plain, skirt ? '#efc6a4' : low).rod([s * 0.09, 0.82, 0], [s * 0.09, 0.08, 0], 0.075, 0.05, 7); k.use(K.plain, '#2b2f3a').ball(s * 0.09, 0.06, -0.04, 0.055, 0.05, 0.11, 7); k.limb = s * 2; k.use(K.plain, top).rod([s * 0.21, 1.3, 0], [s * 0.25, 1.05, 0], 0.055, 0.045, 7); k.use(K.plain, '#efc6a4').rod([s * 0.25, 1.05, 0], [s * 0.25, 0.8, -0.03], 0.036, 0.034, 6); }
  k.limb = 0; k.use(K.plain, '#efc6a4').ball(0, 1.55, 0, 0.115, 0.135, 0.12, 12); k.use(K.plain, hair).ball(0, 1.585, 0.022, 0.13, 0.13, 0.126, 12);
  if (i === 1) k.ball(0, 1.45, 0.11, 0.1, 0.17, 0.06, 8); if (i === 2) { k.use(K.plain, '#e8d9b0').rod([0, 1.63, 0], [0, 1.65, 0], 0.24, 0.23, 14).ball(0, 1.66, 0, 0.13, 0.08, 0.13, 10); }
  if (i === 3) { k.use(K.plain, '#f0a9b6').rod([0.3, 0.9, -0.05], [0.18, 2.05, 0], 0.012, 0.012, 4); k.rod([0.18, 1.9, 0], [0.18, 2.12, 0], 0.55, 0.02, 12, false); }
  if (i === 4) k.use(K.boards, '#8a6344').box(0.22, 0.26, 0.1, 0, 1.0, 0.15); if (i === 0) k.use(K.plain, '#8b3b2f').box(0.24, 0.3, 0.12, 0, 1.02, 0.17);
  k.use(K.plain, '#2a2220'); for (const s of [1, -1]) k.ball(s * 0.045, 1.555, -0.112, 0.014, 0.022, 0.01, 6);
  return k.build();
}
function catShape(color: string, patch: string) {
  const k = new Kit(); k.use(K.plain, color).ball(0, 0.24, 0.02, 0.09, 0.09, 0.2, 10).ball(0, 0.34, -0.22, 0.085, 0.078, 0.08, 10); k.use(K.plain, patch).ball(0.02, 0.29, 0.08, 0.075, 0.06, 0.1, 8);
  for (const s of [1, -1]) { k.rod([s * 0.045, 0.38, -0.21], [s * 0.06, 0.47, -0.2], 0.032, 0.004, 5); k.limb = s; k.use(K.plain, color).rod([s * 0.05, 0.22, -0.12], [s * 0.05, 0, -0.13], 0.025, 0.022, 5); k.limb = -s; k.rod([s * 0.05, 0.22, 0.14], [s * 0.05, 0, 0.15], 0.028, 0.022, 5); k.limb = 0; k.use(K.plain, '#2a2220').ball(s * 0.03, 0.35, -0.292, 0.01, 0.014, 0.008, 5); k.use(K.plain, patch); }
  k.rod([0, 0.27, 0.2], [0, 0.42, 0.33], 0.024, 0.02, 6).rod([0, 0.42, 0.33], [0.03, 0.56, 0.31], 0.02, 0.012, 6); return k.build();
}
function luckyCat() {
  const k = new Kit(); k.use(K.plain, '#c43f2b').rod([0, 0, 0], [0, 0.14, 0], 0.36, 0.34, 16); k.use(K.plain, '#fffaf0').ball(0, 0.45, 0, 0.3, 0.34, 0.26, 16).ball(0, 0.92, 0, 0.27, 0.24, 0.24, 16).ball(-0.17, 0.24, 0.16, 0.1, 0.09, 0.12, 9).ball(0.17, 0.24, 0.16, 0.1, 0.09, 0.12, 9).rod([-0.24, 0.6, 0.06], [-0.32, 1.12, 0.1], 0.075, 0.065, 9).ball(-0.33, 1.16, 0.11, 0.09, 0.08, 0.08, 9).ball(0.17, 0.5, 0.22, 0.08, 0.08, 0.08, 9);
  for (const s of [1, -1]) { k.use(K.plain, '#fffaf0').rod([s * 0.15, 1.08, 0], [s * 0.2, 1.27, 0], 0.09, 0.01, 6); k.use(K.plain, '#e2492f').rod([s * 0.15, 1.1, 0.03], [s * 0.19, 1.22, 0.03], 0.05, 0.006, 5); k.use(K.plain, '#2a2220').rod([s * 0.14, 0.95, 0.215], [s * 0.06, 0.95, 0.235], 0.014, 0.014, 5); }
  k.use(K.plain, '#c43f2b').add(new THREE.TorusGeometry(0.2, 0.03, 6, 20).rotateX(1.57).translate(0, 0.72, 0)); k.use(K.glow, '#e9b93c').ball(0, 0.66, 0.24, 0.05, 0.05, 0.05, 9); k.use(K.glow, '#e9b93c').ball(0.02, 0.42, 0.27, 0.14, 0.18, 0.04, 12); k.use(K.plain, '#e98a7a').ball(0, 0.9, 0.245, 0.024, 0.018, 0.012, 6); return k.build();
}
const TINTS = ['#ffffff', '#d9584a', '#5b8ec2', '#f1c95a', '#8fbfa4', '#3d4350', '#e8e2d4', '#b9d3e6'];

export class Crowd {
  readonly group = new THREE.Group();
  private readonly cars = new Map<CarKind, THREE.InstancedMesh>();
  private readonly people: { mesh: THREE.InstancedMesh; life: THREE.InstancedBufferAttribute; ids: number[] }[] = [];
  private readonly lucky: THREE.InstancedMesh;
  private readonly o = new THREE.Object3D();
  private readonly gait: number[];

  constructor(private readonly town: Town, game: Game) {
    const m = kitMaterial(), w = kitMaterial({ walk: true });
    for (const kind of Object.keys(CAR) as CarKind[]) {
      const list = game.traffic.cars.filter((c) => c.kind === kind), mesh = new THREE.InstancedMesh(carShape(kind), m, list.length);
      list.forEach((c, i) => mesh.setColorAt(i, new THREE.Color(kind === 'bus' || kind === 'cycle' ? '#ffffff' : kind === 'taxi' ? '#f6e3a0' : TINTS[Math.floor(c.tint * TINTS.length)])));
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.cars.set(kind, mesh); this.group.add(mesh);
    }
    const shapes = [...[0, 1, 2, 3, 4].map(personShape), catShape('#f3efe6', '#e09a4a'), catShape('#3a3a40', '#5a5a60')];
    shapes.forEach((g, i) => {
      const ids = game.traffic.walkers.filter((q) => (q.cat ? 5 + (q.id % 2) : q.id % 5) === i).map((q) => q.id), life = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, ids.length) * 4), 4);
      g.setAttribute('aLife', life);
      const mesh = new THREE.InstancedMesh(g, w, ids.length); mesh.castShadow = true; mesh.frustumCulled = false; this.people.push({ mesh, life, ids }); this.group.add(mesh);
    });
    this.gait = game.traffic.walkers.map((q) => q.tint * 6);
    this.lucky = new THREE.InstancedMesh(luckyCat(), m, town.cats.length); this.lucky.castShadow = true; this.lucky.frustumCulled = false; this.group.add(this.lucky);
  }
  update(game: Game, dt: number, time: number) {
    const o = this.o, n = new Map<CarKind, number>();
    o.scale.setScalar(1);
    for (const c of game.traffic.cars) { const i = n.get(c.kind) ?? 0; n.set(c.kind, i + 1); o.position.set(c.x, c.y, c.z); o.rotation.set(Math.atan(c.pitch), -c.heading, 0, 'YXZ'); o.updateMatrix(); this.cars.get(c.kind)!.setMatrixAt(i, o.matrix); }
    for (const m of this.cars.values()) m.instanceMatrix.needsUpdate = true;
    for (const p of this.people) {
      p.ids.forEach((id, i) => {
        const w = game.traffic.walkers[id]; this.gait[id] += dt * w.pace * (w.cat ? 9 : 5.2);
        o.position.set(w.x, w.y, w.z); o.rotation.set(0, -w.heading, 0, 'YXZ'); o.updateMatrix(); p.mesh.setMatrixAt(i, o.matrix);
        p.life.setXYZW(i, this.gait[id], w.moving ? (w.leap > 0 ? 1.6 : 0.75) : 0, w.leap > 0 ? Math.sin((w.leap / 0.7) * Math.PI) * (w.cat ? 0.5 : 0.35) : 0, 0);
      });
      p.mesh.instanceMatrix.needsUpdate = p.life.needsUpdate = true;
    }
    this.town.cats.forEach((c, i) => { const found = game.save.cats.includes(i); o.position.set(c.x, c.y + (found ? -50 : 0.04 + Math.abs(Math.sin(time * 2 + i)) * 0.07), c.z); o.rotation.set(0, c.rot + Math.sin(time + i) * 0.25, 0); o.updateMatrix(); this.lucky.setMatrixAt(i, o.matrix); });
    this.lucky.instanceMatrix.needsUpdate = true;
  }
}
