import { randFloat, shuffle } from './random';

export type HazardKind = 'whirlpool' | 'current' | 'lilypad';
/** Things spectators throw. Bread is a treat worth chasing; the rest slow a duck down. */
export type ThrownItem = 'tomato' | 'pie' | 'ball' | 'boot' | 'bread';
export type Effect = HazardKind | ThrownItem;

export interface Hazard {
  duck: number;
  kind: HazardKind;
  /** Track position (0 to 1) where the hazard sits in the duck's lane. */
  at: number;
  /** Race seconds during which the duck is affected. */
  from: number;
  to: number;
}

export interface Throw {
  /** The duck it was aimed at. */
  duck: number;
  item: ThrownItem;
  /** False when it misses and splashes into the river. */
  hit: boolean;
  /** Race seconds at which it lands. */
  land: number;
  /** Race seconds until which a duck that was hit is affected (same as land for a miss). */
  to: number;
  /** How far a miss lands from the duck, in body lengths along and across the river. */
  dx: number;
  dy: number;
}

export interface RaceOptions {
  /** Scatter whirlpools, lily pads and fast currents along the river. */
  hazards?: boolean;
  /** Line the bank with spectators who throw things at the ducks. */
  spectators?: boolean;
}

export interface Race {
  count: number;
  /** Seconds until the winner crosses the line. */
  duration: number;
  /** Entrant indices in finishing order; order[0] is the winner. */
  order: number[];
  /** Seconds at which each entrant crosses the line. */
  finishTime: number[];
  lastFinish: number;
  /** Length in seconds of the final stretch before the winner finishes. */
  stretch: number;
  /** True when first and second are separated by a beak at the line. */
  photoFinish: boolean;
  hazards: Hazard[];
  /** Everything the spectators throw, in the order it lands. */
  throws: Throw[];
  /** Race seconds at which the whole crowd starts throwing at once, or null if it never does. */
  foodFight: number | null;
  /** The hazard entrant i is caught in, or the object it was hit by, at time t, if any. */
  effect(i: number, t: number): Effect | null;
  /** Fraction of the track covered by entrant i at time t (1 = finish line). */
  progress(i: number, t: number): number;
  /** Entrant i's current speed relative to an even pace (1 = cruising, about 1.4+ = surging, under 0.7 = fading). */
  pace(i: number, t: number): number;
  /** Entrant indices sorted by current position, leader first. */
  ranking(t: number): number[];
}

/** Average of the random speed draws below; used to judge who is ahead of an even pace. */
const MEAN_SPEED = 1.08;
const SURGE_CHANCE = 0.12;
/** Surges come more often once the field is in the final stretch. */
const STRETCH_SURGE_CHANCE = 0.26;
const FADE_CHANCE = 0.1;
/** How hard a duck that has got ahead is reined in (and a straggler helped), keeping the pack on screen. */
const RUBBER_BAND = 12;
/** Share of races decided by a photo finish. */
const PHOTO_FINISH_CHANCE = 0.25;
/** Until this far through the race the field runs as a pack; after it the back markers drop away. */
const STRING_OUT_FROM = 0.4;
/** The most extra ground a back marker gives up by the time the winner finishes, as a share of the track. */
const MAX_GAP = 0.2;
/** How many places it takes to open most of that gap: big fields string out, small ones barely change. */
const GAP_PLACES = 18;
const HAZARD_KINDS: HazardKind[] = ['whirlpool', 'current', 'lilypad'];
/** Bread is listed twice so the crowd helps about as often as any one missile hurts. */
const THROWN_ITEMS: ThrownItem[] = ['tomato', 'pie', 'ball', 'boot', 'bread', 'bread'];
/** Average seconds between throws that hit in a field of ten or fewer, and between throws that miss. */
const HIT_EVERY = 5;
const MISS_EVERY = 2.4;
/** Speed of a duck that has just been hit, and of one racing after bread. */
const HIT_SPEED = 0.06;
const BREAD_SPEED = 2.8;
/** Races at least this long get one food fight, when the whole crowd throws at once. */
const FOOD_FIGHT_MIN_DURATION = 20;
export const FOOD_FIGHT_SECONDS = 3;
const FOOD_FIGHT_MISSES = 10;
/** Share of the field hit in a food fight, up to a limit. */
const FOOD_FIGHT_HITS = 0.4;
const MAX_FOOD_FIGHT_HITS = 12;

