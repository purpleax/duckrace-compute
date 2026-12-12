export const TURN = Math.PI * 2;

// Angle zero is the fixed pointer. The fractional part tracks progress across a slice.
export function pointerPosition(rotation: number, count: number): number {
  return (((-rotation % TURN) + TURN) % TURN) / TURN * count;
}

export function nearbySlices(position: number, count: number, radius: number) {
  const current = Math.floor(position);
  return Array.from({ length: radius * 2 + 1 }, (_, i) => {
    const step = i - radius;
    return {
      index: (current + step + count) % count,
      offset: step + 0.5 - (position - current),
      selected: step === 0,
    };
  });
}
