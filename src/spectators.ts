import { FOOD_FIGHT_SECONDS, type Race, type Throw, type ThrownItem } from './raceEngine';

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const INK = '#111';
/** Seconds an object spends in the air. */
export const THROW_SECONDS = 0.8;
/** Seconds a miss floats on the river, and a mess stays on a duck. */
const FLOAT_SECONDS = 5;
const MESS_SECONDS = 4;

const SHIRTS = ['#e5383b', '#ffd23f', '#3a86ff', '#ff7a1a', '#9b5de5', '#ffffff', '#ff8fc0', '#2ec4b6'];
const SKINS = ['#ffdbac', '#f1c27d', '#c68642', '#8d5524', '#5c3a1e'];
const HAIR = ['#2b1b12', '#6b4320', '#d9a441', '#b5441c', '#c9c9c9'];

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const pick = <T>(items: T[], n: number): T => items[Math.floor(hash(n) * items.length)];

/** The crowd stands in two rows of evenly spaced places along the bank, with a few gaps. */
const ROWS = [
  { feet: 0.8, height: 0.44, shift: 0.5 },
  { feet: 0.97, height: 0.5, shift: 0 },
];
const spacing = (bank: number): number => bank * 0.42;
const seed = (row: number, place: number): number => place * 7 + row * 3001;
const occupied = (row: number, place: number): boolean => hash(seed(row, place)) < 0.82;
const placeX = (row: number, place: number, bank: number): number =>
  (place + ROWS[row].shift + (hash(seed(row, place) + 1) - 0.5) * 0.4) * spacing(bank);

/** Whoever in the front row stands nearest to river position x, a little ahead of where the throw lands. */
function throwerFor(x: number, bank: number, n: number): number {
  const start = Math.round(x / spacing(bank) + (hash(n + 900) - 0.5) * 5);
  for (let step = 0; step < 20; step++) {
    if (occupied(1, start + step)) return start + step;
  }
  return start;
}

/** Where throw n leaves the thrower's hand; x is measured along the river. */
export function launchPoint(landX: number, bank: number, n: number): { x: number; y: number } {
  const place = throwerFor(landX, bank, n);
  const { feet, height } = ROWS[1];
  return { x: placeX(1, place, bank) + bank * height * 0.3, y: bank * (feet - height * 0.95) };
}

interface Pose {
  /** Arm angles, 0 straight down and PI straight up. */
  left: number;
  right: number;
  jump: number;
}

function drawPerson(ctx: Ctx, x: number, feet: number, h: number, n: number, pose: Pose): void {
  const y = feet - pose.jump * h;
  const line = Math.max(1.5, h * 0.045);
  const skin = pick(SKINS, n + 2);
  const shirt = pick(SHIRTS, n + 3);
  const head = h * 0.17;
  const headY = y - h * 0.8;
  const shoulderY = y - h * 0.56;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const limb = (x0: number, y0: number, x1: number, y1: number, width: number, color: string): void => {
    for (const [w, c] of [[width + line * 2, INK], [width, color]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  };
  for (const side of [-1, 1]) limb(x + side * h * 0.07, y - h * 0.24, x + side * h * 0.08, y, h * 0.07, '#31406b');

  const body = new Path2D();
  body.roundRect(x - h * 0.16, y - h * 0.64, h * 0.32, h * 0.44, h * 0.1);
  ctx.lineWidth = line * 2;
  ctx.strokeStyle = INK;
  ctx.stroke(body);
  ctx.fillStyle = shirt;
  ctx.fill(body);

  const arm = h * 0.34;
  for (const [side, angle] of [[-1, pose.left], [1, pose.right]] as const) {
    const sx = x + side * h * 0.15;
    limb(sx, shoulderY, sx + side * Math.sin(angle) * arm, shoulderY + Math.cos(angle) * arm, h * 0.07, skin);
  }

  ctx.beginPath();
  ctx.arc(x, headY, head, 0, TAU);
  ctx.lineWidth = line * 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.fill();

  // Hair, or a cap in another colour.
  const cap = hash(n + 4) < 0.35;
  ctx.fillStyle = cap ? pick(SHIRTS, n + 5) : pick(HAIR, n + 6);
  ctx.beginPath();
  ctx.arc(x, headY, head, Math.PI * 1.02, Math.PI * 1.98);
  ctx.closePath();
  ctx.fill();
  if (cap) ctx.fillRect(x, headY - head * 0.2, head * 1.5, head * 0.28);

  ctx.fillStyle = INK;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * head * 0.38, headY + head * 0.18, head * 0.13, 0, TAU);
    ctx.fill();
  }
  // The more excited, the wider the mouth.
  const open = Math.max(pose.left, pose.right) > 1.6;
  ctx.beginPath();
  ctx.ellipse(x, headY + head * 0.58, head * 0.26, head * (open ? 0.24 : 0.07), 0, 0, TAU);
  ctx.fill();
}

