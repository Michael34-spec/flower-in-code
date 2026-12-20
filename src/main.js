// The page: state, animation loop, controls and exports.
import { clamp, css, luminance, makeRng, mix } from './math.js';
import { LIMITS, PALETTES, SPECIES, cleanSettings, defaultSettings } from './species.js';
import { advance } from './timeline.js';
import { composeScene, groundOf } from './scene.js';
import { renderCanvas } from './render-canvas.js';
import { renderSVG } from './render-svg.js';

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');
const STORE = 'flower-in-code';
const MAX_FLOWERS = 24;
const SLIDERS = [
  { key: 'count', label: 'Petals', unit: '' },
  { key: 'curl', label: 'Petal curl', unit: '°' },
  { key: 'width', label: 'Petal width', unit: '%' },
  { key: 'view', label: 'Viewing angle', unit: '°' },
];

const state = { settings: defaultSettings('rose'), garden: false, single: null, flowers: [], playing: true, time: 0, W: 0, H: 0, dpr: 1 };

const isNight = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : dark.matches;
};
const shown = () => (state.garden ? state.flowers : [state.single]);
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
const startAt = () => (calm.matches ? 1 : 0); // reduced motion: go straight to the open flower

function makeFlower(settings, extra = {}) {
  return { settings: { ...settings }, seed: newSeed(), progress: startAt(), phase: Math.random() * 6, wait: 0, scale: 1, depth: 0.5, ...extra };
}

// ---------------------------------------------------------------- drawing

function scene(over = {}) {
  return composeScene({
    W: state.W, H: state.H, flowers: shown(), settings: state.settings, garden: state.garden,
    night: isNight(), time: state.time, motion: !calm.matches, ...over,
  });
}

function draw() {
  if (state.W && state.H && state.single) renderCanvas(ctx, scene(), state.dpr, { useSprites: state.garden });
}

let queued = 0;
let before = 0;
const redraw = () => { if (!queued) queued = requestAnimationFrame(frame); };

function frame(now) {
  queued = 0;
  const dt = before ? Math.min(0.05, (now - before) / 1000) : 0;
  before = now;
  if (!calm.matches) state.time += dt;
  let growing = false;
  if (state.playing) {
    for (const f of shown()) {
      if (f.wait > 0) f.wait -= dt;
      else f.progress = advance(f.progress, dt);
      growing ||= f.progress < 1;
    }
    state.playing = growing;
    showBloom();
  }
  draw();
  if (growing || !calm.matches) redraw();
  else before = 0;
}

function resize() {
  const box = $('stage').getBoundingClientRect();
  state.W = box.width;
  state.H = box.height;
  state.dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(box.width * state.dpr);
  canvas.height = Math.round(box.height * state.dpr);
  draw();
}

// ---------------------------------------------------------------- words and colours

function showBloom() {
  const list = shown();
  const p = list.length ? list.reduce((sum, f) => sum + f.progress, 0) / list.length : 0;
  $('bloom').value = Math.round(p * 1000);
  $('bloomOut').textContent = `${Math.round(p * 100)}%`;
}

function caption(s) {
  const sp = SPECIES[s.species];
  if (sp.arrangement === 'spiral') return `${s.count} petals, each turned 137.5° from the last`;
  return `${s.count} petals in ${Math.min(sp.arrangement, s.count)} rings, ${Math.round(3600 / s.count) / 10}° apart`;
}

function refresh() {
  const s = state.settings;
  const night = isNight();
  const g = groundOf(s, night);
  const ink = mix(g.soil, [0, 0, 0], 0.55);
  const card = night ? mix(g.soil, g.sky, 0.45) : mix(g.sun, [255, 255, 255], 0.86);
  const root = document.documentElement.style;
  root.colorScheme = night ? 'dark' : 'light';
  root.setProperty('--sky', css(g.sky));
  root.setProperty('--soil', css(g.soil));
  root.setProperty('--soil-ink', css(ink));
  root.setProperty('--ink', luminance(g.sky) > 0.2 ? css(ink) : '#fff');
  root.setProperty('--card', css(card));
  root.setProperty('--card-ink', night ? '#fff' : css(ink));

  const sp = SPECIES[s.species];
  const n = state.flowers.length;
  $('name').textContent = state.garden ? 'Garden' : sp.name;
  $('caption').textContent = state.garden
    ? `${n} ${n === 1 ? 'flower' : 'flowers'}. Click to plant: ${sp.name.toLowerCase()}`
    : caption(s);
  canvas.setAttribute('aria-label', state.garden ? `Garden with ${n} flowers` : `${sp.name}, ${caption(s)}`);
  for (const b of $('species').children) b.setAttribute('aria-pressed', b.value === s.species);
  for (const b of $('palettes').children) b.setAttribute('aria-pressed', b.value === s.palette);
  for (const { key, unit } of SLIDERS) {
    $(key).value = s[key];
    $(`${key}Out`).textContent = s[key] + unit;
  }
  $('garden').checked = state.garden;
  $('gardenTools').hidden = !state.garden;
  $('undo').disabled = $('clear').disabled = !n;
  showBloom();
  redraw();
}

