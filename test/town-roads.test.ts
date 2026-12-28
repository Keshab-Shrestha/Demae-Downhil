import { describe, expect, test } from 'vitest';
import { BOUNDS, Roads, districtAt } from '../src/core/roads';
const roads = new Roads();
describe('road network', () => {
  test('is much bigger than v0.1: over 8 km of road across 1.5 km', () => {
    const total = roads.edges.reduce((n, e) => n + e.length, 0);
    const xs = Object.values(roads.nodes).map((n) => n.x);
    const worst = roads.edges.map((e) => { let m = 0; for (let i = 6; i <= e.length; i++) m = Math.max(m, Math.abs(e.points[i].y - e.points[i - 6].y) / 6); return [`${e.a.id}-${e.b.id}`, +m.toFixed(2)] as const; }).sort((a, b) => b[1] - a[1]);
    console.log('km', total / 1000, 'steepest', worst.slice(0, 12).join(' '), 'dead ends', Object.values(roads.nodes).filter((n) => n.edges.length < 2).map((n) => n.id));
    expect(total).toBeGreaterThan(8000);
    expect(BOUNDS.x * 2).toBeGreaterThanOrEqual(1500);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1200);
    expect(worst[0][1]).toBeLessThan(0.27);
  });
  test('has no dead ends and reaches everywhere', () => {
    const nodes = Object.values(roads.nodes);
    for (const n of nodes) {
      expect(n.edges.length).toBeGreaterThanOrEqual(2);
      const r = roads.route(roads.nodes.t2.x, roads.nodes.t2.z, n.x, n.z);
      expect(r).not.toBeNull();
      const end = r!.path.at(-1)!;
      expect(Math.hypot(end.x - n.x, end.z - n.z)).toBeLessThan(3);
    }
  });
  test('routes are continuous and near the shortest', () => {
    for (const [a, b] of [['t2', 'q2'], ['h1', 'v5'], ['l3', 'l3'], ['a2', 'a3']]) {
      const r = roads.route(roads.nodes[a].x, roads.nodes[a].z, roads.nodes[b].x, roads.nodes[b].z)!;
      for (let i = 1; i < r.path.length; i++) expect(Math.hypot(r.path[i].x - r.path[i - 1].x, r.path[i].z - r.path[i - 1].z)).toBeLessThan(6);
      expect(r.length).toBeLessThan(Math.hypot(roads.nodes[a].x - roads.nodes[b].x, roads.nodes[a].z - roads.nodes[b].z) * 1.7 + 5);
    }
  });
  test('roads bank by less than five degrees', () => {
    let worst = 0;
    for (const e of roads.edges) for (let s = 14; s < e.length - 14; s += 5) {
      const l = roads.place(e, s, -e.half + 0.3).y, r = roads.place(e, s, e.half - 0.3).y;
      worst = Math.max(worst, Math.abs(l - r) / (2 * e.half - 0.6));
    }
    expect(Math.atan(worst) * 180 / Math.PI).toBeLessThan(5);
  });
  test('covers five districts', () => {
    expect(new Set(roads.edges.map((e) => districtAt(e.points[e.length >> 1].x, e.points[e.length >> 1].z))).size).toBe(5);
  });
});
