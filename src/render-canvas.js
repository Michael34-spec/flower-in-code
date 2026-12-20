// Draws a scene on a 2D canvas.

function trace(p, d) {
  for (let i = 0; i < d.length;) {
    const c = d[i];
    if (c === 0) { p.moveTo(d[i + 1], d[i + 2]); i += 3; }
    else if (c === 1) { p.lineTo(d[i + 1], d[i + 2]); i += 3; }
    else if (c === 2) { p.bezierCurveTo(d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6]); i += 7; }
    else { p.closePath(); i += 1; }
  }
}

function paint(ctx, fill) {
  if (typeof fill === 'string') return fill;
  const g = ctx.createLinearGradient(fill.x1, fill.y1, fill.x2, fill.y2);
  for (const [o, c] of fill.stops) g.addColorStop(o, c);
  return g;
}

export function drawOps(ctx, ops) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const op of ops) {
    ctx.beginPath();
    if (op.k === 'dots') {
      for (let i = 0; i < op.pts.length; i += 3) {
        ctx.moveTo(op.pts[i] + op.pts[i + 2], op.pts[i + 1]);
        ctx.arc(op.pts[i], op.pts[i + 1], Math.max(0, op.pts[i + 2]), 0, Math.PI * 2);
      }
      ctx.fillStyle = op.fill;
      ctx.fill();
      continue;
    }
    trace(ctx, op.d);
    const fill = op.fill && paint(ctx, op.fill);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (op.stroke) {
      ctx.strokeStyle = op.stroke === op.fill ? fill : paint(ctx, op.stroke);
      ctx.lineWidth = op.w;
      ctx.stroke();
    }
  }
}

// Fully open garden flowers no longer change shape, so each is painted once and reused.
const sprites = new WeakMap();
function spriteFor(plant, dpr) {
  const f = plant.flower;
  const key = `${JSON.stringify(f.settings)}|${f.seed}|${plant.R.toFixed(1)}|${dpr}`;
  const hit = sprites.get(f);
  if (hit && hit.key === key) return hit;
  const half = Math.ceil(plant.R * 1.6);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(half * 2 * dpr);
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, half * dpr, half * dpr);
  drawOps(c, plant.head());
  const made = { key, canvas, half };
  sprites.set(f, made);
  return made;
}

export function renderCanvas(ctx, scene, dpr, { useSprites = false } = {}) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, scene.W, scene.H);
  if (scene.sky) {
    ctx.fillStyle = scene.sky;
    ctx.fillRect(0, 0, scene.W, scene.H);
  }
  drawOps(ctx, scene.back);
  for (const plant of scene.plants) {
    drawOps(ctx, plant.stem);
    ctx.save();
    ctx.translate(plant.x, plant.y);
    ctx.rotate(plant.rot);
    if (useSprites && plant.settled) {
      const s = spriteFor(plant, dpr);
      ctx.drawImage(s.canvas, -s.half, -s.half, s.half * 2, s.half * 2);
    } else {
      drawOps(ctx, plant.head());
    }
    ctx.restore();
  }
  drawOps(ctx, scene.air);
}
