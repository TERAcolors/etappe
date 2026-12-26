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
| `src/food.js` | Meal plan and recipes |
| `src/template.html` | HTML and CSS template |
| `src/build.py` | Assembles `src/` into the built app |
| `src/demo/data.js` | Sample trip for the demo mode, and reference for the data format |
| `test/` | Unit tests for `src/core.js` |

## Getting started

You need [Node.js](https://nodejs.org/) 20 or newer for the tests.

```sh
git clone https://github.com/TERAcolors/etappe.git
cd etappe
npm test
```

The tests run on a small fictional route and need no trip data. They also run automatically on every pull request.

### Running the app locally

```sh
python3 src/build.py      # assembles src/ into index.html (needs Python 3)
python3 -m http.server    # then open http://localhost:8000/?demo
```

Without a password the build contains only the demo trip from `src/demo/data.js`, so you can run and change everything locally. `src/demo/data.js` also documents the trip data format – a good starting point if you want to plan your own trip.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep changes focused – one topic per pull request.
3. Add or update tests in `test/` when you change `src/core.js`.
4. Run `npm test` before you push.
5. Describe what the change does on the road, not only in code.
6. Commit only your changes in `src/` and `test/`, not the generated `index.html` and `sw.js`.
7. Say so if you used AI tools, and review the result yourself.
8. Accept the [CLA](CLA.md) by ticking the box in the description.

### Guidelines

- **Offline first.** New features must keep working without a connection, or fail gracefully.
- **No tracking.** Don't add analytics, ads or third-party scripts that send user data anywhere.
- **No personal data.** Never commit home addresses, real travel dates, passwords or keys – not in code, tests, issues or screenshots.
- **Plain JavaScript.** The app has no framework and no runtime dependencies; please keep it that way unless there's a strong reason.

## Licence and contributor agreement

etappe is licensed under the [AGPL-3.0](LICENSE), and your contribution is published under it too.

Before a pull request can be merged, we also ask you to accept the [Contributor License Agreement](CLA.md) by ticking the box in the pull request description. In short:

- You keep the copyright to your work.
- Your contribution stays available under an open source licence.
- TERAcolors may also use it under other licences.
- TERAcolors may offer paid services based on etappe, such as a hosted version. Contributions are voluntary and unpaid.

## Code of Conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). Questions or concerns: etappe@teracolors.de
