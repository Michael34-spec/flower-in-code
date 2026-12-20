// Turns settings + progress into drawing operations. Knows nothing about canvas or SVG.
//   { k: 'path', d, fill?, stroke?, w? }   d is a flat path array (see geometry.js)
//   { k: 'dots', pts: [x, y, r, ...], fill }
//   a fill is a CSS colour or { x1, y1, x2, y2, stops: [[offset, colour], ...] }
import { GOLDEN_ANGLE, clamp, css, lerp, makeRng, mix, rad, ramp, smoothstep } from './math.js';
import {
  bezier, curveThrough, leafShape, lerpPoint, makeCamera, petalPlacement, petalSheet,
  phyllotaxis, polyline, rhodonea, ribbon, viewNormal,
} from './geometry.js';
import { PALETTES, SPECIES } from './species.js';
import { ease, stage, stagger } from './timeline.js';

const LIGHT = [-0.46, 0.58, 0.67]; // upper left, in front
const between = (pair, t) => lerp(pair[0], pair[1], t);
const mixTones = (a, b, t) => ({ deep: mix(a.deep, b.deep, t), base: mix(a.base, b.base, t), light: mix(a.light, b.light, t) });
const path = (d, style) => ({ k: 'path', d, ...style });

function ellipse(cx, cy, rx, ry) {
  const k = 0.5523;
  return [0, cx - rx, cy,
    2, cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry,
    2, cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy,
    2, cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry,
    2, cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy, 3];
}

// ------------------------------------------------------------------ one petal

// The sheet is cut into lengthwise strips. Each strip is lit by its own surface
// normal and split wherever the petal folds over and shows its other side.
function drawPetal(shape, cam, R, tones, look) {
  const { strips, steps } = look;
  const sheet = petalSheet(shape, steps);
  const rows = [];
  for (let j = 0; j <= strips; j++) {
    const v = (j / strips) * 2 - 1;
    const row = [];
    for (let i = 0; i <= steps; i++) {
      const q = cam(sheet.point(i, v));
      row.push([q[0] * R, q[1] * R, q[2] * R]);
    }
    rows.push(row);
  }

  const pieces = [];
  let insideVotes = 0;
  for (let j = 0; j < strips; j++) {
    const A = rows[j];
    const B = rows[j + 1];
    const cells = [];
    for (let i = 0; i < steps; i++) {
      let n = viewNormal(A[i], lerpPoint3(A[i + 1], B[i + 1]), B[i]);
      const inside = n[2] >= 0;
      if (!inside) n = [-n[0], -n[1], -n[2]];
      if (i === Math.round(steps / 4)) insideVotes += inside ? 1 : -1;
      const u = (sheet.line[i].u + sheet.line[i + 1].u) / 2;
      const lit = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      let s = 0.16 + 0.68 * lit;
      s *= 1 - look.throat * (1 - smoothstep(0, 0.7, u));
      s += 0.14 * smoothstep(0.6, 1, u);
      if (!inside) s = s * 0.86 + 0.1;
      cells.push({ inside, s: clamp(s + look.lift) });
    }
    for (let a = 0; a < steps;) {
      let b = a;
      while (b + 1 < steps && cells[b + 1].inside === cells[a].inside) b++;
      const left = A.slice(a, b + 2);
      const right = B.slice(a, b + 2);
      const head = lerpPoint(left[0], right[0], 0.5);
      const tail = lerpPoint(left.at(-1), right.at(-1), 0.5);
      const dx = tail[0] - head[0];
      const dy = tail[1] - head[1];
      const len2 = dx * dx + dy * dy || 1;
      const stops = [];
      let last = 0;
      const skip = Math.max(1, Math.round((b - a) / 4));
      for (let i = a; i <= b; i += skip) {
        const m = lerpPoint(A[i], B[i], 0.5);
        const o = clamp(((m[0] - head[0]) * dx + (m[1] - head[1]) * dy) / len2, last, 1);
        last = o;
        stops.push([+o.toFixed(3), css(ramp(tones, cells[i].s))]);
      }
      const fill = stops.length > 1
        ? { x1: head[0], y1: head[1], x2: tail[0], y2: tail[1], stops }
        : stops[0][1];
      const depth = (left[0][2] + right[0][2] + left.at(-1)[2] + right.at(-1)[2]) / 4;
      pieces.push({ depth, op: path(ribbon([], left, right), { fill, stroke: fill, w: 0.7 }) });
      a = b + 1;
    }
  }
  pieces.sort((p, q) => p.depth - q.depth);

  const ops = [];
  const first = rows[0];
  const lastRow = rows[strips];
  const outline = ribbon([], first, lastRow);
  if (look.shadow) {
    const dark = mix(tones.deep, [0, 0, 0], 0.35);
    ops.push(path(outline, { stroke: css(dark, 0.1), w: R * 0.05 }));
    ops.push(path(outline, { stroke: css(dark, 0.2), w: R * 0.018 }));
  }
  for (const p of pieces) ops.push(p.op);

  if (look.veins) {
    const d = [];
    for (const v of [-0.62, -0.32, 0.32, 0.62]) {
      const pts = [];
      for (let i = 1; i < steps - 1; i++) {
        const q = cam(sheet.point(i, v * (1 - 0.25 * (i / steps))));
        pts.push([q[0] * R, q[1] * R]);
      }
      curveThrough(d, pts);
    }
    ops.push(path(d, { stroke: css(tones.deep, look.veins), w: Math.max(0.5, R * 0.004) }));
  }
  if (look.rim) {
    const from = Math.floor(steps * 0.3);
    const edge = [...first.slice(from), ...lastRow.slice(from, -1).reverse()];
    ops.push(path(curveThrough([], edge), { stroke: css(tones.light, look.rim), w: Math.max(0.6, R * 0.0065) }));
  }
  return { ops, inside: insideVotes >= 0 };
}

