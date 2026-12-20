# Flower in code

A flower that grows from stem to petals, drawn entirely from formulas. No libraries.

`dist/flower.html` is the finished app in one file. Double-click it to open it.
Add a flower's name to the address to start there: `flower.html#tulip`
(`rose`, `daisy`, `sunflower`, `tulip`, `poppy`, `abstract`).

## Files

| File | Job |
| --- | --- |
| `src/math.js` | Number, random and colour helpers |
| `src/geometry.js` | Petals, seed spirals, stems, leaves (pure maths) |
| `src/species.js` | The six presets, eight palettes and slider limits |
| `src/timeline.js` | Bloom stages and easing |
| `src/flower.js` | Turns settings + progress into shapes |
| `src/scene.js` | Places flowers, ground and sky |
| `src/render-canvas.js`, `src/render-svg.js` | Draw the same shapes on screen or as SVG |
| `src/main.js`, `src/index.html`, `src/style.css` | The page and its controls |
| `test/flower.test.mjs` | Unit tests |
| `test/sheet.html` | All flowers side by side, for checking by eye |

## Change it

Needs Node 20 or newer, with nothing to install. After editing `src/`:

    node build.mjs     # rebuilds dist/flower.html and the website in docs/
    node --test        # runs the tests

## Formulas

- Seeds and spiral petals (Vogel): `angle = n × 137.508°`, `r = c√n`
- Petal outline: half-width `= sin(π·uᵃ)ᵇ`, with `u` from base to tip
- Petal bend: slope `= open − bowl·(1−u)³ − curl·u²`, added up along the petal
- Petal cupping: the cross-section is an arc, `x = sin(ks)/k`, `lift = (1 − cos(ks))/k`
- Stem: a cubic Bézier curve
- Loops behind the abstract flower: the rose curve `r = |cos(4θ)|`
- Shading: how directly each strip of petal faces the light, `normal · light`
