import { expect, test } from 'vitest';
import { FINISH_HOLD_MS, finishLineAt, glide } from '../src/finish';
import { createRace } from '../src/raceEngine';

test('the winners stay on screen, in finishing order, for the whole hold', () => {
  for (const count of [2, 3, 8, 50, 200]) {
    for (const duration of [5, 60, 600]) {
      const race = createRace(count, duration);
      const widths = 2 + Math.min(duration, 90) / 30;
      for (let since = 0; since <= FINISH_HOLD_MS / 1000; since += 0.25) {
        const t = duration + since;
        const home = race.order.filter((duck) => race.finishTime[duck] < t);
        const xs = home.map((duck) => finishLineAt(race, t) + glide(race, duck, t, widths));
        xs.forEach((x, place) => {
          expect(x).toBeLessThan(1);
          expect(x).toBeGreaterThanOrEqual(0.5);
          if (place > 0) expect(x).toBeLessThan(xs[place - 1]);
        });
      }
    }
  }
});
