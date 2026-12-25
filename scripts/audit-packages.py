#!/usr/bin/env python3
"""Audit approved source/Lua/evidence outputs, including nested CI archives."""
import argparse
import hashlib
import json
import pathlib
from package_policy import ROOT, audit_archive, source_paths

parser = argparse.ArgumentParser()
parser.add_argument("--archive")
parser.add_argument("--kind", choices=["source", "lua", "evidence", "actions"])
parser.add_argument("--tree", action="store_true")
parser.add_argument("--output")
args = parser.parse_args()
if args.tree:
    import subprocess
    files = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    source_paths([name for name in files if name])
    report = {"trackedAllowlistVerified": True}
elif args.archive:
    parser.error("--kind is required with --archive") if not args.kind else None
    path = pathlib.Path(args.archive)
    report = audit_archive(path, args.kind)
    report.update(archive=path.name, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
else:
    version = json.loads((ROOT / "package.json").read_text())["version"]
    report = {"archives": []}
    for suffix, kind in [("Public_Source", "source"), ("ViceHook_Lua", "lua")]:
        path = ROOT / f"artifacts/Leonida_Field_Journal_v{version}_{suffix}.zip"
        result = audit_archive(path, kind)
        result.update(archive=path.name, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
        report["archives"].append(result)
if args.output:
    pathlib.Path(args.output).write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report))