const pick = <T>(items: readonly T[]): T => items[Math.floor(randFloat() * items.length)];

interface Profile {
  /** Speed at each knot; speed is interpolated linearly between knots. */
  speed: Float64Array;
  /** Distance covered up to each knot, in knot-interval units. */
  covered: Float64Array;
  /** Knots at which this duck meets a hazard or is hit by something. */
  events: { knot: number; kind: Effect }[];
}

interface Hit {
  duck: number;
  item: ThrownItem;
  /** Race seconds at which it lands. */
  land: number;
}

/**
 * Picks who gets hit, by what and when. Every duck is equally likely to be the
 * target, whatever its place in the list or in the race.
 */
function planHits(count: number, duration: number, foodFight: number | null, lastHit: number, spacing: number): Hit[] {
  const hits: Hit[] = [];
  const firstHit = duration * 0.18;
  const add = (duck: number, land: number): void => {
    if (land < firstHit || land > lastHit) return;
    // Let a duck get going again before it is hit a second time.
    if (hits.some((h) => h.duck === duck && Math.abs(h.land - land) < spacing)) return;
    hits.push({ duck, item: pick(THROWN_ITEMS), land });
  };
  const ducks = Array.from({ length: count }, (_, i) => i);
  if (foodFight !== null) {
    const targets = Math.min(MAX_FOOD_FIGHT_HITS, Math.ceil(count * FOOD_FIGHT_HITS));
    for (const duck of shuffle(ducks).slice(0, targets)) add(duck, foodFight + 0.6 + randFloat() * FOOD_FIGHT_SECONDS);
  }
  // Bigger fields draw more fire, so a hit is not a rarity among fifty ducks.
  const throwCount = Math.ceil((duration / HIT_EVERY) * Math.min(4, Math.max(1, count / 10)));
  for (let k = 0; k < throwCount; k++) add(pick(ducks), firstHit + randFloat() * (lastHit - firstHit));
  return hits;
}

/**
 * The finishing order when the crowd has a say. Each duck draws a random form
 * for the day, then loses ground for every hit, more so late in the race when
 * there is less time to recover, and gains it for bread.
 */
function orderAfterHits(count: number, duration: number, hits: Hit[]): number[] {
  const form = Array.from({ length: count }, () => randFloat());
  for (const { duck, item, land } of hits) {
    form[duck] += (item === 'bread' ? 0.25 : -0.4) * (0.5 + land / duration);
  }
  return shuffle(form.map((_, i) => i)).sort((a, b) => form[b] - form[a]);
}

interface ProfileOptions {
  knots: number;
  stretchKnot: number;
  /** Chance at each knot of meeting a hazard. */
  hazardChance: number;
  /** Knots for which a hit stops a duck. */
  hitHold: number;
}

