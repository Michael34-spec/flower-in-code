// Small numeric and colour helpers. No DOM, no canvas.

export const TAU = Math.PI * 2;
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.508 degrees
export const rad = (deg) => (deg * Math.PI) / 180;

export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Seeded random numbers (mulberry32), so one seed always grows the same flower.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Colours are [r, g, b] with 0-255 channels.
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const css = (c, alpha = 1) => {
  const p = `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`;
  return alpha >= 1 ? `rgb(${p})` : `rgba(${p},${+alpha.toFixed(3)})`;
};

// WCAG relative luminance, used to choose dark or light interface text.
export const luminance = (c) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// Three-tone ramp: 0 = deep, 0.5 = base, 1 = light.
export const ramp = (tones, s) =>
  s < 0.5 ? mix(tones.deep, tones.base, clamp(s * 2)) : mix(tones.base, tones.light, clamp(s * 2 - 1));
