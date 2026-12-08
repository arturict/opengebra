# OpenGebra

Lightweight, open-source graphing and geometry in the browser, inspired by GeoGebra.

**[Try it live](https://arturict.github.io/opengebra/)**

[![CI](https://github.com/arturict/opengebra/actions/workflows/ci.yml/badge.svg)](https://github.com/arturict/opengebra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![OpenGebra with a list of entries on the left and the matching curves, points, line and circle on the right](docs/screenshot.png)

## Features

- **Plot functions** with correct gaps at poles, jumps and domain edges
- **Build geometry** from points, lines, segments, circles and midpoints
- **Drag points** and watch everything that depends on them follow
- **Add sliders** and use them in any function or coordinate
- **Zoom and pan** with mouse, trackpad, touch, buttons or keyboard
- **Share a graph as a link.** The whole graph is in the URL, so nothing is uploaded
- **Save the graph as PNG**
- **Light and dark theme**, on an exercise book or a blackboard
- **Clear error messages** that say what to write instead
- **Small:** about 13 KB of JavaScript (gzipped), no framework, no tracking

## Syntax

| Write | Get |
| --- | --- |
| `f(x) = sin(x) * x` | A function you can reuse, as in `f(2)` |
| `y = x^2 - 3` | A curve without a name |
| `x = 2` | A vertical line |
| `A = (1, 2)` | A point you can drag |
| `P = (a, f(a))` | A point that is calculated |
| `a = slider(-5, 5, 0.1)` | A slider with minimum, maximum and step. An optional fourth value is the current position |
| `g(x) = a*x^2` | A function that follows the slider |
| `l = line(A, B)` | The line through two points |
| `s = segment(A, B)` | The piece between two points |
| `c = circle(A, 2)` | A circle with a radius |
| `c = circle(A, B)` | A circle around A through B |
| `M = midpoint(A, B)` | The point halfway between A and B |
| `d = distance(A, B)` | A number you can calculate with |

**Operators:** `+ - * / ^` and parentheses. `2x`, `2(x + 1)` and `x sin(x)` multiply. `ax` is read as one name, so write `a*x`. `1/2x` means `(1/2)*x`.

**Functions:** `sin cos tan asin acos atan sinh cosh tanh sqrt cbrt exp ln log log2 abs sign floor ceil round mod min max`. Angles are in radians. `log(x)` has base 10 and `log(x, b)` has base b.

**Constants:** `pi` (or `π`), `tau`, `e`

## Quick start

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
git clone https://github.com/arturict/opengebra.git
cd opengebra
npm install
npm run dev
```

Then open the address that Vite prints, usually <http://localhost:5173/opengebra/>.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Check types and build the site into `dist/` |
| `npm run preview` | Serve the built site locally |
| `npm test` | Run the unit tests once |
| `npm run test:watch` | Run the tests on every change |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run the TypeScript compiler without output |

## Project structure

```text
src/
  math/    Parser, evaluator and text rewriting. No DOM, fully tested
  view/    Viewport, curve sampling and canvas drawing
  state/   Document model, share links and examples
  ui/      Entry panel, pointer and keyboard input, theme, messages
  main.ts  Connects the parts
```

Each entry is plain text. The evaluator parses all entries, resolves what depends on what and returns an object or an error for each one. The canvas draws the objects. Dragging a point rewrites its text, which starts the same cycle again.

To host your own copy somewhere else, change `base` in `vite.config.ts` to the path it is served from.

## Roadmap

- [ ] Intersection points
- [ ] Polar plots and parametric curves
- [ ] German and other translations
- [ ] Better touch gestures
- [ ] Polygons and angles
- [ ] Choosing colours

[Open issues](https://github.com/arturict/opengebra/issues) have the details.

## Contributing

Contributions of every size are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [good first issues](https://github.com/arturict/opengebra/labels/good%20first%20issue). Please report security problems as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Artur Ferreira. The bundled font [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) is licensed under the SIL Open Font License.

Built for [MLH Global Hack Week: Open Source](https://ghw.mlh.io/) 2026. OpenGebra is an independent project and not affiliated with GeoGebra.