function buildProfile({ knots, stretchKnot, hazardChance, hitHold }: ProfileOptions, hits: Map<number, ThrownItem>): Profile {
  const events: Profile['events'] = [];
  const firstHazardKnot = Math.ceil(knots * 0.18);
  const speed = new Float64Array(knots + 1);
  const covered = new Float64Array(knots + 1);
  let hold = 0; // knots left to hold the current surge or fade
  let held = 1;
  let struck = false; // the current hold is the work of a spectator
  let debt = 0; // ground lost to hits, which a duck is not helped to win back
  for (let k = 0; k <= knots; k++) {
    let v: number;
    const item = hits.get(k);
    if (item) {
      // A duck darts after bread; anything else stops it dead.
      v = held = item === 'bread' ? BREAD_SPEED : HIT_SPEED;
      hold = hitHold - 1;
      struck = true;
      events.push({ knot: k, kind: item });
    } else if (hold > 0) {
      v = held;
      hold--;
    } else if (hazardChance > 0 && k >= firstHazardKnot && k < knots - 2 && !hits.has(k + 1) && !hits.has(k + 2) && randFloat() < hazardChance) {
      struck = false;
      const kind = pick(HAZARD_KINDS);
      // A current flings the duck forward; a whirlpool or lily pad all but stops it.
      v = held = kind === 'current' ? 2 : 0.3;
      hold = 1;
      events.push({ knot: k, kind });
    } else {
      struck = false;
      const surgeChance = k >= stretchKnot ? STRETCH_SURGE_CHANCE : SURGE_CHANCE;
      const roll = randFloat();
      if (roll < surgeChance) {
        // A surge builds, holds for a moment, then eases off: a strong kick, not a rocket.
        v = held = 1.45 + randFloat() * 0.45;
        hold = 1;
      } else if (roll < surgeChance + FADE_CHANCE) {
        v = held = 0.55 + randFloat() * 0.15;
        hold = 1;
      } else {
        v = 0.75 + randFloat() * 0.5;
      }
    }
    // Fraction of the track this duck is ahead of (or behind) an even pace.
    const ahead = k > 0 ? (covered[k - 1] + debt - (k - 1) * MEAN_SPEED) / (knots * MEAN_SPEED) : 0;
    if (struck) {
      speed[k] = v;
      debt += MEAN_SPEED - v;
    } else {
      speed[k] = Math.min(2.4, Math.max(0.3, v * Math.exp(-RUBBER_BAND * ahead)));
    }
    if (k > 0) covered[k] = covered[k - 1] + (speed[k - 1] + speed[k]) / 2;
  }
  return { speed, covered, events };
}

/**
 * The finishing order is drawn first with a fair shuffle; with spectators, the
 * hits are drawn first and the order follows from them. Each duck then gets
 * its own run of surges, fades and cruising, scaled so that it reaches the line
 * exactly at its finishing time. The race is unpredictable to watch, but the
 * result is exactly the drawn order.
 */
