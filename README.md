# Leonida Field Journal

## What is it?

An experimental ViceHook field journal with an offline browser notebook for repeatable gameplay studies.

## What does it do?

Records baseline/candidate studies with frozen checklists, timed attempts and event-expectation windows. A delivery monitor helps inspect repeatable triggers. Personal map layers, tracks and observations keep each study in context; the offline notebook compares and backs them up.

## How to use it in the game?

Open **ViceMenu → Lua mods → Leonida Field Journal** and **Confirm offline story session**. **Study setup** sets build, platform and trigger; **Configure event probe** freezes an expect/avoid rule into new runs; **QA runs → Arm frozen event probe** records the result. **SDK event delivery monitor** shows received events. Manual attempts remain available. **Route and discoveries**, **Start / stop track**, and **Profiles and visibility** manage your field notes. Export the journal to compare it in the browser. [Controls](docs/game-adapter.md).

## How to install it?

With ViceHook **0.16.0** and ViceMenu installed for offline play, copy `game/vicehook/scripts/leonida-field-journal` into `scripts/` beside `ViceMenu.asi`. Reload Lua mods. [Installation](docs/installation.md).

For the browser notebook, install Node.js 20+, download/extract this source, run `npm start` in its folder, and open **http://127.0.0.1:4173**. No package install is needed. Import `export-session.json` or export `study.json` from **Data & setup**.

To uninstall, export backups, stop the server and remove this mod’s folder/source. Clear the browser’s localhost site data to erase its notebook. [Compatibility and verification](docs/compatibility.md) · [MIT](LICENSE).
