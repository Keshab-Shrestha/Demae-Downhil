import { expect, test } from 'vitest';
import { Game } from '../src/core/game';
import { BOUNDS } from '../src/core/roads';
import { Town } from '../src/core/town';
import { play } from './bot';

test('ten minutes of endless orders', () => {
  const g = new Game(new Town());
  let empty = 0, longest = 0;
  const trail: number[] = [];
  const { seen, bot } = play(g, 600, undefined, (q) => {
    empty = q.offers.length + q.jobs.length ? 0 : empty + 1 / 60;
    longest = Math.max(longest, empty);
    if (Math.abs(q.bike.x) > BOUNDS.x + 1 || q.bike.z > BOUNDS.south + 1 || q.bike.z < BOUNDS.north - 1) throw Error('left the town');
    if (!Number.isFinite(q.bike.x + q.bike.y + q.tower.side)) throw Error('broken state');
    trail.push(q.bike.y - q.town.height(q.bike.x, q.bike.z));
  });
  console.log('delivered', g.delivered, 'missed', g.missed, 'yen', g.save.money, 'rating', g.save.rating.toFixed(2), 'streak', g.save.bestStreak, 'rescues', bot.rescues, seen);
  expect(g.delivered).toBeGreaterThan(5);
  expect(g.offers.length + g.jobs.length).toBeGreaterThan(0);
  expect(longest).toBeLessThan(0.1);
  expect(Math.min(...trail.filter((_, i) => i % 7 === 0))).toBeGreaterThan(-0.05);
  expect(bot.rescues).toBeLessThan(8);
}, 60000);