/**
 * The spectators on the bank. They wave as the race goes by, throw with a swing
 * of the arm, and all jump about during a food fight and once the winner is home.
 */
export function drawCrowd(
  ctx: Ctx,
  W: number,
  bank: number,
  cam: number,
  time: number,
  t: number,
  race: Race | null,
  landX: (thrown: Throw) => number,
): void {
  /** Seconds until release for each front-row place about to throw (negative just after). */
  const throwing = new Map<number, number>();
  race?.throws.forEach((thrown, n) => {
    const until = thrown.land - THROW_SECONDS - t;
    if (until < 0.35 && until > -0.3) throwing.set(throwerFor(landX(thrown), bank, n), until);
  });
  const fight = race?.foodFight ?? null;
  const wild = race !== null && (t >= race.duration || (fight !== null && t >= fight && t < fight + FOOD_FIGHT_SECONDS));
  const gap = spacing(bank);
  ROWS.forEach(({ feet, height }, row) => {
    const last = Math.ceil((cam + W) / gap) + 1;
    for (let place = Math.floor(cam / gap) - 1; place <= last; place++) {
      if (!occupied(row, place)) continue;
      const n = seed(row, place);
      const beat = time * (wild ? 9 : 3) + hash(n + 7) * TAU;
      const keen = wild || hash(n + 8) < 0.35;
      const wave = keen ? 2.5 + Math.sin(beat) * 0.4 : 0.35 + Math.sin(beat) * 0.12;
      const pose: Pose = {
        left: wave,
        right: hash(n + 9) < 0.5 ? wave : 0.4,
        jump: keen ? Math.abs(Math.sin(beat)) * (wild ? 0.16 : 0.05) : 0,
      };
      const until = row === 1 ? throwing.get(place) : undefined;
      // Wind up with the arm high, then swing it down through the release.
      if (until !== undefined) pose.right = until > 0 ? 3.4 - until : 3.4 + until * 7;
      drawPerson(ctx, placeX(row, place, bank) - cam, bank * feet, bank * height, n, pose);
    }
  });
}

/** One thrown object, r being its rough radius. */
function drawItem(ctx: Ctx, item: ThrownItem, x: number, y: number, r: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, r * 0.18);
  const shape = (path: Path2D, fill: string): void => {
    ctx.stroke(path);
    ctx.fillStyle = fill;
    ctx.fill(path);
  };
  const path = new Path2D();
  if (item === 'tomato') {
    path.ellipse(0, 0, r * 0.8, r * 0.7, 0, 0, TAU);
    shape(path, '#e5261f');
    ctx.fillStyle = '#1f9a2b';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.6, r * 0.4, r * 0.16, 0, 0, TAU);
    ctx.fill();
  } else if (item === 'pie') {
    path.moveTo(-r, 0);
    path.lineTo(r, 0);
    path.lineTo(r * 0.7, r * 0.5);
    path.lineTo(-r * 0.7, r * 0.5);
    path.closePath();
    shape(path, '#d9943a');
    const cream = new Path2D();
    cream.ellipse(0, 0, r * 0.85, r * 0.55, 0, Math.PI, TAU);
    cream.closePath();
    shape(cream, '#fff7e0');
  } else if (item === 'ball') {
    path.arc(0, 0, r, 0, TAU);
    shape(path, '#fff');
    ['#e5383b', '#ffd23f', '#3a86ff'].forEach((color, k) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, (k * TAU) / 3, (k * TAU) / 3 + TAU / 6);
      ctx.fill();
    });
  } else if (item === 'boot') {
    path.moveTo(-r * 0.6, -r);
    path.lineTo(r * 0.1, -r);
    path.lineTo(r * 0.1, r * 0.1);
    path.quadraticCurveTo(r, r * 0.1, r, r * 0.8);
    path.lineTo(-r * 0.6, r * 0.8);
    path.closePath();
    shape(path, '#3c7a3f');
    ctx.fillStyle = '#e8d9a0';
    ctx.fillRect(-r * 0.6, r * 0.6, r * 1.6, r * 0.2);
  } else {
    path.roundRect(-r * 0.8, -r * 0.7, r * 1.6, r * 1.4, r * 0.4);
    shape(path, '#b9742c');
    ctx.fillStyle = '#ffe9b8';
    ctx.beginPath();
    ctx.roundRect(-r * 0.6, -r * 0.5, r * 1.2, r, r * 0.3);
    ctx.fill();
  }
  ctx.restore();
}

