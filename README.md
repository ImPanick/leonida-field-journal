# Leonida Field Journal

An independent, offline field-study companion for repeatable scene baselines and manual mod QA. Define a protocol, freeze a reference and candidate setup, confirm each attempt's checklist, and compare the observations with their context intact. Personal places, overlays, exploration fog and routes support the experiment.

**No account, game installation, runtime package download or hosted service is required. No native GTA VI integration, in-game fog removal or Loot Goblin compatibility is claimed.** Original MIT code and abstract schematic artwork only; no Rockstar imagery, game assets, leaked code or unverified community dataset is included.

## Run locally

Install Node.js 20 or newer, then in this folder:

```sh
npm start
```

Open **http://127.0.0.1:4173**. There is no `npm install` step to use the app. Keep this browser profile and exact address to return to your notebook. Wait for **Offline app shell ready** before relying on an offline reload. See [installation and updates](docs/installation.md).

## What v0.2 adds

- Reusable protocol templates, repeat targets, tags and frozen per-trial preflight checklists.
- Event/severity observations, a browser stopwatch, append-only follow-up notes, search/filter/date controls, scoped JSON and spreadsheet-safe CSV exports.
- Conclusive pass rates, measured sample counts, median/range/p90/sample deviation, accessible measurement charts/tables and study progress.
- Custom pin categories and owned layers; an additive namespace/provenance registry for neutral external overlays, read-only source records and explicit conflict refusal.
- Per-profile notebook exploration fog: preserve noted areas by default, or reveal the background without changing discoveries, collectibles, spoilers or other records.
- Map-revision-bound manual tracks, ordered routes with independent stop-visit progress, and local raster map support.
- Validated version-one migration, an unmodified legacy recovery copy, five previous snapshots, future-schema preservation, bounded rendering and improved error handling.

Start with **New scene**, **Protocol templates**, or opt into invented examples under **Data & setup**. The field grid is abstract and examples contain no real game facts. Every build label, observation, discovery and explored area is user-entered.

## Documentation

- [Feature and workflow guide](docs/features.md)
- [Notebook configuration and use](docs/user-guide.md)
- [Installation, updates, offline use and removal](docs/installation.md)
- [Portable schema, migration and recovery](docs/data-format.md)
- [Additive overlays, provenance and notebook fog](docs/overlays-and-fog.md)
- [Compatibility and verification limits](docs/compatibility.md)
- [Security and privacy design](docs/security.md)
- [Map/data provenance](docs/provenance.md)

## Development and tests

Production uses native ES modules, IndexedDB, SVG and a service worker, with zero third-party runtime dependencies. The local server uses Node's standard library. Domain and HTTP tests need no package installation:

```sh
npm test
```

For browser tests, install the lockfile-pinned development dependency and Chromium:

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run test:browser
npm run test:expanded
```

Use `CHROMIUM_PATH=/path/to/chromium` to test with a locally installed Chromium. Tests start the shipped local server and use temporary isolated profiles. All fixtures are invented. Evidence goes under ignored `test-results/`; synthetic browser success establishes no native game or third-party-mod compatibility.

In a Git checkout, enable the boundary hook with `git config core.hooksPath .githooks`. `npm run check:public` checks tracked paths. `npm run package:public` creates a source ZIP from a clean committed tree; packaging needs Git and `unzip` on PATH. The extracted ZIP can run and test the app without `.git`.

## Ownership and license

Original application code, documentation, tests and abstract schematic: [MIT](LICENSE). User notebooks, external overlay data and local images retain their owners' rights and provenance. Rockstar Games retains full ownership of its assets; none are copied or included here. This independent fan companion is unaffiliated with Rockstar Games or Take-Two Interactive. Their names and trademarks belong to their respective owners.
