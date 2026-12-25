# ViceHook field journal

The original Lua adapter targets **ViceHook 0.16.0, Lua API 2**. **Game operations are currently blocked:** the reviewed public SDK does not expose host authorization for offline story mode. Notebook preparation, manual real-time runs, profiles and file exchange remain available. The retained capture/probe implementation is tested only with an explicitly synthetic authorization provider. It implements player-position reads, mod-owned map/minimap markers, journal menus, a relative grid, tracks and timed study attempts. It is experimental: automated execution uses a synthetic documented-API host. No GTA VI runtime or third-party-mod compatibility has been validated.

## Install, update and remove

Use an authorized offline installation with ViceHook 0.16.0 and ViceMenu already installed. This project does not install either framework. From the source tree, copy `game/vicehook/scripts/leonida-field-journal/` into the framework's `scripts/` directory beside `ViceMenu.asi`, then copy root `LICENSE`, `NOTICE.md` and `LICENSES/` into that mod folder. The resulting entry is `scripts/leonida-field-journal/main.lua`. For the separately built Lua ZIP, extract into an empty staging directory and copy only `scripts/leonida-field-journal/`, including its internal notices, into the framework's `scripts/` directory. Keep the framework's own root notices intact; do not extract the ZIP over them. See [the staging guide](../INSTALL.md).

Reload Lua mods, then open **ViceMenu → Lua mods → Leonida Field Journal**. No global hotkeys are registered. Use framework menu navigation or its per-action key assignments if you choose them. ViceMenu is required for this adapter's journal menus. Neither menu interaction nor ViceLua alone can establish offline-story authorization; there is no hidden or automatic override.

Before updating, export and copy your JSON files elsewhere, unload this mod, replace only its six shipped code/manifest files, then reload. The code ZIP contains no journal/configuration JSON. Preserve other folders. To uninstall, unload this mod and remove only its folder after backing up its JSON. The SDK owns marker teardown; the adapter also releases only the IDs it received.

## Controls

| Menu action | Behavior |
| --- | --- |
| Check host offline authorization | Requires fresh host proof. The reviewed SDK supplies none, so this refuses game access; user confirmation never unlocks it. |
| Pause all game reads and markers | Stops reads/tracking, discards an unfinished attempt, removes the owned marker and saves completed evidence. |
| Capture pin here (gated) | Retained implementation reads the current player position and saves a named own pin. |
| Start / stop track (gated) | Retained implementation samples at most twice a second after at least 2 world units of movement. Stops at 2,000 points; maximum 8 tracks. |
| Show journal HUD / grid (gated) | Retained implementation changes only this mod's drawing. The original relative grid covers 1,000 × 1,000 world units, with 100-unit cells. |
| Route and discoveries | Capture a stop, append a visible pin, visit/advance, move back, or explicitly mark an own discovery. Visits never imply discovery. |
| Retry owned route marker | Retries an unavailable marker binding next sample. Only the current visible stop gets a marker. |
| Study setup | Set build, platform, configuration, title, conditions, trigger, expected result, checklist, repeat target and spoiler classification; or import `study.json`. Build/platform/trigger must be set before a run. |
| QA runs | Manual real-clock baseline/candidate attempts, checklist, observations, outcomes and comparisons work without game access. Game-clock attempts and event probes are gated. |
| Layers | Import `overlay.json`; change local visibility and low/normal/high priority. Foreign records remain read-only and start hidden. |
| Profiles and visibility | Choose/create a profile; preserve exploration fog or reveal the journal grid; explicitly show spoiler-classified notes. |
| Journal status | Shows operation/safety feedback through the portable menu; blocked controls open this page without an unverified game HUD call. |
| Save / retry | Retry a failed atomic scoped save. Unsaved in-memory records remain available until unload. |
| Export portable journal | Write `export-session.json`, including hidden notes. |
| Accept reviewed recovery | Explicitly accept recovered data, retaining rejected primary input as `journal-rejected.json` first. |

Text entry uses the SDK menu prompt (40 characters per entry); longer procedures/checklists can be authored in the browser. Repeat targets are goals, never automatic passes. Unchecked setup items remain in each attempt. Earlier runs keep their frozen procedure when you edit setup.

