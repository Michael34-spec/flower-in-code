import assert from 'node:assert/strict';
import test from 'node:test';
import { GOLDEN_ANGLE, TAU, makeRng } from '../src/math.js';
import { bezier, curveThrough, petalPlacement, petalProfile, petalSheet, phyllotaxis, rhodonea } from '../src/geometry.js';
import { STAGES, advance, ease, stage, stagger } from '../src/timeline.js';
import { LIMITS, PALETTES, SPECIES, cleanSettings, defaultSettings } from '../src/species.js';
import { composeScene } from '../src/scene.js';
import { pathData, renderSVG } from '../src/render-svg.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not close to ${b}`);
const flower = (species, over = {}) => ({ settings: { ...defaultSettings(species), ...over }, seed: 7, progress: 1, phase: 0, scale: 1, depth: 0.5, x: 0.5, y: 0.4 });

test('golden angle is 137.508 degrees', () => near((GOLDEN_ANGLE * 360) / TAU, 137.50776, 1e-4));

test('phyllotaxis fills the disc and grows as the square root of n', () => {
  const p = phyllotaxis(300, 2);
  assert.equal(p.length, 300);
  assert.ok(p.every((q) => q.r <= 2));
  near(p[200].r / p[50].r, Math.sqrt(200.5 / 50.5));
});

test('petal placement: a spiral steps by the golden angle, rings are even', () => {
  const s = petalPlacement(5, 'spiral');
  near(s[3].angle - s[2].angle, GOLDEN_ANGLE);
  assert.deepEqual([s[0].t, s[4].t], [0, 1]);
  const r = petalPlacement(6, 2);
  near(r[1].angle, TAU / 6);
  assert.deepEqual(r.map((q) => q.t), [0, 1, 0, 1, 0, 1]);
});

test('petal profile closes at both ends and peaks at 0.5^(1/a)', () => {
  near(petalProfile(0, 1.5, 1), 0);
  near(petalProfile(1, 1.5, 1), 0);
  near(petalProfile(0.5 ** (1 / 1.5), 1.5, 1), 1);
});

test('a flat petal is as long as asked and ends in a point', () => {
  const s = petalSheet({ length: 3, width: 1, a: 1, b: 1, open: 0, curl: 0, angle: 0 });
  near(s.point(s.steps, 0)[0], 3);
  s.point(s.steps, 1).forEach((v, k) => near(v, s.point(s.steps, -1)[k]));
});

test('curl lowers the tip', () => {
  const tipZ = (curl) => {
    const s = petalSheet({ length: 1, width: 0.3, a: 1, b: 1, open: 0.5, curl, angle: 0 });
    return s.point(s.steps, 0)[2];
  };
  assert.ok(tipZ(1) < tipZ(0));
});

test('bezier meets its end point; a rhodonea with k = 2 peaks at 0 and touches the centre at 45 degrees', () => {
  const q = bezier([0, 0], [1, 2], [3, 2], [4, 0], 1);
  near(q.x, 4);
  near(q.y, 0);
  const pts = rhodonea(2, 5, 8);
  near(pts[0][0], 5);
  near(Math.hypot(...pts[1]), 0);
});

test('timeline stages are ordered, clamped and finished by 1', () => {
  for (const [name, [a, b]] of Object.entries(STAGES)) {
    assert.ok(a < b && b <= 1, name);
    assert.equal(stage(a, name), 0);
    assert.equal(stage(1, name), 1);
  }
  const starts = ['stem', 'leaves', 'petals', 'centre'].map((n) => STAGES[n][0]);
  assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
  assert.equal(stagger(0.5, 1, 0.5), 0);
  assert.equal(stagger(1, 1, 0.5), 1);
  assert.equal(advance(0.99, 5), 1);
  for (const f of Object.values(ease)) { near(f(0), 0); near(f(1), 1); }
});

test('settings are clamped and unknown values fall back', () => {
  const s = cleanSettings({ species: 'cactus', palette: '__proto__', count: 9999, curl: 'x', view: -50 });
  assert.deepEqual(s, { ...defaultSettings('rose'), count: LIMITS.count[1], view: LIMITS.view[0] });
  assert.equal(cleanSettings(null).species, 'rose');
  for (const k of Object.keys(SPECIES)) assert.ok(PALETTES[SPECIES[k].palette], k);
});

test('the same seed gives the same flower', () => {
  const [a, b] = [makeRng(42), makeRng(42)];
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  const draw = () => renderSVG(composeScene({ W: 400, H: 500, flowers: [flower('rose')] }));
  assert.equal(draw(), draw());
});

test('path data', () => assert.equal(pathData([...curveThrough([], [[0, 0], [3, 0]]), 3]), 'M0 0C0.5 0 2.5 0 3 0Z'));

test('every preset draws finite shapes at every stage and at both slider extremes', () => {
  for (const species of Object.keys(SPECIES)) {
    const extremes = [0, 1].map((end) => Object.fromEntries(Object.entries(LIMITS).map(([k, v]) => [k, v[end]])));
    for (const set of [{}, ...extremes]) {
      for (const progress of [0, 0.2, 0.37, 0.5, 0.75, 1]) {
        const svg = renderSVG(composeScene({ W: 400, H: 500, flowers: [{ ...flower(species, set), progress }] }));
        assert.ok(!/NaN|Infinity|undefined/.test(svg), `${species} at ${progress}`);
      }
    }
  }
});

test('leaving out the background leaves only the flower', () => {
  const s = composeScene({ W: 400, H: 500, flowers: [flower('tulip')], background: false });
  assert.equal(s.sky, null);
  assert.equal(s.back.length + s.air.length, 0);
});
