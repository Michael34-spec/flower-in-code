// Writes the same scene as a standalone SVG string.

const n = (x) => String(Math.round(x * 10) / 10);

export function pathData(d) {
  let out = '';
  for (let i = 0; i < d.length;) {
    const c = d[i];
    if (c === 3) { out += 'Z'; i += 1; continue; }
    const size = c === 2 ? 6 : 2;
    out += 'MLC'[c] + d.slice(i + 1, i + 1 + size).map(n).join(' ');
    i += 1 + size;
  }
  return out;
}

// SVG wants colour and opacity apart; some editors ignore rgba().
function colour(attr, c) {
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(c);
  return m ? `${attr}="rgb(${m[1]},${m[2]},${m[3]})" ${attr}-opacity="${m[4]}"` : `${attr}="${c}"`;
}

export function renderSVG(scene, title = 'Flower') {
  const defs = [];
  const seen = new Map();
  const paint = (attr, fill) => {
    if (typeof fill === 'string') return colour(attr, fill);
    let id = seen.get(fill);
    if (!id) {
      id = `g${seen.size + 1}`;
      seen.set(fill, id);
      const stops = fill.stops.map(([o, c]) => `<stop offset="${o}" ${colour('stop-color', c).replace('stop-color-opacity', 'stop-opacity')}/>`).join('');
      defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(fill.x1)}" y1="${n(fill.y1)}" x2="${n(fill.x2)}" y2="${n(fill.y2)}">${stops}</linearGradient>`);
    }
    return `${attr}="url(#${id})"`;
  };
  const write = (ops) => ops.map((op) => {
    if (op.k === 'dots') {
      let c = '';
      for (let i = 0; i < op.pts.length; i += 3) c += `<circle cx="${n(op.pts[i])}" cy="${n(op.pts[i + 1])}" r="${n(op.pts[i + 2])}"/>`;
      return `<g ${paint('fill', op.fill)}>${c}</g>`;
    }
    const fill = op.fill ? paint('fill', op.fill) : 'fill="none"';
    const stroke = op.stroke ? ` ${paint('stroke', op.stroke)} stroke-width="${Math.round(op.w * 100) / 100}"` : '';
    return `<path ${fill}${stroke} d="${pathData(op.d)}"/>`;
  }).join('\n');

  const body = [];
  if (scene.sky) body.push(`<rect width="${n(scene.W)}" height="${n(scene.H)}" ${colour('fill', scene.sky)}/>`);
  body.push(`<g id="ground">${write(scene.back)}</g>`);
  scene.plants.forEach((p, i) => {
    body.push(`<g id="flower-${i + 1}">`,
      `<g>${write(p.stem)}</g>`,
      `<g transform="translate(${n(p.x)} ${n(p.y)}) rotate(${n((p.rot * 180) / Math.PI)})">${write(p.head())}</g>`,
      '</g>');
  });
  body.push(write(scene.air));
  const safe = title.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(scene.W)} ${n(scene.H)}" width="${n(scene.W)}" height="${n(scene.H)}" stroke-linejoin="round" stroke-linecap="round">
<title>${safe}</title>
<defs>${defs.join('')}</defs>
${body.join('\n')}
</svg>
`;
}
