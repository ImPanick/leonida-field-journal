# Map and data provenance

The default **Field grid** is original abstract SVG artwork in `src/app.js`. Its lines and shapes are decorative schematic references, with no claim to represent Leonida, Florida or any game geography. It is covered by this project's MIT license. The app ships with no real locations, collectible checklist, screenshots, tiles or road graph. Opt-in example records are invented and explicitly labeled synthetic.

Local raster maps are chosen by the user and kept in browser storage. No image is uploaded or fetched by the app. Users are responsible for having the rights to use and share their images; the code license does not relicense those files. Full JSON backups can contain embedded image bytes. View exports omit them.

## Community source candidate — not included

[fbritoferreira/gta6 (Open GTA 6 Map)](https://github.com/fbritoferreira/gta6) was inspected as a candidate on 2026-12-22. Its README advertises CC BY 4.0 for the project/data and gives attribution instructions. It also recognizes that game map art and screenshots belong to their owners. These repository-level statements do not establish provenance for every specific data or media file.

**No code, data, image, tile, screenshot, coordinate or text from that repository is bundled, downloaded or fetched by this app.** Exact files and their contribution history have not been audited for incorporation. The candidate is documented for provenance review, not treated as licensed input to this release.

Before incorporating any future community file, record its immutable upstream revision/path, author/contribution history, original source, exact license and redistribution basis. Check for game-derived or third-party material and exclusions, keep appropriate attribution/license text and change notices, and include only the verified files in a separate opt-in data package. A CC BY claim or public URL alone does not grant rights to unrelated underlying assets.

Original application code and documentation remain MIT. Optional third-party data would retain its own license; no blanket relicensing is implied.


The original Lua adapter was authored against the public ViceHook v0.16.0 documentation pinned to commit `b0992801087c635fb814ad86db1603e0095e791e`. [API reference](https://github.com/0x000NULL/vicehook/blob/b0992801087c635fb814ad86db1603e0095e791e/docs/lua-api.md). SDK source, binaries, headers and third-party native database are not redistributed. Function names reference the documented public API. The independently authored code remains MIT, attributed to ImPanick. Rockstar owns its assets/trademarks; this project copies none.
