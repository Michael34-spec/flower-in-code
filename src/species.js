// Every flower is the same generator with different numbers.
// Pairs like [outer, inner] blend from the outermost petal to the innermost.
// Lengths are shares of the head radius; angles are degrees (90 = upright, 0 = flat).
import { clamp, hex } from './math.js';

export const SPECIES = {
  rose: {
    name: 'Rose', palette: 'garnet', size: 1, view: 52, arrangement: 'spiral',
    count: 34, curl: 62, curlInner: 0.1, openCurve: 0.62,
    length: [1, 0.46], width: [0.56, 0.24], open: [30, 93], r0: [0.16, 0.03], cup: [0.9, 5],
    a: 1.5, b: 0.5, base: 0.35, ruffle: 0.012, strips: 6, throat: 0.75, rim: 0.5,
    sepals: { count: 5, length: 0.62, width: 0.13, open: -12 },
    stem: { width: 0.05, lean: 0.05, thorns: 5 },
    leaves: { kind: 'compound', at: [0.22, 0.38, 0.54], length: 0.78, width: 0.2, droop: 0.5, teeth: 9 },
  },
  daisy: {
    name: 'Daisy', palette: 'chalk', size: 0.92, view: 54, arrangement: 2,
    count: 26, curl: 22, curlInner: 1, openCurve: 1,
    length: [0.86, 0.8], width: [0.115, 0.11], open: [4, 13], r0: [0.2, 0.2], cup: [2, 2],
    a: 1.25, b: 0.5, base: 0.3, ruffle: 0.006, strips: 2, throat: 0.45, rim: 0.2, veins: 0.16,
    sepals: { count: 13, length: 0.34, width: 0.06, open: -5 },
    centre: { radius: 0.27, height: 0.13, count: 230, dot: 1.1 },
    stem: { width: 0.034, lean: -0.09 },
    leaves: { kind: 'simple', at: [0.06, 0.1, 0.2, 0.42], length: 0.6, width: 0.12, droop: 0.7, teeth: 5, a: 1.5 },
  },
  sunflower: {
    name: 'Sunflower', palette: 'sun', size: 1.12, view: 62, arrangement: 3,
    count: 48, curl: 26, curlInner: 0.8, openCurve: 1,
    length: [0.66, 0.5], width: [0.105, 0.095], open: [2, 22], r0: [0.38, 0.36], cup: [1.6, 2.4],
    a: 0.95, b: 0.85, base: 0.5, ruffle: 0.012, strips: 2, throat: 0.7, rim: 0.25, veins: 0.2,
    sepals: { count: 16, length: 0.8, width: 0.1, open: -8 },
    centre: { radius: 0.47, height: 0.09, count: 420, dot: 1.05 },
    stem: { width: 0.072, lean: 0.07 },
    leaves: { kind: 'simple', at: [0.1, 0.25, 0.4], length: 0.8, width: 0.28, droop: 0.75, teeth: 8, a: 0.62 },
  },
  tulip: {
    name: 'Tulip', palette: 'tangerine', size: 0.95, view: 17, arrangement: 2,
    count: 6, curl: 22, curlInner: 0.4, openCurve: 1,
    length: [1.12, 1.08], width: [0.42, 0.4], open: [78, 86], r0: [0.1, 0.07], cup: [2.1, 2.4], bowl: 46,
    a: 0.92, b: 0.62, base: 0.2, ruffle: 0.006, strips: 8, throat: 0.35, rim: 0.4, veins: 0.1,
    stamens: { count: 6, length: 0.42, open: 78 },
    stem: { width: 0.055, lean: -0.05 },
    leaves: { kind: 'simple', at: [0.02, 0.05, 0.1], length: 1.5, width: 0.17, droop: 0.55, a: 0.75, steep: 1 },
  },
  poppy: {
    name: 'Poppy', palette: 'blush', size: 0.98, view: 56, arrangement: 2,
    count: 6, curl: 30, curlInner: 0.8, openCurve: 1,
    length: [0.98, 0.86], width: [0.58, 0.5], open: [24, 40], r0: [0.06, 0.05], cup: [0.9, 1.1],
    a: 1.7, b: 0.46, base: 0.2, ruffle: 0.034, strips: 10, throat: 0.9, rim: 0.45, veins: 0.16,
    centre: { radius: 0.13, height: 0.14, count: 60, dot: 1 },
    stamens: { count: 64, length: 0.36, open: 42 },
    stem: { width: 0.03, lean: 0.13 },
    leaves: { kind: 'simple', at: [0.08, 0.16, 0.3], length: 0.72, width: 0.2, droop: 0.6, teeth: 6, a: 0.9, ragged: 1 },
  },
  abstract: {
    name: 'Abstract', palette: 'prism', size: 1.05, view: 66, arrangement: 'spiral',
    count: 72, curl: 58, curlInner: -0.5, openCurve: 1.1,
    length: [1, 0.22], width: [0.15, 0.06], open: [8, 84], r0: [0.1, 0.03], cup: [1.5, 4], twist: 0.5,
    a: 1.15, b: 0.8, base: 0.2, ruffle: 0, strips: 2, throat: 0.5, rim: 0.5, veins: 0,
    sepals: { count: 8, length: 0.7, width: 0.07, open: -14 },
    stem: { width: 0.04, lean: 0.12 },
    leaves: { kind: 'simple', at: [0.18, 0.34, 0.5], length: 0.95, width: 0.085, droop: 1.5, a: 0.8 },
    halo: { k: 4 },
  },
};

