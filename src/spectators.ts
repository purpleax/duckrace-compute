import { FOOD_FIGHT_SECONDS, type Race, type Throw, type ThrownItem } from './raceEngine';

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const INK = '#111';
/** Seconds an object spends in the air. */
export const THROW_SECONDS = 0.8;
/** Seconds a miss floats on the river, and a mess stays on a duck. */
const FLOAT_SECONDS = 5;
const MESS_SECONDS = 4;

const SKIN = '#e9b08c';
const DARK_HAIR = '#1f1a1a';
const SUITS = ['#2b2d3a', '#23408e', '#a3223a', '#1d6b4a', '#6b3fa0', '#e07a1f', '#15808d', '#d9a514', '#c9447f', '#d8d2c4'];
const TIES = ['#5b2a86', '#e5383b', '#ffd23f', '#3a86ff', '#2ec4b6', '#ff7a1a', '#ff6fae', '#7ac943'];
/** Dealt out afresh on each page load, so the suits and ties change. */
const WARDROBE = Math.floor(Math.random() * 1000);

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** The crowd stands in two rows of evenly spaced places along the bank, with a few gaps. */
const ROWS = [
  { feet: 0.8, height: 0.5, shift: 0.5 },
  { feet: 0.98, height: 0.58, shift: 0 },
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
  return { x: placeX(1, place, bank) + bank * height * 0.27, y: bank * (feet - height * 0.78) };
}

interface Pose {
  /** Arm angles, 0 straight down and PI straight up. */
  left: number;
  right: number;
  jump: number;
  thumb: boolean;
  /** Something in the right hand, about to be thrown. */
  item: ThrownItem | null;
}

interface Outfit {
  suit: string;
  tie: string;
  pattern: 'dots' | 'stripes' | 'plain';
}

function outfitFor(n: number): Outfit {
  const suit = Math.floor(hash(n + WARDROBE + 3) * SUITS.length);
  const tie = Math.floor(hash(n + WARDROBE + 4) * TIES.length);
  const pattern = hash(n + WARDROBE + 5);
  return { suit: SUITS[suit], tie: TIES[tie], pattern: pattern < 0.45 ? 'dots' : pattern < 0.8 ? 'stripes' : 'plain' };
}

/** Outline thickness. Spectators are drawn in units of their own height, with the feet at 0. */
const OUTLINE = 0.022;

function fillShape(ctx: Ctx, path: Path2D, fill: string | CanvasGradient, outline = OUTLINE): void {
  if (outline > 0) {
    ctx.lineWidth = outline * 2;
    ctx.strokeStyle = INK;
    ctx.stroke(path);
  }
  ctx.fillStyle = fill;
  ctx.fill(path);
}

function oval(cx: number, cy: number, rx: number, ry: number): Path2D {
  const p = new Path2D();
  p.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  return p;
}

function polygon(...points: [number, number][]): Path2D {
  const p = new Path2D();
  for (const [x, y] of points) p.lineTo(x, y);
  p.closePath();
  return p;
}

