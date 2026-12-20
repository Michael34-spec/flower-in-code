// Pure geometry: numbers in, points and paths out. Nothing here draws.
import { GOLDEN_ANGLE, TAU, clamp, lerp } from './math.js';

// ---------------------------------------------------------------- placement

// Vogel's model of phyllotaxis: r = c * sqrt(n), angle = n * 137.508 degrees.
export function phyllotaxis(count, radius) {
  const c = radius / Math.sqrt(Math.max(1, count));
  return Array.from({ length: count }, (_, n) => {
    const r = c * Math.sqrt(n + 0.5);
    const angle = n * GOLDEN_ANGLE;
    return { n, r, angle, x: r * Math.cos(angle), y: r * Math.sin(angle) };
  });
}

// Where each petal sits. t runs from 0 (outermost) to 1 (innermost).
// 'spiral' steps by the golden angle; a number means that many alternating rings.
export function petalPlacement(count, arrangement) {
  return Array.from({ length: count }, (_, i) => {
    if (arrangement === 'spiral') {
      return { i, t: count > 1 ? i / (count - 1) : 0, angle: i * GOLDEN_ANGLE };
    }
    const rings = Math.min(arrangement, count);
    return { i, t: rings > 1 ? (i % rings) / (rings - 1) : 0, angle: (i / count) * TAU };
  });
}

// Rhodonea (rose) curve: r = R * |cos(k * angle)|.
export function rhodonea(k, radius, samples = 240) {
  return Array.from({ length: samples }, (_, i) => {
    const a = (i / samples) * TAU;
    const r = radius * Math.abs(Math.cos(k * a));
    return [r * Math.cos(a), r * Math.sin(a)];
  });
}

// ------------------------------------------------------------------- petals

// Half-width along a petal, u from 0 (base) to 1 (tip): sin(pi * u^a)^b.
// a > 1 moves the widest point toward the tip; b < 1 rounds it, b > 1 sharpens it.
export function petalProfile(u, a, b, base = 0) {
  const s = Math.max(0, Math.sin(Math.PI * clamp(u) ** a));
  return s ** b + base * (1 - u) ** 2;
}

// Builds a petal as a curved 3D sheet and returns a function point(i, v).
//   centre line: slope(u) = open - bowl*(1-u)^3 - curl*u^2, integrated along the length
//   cross section: an arc of curvature `cup`, so the petal wraps round the axis
export function petalSheet(p, steps = 12) {
  const { length, width, a, b, base = 0, open, curl, cup = 0, bowl = 0, r0 = 0, z0 = 0, angle, ruffle = 0, phase = 0, twist = 0 } = p;
  const uAt = (i) => 1 - (1 - i / steps) ** 1.7; // closer samples near the tip, where it curves most
  const slopeAt = (u) => open - bowl * (1 - u) ** 3 - curl * u * u;
  const line = [];
  let r = r0;
  let z = z0;
  for (let i = 0; i <= steps; i++) {
    const u = uAt(i);
    const slope = slopeAt(u);
    line.push({ u, r, z, slope, w: i === steps ? 0 : width * petalProfile(u, a, b, base) });
    if (i === steps) break;
    const next = uAt(i + 1);
    const mid = slopeAt((u + next) / 2);
    r += Math.cos(mid) * length * (next - u);
    z += Math.sin(mid) * length * (next - u);
  }
  const point = (i, v) => {
    const q = line[i];
    const s = v * q.w;
    const bend = clamp(cup * s, -2.4, 2.4);
    const flat = Math.abs(cup) < 1e-4;
    const side = flat ? s : Math.sin(bend) / cup;
    let lift = flat ? 0 : (1 - Math.cos(bend)) / cup;
    lift += ruffle * length * v * v * q.u * Math.sin(q.u * 11 + phase + v * 2.1);
    const rr = q.r - Math.sin(q.slope) * lift;
    const zz = q.z + Math.cos(q.slope) * lift;
    const phi = angle + twist * q.u;
    const c = Math.cos(phi);
    const n = Math.sin(phi);
    return [rr * c - side * n, rr * n + side * c, zz];
  };
  return { steps, line, point };
}

// Orthographic camera raised `view` radians above the side of the flower.
// Returns [screen x, screen y (down), closeness to the viewer].
export function makeCamera(view) {
  const s = Math.sin(view);
  const c = Math.cos(view);
  return (p) => [p[0], -(p[2] * c + p[1] * s), p[2] * s - p[1] * c];
}

// Unit normal of a triangle of already projected points, z toward the viewer.
export function viewNormal(o, a, b) {
  const ax = a[0] - o[0], ay = o[1] - a[1], az = a[2] - o[2];
  const bx = b[0] - o[0], by = o[1] - b[1], bz = b[2] - o[2];
  const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

// -------------------------------------------------------------------- paths
// A path is a flat array: 0,x,y = move  1,x,y = line  2,x1,y1,x2,y2,x,y = curve  3 = close.

// Smooth curve through points: Catmull-Rom converted to cubic Beziers.
export function curveThrough(path, pts, start = 0) {
  if (!pts.length) return path;
  path.push(start, pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    path.push(2,
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1]);
  }
  return path;
}

export function polyline(path, pts) {
  pts.forEach((p, i) => path.push(i ? 1 : 0, p[0], p[1]));
  return path;
}

// Closed shape between two edges, with clean corners where they meet.
export function ribbon(path, left, right) {
  curveThrough(path, left, 0);
  curveThrough(path, [...right].reverse(), 1);
  path.push(3);
  return path;
}

// ----------------------------------------------------------- stem and leaves

export function bezier(p0, p1, p2, p3, t) {
  const m = 1 - t;
  const f = (k) => m * m * m * p0[k] + 3 * m * m * t * p1[k] + 3 * m * t * t * p2[k] + t * t * t * p3[k];
  const d = (k) => 3 * m * m * (p1[k] - p0[k]) + 6 * m * t * (p2[k] - p1[k]) + 3 * t * t * (p3[k] - p2[k]);
  const dx = d(0);
  const dy = d(1);
  const len = Math.hypot(dx, dy) || 1;
  return { x: f(0), y: f(1), tx: dx / len, ty: dy / len };
}

// Leaf outline around a midrib that starts in direction `angle` and bends by `droop`.
export function leafShape({ x, y, angle, length, width, droop, a = 0.8, b = 0.9, teeth = 0, cut = 0.16, steps = 14 }) {
  const n = teeth ? teeth * 2 : steps;
  const mid = [];
  const left = [];
  const right = [];
  let px = x;
  let py = y;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const dir = angle + droop * u * u;
    const tx = Math.cos(dir);
    const ty = Math.sin(dir);
    const notch = teeth ? (i % 2 ? 1.1 : 1 - cut) : 1;
    const w = i === n ? 0 : width * petalProfile(u, a, b) * notch;
    mid.push([px, py]);
    left.push([px + ty * w, py - tx * w]);
    right.push([px - ty * w, py + tx * w]);
    px += (tx * length) / n;
    py += (ty * length) / n;
  }
  return { mid, left, right };
}

export const lerpPoint = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