let hush;
function say(text) {
  $('status').textContent = text;
  clearTimeout(hush);
  hush = setTimeout(() => { $('status').textContent = ''; }, 3200);
}

const snapshot = () => ({
  settings: state.settings, garden: state.garden, open: !$('panel').hidden,
  flowers: state.flowers.map(({ settings, seed, x, y, scale, depth }) => ({ settings, seed, x, y, scale, depth })),
});
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(snapshot())); } catch { /* storage is off */ }
}

// ---------------------------------------------------------------- actions

function replay() {
  shown().forEach((f, i) => { f.progress = startAt(); f.wait = state.garden ? i * 0.18 : 0; });
  state.playing = true;
  showBloom();
  redraw();
}

// Applies settings to the flower on show: the single one, or the last one planted.
function change(next, regrow = false) {
  state.settings = cleanSettings({ ...state.settings, ...next });
  const f = state.garden ? state.flowers.at(-1) : state.single;
  if (f) {
    f.settings = { ...state.settings };
    if (regrow) { f.progress = startAt(); f.wait = 0; state.playing = true; }
  }
  refresh();
  save();
}

function pickSpecies(species) {
  if (!state.garden) {
    change(defaultSettings(species), true);
    if (location.hash.slice(1) !== species) location.hash = species;
    return;
  }
  // In the garden, choosing a flower decides what the next click plants.
  state.settings = defaultSettings(species);
  refresh();
  save();
}

function plant(x, y) {
  const rng = makeRng(newSeed());
  state.flowers.push(makeFlower(state.settings, {
    x: clamp(x, 0.04, 0.96), y: clamp(y, 0.16, 0.74), scale: 0.85 + rng() * 0.3,
    depth: clamp((y - 0.16) / 0.58) * 0.8 + rng() * 0.2,
  }));
  if (state.flowers.length > MAX_FLOWERS) state.flowers.shift();
  state.playing = true;
  say(`${SPECIES[state.settings.species].name} planted`);
  refresh();
  save();
}

function starterGarden() {
  const beds = [
    ['sunflower', 0.16, 0.36, 1.1, 0.1], ['tulip', 0.34, 0.56, 1, 0.5], ['rose', 0.52, 0.4, 1.1, 0.25],
    ['daisy', 0.68, 0.6, 1, 0.7], ['poppy', 0.86, 0.44, 1.05, 0.35],
  ];
  state.flowers = beds.map(([species, x, y, scale, depth], i) => makeFlower(defaultSettings(species), { x, y, scale, depth, wait: i * 0.35 }));
}

function setGarden(on) {
  state.garden = on;
  if (on && !state.flowers.length) starterGarden();
  state.settings = { ...(on ? state.flowers.at(-1) : state.single).settings };
  state.playing = true;
  refresh();
  save();
}

function surprise() {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const vary = (v, amount) => v * (1 + (Math.random() * 2 - 1) * amount);
  const base = defaultSettings(pick(Object.keys(SPECIES)));
  const f = state.garden ? state.flowers.at(-1) : state.single;
  if (f) f.seed = newSeed();
  change({
    ...base, palette: pick(Object.keys(PALETTES)), count: vary(base.count, 0.4),
    curl: base.curl + Math.random() * 70 - 30, width: vary(100, 0.25), view: vary(base.view, 0.25),
  }, true);
}

function openPanel(open) {
  $('panel').hidden = !open;
  $('toggle').setAttribute('aria-expanded', open);
  $('toggle').textContent = open ? 'Hide controls' : 'Controls';
}

// ---------------------------------------------------------------- exports

function exportScene() {
  const size = state.garden ? {} : { W: 1200, H: 1500 };
  return scene({ ...size, background: !$('cutout').checked, crisp: true });
}
const fileName = (ext) => `${state.garden ? 'garden' : state.settings.species}.${ext}`;
const svgText = () => renderSVG(exportScene(), $('name').textContent);

function pngBlob() {
  const s = exportScene();
  const k = Math.max(2, 2400 / s.W);
  const c = document.createElement('canvas');
  c.width = Math.round(s.W * k);
  c.height = Math.round(s.H * k);
  renderCanvas(c.getContext('2d'), s, k);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('no image'))), 'image/png'));
}

// On claude.ai files go through its own save prompt; anywhere else a normal download works.
let saver = null;
async function setUpDownloads() {
  if (!window.claude?.use) {
    saver = async (filename, data) => {
      const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'image/svg+xml' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: filename });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    };
    return;
  }
  $('png').hidden = $('svg').hidden = true;
  const downloads = await window.claude.use('downloads').catch(() => null);
  if (!downloads) return;
  saver = (filename, data) => downloads.save({ filename, data });
  $('png').hidden = $('svg').hidden = false;
}

