#!/usr/bin/env python3
"""Exercise clean package extraction and main.lua without installing into a game."""
import hashlib
import json
import os
import pathlib
import subprocess
import tempfile
import zipfile
import shutil
from package_policy import POLICY, NOTICES, audit_archive

root = pathlib.Path(__file__).resolve().parent.parent
def build():
    subprocess.run(["python3", "scripts/build-game.py"], cwd=root, check=True, stdout=subprocess.DEVNULL)
    return json.loads((root / "artifacts/game-manifest.json").read_text())
first=build()
second=build()
assert first["sha256"] == second["sha256"], "Package is not deterministic"
audit_archive(root / "artifacts" / first["archive"],"lua")
with tempfile.TemporaryDirectory(prefix="lfj-mod-package-") as temporary:
    dest=pathlib.Path(temporary)
    install=dest / "synthetic-framework"
    install.mkdir();framework_notice=install / "NOTICE.md";framework_notice.write_text("synthetic independently installed framework notice")
    foreign=install / "scripts/foreign-fixture"
    foreign.mkdir(parents=True)
    sentinel=foreign / "owned.txt"
    sentinel.write_text("untouched synthetic foreign data")
    with zipfile.ZipFile(root / "artifacts" / first["archive"]) as archive:
        assert sorted(archive.namelist())==sorted(first["entries"])
        for name in archive.namelist():
            assert not name.startswith("/") and ".." not in pathlib.PurePosixPath(name).parts
            assert name in POLICY["luaFiles"]
        archive.extractall(dest)
    for name in NOTICES:assert (dest/name).read_bytes()==(root/name).read_bytes()
    staged=dest / "scripts/leonida-field-journal"
    mod=install / "scripts/leonida-field-journal"
    shutil.copytree(staged,mod)
    for name in NOTICES:assert (mod/name).read_bytes()==(root/name).read_bytes()
    env={**os.environ,"LFJ_MOD_DIR":str(mod)}
    subprocess.run(["python3","scripts/test-game.py"],cwd=root,env=env,check=True)
    # A code-only update retains the user's own journal, which is never in the ZIP.
    user=mod / "journal.json"
    user.write_text("synthetic user sentinel")
    with zipfile.ZipFile(root / "artifacts" / first["archive"]) as archive:
        archive.extractall(dest)
    shutil.copytree(staged,mod,dirs_exist_ok=True)
    assert user.read_text()=="synthetic user sentinel"
    # Code removal touches only the known package entries, not user or foreign files.
    for name in first["entries"]:
        if name.startswith("scripts/leonida-field-journal/"):
            (install / name).unlink()
    assert user.read_text()=="synthetic user sentinel" and sentinel.read_text()=="untouched synthetic foreign data" and framework_notice.read_text()=="synthetic independently installed framework notice"
print(json.dumps({"deterministic":True,"cleanExtractEntryPointPassed":True,"codeUpdateKeptUserJournal":True,"codeRemovalKeptUserAndForeignFiles":True,"nativeRuntimeTested":False,"packageSha256":first["sha256"]}))
