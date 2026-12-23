# Leonida Field Journal

## What is it?

An experimental ViceHook field journal with an offline browser notebook for repeatable gameplay studies.

## What does it do?

Captures personal places and tracks, guides an owned route marker, and records timed baseline/candidate attempts with checklists and observations. The notebook compares runs and keeps maps, discoveries and portable backups.

## How to use it in the game?

Open **ViceMenu → Lua mods → Leonida Field Journal** and **Confirm offline story session**. **Study setup** sets build, platform and trigger; **QA runs** starts runs and records attempts. **Route and discoveries**, **Start / stop track**, and **Profiles and visibility** manage your field notes. Export the journal to compare it in the browser. [Controls](docs/game-adapter.md).

## How to install it?

With ViceHook **0.16.0** and ViceMenu installed for offline play, copy `game/vicehook/scripts/leonida-field-journal` into `scripts/` beside `ViceMenu.asi`. Reload Lua mods. [Installation](docs/installation.md).

For the browser notebook, install Node.js 20+, download/extract this source, run `npm start` in its folder, and open **http://127.0.0.1:4173**. No package install is needed. Import `export-session.json` or export `study.json` from **Data & setup**.

To uninstall, export backups, stop the server and remove this mod’s folder/source. Clear the browser’s localhost site data to erase its notebook. [Compatibility and verification](docs/compatibility.md) · [MIT](LICENSE).
