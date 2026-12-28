import type { Game } from '../core/game';
import { toMap, toRim, zoomFor } from '../core/mapmath';
import { HALF_SIZE, RAIL_Z, districtAt } from '../core/roads';
import type { Place, Town } from '../core/town';
import { MARK } from './effects';
import { FONT } from './signs';

const PX = 1.25; // pixels per metre on the painted town map
const LAND: Record<string, string> = { shrine: '#a9c78f', lanes: '#c4d0a8', arcade: '#ddd2bd', tea: '#b5d383', harbour: '#d3d2c8' };

export class Maps {
  private readonly base = document.createElement('canvas');
  private readonly mini: CanvasRenderingContext2D;
  route: { x: number; z: number }[] = [];
  private wait = 0;
  private zoom = 1;

  constructor(private readonly town: Town, canvas: HTMLCanvasElement) {
    this.mini = canvas.getContext('2d')!;
    const S = HALF_SIZE * 2 * PX, c = this.base.getContext('2d')!;
    this.base.width = this.base.height = S;
    const at = (v: number) => (v + HALF_SIZE) * PX;
    for (let x = -HALF_SIZE; x < HALF_SIZE; x += 10) for (let z = -HALF_SIZE; z < HALF_SIZE; z += 10) { const out = Math.abs(x) > 775 || z < -745; c.fillStyle = z >= 585 ? '#6db4dc' : out ? '#7fa06d' : LAND[districtAt(x, z)]; c.fillRect(at(x), at(z), 10 * PX + 1, 10 * PX + 1); }
    c.fillStyle = '#5b8a4f66'; for (const t of town.trees) { c.beginPath(); c.arc(at(t.x), at(t.z), 2.6 * PX, 0, 7); c.fill(); }
    for (const b of town.buildings) { c.save(); c.translate(at(b.x), at(b.z)); c.rotate(-b.rot); c.fillStyle = b.style === 'shrine' || b.style === 'pagoda' ? '#c4381f' : b.poi ? '#8a7a68' : '#b3a894'; c.fillRect((-b.w / 2) * PX, (-b.d / 2) * PX, b.w * PX, b.d * PX); c.restore(); }
    c.lineCap = c.lineJoin = 'round';
    for (const pass of [0, 1]) for (const e of town.roads.edges) { c.beginPath(); for (const p of e.points) c.lineTo(at(p.x), at(p.z)); c.lineWidth = (e.half * 2 + (pass ? 0 : 3.4)) * PX * (e.kind === 'main' ? 1.15 : 1); c.strokeStyle = pass ? (e.kind === 'main' ? '#ffffff' : e.kind === 'steps' ? '#efe0c4' : '#f7f4ec') : '#5c6474'; c.setLineDash(pass && e.kind === 'steps' ? [2, 7] : []); c.stroke(); }
    c.setLineDash([]); c.strokeStyle = '#3d4350'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, at(RAIL_Z)); c.lineTo(S, at(RAIL_Z)); c.stroke(); c.lineWidth = 8; c.setLineDash([2, 7]); c.stroke();
  }

  /** The line to follow, renewed often enough to catch a wrong turn. */
  navigate(game: Game, dt: number) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.3;
    const t = game.target;
    this.route = t ? this.town.roads.route(game.bike.x, game.bike.z, t.x, t.z)?.path ?? [] : [];
    if (t && this.route.length) this.route.push({ x: t.x, z: t.z });
  }
  refresh() { this.wait = 0; }
  get distance() { let d = 0; for (let i = 1; i < this.route.length; i++) d += Math.hypot(this.route[i].x - this.route[i - 1].x, this.route[i].z - this.route[i - 1].z); return d; }

  private icon(c: CanvasRenderingContext2D, x: number, y: number, kind: Place['kind'], r: number, strong: boolean) {
    const [text, color] = MARK[kind];
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r + (strong ? 4 : 2), 0, 7); c.fill(); c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.font = `900 ${r * 1.15}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + r * 0.07);
  }

  /** The round map: the rider stays put and the town turns underneath. */
  drawMini(game: Game, dt: number) {
    const c = this.mini, S = c.canvas.width, R = S / 2 - 12, cx = S / 2, cy = S / 2, py = cy + R * 0.3, b = game.bike;
    this.zoom += (zoomFor(b.speed, 2.5) - this.zoom) * Math.min(1, dt * 2.5);
    const k = this.zoom;
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fillStyle = '#7fa06d'; c.fill(); c.clip();
    c.translate(cx, py); c.rotate(-b.heading); c.scale(k / PX, k / PX);
    c.drawImage(this.base, -(b.x + HALF_SIZE) * PX, -(b.z + HALF_SIZE) * PX);
    if (this.route.length > 1) {
      c.lineCap = c.lineJoin = 'round';
      for (const [w, color] of [[17, '#1b2233'], [11, '#ff7a1f']] as const) { c.beginPath(); for (const p of this.route) c.lineTo((p.x - b.x) * PX, (p.z - b.z) * PX); c.lineWidth = (w / k) * PX; c.strokeStyle = color; c.stroke(); }
    }
    c.restore();
    const put = (x: number, z: number) => { const m = toMap(x - b.x, z - b.z, b.heading, k); return { x: cx + m.x, y: py + m.y }; };
    c.fillStyle = '#ffffffd0'; for (const v of game.traffic.cars) { const m = put(v.x, v.z); if (!toRim(m.x, m.y, cx, cy, R - 6).edge) { c.beginPath(); c.arc(m.x, m.y, 4.5, 0, 7); c.fill(); } }
    c.lineWidth = 10; c.strokeStyle = '#1b2233'; c.beginPath(); c.arc(cx, cy, R + 2, 0, 7); c.stroke(); c.lineWidth = 3; c.strokeStyle = '#fdf8ec'; c.beginPath(); c.arc(cx, cy, R + 2, 0, 7); c.stroke();
    const goals = new Map(game.jobs.map((o) => [game.goal(o).id, true])), now = game.target;
    // Off the map, only the nearest place of each kind shows on the rim.
    const closest = new Map<string, Place>(), away = (p: Place) => Math.hypot(p.x - b.x, p.z - b.z);
    for (const p of this.town.places) { const old = closest.get(p.kind); if (!old || away(p) < away(old)) closest.set(p.kind, p); }
    for (const p of this.town.places) {
      const goal = goals.has(p.id);
      if (p.kind === 'door' && !goal) continue;
      const m = put(p.x, p.z), q = toRim(m.x, m.y, cx, cy, R - 12);
      if (q.edge && !goal && closest.get(p.kind) !== p) continue;
      this.icon(c, q.x, q.y, p.kind, goal ? 17 : q.edge ? 10 : 13, goal);
    }
    if (now && !now.place) { const m = put(now.x, now.z), q = toRim(m.x, m.y, cx, cy, R - 12); c.fillStyle = '#ff7a1f'; c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.arc(q.x, q.y, 14, 0, 7); c.fill(); c.stroke(); }
    if (game.run?.rival) { const m = put(game.run.rival.x, game.run.rival.z), q = toRim(m.x, m.y, cx, cy, R - 12); this.icon(c, q.x, q.y, 'rival', 14, true); }
    // North.
    const n = { x: cx - Math.sin(b.heading) * (R + 2), y: cy - Math.cos(b.heading) * (R + 2) };
    c.fillStyle = '#1b2233'; c.beginPath(); c.arc(n.x, n.y, 15, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = `900 21px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', n.x, n.y + 1);
    c.save(); c.translate(cx, py); c.beginPath(); c.moveTo(0, -20); c.lineTo(14, 15); c.lineTo(0, 7); c.lineTo(-14, 15); c.closePath(); c.fillStyle = '#ffd23e'; c.strokeStyle = '#1b2233'; c.lineWidth = 5; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore();
  }

  /** The whole town, north up. */
  drawFull(canvas: HTMLCanvasElement, game: Game, cursor: { x: number; z: number } | null) {
    const c = canvas.getContext('2d')!, S = canvas.width, k = S / (HALF_SIZE * 2), at = (v: number) => (v + HALF_SIZE) * k;
    c.drawImage(this.base, 0, 0, S, S);
    if (this.route.length > 1) for (const [w, color] of [[11, '#1b2233'], [7, '#ff7a1f']] as const) { c.lineCap = c.lineJoin = 'round'; c.beginPath(); for (const p of this.route) c.lineTo(at(p.x), at(p.z)); c.lineWidth = w; c.strokeStyle = color; c.stroke(); }
    const goals = new Set(game.jobs.map((o) => game.goal(o).id));
    for (const p of [...this.town.places].sort((a, b) => Number(goals.has(a.id)) - Number(goals.has(b.id)))) if (p.kind !== 'door' || goals.has(p.id)) this.icon(c, at(p.x), at(p.z), p.kind, goals.has(p.id) ? 17 : 14, goals.has(p.id));
    c.fillStyle = '#1b2233'; c.font = `900 30px ${FONT}`; c.textAlign = 'center';
    for (const [t, x, z] of [['Shrine hill 山上', 30, -690], ['Back lanes 路地', -640, 40], ['Arcade 商店街', -20, 55], ['Tea fields 茶畑', 560, 20], ['Harbour 港', -40, 535]] as const) { c.lineWidth = 8; c.lineJoin = 'round'; c.strokeStyle = '#fdf8ec'; c.strokeText(t, at(x), at(z)); c.fillText(t, at(x), at(z)); }
    if (game.waypoint) { c.fillStyle = '#ff7a1f'; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(at(game.waypoint.x), at(game.waypoint.z), 12, 0, 7); c.fill(); c.stroke(); }
    if (cursor) { c.strokeStyle = '#1b2233'; c.lineWidth = 3; c.beginPath(); c.arc(at(cursor.x), at(cursor.z), 16, 0, 7); c.moveTo(at(cursor.x) - 26, at(cursor.z)); c.lineTo(at(cursor.x) + 26, at(cursor.z)); c.moveTo(at(cursor.x), at(cursor.z) - 26); c.lineTo(at(cursor.x), at(cursor.z) + 26); c.stroke(); }
    c.save(); c.translate(at(game.bike.x), at(game.bike.z)); c.rotate(game.bike.heading); c.beginPath(); c.moveTo(0, -19); c.lineTo(13, 14); c.lineTo(0, 7); c.lineTo(-13, 14); c.closePath(); c.fillStyle = '#ffd23e'; c.strokeStyle = '#1b2233'; c.lineWidth = 5; c.stroke(); c.fill(); c.restore();
  }
}
