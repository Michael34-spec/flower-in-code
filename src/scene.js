// Places flowers, ground and sky. Returns plain drawing operations for either renderer.
import { clamp, css, lerp, makeRng, mix, rad } from './math.js';
import { curveThrough } from './geometry.js';
import { PALETTES, SPECIES } from './species.js';
import { buildHead, buildStem } from './flower.js';

export const groundOf = (settings, night) => PALETTES[settings.palette][night ? 'night' : 'day'];

// Where one flower stands. Garden flowers carry their own x and y (0-1 of the scene).
function placeFlower(f, W, H, inset, garden) {
  const sp = SPECIES[f.settings.species];
  if (garden) {
    const R = clamp(Math.min(W * 0.17, H * 0.14), 46, 150) * f.scale * sp.size;
    const head = [f.x * W, f.y * H];
    const base = [head[0] - sp.stem.lean * H * 0.2, H * lerp(0.87, 0.95, f.depth)];
    return { R, head, base };
  }
  const room = W - inset;
  const R = Math.min(room * 0.36, H * 0.245) * sp.size;
  const cup = Math.cos(rad(f.settings.view)) * R * 0.42;
  const head = [room * 0.5 + sp.stem.lean * H * 0.12, H * 0.385 + cup];
  return { R, head, base: [room * 0.5 - sp.stem.lean * H * 0.22, H * 0.9] };
}

function hill(W, H, y, rise, tilt) {
  const d = curveThrough([], [[-W * 0.05, H * (y + tilt)], [W * 0.25, H * (y - rise * 0.6)], [W * 0.6, H * (y - rise)], [W * 1.05, H * (y + tilt * 0.4)]]);
  d.push(1, W * 1.05, H * 1.02, 1, -W * 0.05, H * 1.02, 3);
  return d;
}

// scene = { W, H, back: ops, plants: [{ stem, head, x, y, rot, ... }], air: ops }
export function composeScene({ W, H, flowers, garden = false, night = false, time = 0, settings, inset = 0, background = true, motion = true, crisp = false }) {
  const lead = settings || flowers.at(-1)?.settings || { palette: 'garnet' };
  const scene = { W, H, sky: null, back: [], plants: [], air: [] };
  const g = groundOf(lead, night);

  if (background) {
    scene.sky = css(g.sky);
    const cx = garden ? W * 0.72 : (W - inset) * 0.5;
    const r = garden ? Math.min(W, H) * 0.3 : Math.min((W - inset) * 0.47, H * 0.36);
    scene.back.push({ k: 'dots', pts: [cx, H * (garden ? 0.36 : 0.385), r], fill: css(g.sun) });
    scene.back.push({ k: 'path', d: hill(W, H, 0.86, 0.05, 0.02), fill: css(mix(g.soil, g.sky, 0.55)) });
    scene.back.push({ k: 'path', d: hill(W, H, 0.885, 0.018, -0.012), fill: css(g.soil) });
  }

  const order = garden ? [...flowers].sort((a, b) => a.depth - b.depth) : flowers;
  for (const f of order) {
    const { R, head, base } = placeFlower(f, W, H, inset, garden);
    const breeze = motion ? Math.sin(time * 0.8 + f.phase) * 0.6 + Math.sin(time * 1.7 + f.phase * 2.1) * 0.25 : 0;
    const bob = breeze * (base[1] - head[1]) * 0.016;
    const stem = buildStem(f.settings, f.progress, base, [head[0] + bob, head[1]], R);
    const settled = f.progress >= 1;
    const fine = !garden || crisp;
    if (background && f.progress > 0) {
      const s = R * 0.5 * Math.min(1, f.progress * 2);
      scene.back.push({ k: 'path', d: [0, base[0] - s, base[1], 2, base[0] - s, base[1] - s * 0.2, base[0] + s * 1.5, base[1] - s * 0.2, base[0] + s * 1.5, base[1], 2, base[0] + s * 1.5, base[1] + s * 0.2, base[0] - s, base[1] + s * 0.2, base[0] - s, base[1], 3], fill: 'rgba(0,0,0,0.22)' });
    }
    scene.plants.push({
      flower: f, R, settled, stem: [...stem.back, ...stem.front],
      x: stem.x, y: stem.y, rot: stem.rot * 0.85 + breeze * 0.012,
      head: () => buildHead(f.settings, f.seed, f.progress, R, { time: motion && fine ? time : 0, fine }),
    });
  }

  if (background && motion) {
    // Pollen drifting on slow looping paths.
    const rng = makeRng(11);
    const pts = [];
    for (let i = 0; i < 22; i++) {
      const x = (rng() + time * (0.006 + rng() * 0.008)) % 1;
      const y = 0.12 + rng() * 0.66 + Math.sin(time * (0.2 + rng() * 0.3) + i) * 0.03;
      pts.push(x * W, y * H, Math.min(W, H) * (0.0016 + rng() * 0.0026));
    }
    const pal = PALETTES[lead.palette];
    scene.air.push({ k: 'dots', pts, fill: css(pal.centre.light, 0.7) });
  }
  return scene;
}
