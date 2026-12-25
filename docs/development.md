# Development and automated checks

This is a static ES-module browser application with a Node standard-library local server. There is no browser transpilation dependency. The optional original Lua mod has a deterministic code-only package, with manual installation. Production has zero package dependencies. Test fixtures are synthetic; success establishes browser and documented-SDK adapter behavior, not native game or third-party-mod compatibility.

## Local checks

```sh
npm test
npm run test:game
npm run audit:public
npm run check:public
```

Node tests need no npm package installation. The game-bridge test executes the actual Lua entry point through a fixture, so install Lua 5.4 (or its shared library) and Python 3. The original ctypes runner uses the standard Lua C API; no SDK binary or third-party Lua parser is bundled. The full-history audit checks every reachable commit's paths/blobs, private-document markers, common credential signatures and the MIT license. It reports rule/path information without printing matched secrets. This supplements manual review; it is not a guarantee that every possible secret or copyrighted asset can be detected automatically.

Browser checks use the exact development version in `package-lock.json`:

```sh
npm ci --ignore-scripts
npx --no-install playwright install chromium
npm run test:browser
npm run test:expanded
npm run test:game-browser
```

Use `CHROMIUM_PATH=/path/to/chromium` to use an installed browser. Tests use temporary isolated profiles and the shipped server. Results default to ignored `test-results/`; use `LFJ_EVIDENCE_DIR` to select another local output directory. No test reads a game, runner or another project's files.

## Source packaging and lifecycle

Commit the reviewed public tree, then:

```sh
npm run package:public
npm run test:lifecycle
```

Packaging requires Git and `unzip`. It audits history, rejects a dirty tree, uses `git archive` and checks exclusions. The source ZIP contains no Git database, development notebook, installed packages, browser profiles or user records. The lifecycle test extracts it into a temporary folder, runs its Node tests without installing packages, starts the real entry point, checks persistence across source replacement/removal and explicitly clears its isolated origin.

Historical source upgrade is optional locally. To include the original schema-one release:

```sh
LFJ_LEGACY_REF=f973160b0919c5df8390587996a7222949bb58fa npm run test:lifecycle
```

That immutable commit must exist in the local Git history. The expanded suite also exercises the included schema-one fixture. Neither check establishes support for arbitrary future migrations or downgrade behavior.

Enable the tracked boundary hook in a Git checkout with `git config core.hooksPath .githooks`. Private development notes stay in ignored `.development/` and are export-excluded from the first commit onward. Local data and generated archives must not be committed.

## GitHub Actions

`Journal checks` runs on pushes to `main`, pull requests and manual dispatch. Node 20/24 jobs run deterministic domain/HTTP checks without dependency installation. A separate Node 24 job installs the lockfile-pinned Playwright driver/matching Chromium, runs all three browser suites, packages the clean source and checks extraction/lifecycle/historical upgrade.

Actions are pinned to immutable upstream commit SHAs. Permissions are read-only; checkout credentials are not retained, no repository secrets are required and no workflow publishes a release, website, game binary or package. Only explicit synthetic test outputs and the public source archive are retained for seven days. A local pass is not a claim that remote CI ran; inspect the workflow's actual status for its exact commit.

## Lua build, packaging and fixture lifecycle

```sh
npm run test:game
npm run build:game
npm run test:game-package
```

The build parses every shipped Lua source with Lua 5.4, validates the manifest/version and writes a deterministic ZIP with only the four original mod files, MIT license and installation guide. The package test builds twice, checks byte equivalence, extracts to a fresh temporary folder and executes its shipped `main.lua` using the synthetic host. A simulated code update/removal preserves user-data and foreign-folder sentinels. It never installs into a game. Browser exchange tests also consume JSON emitted from that actual entry point, rather than a separate mock application.

The fixture host's in-memory JSON codec models calls by value. An original test-only encoder emits actual JSON for interoperability tests; it is not a test of ViceHook's internal JSON implementation or file-atomicity guarantees. Local evidence records Lua version, browser/Node versions, assertions and scenarios actually run. Keep native runtime validation separate: legitimate offline target/build, documented-handler availability, exact menu/HUD/marker rendering, pause/event timing, reload/off teardown, own-folder persistence, and coexistence with any separately authorized mods. No unknown game runner or files are needed for offline tests.

CI installs Ubuntu's Lua 5.4 test interpreter, runs Node 20/24 checks and the actual Lua entry fixture, then checks Lua packaging, browser workflows and clean-source lifecycle. Actions are commit-pinned; Playwright is lockfile-pinned. Downloading test tools is separate from the offline deterministic test execution. Nothing publishes or deploys itself.


The 0.4 entry-point fixture also exercises configured expect/avoid probes, thresholds/invalid payloads, exact match/deadline timing, game-pause vs real time, fresh compliance per repeat, overrides, trace overflow, selected-subscription absence, failed result persistence without duplicate frames, schema-one original retention and structured browser round trips. The historical upgrade check observes normal installed-to-activated worker transitions after old app clients close; it neither forces skipWaiting nor clears that migration origin. Native event provenance/delivery remains outside these tests.


## Legal and package regression checks (0.5)

`npm run test:packages` runs synthetic negative archive fixtures. `npm run audit:packages -- --tree` compares tracked files to the closed source policy. After both archives exist, `npm run audit:packages -- --output artifacts/package-audit.json` audits nested contents/notices; `npm run package:evidence` creates and audits the exact upload staging directory. New CI uploads contain an audited evidence ZIP plus root LICENSE/NOTICE/CC terms and a hash inventory. The inner evidence ZIP includes those notices and the checked source/Lua ZIPs, each retaining notices again. No dependency implementation/interpreter/loader is included.

The production runtime provider supplies no authorization because reviewed0.16/0.31 documentation has no offline-story proof. Positive tests interpose an explicitly synthetic provider; production-provider and negative online/unknown/transition tests still execute shipped main.lua. Keep these categories distinct. Follow docs/RELEASE_POLICY.md and the scoped root NOTICE.
