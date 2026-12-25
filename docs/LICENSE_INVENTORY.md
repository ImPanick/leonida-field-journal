# Scoped license inventory

| Material | Basis | Distribution scope |
| --- | --- | --- |
| Original project code, tests, docs and original SVG art | MIT; copyright 2026 ImPanick | Source/Lua packages; root `LICENSE` retained |
| Two public native-name references in original adapter | NativeDB provenance/CC BY 4.0 identified by ViceHook upstream notices | Attribution and CC text retained; no database, tables, IDs or wrappers included |
| ViceHook 0.16.0 / Lua API 2 | Upstream MIT code; distinct third-party licenses in its NOTICE | External prerequisite only; no SDK/runtime implementation distributed |
| ViceHook 0.31.0 public docs/notices | Reviewed for attribution and capability availability | No adoption or bundled component; not a runtime compatibility claim |
| Playwright and playwright-core 1.62.1 | Apache-2.0, lockfile-pinned development tools | Installed separately for checks; no package implementation in distribution |
| fsevents 2.3.2 | MIT, optional platform-specific development dependency | Installed by tooling where applicable; not distributed |
| Lua 5.4.7; Node.js; Python; Chromium | Separately installed runtimes/tools with their own licenses | No interpreter/browser/tool binary included; own synthetic browser screenshots only |
| GitHub Actions at pinned revisions | External workflow tools, their upstream licenses | References only; no vendored implementation |

`NOTICE.md` scopes the attribution; `LICENSES/CC-BY-4.0.txt` preserves the CC terms.
No other third-party material is approved for a release. Adding a dependency,
compiled project plugin or contributed data requires reviewing and updating this
inventory and package policy before distribution. License links and attribution
do not establish permission for Rockstar/Take-Two material or legal immunity.
