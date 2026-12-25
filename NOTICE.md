# Notices and attribution

## Original project

Leonida Field Journal is independently developed and unofficial. Original project
code, tests, documentation and original SVG artwork are copyright 2026 ImPanick
and licensed under [MIT](LICENSE). This does not relicense third-party material.
Rockstar Games and Take-Two retain their respective rights; no affiliation or
endorsement is claimed. These notices are not legal clearance or immunity from claims.

## External ViceHook interface

The original Lua adapter targets the public **ViceHook 0.16.0, Lua API 2** contract,
documentation commit `b0992801087c635fb814ad86db1603e0095e791e`:
[Lua API](https://github.com/0x000NULL/vicehook/blob/v0.16.0/docs/lua-api.md),
[MIT license](https://github.com/0x000NULL/vicehook/blob/v0.16.0/LICENSE),
[upstream notices](https://github.com/0x000NULL/vicehook/blob/v0.16.0/NOTICE.md).
ViceHook is an independently installed prerequisite, not a component of these
source or Lua packages. No SDK implementation, headers, generated lookup tables,
interpreters, runtime loaders, game files or circumvention tools are distributed.

The public [0.31.0 notices](https://github.com/0x000NULL/vicehook/blob/v0.31.0/NOTICE.md)
and Lua documentation were also reviewed for attribution and safety capabilities;
this does not declare 0.31 runtime compatibility. Upstream's MIT code and its
separately licensed dependencies must not be conflated. Notices for components
only included in upstream's binaries do not imply those components are bundled here.

## GTA VI NativeDB attribution (CC BY 4.0)

As documented in both upstream notice versions, ViceHook's generated native-name
interfaces derive from the GTA VI NativeDB distributed by ScriptHook VI,
`github.com/modpapi/scripthook-vi` (no longer online), source
`nativedb/db/1794606036/native_table_full.json`, commit `505c54a`.
Upstream identifies its copy as `data/natives-1794606036.json`, unchanged, and its
generated wrappers/name tables as adaptations. The database contributors' material
is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with
the [license text retained here](LICENSES/CC-BY-4.0.txt).

This independently authored adapter references only the documented interface names
`PLAYER::PLAYER_PED_ID` and `ENTITY::GET_ENTITY_COORDS`; no numeric native IDs,
database, lookup tables or generated wrappers are bundled or adapted here. This
attribution is retained for those API-name references and any applicable derivation;
it does not attribute the original journal implementation to NativeDB or ViceHook.
The CC license covers only rights the database contributors hold and grants no
rights over Rockstar/Take-Two game content, code, assets or trademarks.

## Development tools and distributions

Playwright/playwright-core 1.62.1 (Apache-2.0) and optional fsevents 2.3.2 (MIT)
are development dependencies fetched separately; their implementations are not
in source/Lua releases or CI evidence packages. Node.js, Python, Lua and Chromium
are separately installed execution/test tools, not shipped interpreters or loaders.
See the scoped [license inventory](docs/LICENSE_INVENTORY.md).

Every project package and assembled CI evidence ZIP retains this file, `LICENSE`
and `LICENSES/CC-BY-4.0.txt`, including nested source and Lua packages. Future
approved compiled project output must retain applicable notices and license texts
for any SDK-derived material it actually includes; it may not bundle ViceHook or
other runtime loaders. Previously retained CI artifacts predate these notices;
they are not retroactively changed or declared compliant by this file.