const lerpPoint3 = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];

// ------------------------------------------------------------ the flower head

// Operations are relative to the top of the stem, with R = head radius in pixels.
export function buildHead(settings, seed, progress, R, { time = 0, fine = true } = {}) {
  const sp = SPECIES[settings.species];
  const pal = PALETTES[settings.palette];
  const rng = makeRng(seed);
  const cam = makeCamera(rad(settings.view));
  const ops = [];
  const back = [];
  const front = [];
  const steps = fine ? 12 : 8;
  const strips = fine ? sp.strips : Math.max(2, Math.ceil(sp.strips / 2));

  const sepalGrow = ease.inOutSine(stage(progress, 'sepals'));
  const petals = stage(progress, 'petals');
  const opening = ease.inOutCubic(clamp((petals - 0.15) / 0.6));
  // The base of the flower is narrow in bud and widens as the petals open.
  const spread = ease.inOutCubic(clamp((petals - 0.1) / 0.7));
  const baseScale = lerp(0.42, 1, spread);
  if (sepalGrow <= 0) return ops;

  if (sp.halo && petals > 0) {
    const pts = rhodonea(sp.halo.k, 1.22, 320).slice(0, Math.max(2, Math.round(321 * ease.inOutSine(petals))));
    const flat = pts.map(([x, y]) => { const q = cam([x, y, -0.06]); return [q[0] * R, q[1] * R]; });
    ops.push(path(polyline([], flat), { stroke: css(pal.inner.base, 0.75), w: Math.max(0.8, R * 0.008) }));
    const small = flat.map(([x, y]) => [x * 0.84, y * 0.84]);
    ops.push(path(polyline([], small), { stroke: css(pal.outer.light, 0.45), w: Math.max(0.6, R * 0.005) }));
  }

  // Receptacle: the green knob the petals grow from.
  const knob = R * (sp.r0[0] * 0.75 * baseScale + 0.035) * (0.35 + 0.65 * sepalGrow);
  ops.push(path(ellipse(0, 0, knob, knob * 0.9), {
    fill: { x1: -knob, y1: -knob, x2: knob, y2: knob, stops: [[0, css(pal.leaf.light)], [0.5, css(pal.leaf.base)], [1, css(pal.leaf.deep)]] },
  }));

  const add = (order, i, built) => (built.inside ? back : front).push({ order, i, ops: built.ops });

  if (sp.sepals) {
    const sl = sp.sepals;
    for (let i = 0; i < sl.count; i++) {
      add(-1, i, drawPetal({
        length: sl.length * lerp(0.75, 1, opening) * sepalGrow, width: sl.width * lerp(1.25, 1, opening), a: 0.75, b: 0.9, base: 0.5,
        open: rad(lerp(96, sl.open, opening)), curl: rad(lerp(-10, 35, opening)), cup: lerp(4, 1, opening),
        r0: sp.r0[0] * lerp(1.15, 0.8, spread) * baseScale, angle: (i / sl.count) * Math.PI * 2 + 0.3, phase: i,
      }, cam, R, pal.leaf, { strips: 2, steps: 8, throat: 0.2, lift: 0, shadow: false, rim: 0.2 }));
    }
  }

  if (petals > 0) {
    const size = ease.outCubic(clamp(petals / 0.34));
    const ringed = sp.arrangement !== 'spiral';
    const crowd = clamp((sp.count / settings.count) ** (ringed ? 0.8 : 0.35), 0.45, 1.9) * (settings.width / 100);
    for (const { i, t, angle } of petalPlacement(settings.count, sp.arrangement)) {
      const j1 = rng() - 0.5;
      const j2 = rng() - 0.5;
      const j3 = rng() - 0.5;
      const tt = t ** sp.openCurve;
      const o = ease.inOutCubic(stagger(clamp((petals - 0.14) / 0.86), t, ringed ? 0.16 : 0.45));
      const r0 = between(sp.r0, t) * baseScale;
      const length = between(sp.length, t) * (1 + j1 * 0.09);
      const cup = between(sp.cup, t);
      const shut = 90 + (Math.atan2(r0, length * 0.6) * 180) / Math.PI;
      const sway = fine ? Math.sin(time * 0.9 + i * 1.7) * 1.1 * o : 0;
      add(t, i, drawPetal({
        length: length * size * lerp(0.6, 1, o),
        width: between(sp.width, t) * crowd * lerp(0.72, 1, o) * size,
        a: sp.a, b: sp.b, base: sp.base,
        open: rad(lerp(Math.min(shut, 124), between(sp.open, tt) + j2 * 7, o) + sway),
        curl: rad(lerp(0, settings.curl * lerp(1, sp.curlInner, tt) + j3 * 10, o)),
        bowl: rad((sp.bowl || 0) * lerp(0.6, 1, o)),
        cup: lerp(Math.max(cup, 1 / (r0 + 0.14)), cup, o),
        r0, angle: angle + j3 * 0.1, ruffle: sp.ruffle * o, phase: i * 2.3, twist: (sp.twist || 0) * o,
      }, cam, R, mixTones(pal.outer, pal.inner, t), {
        strips, steps, throat: sp.throat, lift: j1 * 0.07, shadow: true, rim: sp.rim, veins: fine ? sp.veins : 0,
      }));
    }
  }

  // Petals showing their inside are behind the centre: paint outer to inner.
  // Petals showing their outside stand in front of it: paint inner to outer.
  back.sort((a, b) => a.order - b.order || a.i - b.i);
  front.sort((a, b) => b.order - a.order || a.i - b.i);
  for (const p of back) ops.push(...p.ops);
  if (petals > 0) {
    if (sp.centre) ops.push(...buildCentre(sp.centre, pal.centre, cam, R, progress, lerp(0.28, 1, spread), fine));
    if (sp.stamens) ops.push(...buildStamens(sp.stamens, pal.centre, cam, R, progress, rng));
  }
  for (const p of front) ops.push(...p.ops);
  return ops;
}

