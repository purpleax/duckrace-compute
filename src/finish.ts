import type { Race } from './raceEngine';

/** How long the finish line stays on screen, with celebrations, before the results card. */
export const FINISH_HOLD_MS = 10_000;

/** Where the finish line sits across the screen as the winner reaches it (0 = left, 1 = right). */
export const LINE_AT_FINISH = 0.85;
/** Where it settles once the camera has moved on to follow the winners. */
const LINE_AFTER_FINISH = 0.5;
/** Seconds the camera takes to get there. */
const PAN_SECONDS = 2.5;

/** How far past the line first, second, third and everyone else come to rest, in screen widths. */
const REST = [0.36, 0.27, 0.19];
const REST_OTHERS = 0.12;
/** Slowest speed over the line, in screen widths a second, so long races do not crawl home. */
const MIN_COAST = 1 / 12;

/** Screen position of the finish line t seconds into the race. */
export function finishLineAt(race: Race, t: number): number {
  const k = Math.min(1, Math.max(0, (t - race.duration) / PAN_SECONDS));
  return LINE_AT_FINISH + (LINE_AFTER_FINISH - LINE_AT_FINISH) * k * k * (3 - 2 * k);
}

/**
 * How far past the line duck i has glided, in screen widths. Ducks ease to a
 * stop in finishing order instead of swimming off the edge of the screen.
 */
export function glide(race: Race, i: number, t: number, trackWidths: number): number {
  const since = t - race.finishTime[i];
  if (since <= 0) return 0;
  const place = race.order.indexOf(i);
  // Back markers bunch up just past the line, always in order.
  const rest = REST[place] ?? REST_OTHERS * (1 - (0.7 * (place - 3)) / race.count);
  const speed = Math.max(MIN_COAST, trackWidths / race.duration);
  return rest * (1 - Math.exp((-speed * since) / rest));
}
