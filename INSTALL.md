# Install the original Lua journal

Use an authorized offline single-player installation with **ViceHook 0.16.0 /
Lua API 2** and ViceMenu installed separately. This package does not install a
framework, loader or game. Current reviewed SDK documentation cannot establish
host offline-story authorization, so game operations remain blocked; preparation,
manual real-time notes and own JSON exchange remain available.

1. Extract this package into an empty staging folder, not over the framework root.
2. Copy only its `scripts/leonida-field-journal/` folder into
   `<ViceHook folder>/scripts/leonida-field-journal/`. The framework folder is the
   directory containing `ViceMenu.asi`.
3. Keep the mod folder's `LICENSE`, `NOTICE.md` and `LICENSES/CC-BY-4.0.txt` with it.
   Do not overwrite a framework's or another mod's license/notice files.
4. Reload Lua mods, then open **ViceMenu → Lua mods → Leonida Field Journal**.
   Set build/platform/trigger under **Study setup**. Under **QA runs**, use a
   **New baseline (real clock)**, **Start attempt**, and an explicit result.
   **Journal status** reports operation/safety feedback.

Export and back up own JSON before updates/removal. Unload the mod before replacing
only its own files; retain `journal*.json`, `study.json`, `overlay.json` and exports.
To remove it, unload and delete only its own folder after backing up data.

The browser notebook is a separate source install: Node.js 20+, `npm start`, then
`http://127.0.0.1:4173`. The source archive includes its scripts; this Lua package
does not. [Full controls and status](https://github.com/ImPanick/leonida-field-journal/blob/main/docs/game-adapter.md).
Read [LICENSE](LICENSE), [NOTICE](NOTICE.md) and the [CC terms](LICENSES/CC-BY-4.0.txt).
