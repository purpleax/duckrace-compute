let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean): void {
  muted = m;
}

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; vol?: number; delay?: number; slideTo?: number } = {},
): void {
  const ac = audio();
  if (!ac) return;
  const { type = 'sine', vol = 0.15, delay = 0, slideTo } = opts;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function beep(high = false): void {
  tone(high ? 880 : 440, high ? 0.45 : 0.18, { type: 'square', vol: 0.08 });
}

export function tick(): void {
  tone(1400, 0.03, { type: 'square', vol: 0.04 });
}

export function quack(): void {
  const ac = audio();
  if (!ac) return;
  const pitch = 0.85 + Math.random() * 0.4;
  for (const delay of [0, 0.13]) {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(560 * pitch, t0);
    osc.frequency.exponentialRampToValueAtTime(300 * pitch, t0 + 0.1);
    filter.type = 'bandpass';
    filter.frequency.value = 1300;
    filter.Q.value = 2.5;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    osc.connect(filter).connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + 0.14);
  }
}

export function fanfare(): void {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.14, delay: i * 0.12 }));
  tone(1047, 0.6, { type: 'triangle', vol: 0.14, delay: 0.5 });
  tone(784, 0.6, { type: 'triangle', vol: 0.08, delay: 0.5 });
}

export function horn(): void {
  tone(233, 0.9, { type: 'sawtooth', vol: 0.09 });
  tone(294, 0.9, { type: 'sawtooth', vol: 0.07 });
  tone(349, 0.9, { type: 'square', vol: 0.03 });
}

/** Filtered noise, the raw material for crowds and fireworks. */
function noise(dur: number, freq: number, vol: number, attack: number): void {
  const ac = audio();
  if (!ac) return;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.7;
  const t0 = ac.currentTime;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(t0);
}

/** Something soft hits a duck. */
export function splat(): void {
  noise(0.16, 480, 0.22, 0.005);
  tone(210, 0.14, { type: 'triangle', vol: 0.1, slideTo: 80 });
}

/** Something lands in the river. */
export function splash(): void {
  noise(0.35, 1500, 0.05, 0.03);
}

/** The crowd on the bank roars, then settles. */
export function cheer(): void {
  noise(5, 1100, 0.16, 0.5);
}

/** A firework going off. */
export function bang(): void {
  noise(0.5, 320, 0.2, 0.01);
}