/** An object on its way, k running from 0 at the hand to 1 where it lands. */
export function drawFlying(
  ctx: Ctx,
  item: ThrownItem,
  from: { x: number; y: number },
  to: { x: number; y: number },
  k: number,
  r: number,
): void {
  const x = from.x + (to.x - from.x) * k;
  const y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * r * 5;
  drawItem(ctx, item, x, y, r, k * 9);
}

/** A miss: a splash, then the object bobs about until it sinks. */
export function drawFloating(ctx: Ctx, item: ThrownItem, x: number, y: number, since: number, r: number): void {
  if (since > FLOAT_SECONDS) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, FLOAT_SECONDS - since);
  drawItem(ctx, item, x, y + Math.sin(since * 4) * r * 0.2, r * 0.85, Math.sin(since * 3) * 0.3);
  const k = since / 0.7;
  if (k < 1) {
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = r * 0.25;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.5, r * (1 + k * 2.4), r * (0.35 + k * 0.8), 0, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let d = -2; d <= 2; d++) {
      ctx.beginPath();
      ctx.arc(x + d * r * (0.4 + k * 0.7), y - Math.sin(k * Math.PI) * r * (2.4 - Math.abs(d) * 0.6), r * 0.22, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

const HIT_WORDS: Record<ThrownItem, string> = {
  tomato: 'SPLAT!',
  pie: 'SPLAT!',
  ball: 'BOING!',
  boot: 'BONK!',
  bread: 'NOM!',
};

/** The comic-book word that bursts out as a throw connects. */
export function drawHitWord(ctx: Ctx, item: ThrownItem, x: number, y: number, since: number, s: number): void {
  if (since > 1.1) return;
  const grow = Math.min(1, since / 0.12);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1.1 - since) / 0.3);
  ctx.translate(x, y - since * s * 0.15);
  ctx.rotate(-0.14);
  ctx.font = `900 ${s * 0.32 * grow}px ui-rounded, "SF Pro Rounded", "Nunito", "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.09;
  ctx.strokeStyle = INK;
  ctx.strokeText(HIT_WORDS[item], 0, 0);
  ctx.fillStyle = item === 'bread' ? '#8df07a' : '#ffd23f';
  ctx.fillText(HIT_WORDS[item], 0, 0);
  ctx.restore();
}

/** What a hit leaves on a duck of size s at (x, y): tomato, cream, or stars from a knock on the head. */
export function drawMess(ctx: Ctx, item: ThrownItem, x: number, y: number, since: number, s: number): void {
  if (item === 'bread' || since > MESS_SECONDS) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, MESS_SECONDS - since);
  if (item === 'tomato' || item === 'pie') {
    ctx.fillStyle = item === 'tomato' ? '#e5261f' : '#fff7e0';
    ctx.strokeStyle = item === 'tomato' ? '#8f120d' : '#c9b98a';
    ctx.lineWidth = Math.max(1, s * 0.02);
    const blot = new Path2D();
    for (let k = 0; k <= 16; k++) {
      const a = (k / 16) * TAU;
      const r = s * (k % 2 ? 0.13 : 0.23);
      if (k === 0) blot.moveTo(x + r, y);
      else blot.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    blot.closePath();
    // One long drip sliding down.
    blot.roundRect(x - s * 0.04, y, s * 0.08, s * (0.18 + Math.min(1, since / 2) * 0.14), s * 0.04);
    ctx.lineJoin = 'round';
    ctx.stroke(blot);
    ctx.fill(blot);
  } else {
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, s * 0.02);
    for (let k = 0; k < 4; k++) {
      const a = since * 5 + (k * TAU) / 4;
      const star = new Path2D();
      for (let p = 0; p < 10; p++) {
        const r = s * (p % 2 ? 0.035 : 0.08);
        const b = (p / 10) * TAU - Math.PI / 2;
        const px = x + Math.cos(a) * s * 0.42 + Math.cos(b) * r;
        const py = y - s * 0.3 + Math.sin(a) * s * 0.12 + Math.sin(b) * r;
        if (p === 0) star.moveTo(px, py);
        else star.lineTo(px, py);
      }
      star.closePath();
      ctx.stroke(star);
      ctx.fill(star);
    }
    // The missile bounces away.
    if (since < 0.7) {
      const k = since / 0.7;
      ctx.globalAlpha = 1 - k;
      drawItem(ctx, item, x - s * k * 0.9, y - s * (0.3 + Math.sin(k * Math.PI) * 0.6), s * 0.17, -k * 8);
    }
  }
  ctx.restore();
}