// A dome of florets placed by phyllotaxis, opening from the rim inward.
function buildCentre(c, tones, cam, R, progress, size, fine) {
  const grow = stage(progress, 'centre');
  const radius = c.radius * size;
  const lift = (q) => c.height * size * (1 - q * q);
  const rim = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const q = cam([Math.cos(a) * radius * 1.04, Math.sin(a) * radius * 1.04, 0]);
    rim.push([q[0] * R, q[1] * R]);
  }
  const ops = [path([...curveThrough([], [...rim, rim[0]]), 3], { fill: css(mix(tones.deep, [0, 0, 0], 0.25)) })];
  let high = 0;
  for (let q = 0; q <= 1; q += 0.1) high = Math.min(high, cam([0, q * radius, lift(q)])[1] * R);
  const low = Math.abs(rim[6][1]);
  const dome = ellipse(0, (low + high) / 2, radius * R, (low - high) / 2);
  ops.push(path(dome, { fill: css(tones.deep) }));

  const count = fine ? c.count : Math.round(c.count * 0.45);
  const buckets = Array.from({ length: 9 }, () => []);
  const glints = [];
  for (const f of phyllotaxis(count, radius)) {
    const q = f.r / radius;
    const g = ease.outBack(stagger(grow, 1 - q, 0.7));
    if (g <= 0.02) continue;
    const p = cam([f.x, f.y, lift(q)]);
    const slope = (2 * c.height * q) / c.radius;
    const lit = clamp(0.5 + slope * 0.55 * (-Math.cos(f.angle) * 0.6 + Math.sin(f.angle) * 0.5));
    const s = clamp(0.1 + 0.5 * q ** 2.2 + 0.5 * lit * (0.55 + 0.45 * q));
    const size2 = (radius / Math.sqrt(count)) * 0.88 * c.dot * (0.72 + 0.4 * q) * g * R;
    buckets[Math.round(s * 8)].push(p[0] * R, p[1] * R, size2);
    if (fine && q > 0.25) glints.push(p[0] * R - size2 * 0.28, p[1] * R - size2 * 0.3, size2 * 0.34);
  }
  buckets.forEach((pts, i) => pts.length && ops.push({ k: 'dots', pts, fill: css(ramp(tones, i / 8)) }));
  if (glints.length) ops.push({ k: 'dots', pts: glints, fill: css(tones.light, 0.5) });
  return ops;
}

