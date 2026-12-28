import { expect, test } from 'vitest';
import { toMap, toRim, zoomFor } from '../src/core/mapmath';

test('the riding direction is always up', () => {
  for (let h = -7; h < 7; h += 0.37) {
    const m = toMap(Math.sin(h) * 50, -Math.cos(h) * 50, h, 2);
    expect(m.x).toBeCloseTo(0, 6);
    expect(m.y).toBeCloseTo(-100, 6);
    const right = toMap(Math.cos(h) * 10, Math.sin(h) * 10, h, 1);
    expect(right.x).toBeCloseTo(10, 6);
    expect(right.y).toBeCloseTo(0, 6);
  }
});
test('far icons sit on the rim in the right direction', () => {
  expect(toRim(110, 100, 100, 100, 50)).toEqual({ x: 110, y: 100, edge: false });
  const q = toRim(400, 500, 100, 100, 50);
  expect(q.edge).toBe(true);
  expect(Math.hypot(q.x - 100, q.y - 100)).toBeCloseTo(50, 6);
  expect((q.y - 100) / (q.x - 100)).toBeCloseTo(4 / 3, 6);
});
test('the map widens with speed', () => {
  expect(zoomFor(0, 2)).toBe(2);
  expect(zoomFor(15, 2)).toBeLessThan(zoomFor(5, 2));
  expect(zoomFor(500, 2)).toBeGreaterThan(0.5);
});