const tones = (deep, base, light) => ({ deep: hex(deep), base: hex(base), light: hex(light) });
const palette = (name, outer, inner, centre, leaf, day, night, accent) => ({
  name,
  outer: tones(...outer),
  inner: tones(...inner),
  centre: tones(...centre),
  leaf: tones(...leaf),
  day: { sky: hex(day[0]), sun: hex(day[1]), soil: hex(day[2]) },
  night: { sky: hex(night[0]), sun: hex(night[1]), soil: hex(night[2]) },
  accent,
});

// outer petals, inner petals, centre, foliage, day ground, night ground
export const PALETTES = {
  garnet: palette('Garnet', ['#6d0a20', '#d81e3f', '#ff8a86'], ['#4f0618', '#b8102f', '#f2566a'], ['#7a4b10', '#e0a020', '#ffe08a'],
    ['#0e3b2a', '#23704a', '#7fb56a'], ['#f8c4bd', '#fbd9cf', '#5c1023'], ['#36101a', '#4a1722', '#1d070d'], '#d81e3f'),
  sun: palette('Sunlit', ['#c25a00', '#ffb200', '#ffe887'], ['#b04a00', '#ff9d00', '#ffd75a'], ['#2a1208', '#6b3413', '#d98a2b'],
    ['#173f1c', '#3d7d2c', '#a3c957'], ['#3f86d6', '#69a6e6', '#173f7a'], ['#102a52', '#183a6d', '#08162d'], '#ffb200'),
  chalk: palette('Chalk', ['#8f9dc0', '#f4f5fb', '#ffffff'], ['#a0abc9', '#fbfbfe', '#ffffff'], ['#b25a00', '#ffb81c', '#ffe988'],
    ['#123c2c', '#2f7748', '#92c06a'], ['#ec5a3c', '#f37a5b', '#7c1f16'], ['#5c1a14', '#742519', '#2c0b09'], '#ffffff'),
  tangerine: palette('Tangerine', ['#b02c08', '#ff6a24', '#ffd08a'], ['#a82405', '#ff7d2e', '#ffc673'], ['#3b2108', '#f2c230', '#fff0a0'],
    ['#0e4034', '#3a8a5f', '#a9d38a'], ['#12827e', '#2a9a93', '#073f43'], ['#083a3d', '#0e4d4f', '#041f22'], '#ff6a24'),
  blush: palette('Blush', ['#c03a76', '#ff9cc0', '#ffe6ee'], ['#b22e6b', '#ff8db5', '#ffdbe7'], ['#1f2b1c', '#f0c53c', '#fff0a6'],
    ['#2c5a32', '#6ea653', '#c9e08f'], ['#1f6b52', '#308266', '#0c3a2c'], ['#10382b', '#17493a', '#071c15'], '#ff9cc0'),
  cornflower: palette('Cornflower', ['#1b2c94', '#4b69f2', '#b4c6ff'], ['#2a1a86', '#6a58ee', '#c5bcff'], ['#a4500a', '#ffb638', '#ffe79c'],
    ['#12403c', '#2c7a62', '#8fc79a'], ['#ffc794', '#ffd9b3', '#7a3a1c'], ['#40220f', '#553018', '#1e0f06'], '#4b69f2'),
  plum: palette('Plum', ['#3d0d4d', '#8f37a6', '#e3a6ee'], ['#5a0f52', '#b9439f', '#f6b9e0'], ['#8a5a00', '#f4cf3a', '#fff3ac'],
    ['#1d4a22', '#4c8a35', '#b3d56c'], ['#c9de86', '#dcebaa', '#46601d'], ['#28351a', '#354522', '#12190a'], '#8f37a6'),
  prism: palette('Prism', ['#a50f4d', '#ff3f74', '#ffa9a0'], ['#c45a00', '#ffc02e', '#fff2a8'], ['#a50f4d', '#ff3f74', '#ffd0c8'],
    ['#0d4a4c', '#1c8a80', '#8fdcc0'], ['#0f5c63', '#1d747a', '#06343c'], ['#082f35', '#0d4047', '#03181c'], '#ff3f74'),
};

export const LIMITS = {
  count: [3, 96],
  curl: [-60, 150],
  width: [50, 170],
  view: [5, 88],
};

// The knobs a person can turn, with everything else taken from the preset.
export function defaultSettings(species) {
  const s = SPECIES[species] || SPECIES.rose;
  return { species: SPECIES[species] ? species : 'rose', palette: s.palette, count: s.count, curl: s.curl, width: 100, view: s.view };
}

// Makes settings from storage or anywhere else safe to draw.
export function cleanSettings(raw) {
  const base = defaultSettings(raw?.species);
  const out = { ...base };
  if (Object.hasOwn(PALETTES, raw?.palette ?? '')) out.palette = raw.palette;
  for (const key of Object.keys(LIMITS)) {
    const n = Number(raw?.[key]);
    if (raw?.[key] != null && Number.isFinite(n)) out[key] = clamp(Math.round(n), ...LIMITS[key]);
  }
  return out;
}