function buildStamens(st, tones, cam, R, progress, rng) {
  const grow = stage(progress, 'centre');
  const d = [];
  const tips = [];
  for (let i = 0; i < st.count; i++) {
    const g = ease.outCubic(stagger(grow, i / st.count, 0.4));
    const a = i * GOLDEN_ANGLE;
    const lean = rad(st.open + (rng() - 0.5) * 34);
    const len = st.length * (0.75 + rng() * 0.4) * g;
    if (g <= 0) continue;
    const at = (u) => {
      const r = 0.07 + Math.cos(lean) * len * u;
      const q = cam([Math.cos(a) * r, Math.sin(a) * r, 0.04 + Math.sin(lean) * len * Math.sqrt(u)]);
      return [q[0] * R, q[1] * R];
    };
    curveThrough(d, [at(0), at(0.35), at(0.7), at(1)]);
    const tip = at(1);
    tips.push(tip[0], tip[1], R * 0.021 * g);
  }
  if (!tips.length) return [];
  const lights = tips.map((v, i) => (i % 3 === 2 ? v * 0.45 : v - R * 0.006));
  return [
    path(d, { stroke: css(mix(tones.base, tones.light, 0.5), 0.85), w: Math.max(0.7, R * 0.007) }),
    { k: 'dots', pts: tips, fill: css(mix(tones.base, tones.deep, 0.35)) },
    { k: 'dots', pts: lights, fill: css(tones.light) },
  ];
}

// ------------------------------------------------------------ stem and leaves

// Stem and leaves in scene pixels, plus where the head sits and how it leans.
export function buildStem(settings, progress, base, head, R) {
  const sp = SPECIES[settings.species];
  const tones = PALETTES[settings.palette].leaf;
  const grow = ease.inOutCubic(stage(progress, 'stem'));
  const H = base[1] - head[1];
  const bend = sp.stem.lean * H;
  const p1 = [base[0] + bend * 0.9, base[1] - H * 0.36];
  const p2 = [head[0] - bend * 0.9, head[1] + H * 0.32];
  const at = (t) => bezier(base, p1, p2, head, t);
  const tip = at(grow);
  const out = { back: [], front: [], x: tip.x, y: tip.y, rot: Math.atan2(tip.tx, -tip.ty) };
  if (grow <= 0) return out;

  const half = (t) => R * sp.stem.width * (1.2 - 0.4 * t) * Math.min(1, 0.35 + grow);
  const left = [];
  const right = [];
  const shine = [];
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * grow;
    const q = at(t);
    const w = half(t);
    left.push([q.x + q.ty * w, q.y - q.tx * w]);
    right.push([q.x - q.ty * w, q.y + q.tx * w]);
    shine.push([q.x + q.ty * w * 0.15, q.y - q.tx * w * 0.15]);
  }

  const leaves = sp.leaves;
  const local = stage(progress, 'leaves');
  leaves.at.forEach((t, k) => {
    const g = Math.min(
      ease.outCubic(stagger(local, k / Math.max(1, leaves.at.length - 1), 0.45)),
      clamp((grow - t) / 0.16),
    );
    if (g <= 0) return;
    const side = k % 2 ? 1 : -1;
    const q = at(t);
    const up = Math.atan2(q.ty, q.tx);
    const spread = leaves.steep ? lerp(0.05, 0.3 + k * 0.06, g) : lerp(0.15, 0.95, g);
    const length = leaves.length * R * g * (1 - 0.12 * k);
    const leaf = { x: q.x, y: q.y, angle: up + side * spread, length, width: leaves.width * R * g, droop: side * leaves.droop * g, a: leaves.a, teeth: leaves.teeth, cut: leaves.ragged ? 0.6 : 0.16 };
    const target = leaves.kind === 'simple' && k % 2 === 0 ? out.front : out.back;
    if (leaves.kind === 'compound') target.push(...compoundLeaf(leaf, tones, R));
    else target.push(...drawLeaf(leaf, tones, R));
  });

  out.back.push(path(ribbon([], left, right), { fill: css(mix(tones.deep, tones.base, 0.3)) }));
  out.back.push(path(ribbon([], left, shine), { fill: css(mix(tones.base, tones.light, 0.22)) }));

  for (let i = 0; i < (sp.stem.thorns || 0); i++) {
    const t = 0.16 + i * 0.155;
    const g = clamp((grow - t) / 0.12);
    if (g <= 0) continue;
    const side = i % 2 ? 1 : -1;
    const q = at(t);
    const w = half(t) * 0.8;
    const s = R * 0.055 * g;
    const ox = q.x - q.ty * w * side;
    const oy = q.y + q.tx * w * side;
    out.back.push(path([0, ox - q.tx * s * 0.6, oy - q.ty * s * 0.6, 1, ox - q.ty * s * side + q.tx * s * 0.2, oy + q.tx * s * side + q.ty * s * 0.2, 1, ox + q.tx * s * 0.6, oy + q.ty * s * 0.6, 3],
      { fill: css(side < 0 ? mix(tones.base, tones.light, 0.22) : mix(tones.deep, tones.base, 0.3)) }));
  }
  return out;
}