Game-clock measurements use `vh.game_time()` and exclude game pauses. Real-clock measurements use `vh.ticks()` and include pauses. A missing/reset clock refuses a result. Start position is included when available. Only delivered documented spawn/death, entered/left vehicle, wanted-change and mission start/end events are noted. Event delivery depends on the host/build; an absent record is not proof that an event did not happen. Maximum 32 events/attempt, limited to name, elapsed time and bounded wanted-level detail. Foreign payload fields are not retained.

The comparison menu reports counts, conclusive pass-rate change and median timing change. Different clocks suppress timing delta; changed procedures are flagged. These are descriptive samples, not proof of causation or significance. Export for browser filtering, follow-up notes, charts, CSV and fuller comparison.

## Browser exchange

1. Start the notebook with `npm start`; open `http://127.0.0.1:4173`. Create a scene with exact context/procedure. In **Data & setup**, select it and **Export study.json**.
2. Copy it into this mod's own installed folder. Choose **Study setup → Import study.json**. Previous runs stay frozen.
3. Capture runs/places/tracks. **Export portable journal** writes `export-session.json` in that folder.
4. Choose it in the browser's **Import JSON**, review and merge. It creates an independent read-only capture snapshot and a new abstract projected map. A changed export creates another snapshot; identical exports merge idempotently. Existing records/profiles remain intact.
5. **Export captured world pins** accepts a new namespace and creates `overlay.json`. Copy it into the mod's folder; explicitly import in **Layers**. Only stored world coordinates qualify; schematic pins are never guessed into world positions. Review rights and provenance before sharing.

Projection scales X/Y independently to recorded bounds and flips Y for display. It is not an atlas or distance-preserving map. Pin XYZ remains in extension metadata. Original track XYZ/timing stays in the game export; the browser displays a projected 2D track. Route visit notes have no exact visit timestamp. Imported tracks are spoiler-classified. Keep the original export as the complete source record. Imported files cannot authenticate a game runtime.

## Persistence and limits

Fixed sandbox-scoped filenames: `journal.json`, `journal-backup.json`, `journal-pre-v2.json`, `journal-rejected.json`, `export-session.json`, `study.json`, `overlay.json`. The SDK provides atomic replacement. A valid previous disk snapshot is backed up before saving. Failed writes keep the prior file and retain changes in memory; retry/export before reload. Sampled changes save at most every five seconds. A backup on the same disk cannot protect against disk loss.

Invalid primary input is preserved; a valid backup can be viewed read-only. Double corruption opens a temporary empty view with writes blocked. Explicit recovery acceptance retains rejected input first. Unknown schema versions are refused; do not accept an empty recovery view over newer data. Preserve the original and use its matching application.

Limits: 256 pins, 24 layers, 64 runs, 1,000 trials/run, 4,000 total trials, 20 profiles, 4,096 explored cells/profile, a conservative in-memory budget and the SDK's 4 MB file limit. Full collections refuse additions; no older evidence is evicted. Export and deliberately start another own journal. Fog changes only the own grid background, independently of discoveries, visits, collectibles, spoilers and game/save state. Native game fog override is unavailable.

## Public SDK contract

