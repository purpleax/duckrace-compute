interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  spin: number;
  color: string;
}

const COLORS = ['#ffc93c', '#ff6b6b', '#4ecdc4', '#5b8def', '#ff9f1c', '#b388eb', '#ffffff'];

let pieces: Piece[] = [];
let last = 0;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds left before it burns out, and how long it started with. */
  left: number;
  life: number;
  color: string;
}

let sparks: Spark[] = [];

/** One firework going off somewhere in the upper half of the screen. */
export function firework(width: number, height: number): void {
  const x = width * (0.12 + Math.random() * 0.76);
  const y = height * (0.12 + Math.random() * 0.33);
  const reach = Math.min(width, height) * (0.45 + Math.random() * 0.25);
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  for (let i = 0; i < 70; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = reach * (0.35 + Math.random() * 0.65);
    const life = 0.9 + Math.random() * 0.7;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      left: life,
      life,
      color: i % 4 ? color : '#ffffff',
    });
  }
}

function drawSparks(ctx: CanvasRenderingContext2D, height: number, dt: number): void {
  if (!sparks.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2.5, height * 0.005);
  for (const s of sparks) {
    s.left -= dt;
    if (s.left <= 0) continue;
    s.vx *= 1 - 1.8 * dt;
    s.vy = s.vy * (1 - 1.8 * dt) + height * 0.18 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    ctx.globalAlpha = s.left / s.life;
    ctx.strokeStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.07, s.y - s.vy * 0.07);
    ctx.stroke();
  }
  ctx.restore();
  sparks = sparks.filter((s) => s.left > 0);
}

export function burst(width: number, height: number): void {
  for (let i = 0; i < 160; i++) {
    const fromLeft = i % 2 === 0;
    pieces.push({
      x: fromLeft ? 0 : width,
      y: height * 0.75,
      vx: (fromLeft ? 1 : -1) * (width * 0.25 + Math.random() * width * 0.55),
      vy: -(height * 0.7 + Math.random() * height * 0.9),
      size: 6 + Math.random() * 8,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 12,
      color: COLORS[i % COLORS.length],
    });
  }
}

export function clearConfetti(): void {
  pieces = [];
  sparks = [];
}

export function drawConfetti(ctx: CanvasRenderingContext2D, width: number, height: number, now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ctx.clearRect(0, 0, width, height);
  drawSparks(ctx, height, dt);
  if (!pieces.length) return;
  const gravity = height * 1.6;
  for (const p of pieces) {
    p.vy += gravity * dt;
    p.vx *= 1 - 0.9 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  pieces = pieces.filter((p) => p.y < height + 40);
}
