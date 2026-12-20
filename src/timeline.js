// The bloom timeline: one progress number (0-1) in, a growth value per part out.
import { clamp } from './math.js';

export const BLOOM_SECONDS = 7;

// When each part starts and finishes, as a share of the whole bloom.
export const STAGES = {
  stem: [0, 0.42],
  leaves: [0.14, 0.58],
  sepals: [0.02, 0.46],
  petals: [0.36, 1],
  centre: [0.56, 0.98],
};

export const ease = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
  inOutSine: (t) => (1 - Math.cos(Math.PI * t)) / 2,
  outBack: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
};

// How far one stage has got, 0-1, before easing.
export function stage(progress, name) {
  const [from, to] = STAGES[name];
  return clamp((progress - from) / (to - from));
}

// Staggers items inside a stage. `order` is 0 for the first item and 1 for the last;
// `spread` is the share of the stage used for waiting turns.
export function stagger(local, order, spread = 0.5) {
  return clamp((local - order * spread) / (1 - spread));
}

// Moves progress forward by dt seconds and stops exactly at 1.
export function advance(progress, dt, seconds = BLOOM_SECONDS) {
  return clamp(progress + dt / seconds);
}
