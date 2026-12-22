# Leonida Field Journal

An offline companion for repeatable scene baselines and manual mod QA. Define a scene, record reference and candidate runs, count repeated observations, and compare them with their build, platform and conditions intact. Your own places and routes help you return to the same scene.

No account, game installation, runtime package download or hosted service is needed. The app ships with an original abstract field grid and no game locations. All observations and progress are entered by the user. **No native GTA VI integration or compatibility is claimed.**

## Run locally

Install Node.js 20 or newer, then from this folder:

```sh
npm start
```

Open **http://127.0.0.1:4173** in your browser. There is no `npm install` step to run the app. Keep the same browser profile and address to return to your notebook. The service worker caches the app after the first visit; wait for **Offline app shell ready** in the footer before relying on an offline reload.

## What you can do

- Save scene protocols with exact build, platform, configuration, conditions, trigger/reset steps, expected result and notes.
- Freeze those fields in baseline/candidate runs; record individual pass, fail or inconclusive trials and optional manual durations.
- Compare two runs, their raw repeat counts, measured-duration means and context differences.
- Add, edit, search and categorize personal places; keep dated discovery progress.
- Use a schematic or your own local raster map. Each new image gets a distinct map revision.
- Plan manual routes with ordered/repeated waypoints, per-stop notes and keyboard reorder buttons.
- Keep spoilers hidden, export a filtered evidence packet, or move a full notebook between browsers with validated JSON.

Start with **New scene**, or use **Data & setup → Add synthetic examples** to learn the workflow. Every example is invented.

## Documentation

- [Installation, offline use, updates and removal](docs/installation.md)
- [Using and configuring the notebook](docs/user-guide.md)
- [Data format, backup and recovery](docs/data-format.md)
- [Compatibility and limitations](docs/compatibility.md)
- [Map and community data provenance](docs/provenance.md)

## Development

The production app uses native ES modules, IndexedDB and a service worker. It has zero production dependencies. The local server uses Node's standard library. Run domain and server tests without installing packages:

```sh
npm test
```

For browser tests, install the lockfile-pinned development dependency and Chromium:

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run test:browser
```

Use `CHROMIUM_PATH=/path/to/chromium npm run test:browser` to test with a locally installed Chromium. The browser test starts the real local server, uses an isolated temporary browser profile, and saves evidence under ignored `test-results/`. All test records are synthetic; these tests do not establish game compatibility.

In a Git checkout, enable the repository hook with `git config core.hooksPath .githooks`. `npm run check:public` checks tracked paths. `npm run package:public` produces a public source archive from a clean committed tree; a source ZIP without `.git` can run and test the app but cannot make a Git-based archive.

## License

Original code, documentation and schematic artwork: [MIT](LICENSE). User notebooks and local map images retain their owners' rights. No third-party game imagery, guide dataset or assets are bundled. This is an independent fan companion, unaffiliated with Rockstar Games or Take-Two Interactive. Their names and trademarks belong to their respective owners.