function limb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, color: string): void {
  for (const [w, c] of [[width + OUTLINE * 2, INK], [width, color]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
}

/** Everything but the arms: a suited gent with swept-up hair, mirrored shades and a greying goatee. */
function paintBody(ctx: Ctx, { suit, tie, pattern }: Outfit): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    limb(ctx, s * 0.075, -0.22, s * 0.08, -0.05, 0.085, suit);
    fillShape(ctx, oval(s * 0.1, -0.03, 0.07, 0.028), '#0d0d0d', 0.01);
  }

  // Jacket, shirt and lapels.
  const jacket = new Path2D();
  jacket.roundRect(-0.195, -0.52, 0.39, 0.34, 0.08);
  fillShape(ctx, jacket, suit);
  fillShape(ctx, polygon([-0.085, -0.525], [0.085, -0.525], [0.012, -0.25], [-0.012, -0.25]), '#fff', 0);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 0.012;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 0.09, -0.52);
    ctx.lineTo(s * 0.12, -0.42);
    ctx.lineTo(s * 0.09, -0.4);
    ctx.lineTo(s * 0.01, -0.24);
    ctx.stroke();
  }

  // Tie and tie bar.
  const tieShape = polygon(
    [-0.03, -0.515], [0.03, -0.515], [0.02, -0.475], [0.04, -0.29], [0, -0.25], [-0.04, -0.29], [-0.02, -0.475],
  );
  fillShape(ctx, tieShape, tie, 0.007);
  if (pattern === 'dots') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y] of [[-0.008, -0.45], [0.012, -0.425], [-0.014, -0.4], [0.016, -0.33], [-0.016, -0.32], [0, -0.295]]) {
      ctx.fill(oval(x, y, 0.0055, 0.0055));
    }
  } else if (pattern === 'stripes') {
    ctx.save();
    ctx.clip(tieShape);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 0.011;
    for (let y = -0.5; y < -0.22; y += 0.045) {
      ctx.beginPath();
      ctx.moveTo(-0.05, y + 0.03);
      ctx.lineTo(0.05, y - 0.03);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#dfe3ea';
  ctx.lineWidth = 0.013;
  ctx.beginPath();
  ctx.moveTo(-0.03, -0.365);
  ctx.lineTo(0.034, -0.375);
  ctx.stroke();

  // Head, with cropped grey sides and stubble.
  for (const s of [-1, 1]) fillShape(ctx, oval(s * 0.18, -0.7, 0.032, 0.045), SKIN);
  const face = new Path2D();
  face.roundRect(-0.17, -0.9, 0.34, 0.385, [0.13, 0.13, 0.15, 0.15]);
  fillShape(ctx, face, SKIN);
  ctx.save();
  ctx.clip(face);
  for (const s of [-1, 1]) {
    const side = polygon([s * 0.18, -0.91], [s * 0.11, -0.91], [s * 0.135, -0.8], [s * 0.145, -0.72], [s * 0.18, -0.7]);
    fillShape(ctx, side, '#8d8f94', 0);
  }
  const stubble = polygon([-0.18, -0.67], [-0.12, -0.6], [0.12, -0.6], [0.18, -0.67], [0.18, -0.5], [-0.18, -0.5]);
  fillShape(ctx, stubble, 'rgba(70,55,55,0.28)', 0);
  ctx.restore();

  // Goatee, dark at the corners and grey at the chin.
  fillShape(ctx, new Path2D('M-.1-.645Q-.115-.5 0-.488Q.115-.5 .1-.645Z'), '#3a3232', 0);
  fillShape(ctx, new Path2D('M-.082-.56Q-.06-.492 0-.488Q.06-.492 .082-.56Z'), '#b9bbc0', 0);
  // Grin, moustache and nose.
  fillShape(ctx, new Path2D('M-.078-.635L.078-.635Q.065-.54 0-.54Q-.065-.54-.078-.635Z'), '#7c1f24', 0.008);
  fillShape(ctx, polygon([-0.068, -0.63], [0.068, -0.63], [0.058, -0.602], [-0.058, -0.602]), '#fff', 0);
  const moustache = 'M0-.672Q.075-.69 .108-.61Q.06-.64 0-.635Q-.06-.64-.108-.61Q-.075-.69 0-.672Z';
  fillShape(ctx, new Path2D(moustache), DARK_HAIR, 0.006);
  fillShape(ctx, oval(0, -0.695, 0.028, 0.02), '#dc9a76', 0);

  // Mirrored sunglasses.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.024;
  ctx.beginPath();
  ctx.moveTo(-0.18, -0.765);
  ctx.lineTo(0.18, -0.765);
  ctx.stroke();
  const mirror = ctx.createLinearGradient(0, -0.785, 0, -0.703);
  mirror.addColorStop(0, '#8fc4ea');
  mirror.addColorStop(0.5, '#3f5f7c');
  mirror.addColorStop(0.55, '#1a2430');
  mirror.addColorStop(1, '#2e4256');
  for (const s of [-1, 1]) {
    const lens = new Path2D();
    lens.roundRect(s * 0.08 - 0.066, -0.785, 0.132, 0.082, [0.018, 0.018, 0.035, 0.035]);
    fillShape(ctx, lens, mirror, 0.013);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 0.011;
    ctx.beginPath();
    ctx.moveTo(s * 0.08 - 0.045, -0.745);
    ctx.lineTo(s * 0.08 - 0.02, -0.772);
    ctx.stroke();
  }

  // Swept-up hair.
  const hair =
    'M-.15-.845Q-.17-.93-.12-.965L-.095-.945L-.06-1L-.03-.965L.015-1.012L.045-.97L.09-.995L.105-.95' +
    'Q.17-.93 .15-.845Q.1-.885 0-.88Q-.1-.885-.15-.845Z';
  fillShape(ctx, new Path2D(hair), DARK_HAIR, 0.014);
}

/** Bodies are painted once per outfit and size, then stamped every frame. */
const bodies = new Map<string, HTMLCanvasElement>();
const BODY_W = 0.56;
const BODY_H = 1.1;
const BODY_FEET = 1.05;

function bodySprite(outfit: Outfit, h: number): HTMLCanvasElement {
  const k = Math.round(h * Math.min(window.devicePixelRatio || 1, 2));
  const key = `${outfit.suit}${outfit.tie}${outfit.pattern}${k}`;
  let sprite = bodies.get(key);
  if (!sprite) {
    // Two sizes of every outfit fit; the rest are left over from resizing the window.
    if (bodies.size > 500) bodies.clear();
    sprite = document.createElement('canvas');
    sprite.width = Math.ceil(BODY_W * k);
    sprite.height = Math.ceil(BODY_H * k);
    const g = sprite.getContext('2d')!;
    g.setTransform(k, 0, 0, k, (BODY_W / 2) * k, BODY_FEET * k);
    paintBody(g, outfit);
    bodies.set(key, sprite);
  }
  return sprite;
}

function drawPerson(ctx: Ctx, x: number, feet: number, h: number, n: number, pose: Pose): void {
  const outfit = outfitFor(n);
  ctx.save();
  ctx.translate(x, feet - pose.jump * h);
  ctx.scale(h, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [side, angle] of [[-1, pose.left], [1, pose.right]] as const) {
    const dx = side * Math.sin(angle);
    const dy = Math.cos(angle);
    const sx = side * 0.165;
    const sy = -0.455;
    // Sleeve, shirt cuff, then the hand and whatever it is doing.
    limb(ctx, sx, sy, sx + dx * 0.2, sy + dy * 0.2, 0.09, outfit.suit);
    limb(ctx, sx + dx * 0.225, sy + dy * 0.225, sx + dx * 0.23, sy + dy * 0.23, 0.075, '#fff');
    const hx = sx + dx * 0.275;
    const hy = sy + dy * 0.275;
    if (side > 0 && pose.thumb) limb(ctx, hx, hy, hx - 0.005, hy - 0.075, 0.032, SKIN);
    if (side > 0 && pose.item) drawItem(ctx, pose.item, hx + 0.01, hy - 0.07, 0.09, 0);
    fillShape(ctx, oval(hx, hy, 0.045, 0.045), SKIN, 0.018);
  }
  ctx.drawImage(bodySprite(outfit, h), -BODY_W / 2, -BODY_FEET, BODY_W, BODY_H);
  ctx.restore();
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
  /** What each front-row place is about to throw, and the seconds until release (negative just after). */
  const throwing = new Map<number, { item: ThrownItem; until: number }>();
  race?.throws.forEach((thrown, n) => {
    const until = thrown.land - THROW_SECONDS - t;
    if (until < 0.35 && until > -0.3) throwing.set(throwerFor(landX(thrown), bank, n), { item: thrown.item, until });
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
      const thumb = !wild && hash(n + 10) < 0.25;
      const pose: Pose = {
        left: thumb ? 0.4 : wave,
        right: thumb ? 2.3 + Math.sin(beat) * 0.1 : hash(n + 9) < 0.5 ? wave : 0.4,
        thumb,
        item: null,
        jump: keen ? Math.abs(Math.sin(beat)) * (wild ? 0.16 : 0.05) : 0,
      };
      const thrown = row === 1 ? throwing.get(place) : undefined;
      if (thrown) {
        // Wind up with the arm high, then swing it down through the release.
        const { item, until } = thrown;
        pose.thumb = false;
        pose.item = until > 0 ? item : null;
        pose.right = until > 0 ? 2.75 - until * 0.6 : 2.75 + until * 6;
      }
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
  ctx.lineWidth = r * 0.18;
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
