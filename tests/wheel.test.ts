import { expect, test } from 'vitest';
import { nearbySlices, pointerPosition, TURN } from '../src/wheel';

test('the highlighted row matches every possible winner near both slice edges', () => {
  for (const count of [20, 60, 61, 100, 200]) {
    for (let winner = 0; winner < count; winner++) {
      for (const fraction of [0.12, 0.88]) {
        const rotation = 8 * TURN - (winner + fraction) * TURN / count;
        const rows = nearbySlices(pointerPosition(rotation, count), count, 3);
        expect(rows.filter(row => row.selected).map(row => row.index)).toEqual([winner]);
        expect(rows[2].index).toBe((winner + count - 1) % count);
        expect(rows[4].index).toBe((winner + 1) % count);
        expect(rows[3].offset).toBeCloseTo(0.5 - fraction);
      }
    }
  }
});
