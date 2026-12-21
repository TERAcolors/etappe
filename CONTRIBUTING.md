# Contributing to etappe

Thanks for wanting to help! etappe is built by and for people who travel by road, and every contribution counts – a bug report from your last trip is as welcome as a pull request.

## Ways to contribute

- **Report a bug** – something broke or behaved oddly on the road. Use the *Bug report* template.
- **Suggest a feature** – describe the real situation you ran into. Use the *Feature request* template.
- **Report a place** – a campsite, water point or disposal station is closed, wrong or missing. Use the *Place or data issue* template, and if the place comes from OpenStreetMap, consider fixing it there too.
- **Write code** – look for issues labelled [`good first issue`](https://github.com/TERAcolors/etappe/labels/good%20first%20issue) or [`help wanted`](https://github.com/TERAcolors/etappe/labels/help%20wanted).
- **Translate** – the interface is currently German; English and other languages are on the roadmap.

## Project layout

| Path | What it is |
|---|---|
| `index.html`, `sw.js`, `manifest.webmanifest` | The built app, served via GitHub Pages |
| `src/core.js` | Planning logic: route, projection, emergency search, re-planning (no DOM) |
| `src/ui.js` | User interface |
| `src/template.html` | HTML and CSS template |
| `src/build.py` | Assembles `src/` into the built app |
| `test/` | Unit tests for `src/core.js` |

## Getting started

You need [Node.js](https://nodejs.org/) 20 or newer for the tests.

```sh
git clone https://github.com/TERAcolors/etappe.git
cd etappe
npm test
```

The tests run on a small fictional route and need no trip data. They also run automatically on every pull request.

### A note on trip data

The built app currently contains the maintainer's own trip, embedded encrypted – so the app at the moment opens only with a password, and `src/build.py` needs that trip data to build. A public **demo mode with a fictional sample trip** is the next milestone and will let everyone run and build the app locally. Until then, the planning core (`src/core.js`) and its tests are the best place to start.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep changes focused – one topic per pull request.
3. Add or update tests in `test/` when you change `src/core.js`.
4. Run `npm test` before you push.
5. Describe what the change does on the road, not only in code.

### Guidelines

- **Offline first.** New features must keep working without a connection, or fail gracefully.
- **No tracking.** Don't add analytics, ads or third-party scripts that send user data anywhere.
- **No personal data.** Never commit home addresses, real travel dates, passwords or keys – not in code, tests, issues or screenshots.
- **Plain JavaScript.** The app has no framework and no runtime dependencies; please keep it that way unless there's a strong reason.

## Licence

By contributing, you agree that your contributions are licensed under the [AGPL-3.0](LICENSE), the same licence as the project.

## Code of Conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). Questions or concerns: etappe@teracolors.de
