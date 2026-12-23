# Additive overlays and notebook fog

## Ownership and coexistence

The journal has its own origin-scoped browser database. It does not open another mod's files, change map assets, modify saves, send commands to runners or discover proprietary internals. External references arrive only through a user-selected neutral JSON file. This is an additive overlay registry, **not verified compatibility with Loot Goblin or any other mod**. Actual coexistence with a native mod requires a legitimate interface and independent runtime evidence.

Owned layers use the reserved `local` namespace. External namespaces are independent lowercase names (up to 24 letters/digits/hyphens/underscores, beginning with a letter). External layer and pin IDs are derived from that namespace, so identical local keys from two sources can coexist. A changed record in an existing namespace refuses the entire import; no source wins silently. Identical reimports add nothing. Existing layer visibility, color and priority preferences are retained.

External pin fields and discoveries are read-only in the app. Make an **owned study copy** to add personal discovery progress/notes; the original external reference remains intact and the copy retains provenance in JSON extension metadata. Scene protocols can reference an external pin without editing it. Source name, URL, revision and license claim remain attached to its layer. Provenance is supplied by the importer and is not automatically verified or relicensed.

Visibility and priority are local display controls. Higher priority renders on top when pins overlap; all visible references remain available through the list and filters. Hiding a layer does not delete it. A spoiler flag is a distinct classification: hidden spoiler layers also hide their pins, linked scenes/runs and affected routes in filtered views/exports. Full backups deliberately include them.

Read-only is an application editing policy, not an access-control guarantee for a user-controlled JSON file. Explicit notebook replacement/reset affects only this journal's browser copy and recovery history, never the original source or another mod.

## Neutral overlay file

This version accepts pin overlays in this documented interchange, not arbitrary proprietary mod formats:

```json
{
  "format": "leonida-overlay",
  "schemaVersion": 1,
  "coordinateSystem": "normalized-1000",
  "namespace": "example-community",
  "source": {
    "name": "User supplied reference set",
    "url": "https://example.invalid/source",
    "license": "Verify the exact data rights before sharing",
    "revision": "example-1"
  },
  "layers": [
    {
      "id": "sites",
      "name": "Study references",
      "color": "#4b648c",
      "priority": 10,
      "spoiler": false,
      "extensions": { "example-tool": { "formatRevision": 1 } },
      "pins": [
        {
          "id": "reference-1",
          "title": "Invented reference",
          "category": "Observation point",
          "x": 250,
          "y": 500,
          "notes": "Synthetic example only",
          "spoiler": false,
          "tags": ["qa"]
        }
      ]
    }
  ]
}
```

Layer/pin source keys are at most 20 characters. Pin IDs become `namespace__layerKey__pinKey`. Allowed colors: `#a34b2d`, `#183b36`, `#4b648c`, `#795a89`, `#8b641d`, `#3b7476`. Priority is an integer from −1,000 to 1,000. Provenance URLs accept HTTP(S) without credentials and are never fetched. Source license text is a claim to review, not a rights check.

Import requires explicit confirmation that normalized coordinates belong to the chosen target map revision. The app cannot infer alignment from a name or independently supplied image. Changing an existing namespace's map binding is a conflict. Export from an external layer's settings retains namespace, provenance and neutral pin fields. Local display preferences are reflected; no original file is overwritten.

Optional `extensions` objects on layers and pins are the forward-compatible metadata channel: plain JSON, at most 64 KB per object, depth six, up to 100 object fields/array entries at each level, bounded strings and finite numbers. Unsafe prototype keys are rejected. Metadata is retained without executing or rendering it. Unsupported top-level schema versions and coordinate systems fail closed. No third-party data is bundled with this example.

## Functioning standalone fog

Every visibility profile stores `preserve` or `reveal` mode and per-map noted areas on a 20×20 normalized grid. Default **Preserve exploration fog** shades the background except areas explicitly noted by you. **Note explored areas** accepts a click or keyboard coordinates and adds an area to that profile's history. It is independent of pin discovery and collectible checkboxes.

**Reveal entire background** removes this notebook's shade. Switching back restores the same noted-area history. The toggle changes only `profile.fogMode`; it does not alter discoveries, observations, routes, spoilers, native saves, map pixels or other mods. Switching profiles changes fog visibility/history only. Full JSON backups round-trip all profiles; merges add noted areas by union and preserve the current mode.

Known user pins/paths remain visible as notebook references over the shade. Spoiler-classified overlays stay hidden even with full background reveal. A local image's pixels cannot be automatically classified for spoilers; reveal controls background visibility, not redaction of image contents.

This is **not in-game fog removal**. `src/capabilities.js` separates the browser, the implemented experimental ViceHook adapter and unavailable native fog override. Any later native override must be explicit opt-in, reversible, scoped to a verified documented interface/build, independently tested for restoration/coexistence, and must not change saves, discovery flags, map assets or foreign mods. Native fog requests remain refused. The adapter changes only its own grid visibility; its other documented gameplay reads/owned markers are described in [the adapter guide](game-adapter.md).
