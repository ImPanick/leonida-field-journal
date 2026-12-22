# Data, backup and recovery

The notebook is stored in the `leonida-field-journal-v1` IndexedDB database for this origin, in a `snapshots` object store. `current` and the preceding valid `backup` are committed together. A revision counter refuses stale-tab saves. A failed transaction leaves the previous committed data intact. If current data fails validation on startup, the app attempts the preceding valid snapshot and warns you. If both fail, the invalid records are preserved and a clearly temporary notebook is opened.

The local snapshot is for short-term recovery. Browser eviction or clearing site data can remove both snapshots. Use **Download full backup** regularly. The browser's persistent-storage request is optional and may be denied.

## JSON envelope

Exported files are ordinary UTF-8 JSON:

```json
{
  "format": "leonida-field-journal",
  "schemaVersion": 1,
  "scope": "full",
  "exportedAt": "2026-12-22T00:00:00.000Z",
  "notebook": {
    "format": "leonida-field-journal",
    "schemaVersion": 1,
    "settings": { "spoilers": false },
    "activeMapId": "field-grid-v1",
    "maps": [],
    "pins": [],
    "scenes": [],
    "sessions": [],
    "routes": []
  }
}
```

This is a structural sketch; an actual valid notebook needs at least one map. Generate a complete valid file with the app. `scope` identifies `full`, `journal`, `places`, `routes` or `compare`; import does not assume that a file is complete merely because it is valid.

- **Maps:** stable ID, name, revision, kind (`schematic` or `image`), image data URL or empty string, width and height. Embedded images are limited to PNG/JPEG/WebP; no SVG or external image URL is accepted.
- **Pins:** ID, map ID, title, category, normalized X/Y, notes, spoiler flag, discovered flag, dated discovery log, created/updated timestamps.
- **Scenes:** ID, title, optional pin ID, build, platform, configuration, conditions, trigger, expected result, notes, spoiler flag, timestamps.
- **Sessions (runs):** ID, scene ID, label, role, copied context fields, copied protocol title/location, notes, spoiler flag, timestamp and trials. Each trial has ID, outcome, observations, duration in seconds or `null`, and timestamp.
- **Routes:** ID, title, map ID, notes, spoiler flag, timestamp and ordered steps. Each step has an ID, pin ID and note; repeated pin IDs are allowed with unique step IDs.

IDs use ASCII letters, digits, hyphens or underscores (1–80 characters). Map references, scene references, route map bindings and unique IDs are checked. Durations must be finite from 0–86,400 seconds; coordinates must be finite from 0–1000. Titles are limited to 120 characters, build/platform labels to 80, main text fields to 6,000 and waypoint notes to 1,000.

Limits per notebook: 32 maps, 5,000 pins, 2,000 scenes, 4,000 runs (1,000 trials each), 500 routes (500 steps each) and 1,000 discovery changes per pin. The whole validated notebook has an 11.5 MB compact JSON budget so its own full export fits within the 12 MB import limit. These are validation bounds, not performance promises at the maximum size. Small evidence notebooks and separate archived backups are easier to manage.

## Merge, replace and missing images

Import validates the whole file before saving; malformed JSON, future schemas, invalid fields and missing references are rejected. Unrecognized fields are discarded, and text renders as text. A duplicate import skips identical IDs. A differing record with an existing ID refuses the whole merge, preserving the current notebook. Merge never silently chooses which edited version is correct. Export both versions before using **Replace notebook** to accept one deliberately.

Filtered packets include all required parent references but omit unrelated records and map image bytes. Images omitted from a packet are represented by empty strings while map IDs/revisions remain. Merging a packet without an image into the original retains its image; merging a full backup containing the same revision can restore omitted image bytes. Image dimensions/revision metadata must still agree. The tool cannot infer that two independently supplied maps have the same calibration.

A replacement imports the provided notebook as the entire current state and resets spoiler visibility to hidden. Missing image bytes stay missing until restored from a matching full backup. The previous current snapshot becomes the local recovery snapshot. Importing or replacing does not upload data anywhere.
