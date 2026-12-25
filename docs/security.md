# Security, privacy and integrity

Runtime code and assets are local. No account, analytics, CDN, remote map, data-source fetch, native game bridge or global input hook exists. A Content Security Policy limits scripts/connections to this origin and images to local/data/blob sources. User text is escaped before HTML display. Uploaded map formats are raster-only; provenance URLs are validated but never loaded.

The Node server binds loopback by default and serves an explicit shell allowlist. It rejects private/source-control/package/test paths, encoded traversal and write methods. The service worker caches only the named shell files; query/hash metadata is normalized without broadening the path allowlist. Private documents and user notebooks are never served from a workspace directory by this server.

Imports have a 12 MB byte limit and validate the full referenced graph before any save. Record/string/nesting bounds limit resource consumption. Overlay metadata is copied through validated plain-JSON fields, rejecting prototype keys. Namespace collisions reject the whole merge instead of overwriting a foreign record. UI edits to external records are refused; owned copies preserve their source reference. No file from another mod is ever rewritten.

Snapshots, bounded history and migration preservation are committed in one IndexedDB transaction with a revision check. Save failures preserve the previous committed data. A future-version stored notebook cannot be downgraded by an older release; its temporary-session UI cannot overwrite it. Recovery bundles deliberately expose stored private/hidden records to the owner for backup and diagnosis.

CSV quotes every cell and prefixes common formula-leading text, including whitespace/control prefixes. JSON retains the original observation. Spoiler classification follows linked places/layers and frozen runs; filtered exports omit unrelated records and exploration profiles. Full backups include hidden/private content and user image bytes by default. Review the chosen scope before sharing.

Browser storage is not encryption or authentication. Anyone with access to the browser profile, exported files or local machine may read the notebook. Browser eviction, clearing site data or device failure can destroy local history; keep separate full backups. Read-only overlays describe this app's edit behavior, not protection against a user deliberately modifying their own JSON.

Original code and schematic remain MIT. Rockstar owns its assets, which are not included. No protection bypass, game/runner inspection, leaked code or proprietary interface is used. Runtime and third-party-mod compatibility remain separate evidence gates; no broad conflict-free claim is made.

Failed inline waypoint-note saves retain the typed text in the current UI for copying/retry. Leaving a dirty dialog or pending note triggers the browser's unsaved-work prompt. This protects the current session; it does not make unsaved drafts durable across a browser/device crash. Timestamps require explicit ISO timezones, validate calendar dates and normalize to UTC before date filtering.


## Optional Lua adapter

All persistence calls use fixed plain filenames in the SDK's own mod sandbox. No imported path, URL, script, hash or expression is executed; there is no network client, remote update or foreign-mod reader. User files are plaintext and full exports include hidden/private observations. Copy them only to trusted destinations. Namespace/provenance validation records importer claims, not proof of rights or authenticity.

The adapter registers no default global hotkeys, retains only returned marker/listener IDs and never uses global cleanup APIs. Unavailable bindings fail closed. The selected public contract supplies no host offline-story authorization, so production game operations fail closed; a manual confirmation cannot authorize them. Unsupported SDK versions are rejected. Game access consists of documented coordinate/time reads and own map markers; no save/discovery/map assets or game protections are changed. Journal reveal is entirely separate from game fog.

On write failure, in-memory edits remain dirty and previous disk data stays available. Recovery is read-only until explicitly accepted, with rejected primary data retained separately first. Size/count limits bound imports and refuse additions rather than silently evicting evidence. The SDK's actual sandbox, atomic-write implementation and native safety remain dependencies requiring separate runtime validation.


Event probes accept only the seven documented study events and bounded typed rules. No imported event name, expression, regex, script, hash or callback is executed. The SDK event bus is unauthenticated from this adapter's perspective; automatic outcomes describe that stream only. Other mods' arbitrary payload fields are discarded. Trace limits count further deliveries without deleting earlier evidence. Each repeat is armed explicitly, and event callbacks defer result persistence to the next frame. Migration retains the original version-one own journal before the first version-two save.


Each protected operation rechecks the project authorization guard; online, unknown, changed session, transition or capability loss stops further game reads/effects and cancels unfinished captured work. Owned listener registry cleanup is supported; native marker cleanup is deferred without proof. A closed package policy validates exact source/Lua/evidence paths, required notice bytes, nested ZIPs and screenshot structure before CI upload. Incoming provenance still needs review: automated checks cannot establish legal clearance.