export function createRace(count: number, duration: number, options: RaceOptions = {}): Race {
  const spread = Math.min(8, Math.max(2, duration * 0.15));

  // Outside a photo finish the field strings out from part-way through, so the
  // run to the line is not a scrum. A photo finish keeps everyone bunched.
  const splitTime = duration * STRING_OUT_FROM;
  const finishTime = new Array<number>(count);
  /** When each duck would finish if the field stayed bunched; sets its pace until the string-out. */
  const packTime = new Array<number>(count);
  /** The rate each duck's clock has slowed to by the time the winner finishes (0 = it never slows). */
  const lateRate = new Array<number>(count).fill(0);
  // Most races have a clear winner; about a quarter go down to the wire.
  const photoFinish = count > 1 && randFloat() < PHOTO_FINISH_CHANCE;
  const margin = photoFinish ? 0.03 + randFloat() * 0.06 : 0.5 + randFloat() * 0.8;

  // A change of pace every few seconds, however long the race is.
  const interval = Math.min(3.5, Math.max(1.2, duration / 40));
  const knots = Math.max(6, Math.round(duration / interval));
  const knotSeconds = duration / knots;
  // The knots over which the first two in a photo finish swim level.
  const shared = Math.min(knots - 1, Math.max(2, Math.ceil(4 / knotSeconds)));

  // A longer race has a longer, slower river, so it takes a longer stop to lose the same ground.
  const hitHold = Math.max(1, Math.round(Math.min(5.5, 2 + duration / 32) / knotSeconds));
  const fightNight = options.spectators === true && duration >= FOOD_FIGHT_MIN_DURATION;
  /** When the whole crowd lets fly. */
  const foodFight = fightNight ? duration * (0.35 + randFloat() * 0.3) : null;
  // Leave time to get going again, and leave the duel at the end of a photo finish alone.
  const lastHit = duration - knotSeconds * (hitHold + (photoFinish ? shared + 2 : 1));
  const hits = options.spectators ? planHits(count, duration, foodFight, lastHit, knotSeconds * (hitHold + 3)) : [];
  const order = options.spectators
    ? orderAfterHits(count, duration, hits)
    : shuffle(Array.from({ length: count }, (_, i) => i));

  // Each duck's run is laid out on its own clock, 0 at the start and 1 at the
  // line. The clock runs at the pack's rate until the string-out, eases down
  // until the winner is home, then holds that rate to the line.
  const clock = (i: number, t: number): number => {
    const pack = packTime[i];
    const late = lateRate[i];
    if (t <= splitTime || late === 0) return Math.max(0, t) / pack;
    const span = duration - splitTime;
    const dt = Math.min(t, duration) - splitTime;
    const u = splitTime / pack + dt / pack + ((late - 1 / pack) * dt * dt) / (2 * span);
    return t <= duration ? u : u + late * (t - duration);
  };
  /** How fast duck i's clock is running, relative to its pace in the pack. */
  const clockRate = (i: number, t: number): number => {
    const pack = packTime[i];
    const late = lateRate[i];
    if (t <= splitTime || late === 0) return 1;
    if (t >= duration) return late * pack;
    return 1 + ((late * pack - 1) * (t - splitTime)) / (duration - splitTime);
  };

  order.forEach((duck, place) => {
    if (place === 0) {
      finishTime[duck] = packTime[duck] = duration;
      return;
    }
    const frac = count > 2 ? (place - 1) / (count - 2) : 0;
    // In a photo finish the first two duel for the line with the rest of the field a clear step behind.
    const duel = photoFinish && place >= 2 ? Math.min(2.5, Math.max(1, duration * 0.04)) : 0;
    const pack = duration + margin + duel + spread * Math.pow(frac, 0.8);
    finishTime[duck] = packTime[duck] = pack;
    if (photoFinish) return;
    // Extra ground this duck gives up by the time the winner finishes, on top of
    // what the pack already costs it. Built so that a duck drawn further back is
    // always both further behind and slower, which keeps the finishing order.
    const extra = Math.min(MAX_GAP * (1 - Math.exp(-place / GAP_PLACES)), (0.24 * duration) / pack);
    const late = 1 / pack - (2 * extra) / (duration - splitTime);
    lateRate[duck] = late;
    finishTime[duck] = duration + (1 - duration / pack + extra) / late;
  });

  /** The race time at which duck i's clock reads u. */
  const timeAt = (i: number, u: number): number => {
    let lo = 0;
    let hi = finishTime[i];
    for (let n = 0; n < 40; n++) {
      const mid = (lo + hi) / 2;
      if (clock(i, mid) < u) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };

  const stretch = Math.min(15, duration * 0.25);
  const stretchKnot = Math.floor(((duration - stretch) / duration) * knots);
  // Aim for a lively but not cluttered river, whatever the size of the field.
  const hazardTarget = Math.min(24, Math.max(6, count));
  const hazardChance = options.hazards ? hazardTarget / (count * knots) : 0;
  const hitKnots = Array.from({ length: count }, () => new Map<number, ThrownItem>());
  for (const { duck, item, land } of hits) hitKnots[duck].set(Math.round(clock(duck, land) * knots) + 1, item);
  const profileOptions: ProfileOptions = { knots, stretchKnot, hazardChance, hitHold };
  const buildProfiles = (): Profile[] => hitKnots.map((mine) => buildProfile(profileOptions, mine));
  let profiles = buildProfiles();

  const locate = (i: number, t: number): { k: number; f: number } => {
    const x = clock(i, t) * knots;
    const k = Math.min(knots - 1, Math.floor(x));
    return { k, f: x - k };
  };

  const progress = (i: number, t: number): number => {
    // Past the line every duck drifts on at its own average speed, which keeps the finishing order.
    if (t >= finishTime[i]) return t / finishTime[i];
    const { speed, covered } = profiles[i];
    const { k, f } = locate(i, t);
    const partial = speed[k] * f + ((speed[k + 1] - speed[k]) * f * f) / 2;
    return Math.min((covered[k] + partial) / covered[knots], 1 - 1e-9);
  };

  const pace = (i: number, t: number): number => {
    if (t <= 0 || t >= finishTime[i]) return 1;
    const { speed, covered } = profiles[i];
    const { k, f } = locate(i, t);
    return (((speed[k] + (speed[k + 1] - speed[k]) * f) * knots) / covered[knots]) * clockRate(i, t);
  };

  if (photoFinish) {
    // A photo finish has to look like one: the first two swim the closing
    // seconds stroke for stroke, level and in front of everyone else. Runs are
    // redrawn until that holds; the finishing order was fixed before any of this.
    const [first, second] = order;
    const watchFrom = duration - Math.min(2, duration * 0.3);
    const isDuel = (): boolean => {
      for (let t = watchFrom; t < duration; t += 0.1) {
        const a = progress(first, t);
        const b = progress(second, t);
        for (let i = 0; i < count; i++) {
          if (i !== first && i !== second && progress(i, t) >= Math.min(a, b)) return false;
        }
      }
      return true;
    };
    for (let tries = 0; tries < 60; tries++) {
      if (tries > 0) profiles = buildProfiles();
      const lead = profiles[first];
      const chase = profiles[second];
      for (let k = knots - shared; k <= knots; k++) {
        chase.speed[k] = lead.speed[k];
        chase.covered[k] = chase.covered[k - 1] + (chase.speed[k - 1] + chase.speed[k]) / 2;
      }
      chase.events = chase.events.filter((e) => e.knot < knots - shared - 1);
      if (isDuel()) break;
    }
  }

  const hazards: Hazard[] = [];
  const throws: Throw[] = [];
  const effectsByDuck: { kind: Effect; from: number; to: number }[][] = profiles.map(() => []);
  profiles.forEach((profile, duck) => {
    const at = (k: number): number => timeAt(duck, k / knots);
    for (const { knot, kind } of profile.events) {
      const natural = kind === 'whirlpool' || kind === 'current' || kind === 'lilypad';
      // A missile lands just as the duck starts to slow.
      const from = at(knot - (natural ? 0.4 : 0.8));
      const to = at(knot + (natural ? 1.4 : hitHold - 0.4));
      effectsByDuck[duck].push({ kind, from, to });
      if (natural) {
        hazards.push({ duck, kind, at: progress(duck, at(knot + 0.5)), from, to });
      } else {
        throws.push({ duck, item: kind, hit: true, land: from, to, dx: 0, dy: 0 });
      }
    }
  });

  const effect = (i: number, t: number): Effect | null => {
    for (const e of effectsByDuck[i]) if (t >= e.from && t <= e.to) return e.kind;
    return null;
  };

  const ranking = (t: number): number[] => {
    const pos = Array.from({ length: count }, (_, i) => progress(i, t));
    return Array.from({ length: count }, (_, i) => i).sort((a, b) => pos[b] - pos[a]);
  };

  // Plenty of throws miss. They change nothing but the state of the river.
  if (options.spectators) {
    const addMiss = (land: number, reach = 1.2): void => {
      // Aimed at the front half of the field, where the camera is.
      const duck = pick(ranking(land).slice(0, Math.ceil(count / 2)));
      const side = randFloat() < 0.5 ? -1 : 1;
      const miss = { dx: side * (0.8 + randFloat() * reach), dy: randFloat() * 1.2 - 0.6 };
      throws.push({ duck, item: pick(THROWN_ITEMS), hit: false, land, to: land, ...miss });
    };
    const lastMiss = duration - 1;
    for (let t = 1.5 + randFloat(); t < lastMiss; t += MISS_EVERY * (0.4 + randFloat() * 1.2)) addMiss(t);
    if (foodFight !== null) {
      for (let k = 0; k < FOOD_FIGHT_MISSES; k++) addMiss(foodFight + 0.6 + randFloat() * FOOD_FIGHT_SECONDS, 4);
    }
    throws.sort((a, b) => a.land - b.land);
  }

  return {
    count,
    duration,
    order,
    finishTime,
    lastFinish: Math.max(...finishTime),
    stretch,
    photoFinish,
    hazards,
    throws,
    foodFight,
    effect,
    progress,
    pace,
    ranking,
  };
}
