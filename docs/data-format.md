# Portable data and recovery

## Notebook schema 2

Exports are UTF-8 JSON envelopes with `format: "leonida-field-journal"`, `schemaVersion: 2`, `scope`, `exportedAt` and a `notebook` object. The notebook repeats format/schema version and contains:

| Field                         | Purpose                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `settings.spoilers`           | Explicit spoiler visibility                                                                                                     |
| `maps`, `activeMapId`         | Original schematic or local raster revisions and normalized coordinate frames                                                   |
| `layers`                      | Namespaced overlay registry: name, color, priority, visibility, spoiler flag, source provenance and derived read-only ownership |
| `pins`                        | Revision/layer-bound places, custom categories, tags, notes and discovery history                                               |
| `scenes`                      | Reusable procedure fields, checklist, repeat goal and optional place reference                                                  |
| `sessions`                    | Frozen baseline/candidate context, checklist, goal, tags and individual trials                                                  |
| `templates`                   | Independent reusable protocol definitions                                                                                       |
| `routes`                      | Same-map waypoints, notes and independent `visitedAt` progress                                                                  |
| `tracks`                      | Same-map manually plotted points and owned layer reference                                                                      |
| `profiles`, `activeProfileId` | Independent notebook-fog mode and per-map noted grid cells                                                                      |

Trials include event, severity, tags, outcome, observations, nullable duration, per-attempt checklist snapshot and dated follow-up annotations. The checklist must match the labels/IDs in its frozen parent run. Durations are seconds from 0–86,400; positions are finite 0–1000 on each axis. IDs are 1–80 ASCII letters/digits/hyphens/underscores. Tags are case-insensitively unique (up to 12, 40 characters each).

Title limit: 120 characters. Build/platform: 80. Main notes/procedure fields: 6,000 (configuration: 1,000). Follow-up note: 3,000. Checklist: 40 steps with labels up to 300 characters. Repeat target: integer 1–1,000. Full normalized notebook: at most 11.5 MB compact JSON, within the 12 MB file-import bound.

Record limits: 32 maps, 64 layers, 20 visibility profiles, 5,000 pins, 2,000 scenes, 4,000 runs with 1,000 trials each, 200 templates, 500 routes with 500 stops each, 200 tracks with 2,000 points each, 100 follow-up notes per trial and 1,000 discovery changes per pin. Each profile/map has up to 400 noted fog cells on a 20×20 grid. These are validation bounds, not performance promises at every maximum simultaneously.

User images accept embedded PNG/JPEG/WebP data URLs only, never SVG or remote URLs. Image bytes may be omitted while map identity, dimensions and pin coordinates remain. Adding a new image creates a new revision; no calibration or reprojection is assumed. Merging a matching full backup restores omitted bytes without replacing unrelated map revisions.

## Migration

Version-one exports and the existing `leonida-field-journal-v1` IndexedDB database are supported. Migration is pure and deterministic: legacy records keep their IDs, text, observations, counts and coordinates; new tags/checklists are empty, repeat goals default to three, pins join the owned Field notes layer and the initial visibility profile preserves notebook fog.

Opening a legacy notebook does not immediately rewrite its stored source. The first successful version-two save atomically preserves the unmodified old snapshot under `pre-v2`, then writes the upgraded current snapshot. A failed transaction leaves both old current data and migration state untouched. Unknown future schema versions are rejected for import. An existing future-version stored notebook opens a clearly temporary session whose saves cannot overwrite that stored notebook.

## Import and export policy

The whole import is validated before committing. Missing references, duplicate IDs, malformed/out-of-range values, future versions and mismatched envelope/notebook versions are refused. Unrecognized fields are discarded; designated bounded `extensions` objects on pins/layers preserve neutral overlay metadata safely. See [overlay interchange](overlays-and-fog.md).

Merge adds new IDs and skips identical records; differing existing records reject the entire merge. Existing local layer visibility/priority takes precedence. Same-ID visibility-profile area histories merge by union, preserving the current fog mode; differing profile names conflict. No import writes to another mod, save or source file.

Replace is an explicit, separately confirmed whole-notebook operation. A full backup includes hidden spoilers, images by default, provenance, all profiles and every record. Filtered exports omit unrelated records/images and start with a fresh fog-preserving visibility profile, so unrelated exploration history is not disclosed. Spoilers follow the current view setting. Journal exports select matching runs; observation exports select matching individual trials; comparison exports select the chosen runs; route/track exports select the current item; template exports contain visible matching templates.

## Local recovery

IndexedDB `snapshots` stores current data, the preceding valid backup, up to five previous snapshots and the optional original legacy copy. Saves use a single read/write transaction and revision checks. Another tab cannot silently overwrite a newer committed notebook. Invalid current data falls back to a valid preceding snapshot with a warning; invalid revision metadata or unreadable backups cause a temporary session while original stored data is retained.

Browse recovery history to deliberately restore a snapshot. Restore validates/migrates the selected data and saves atomically; the previous current notebook becomes recoverable history. The stored recovery bundle is a diagnostic JSON download containing raw current/backup/history/legacy records, including hidden/private data. It is not a normal notebook import envelope.

Recovery history consumes browser storage and is not an external backup. Browser eviction or clearing site data can remove every snapshot. Keep regular full JSON backups outside the browser. Transactions and simulated failures are tested; physical hardware failure and future schema migrations beyond v1→v2 are not claimed.


## Gameplay exchange schemas

`leonida-game-study` v1/v2 carries `context` (build/platform/configuration) and `protocol` (id/title/conditions/trigger/expected/repeatTarget/checklist text/spoiler). The browser exports `study.json`; the adapter imports it explicitly without changing old runs.

`leonida-field-journal-game` v1/v2 carries an installation ID/sequence, current context/procedure, namespaced layers and XYZ pins, one ordered route with independent visits, bounded sampled tracks, frozen baseline/candidate sessions/trials and per-profile journal fog. Game/real clock labels remain distinct. The adapter writes `export-session.json`. The browser validates recognized portable records before constructing a new read-only snapshot, explicit projected map and independent IDs. A changed file adds a new snapshot; identical content is idempotent. Existing records are never updated from a game import. Keep original exports for complete XYZ track/visit provenance. No imported file proves actual runtime authenticity.

`leonida-world-overlay` v1 carries `namespace`, `name`, source name/URL/license/revision, spoiler classification and pins with source id/label/XYZ/spoiler. It differs from normalized `leonida-overlay`. External source/pin conflicts refuse the whole import. Foreign layers begin hidden and read-only; local priority/filter settings do not alter source records. Only stored world coordinates can be exported back from the notebook; no automatic schematic/image-to-game projection exists. All exact limits are in [the adapter guide](game-adapter.md).


Version-two game protocols include `probe`: enabled, event, mode (`expect`/`avoid`), windowMs (integer 1,000–600,000), requireChecklist and minWantedLevel (-1–10). Trials add `eventsDropped` and optional automation containing the frozen probe, reason (`matched`/`deadline`/`manual-override`) and matched flag. Validation cross-checks automatic outcome, duration/deadline, match flag and frozen settings. V1 migrations default to manual-only and retain the original recovery snapshot. Browser notebook schema two supports bounded extension metadata on scenes, templates, sessions and trials; `extensions.fieldStudy` retains these probe settings/decisions. New code preserves them during UI edits/portable round trips. Older readers can discard unknown record fields, so downgrade is unsupported; retain source game exports and use 0.4+ for probe notebooks.