Inspected tag `v0.16.0`, commit `b0992801087c635fb814ad86db1603e0095e791e`: [Lua API](https://github.com/0x000NULL/vicehook/blob/b0992801087c635fb814ad86db1603e0095e791e/docs/lua-api.md), [plugin docs](https://github.com/0x000NULL/vicehook/blob/b0992801087c635fb814ad86db1603e0095e791e/docs/PLUGINS.md), [license](https://github.com/0x000NULL/vicehook/blob/b0992801087c635fb814ad86db1603e0095e791e/LICENSE).

Documented calls: `PLAYER::PLAYER_PED_ID`, `ENTITY::GET_ENTITY_COORDS` through `vh.native`; `vh.game_time`, `vh.ticks`; owned `vh.marker_*`; menus/text; selected events; frame/unload callbacks; drawing; scoped JSON/files. No guessed hashes, memory scanning, game-file/process access, loaders, story-flow/save operations, native fog call, protection bypass, global marker removal or foreign-mod filesystem access. Only exact SDK 0.16.0/API 2 is accepted; other versions require documented changes and validation. See [compatibility](compatibility.md) and [checks](development.md).


## Repeatable SDK event probes (0.4)

Use **Study setup → Configure event probe** to enable a rule for a new run. Choose a documented delivered event, **Expect event within window** or **Avoid event throughout window**, a window preset, checklist requirement, and (for wanted changes) a minimum level. Imported version-two studies allow integer windows from 1–600 seconds and wanted thresholds from 0–10 (or -1 for any valid level). The settings page states the exact configured values, including custom imported values. Start a new baseline/candidate run after configuring it: earlier runs keep their frozen rule. Complete the frozen checklist, then **QA runs → Arm frozen event probe**.

An expect probe passes on its first matching delivery and fails if its window expires; an avoid probe fails on a matching delivery and passes only at the full deadline. Matching requires the documented payload type and a valid wanted-level value where applicable. It records the delivery timestamp rather than the later frame that persists the result. Timeout duration equals the configured window. Game-clock windows pause with game time; real-clock windows include pauses. Each required checklist resets after an armed result, so every repeat must be deliberately prepared and armed. There is no automatic replay, teleport/reset, world mutation or loop that manufactures repeated results.

Manual recording during a probe is tagged **manual-override**; cancellations add no result. Match, deadline and override metadata remain separate from the outcome. Up to 32 event details are retained per attempt; further deliveries are counted without removing earlier details, and a matching event still terminates the probe even when the trace is full. Result persistence happens on the frame callback rather than writing inside an event callback. A failed write retains exactly one completed result in memory for retry/export.

**SDK event delivery monitor** retains temporary per-event counts and last bounded detail behind the host-authorization gate. The reviewed SDK cannot unlock it. When a supported host capability exists, it can help inspect whether a trigger reaches the selected stream before relying on a probe. The SDK bus permits other mods to emit events: delivery does not authenticate a game provider, and timeout means no matching delivery was observed in that window, not proof of underlying game state or native compatibility. Mission event availability is build-dependent; actual delivery still requires authorized runtime validation.

The browser retains frozen probe settings and decision/truncation evidence as bounded `extensions.fieldStudy` metadata, compares changed probe rules in its context ledger, and preserves settings through scene edits, templates, full notebook JSON and version-two study export. Use browser version 0.4+ to preserve these record extensions; older readers may discard fields they do not recognize. Keep original game exports. The game journal now uses schema two; schema-one files migrate in memory and their unmodified source is retained as `journal-pre-v2.json` before the first new save. An unrelated existing migration recovery file blocks saving rather than being replaced. Version-one study imports remain manual-only; schema two carries the typed probe. Unknown future versions still fail closed.


## Host safety and distribution policy (0.5)

`runtime_context.lua` is the sole production authorization provider. The 0.16 and 0.31 public Lua references reviewed expose a session number and story-flow information, but neither proves offline single-player authorization; no usable authorization API was documented. The provider returns unknown and does not call a guessed native or trust user data. There is no checkbox/config/event override. Game reads, game time, subscriptions, markers and drawing remain implemented but cannot run in the shipped adapter until a reviewed host capability exists.

The pure `runtime_guard.lua` requires fresh affirmative offline-story authorization and a stable session epoch before each protected call. Online/unknown/transition, missing fields, changed session or reader failure revoke access and cancel unfinished captured work. It never auto-resumes on a mode change. Listener registry cleanup uses only owned IDs. Native marker cleanup is deferred while unverified and never reuses handles across session epochs; documented SDK ownership cleanup on reload/off is a dependency, not a live-tested guarantee.

The authored test host interposes the project provider module for positive fixture execution; this is not a ViceHook API, shipped runtime provider or proof about a real game. A separate production-provider test executes real `main.lua`, verifies that even a forged old confirmation flag cannot unlock effects, and records a manual real-time run through the actual menu actions without game calls. Negative transition fixtures verify no further protected effects, including between coordinate/time/draw calls.

Source/Lua/CI evidence packages contain the root MIT license, scoped `NOTICE.md` and `LICENSES/CC-BY-4.0.txt`. ViceHook and NativeDB lookup tables are not bundled. Read [release guardrails](RELEASE_POLICY.md) and [attribution](../NOTICE.md). Older downloadable CI packages lack these new notices and gates; they were retained as historical artifacts rather than deleted or retroactively declared compliant.
