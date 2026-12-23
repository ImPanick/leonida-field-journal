![Leonida Field Journal — repeat the scene, compare the change; original coastal grid, route and journal artwork.](assets/banner.svg)

[![Experimental build; offline checks in CI](assets/status.svg)](https://github.com/ImPanick/leonida-field-journal/actions/workflows/ci.yml) [![ViceHook intended; native runtime unverified](assets/runtime.svg)](docs/compatibility.md) [![Requires ViceHook 0.16.0 and Lua API 2](assets/sdk.svg)](docs/game-adapter.md)

## What is it?

An experimental ViceHook field journal paired with an offline browser notebook.

## What does it do?

Records baseline/candidate studies with frozen checklists, timed attempts and event-expectation windows. A delivery monitor inspects repeatable triggers. Personal layers, tracks and observations keep studies in context; the notebook compares and backs them up. [Features](docs/features.md).

## How to use it in the game?

Open **ViceMenu → Lua mods → Leonida Field Journal** and **Confirm offline story session**. Set build, platform and trigger in **Study setup**. **Configure event probe**, start a new run, then **QA runs → Arm frozen event probe**. Manual attempts remain available. **SDK event delivery monitor**, **Route and discoveries** and **Profiles and visibility** manage your evidence. [Controls](docs/game-adapter.md).

## How to install it?

**Source install:** [download the source ZIP](https://github.com/ImPanick/leonida-field-journal/archive/refs/heads/main.zip) and extract it. No public binary release is available. With ViceHook **0.16.0** and ViceMenu installed, copy `game/vicehook/scripts/leonida-field-journal/` to `<ViceHook folder>/scripts/leonida-field-journal/`. Here `<ViceHook folder>` is the directory containing `ViceMenu.asi`. Reload Lua mods. [Installation](docs/installation.md).

For the notebook, use Node.js 20+, run `npm start` in the extracted source folder, and open **http://127.0.0.1:4173**. Import `export-session.json` or export `study.json` in **Data & setup**.

To remove: export backups, unload the mod and delete its own folder. Stop the server with Ctrl+C and delete the source. Clear localhost site data to erase browser notes. [MIT](LICENSE).
