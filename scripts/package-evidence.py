#!/usr/bin/env python3
"""Assemble only reviewed CI files; audit the nested bytes before upload."""
import hashlib
import json
import pathlib
import shutil
import stat
import zipfile
from package_policy import ROOT, POLICY, NOTICES, audit_archive

version = json.loads((ROOT / "package.json").read_text())["version"]
out = ROOT / "artifacts"
required = [f"Leonida_Field_Journal_v{version}_Public_Source.zip", f"Leonida_Field_Journal_v{version}_ViceHook_Lua.zip", "game-manifest.json", "public-manifest.json", "package-audit.json"]
items = {name: out / name for name in required}
items.update({name: ROOT / name for name in NOTICES})
for name in POLICY["evidenceFiles"]:
    path = ROOT / name
    if path.exists():
        assert not path.is_symlink(), "Symlinked evidence is forbidden"
        items[name] = path
assert all((ROOT / name).is_file() for name in POLICY["requiredEvidenceFiles"]), "Missing required test reports"
archive = out / f"Leonida_Field_Journal_v{version}_Check_Evidence.zip"
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name, path in sorted(items.items()):
        info = zipfile.ZipInfo(name, (2000, 1, 1, 0, 0, 0));info.compress_type = zipfile.ZIP_DEFLATED;info.external_attr = (stat.S_IFREG | 0o644) << 16
        z.writestr(info, path.read_bytes())
report = audit_archive(archive, "evidence")
report.update(archive=archive.name, sha256=hashlib.sha256(archive.read_bytes()).hexdigest(), nativeRuntimeVerified=False)
upload = out / "ci-upload"
if upload.exists():
    shutil.rmtree(upload)
upload.mkdir()
shutil.copyfile(archive, upload / archive.name)
for name in NOTICES:
    target = upload / name;target.parent.mkdir(parents=True, exist_ok=True);shutil.copyfile(ROOT / name, target)
(upload / "ci-artifact-inventory.json").write_text(json.dumps(report, indent=2) + "\n")
assert sorted(str(p.relative_to(upload)) for p in upload.rglob('*') if p.is_file()) == sorted([archive.name,"ci-artifact-inventory.json",*NOTICES])
print(json.dumps({"uploadDirectory":str(upload),"evidenceSHA256":report["sha256"],"nestedArchivesAudited":len(report["nested"]),"rootAndNestedNotices":True,"gameRuntimeVerified":False}))