async function saveFile(ext, make) {
  try {
    await saver(fileName(ext), await make());
    say(`${fileName(ext)} saved`);
  } catch (e) {
    say(e?.code === 'declined' ? 'Not saved' : 'That file could not be saved here. Try Copy SVG.');
  }
}

async function copySVG() {
  try {
    await navigator.clipboard.writeText(svgText());
    say('SVG copied');
  } catch {
    say('The browser blocked copying. Try saving the SVG.');
  }
}

// ---------------------------------------------------------------- controls

function buildControls() {
  $('species').innerHTML = Object.entries(SPECIES).map(([k, s]) => `<button type="button" value="${k}">${s.name}</button>`).join('');
  $('palettes').innerHTML = Object.entries(PALETTES).map(([k, p]) =>
    `<button type="button" value="${k}" aria-label="${p.name}" title="${p.name}" style="--a:${css(p.day.sky)};--b:${css(p.outer.base)};--c:${css(p.centre.base)}"></button>`).join('');
  $('sliders').innerHTML = SLIDERS.map(({ key, label }) =>
    `<div class="slider"><label for="${key}">${label}</label><output id="${key}Out" for="${key}"></output><input id="${key}" type="range" min="${LIMITS[key][0]}" max="${LIMITS[key][1]}"></div>`).join('');

  const onPick = (id, act) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) act(b.value); });
  onPick('species', pickSpecies);
  onPick('palettes', (palette) => change({ palette }));
  for (const { key } of SLIDERS) $(key).addEventListener('input', (e) => change({ [key]: e.target.value }));

  $('bloom').addEventListener('input', (e) => {
    state.playing = false;
    for (const f of shown()) { f.progress = e.target.value / 1000; f.wait = 0; }
    showBloom();
    redraw();
  });
  $('replay').addEventListener('click', replay);
  $('toggle').addEventListener('click', () => { openPanel($('panel').hidden); save(); });
  $('surprise').addEventListener('click', surprise);
  $('reset').addEventListener('click', () => change(defaultSettings(state.settings.species)));
  $('garden').addEventListener('change', (e) => setGarden(e.target.checked));
  $('plant').addEventListener('click', () => plant(0.08 + Math.random() * 0.84, 0.28 + Math.random() * 0.4));
  $('undo').addEventListener('click', () => { state.flowers.pop(); refresh(); save(); });
  $('clear').addEventListener('click', () => { state.flowers = []; refresh(); save(); });
  $('png').addEventListener('click', () => saveFile('png', pngBlob));
  $('svg').addEventListener('click', () => saveFile('svg', svgText));
  $('copy').addEventListener('click', copySVG);
  canvas.addEventListener('click', (e) => {
    if (state.garden) { plant(e.offsetX / state.W, e.offsetY / state.H); return; }
    state.single.seed = newSeed();
    replay();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('panel').hidden) { openPanel(false); $('toggle').focus(); save(); }
  });
  addEventListener('hashchange', () => {
    const s = location.hash.slice(1);
    if (!Object.hasOwn(SPECIES, s) || (!state.garden && s === state.settings.species)) return;
    if (state.garden) setGarden(false);
    pickSpecies(s);
  });
  new ResizeObserver(resize).observe($('stage'));
  new MutationObserver(refresh).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  dark.addEventListener('change', refresh);
  calm.addEventListener('change', () => { state.playing = true; refresh(); });
}

// A link such as flower.html#tulip opens on that flower.
function start(saved) {
  const linked = location.hash.slice(1);
  const hasLink = Object.hasOwn(SPECIES, linked);
  const kept = saved && typeof saved === 'object' ? saved : {};
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  state.settings = cleanSettings(kept.settings);
  if (hasLink && state.settings.species !== linked) state.settings = defaultSettings(linked);
  state.single = makeFlower(state.settings);
  state.flowers = (Array.isArray(kept.flowers) ? kept.flowers : []).slice(-MAX_FLOWERS).map((f, i) => makeFlower(cleanSettings(f?.settings), {
    seed: num(f?.seed, newSeed()) >>> 0, x: num(f?.x, 0.5), y: num(f?.y, 0.5), scale: num(f?.scale, 1), depth: num(f?.depth, 0.5), wait: i * 0.18,
  }));
  openPanel(kept.open === true);
  resize();
  if (kept.garden === true && !hasLink) setGarden(true);
  else refresh();
}

function stored() {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
}

buildControls();
setUpDownloads();
const hot = window.claude?.hot;
hot?.snapshot?.(snapshot);
if (hot?.ready) hot.ready((d) => start(d?.settings ? d : stored()));
else start(hot?.data?.settings ? hot.data : stored());
