#!/usr/bin/env python3
"""Deterministic original Lua package; deliberately excludes any SDK/game binary."""
import hashlib
import json
import pathlib
import stat
import subprocess
import zipfile

root = pathlib.Path(__file__).resolve().parent.parent
subprocess.run(["python3", str(root / "scripts/test-game.py"), "--syntax"], cwd=root, check=True)
version = json.loads((root / "package.json").read_text())["version"]
base = root / "game/vicehook/scripts/leonida-field-journal"
expected = {"main.lua", "journal_core.lua", "vicehook_adapter.lua", "manifest.ini"}
assert {p.name for p in base.iterdir()} == expected, "Unexpected file in distributable mod folder"
assert f"version = {version}\n" in (base / "manifest.ini").read_text()
items = [("scripts/leonida-field-journal/" + name, base / name) for name in sorted(expected)]
items += [("LICENSE", root / "LICENSE"), ("INSTALL.md", root / "docs/game-adapter.md")]
out = root / "artifacts"
out.mkdir(exist_ok=True)
archive = out / f"Leonida_Field_Journal_v{version}_ViceHook_Lua.zip"
with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name, source in items:
        assert source.is_file() and not source.is_symlink(), "Unexpected package input"
        info = zipfile.ZipInfo(name, (2000, 1, 1, 0, 0, 0))
        info.external_attr = (stat.S_IFREG | 0o644) << 16
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, source.read_bytes())
report = {"archive": archive.name, "sha256": hashlib.sha256(archive.read_bytes()).hexdigest(), "bytes": archive.stat().st_size, "entries": [name for name, _ in items], "sdkBinariesIncluded": False, "gameRuntimeValidated": False}
(out / "game-manifest.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report))