function drawLeaf(leaf, tones, R) {
  if (leaf.length < 2) return [];
  const { mid, left, right } = leafShape(leaf);
  const closeHalf = (edge) => {
    if (!leaf.teeth) return ribbon([], mid, edge);
    const d = curveThrough([], mid);
    for (let i = edge.length - 2; i >= 0; i--) d.push(1, edge[i][0], edge[i][1]);
    d.push(3);
    return d;
  };
  const a = mid[0];
  const b = mid.at(-1);
  const shade = (from, to) => ({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], stops: [[0, css(ramp(tones, from))], [1, css(ramp(tones, to))]] });
  // The half whose edge is higher on screen catches the light.
  const m = Math.floor(mid.length / 2);
  const leftLit = left[m][1] + left[m][0] * 0.35 < right[m][1] + right[m][0] * 0.35;
  const ops = [
    path(closeHalf(left), { fill: leftLit ? shade(0.42, 0.74) : shade(0.14, 0.4) }),
    path(closeHalf(right), { fill: leftLit ? shade(0.14, 0.4) : shade(0.42, 0.74) }),
  ];
  const veins = [];
  const skip = Math.max(2, Math.round(mid.length / 7));
  for (let i = skip - 1; i < mid.length - 2; i += skip) {
    const ahead = Math.min(mid.length - 1, i + Math.ceil(skip * 0.8));
    for (const edge of [left, right]) {
      const end = lerpPoint(mid[ahead], edge[ahead], 0.78);
      veins.push(0, mid[i][0], mid[i][1], 1, end[0], end[1]);
    }
  }
  ops.push(path(veins, { stroke: css(tones.light, 0.28), w: Math.max(0.5, R * 0.0045) }));
  ops.push(path(curveThrough([], mid), { stroke: css(tones.light, 0.6), w: Math.max(0.6, R * 0.009) }));
  return ops;
}

// Rose leaves: five leaflets along one stalk.
function compoundLeaf(leaf, tones, R) {
  const { mid } = leafShape({ ...leaf, teeth: 0, width: 1, length: leaf.length * 0.72 });
  const ops = [path(curveThrough([], mid), { stroke: css(tones.base), w: Math.max(1, R * 0.018) })];
  const dirAt = (i) => Math.atan2(mid[i][1] - mid[i - 1][1], mid[i][0] - mid[i - 1][0]);
  const leaflet = (i, turn, scale) => drawLeaf({
    ...leaf, x: mid[i][0], y: mid[i][1], angle: dirAt(i) + turn, length: leaf.length * scale,
    width: leaf.width * scale * 1.25, droop: Math.sign(turn || leaf.droop) * 0.25, a: 0.82,
  }, tones, R);
  for (const [i, scale] of [[5, 0.42], [10, 0.5]]) ops.push(...leaflet(i, 0.95, scale), ...leaflet(i, -0.95, scale));
  ops.push(...leaflet(mid.length - 1, 0, 0.6));
  return ops;
}
