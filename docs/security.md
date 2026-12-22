# Security, privacy and integrity

Runtime code and assets are local. No account, analytics, CDN, remote map, data-source fetch, native game bridge or global input hook exists. A Content Security Policy limits scripts/connections to this origin and images to local/data/blob sources. User text is escaped before HTML display. Uploaded map formats are raster-only; provenance URLs are validated but never loaded.

The Node server binds loopback by default and serves an explicit shell allowlist. It rejects private/source-control/package/test paths, encoded traversal and write methods. The service worker caches only the named shell files; query/hash metadata is normalized without broadening the path allowlist. Private documents and user notebooks are never served from a workspace directory by this server.

Imports have a 12 MB byte limit and validate the full referenced graph before any save. Record/string/nesting bounds limit resource consumption. Overlay metadata is copied through validated plain-JSON fields, rejecting prototype keys. Namespace collisions reject the whole merge instead of overwriting a foreign record. UI edits to external records are refused; owned copies preserve their source reference. No file from another mod is ever rewritten.

Snapshots, bounded history and migration preservation are committed in one IndexedDB transaction with a revision check. Save failures preserve the previous committed data. A future-version stored notebook cannot be downgraded by an older release; its temporary-session UI cannot overwrite it. Recovery bundles deliberately expose stored private/hidden records to the owner for backup and diagnosis.

CSV quotes every cell and prefixes common formula-leading text, including whitespace/control prefixes. JSON retains the original observation. Spoiler classification follows linked places/layers and frozen runs; filtered exports omit unrelated records and exploration profiles. Full backups include hidden/private content and user image bytes by default. Review the chosen scope before sharing.

Browser storage is not encryption or authentication. Anyone with access to the browser profile, exported files or local machine may read the notebook. Browser eviction, clearing site data or device failure can destroy local history; keep separate full backups. Read-only overlays describe this app's edit behavior, not protection against a user deliberately modifying their own JSON.

Original code and schematic remain MIT. Rockstar owns its assets, which are not included. No protection bypass, game/runner inspection, leaked code or proprietary interface is used. Runtime and third-party-mod compatibility remain separate evidence gates; no broad conflict-free claim is made.

Failed inline waypoint-note saves retain the typed text in the current UI for copying/retry. Leaving a dirty dialog or pending note triggers the browser's unsaved-work prompt. This protects the current session; it does not make unsaved drafts durable across a browser/device crash. Timestamps require explicit ISO timezones, validate calendar dates and normalize to UTC before date filtering.
