"""Closed package allowlists and recursive checks; no game/runtime inspection."""
from __future__ import annotations
import hashlib
import binascii
import io
import json
import pathlib
import re
import stat
import struct
import zipfile
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
POLICY = json.loads((ROOT / "scripts/package-policy.json").read_text())
NOTICES = ("LICENSE", "NOTICE.md", "LICENSES/CC-BY-4.0.txt")

def need(ok, message):
    if not ok:
        raise ValueError(message)

def safe_path(name):
    need(isinstance(name, str) and name and len(name) <= 240, "Invalid package path")
    need(not name.startswith(("/", "\\")) and "\\" not in name and ":" not in name, "Absolute or nonportable package path")
    parts = name.rstrip("/").split("/")
    need(all(x not in ("", ".", "..") and not x.startswith(".development") for x in parts), "Private/traversal package path")
    need(not any(ord(x) < 32 for x in name), "Control character in package path")
    return name

def executable(data):
    if data.startswith((b"\x7fELF", b"\xcf\xfa\xed\xfe", b"\xfe\xed\xfa\xcf", b"\xca\xfe\xba\xbe", b"\x00asm", b"\x1bLua")):
        return True
    if data.startswith(b"MZ") and len(data) >= 64:
        offset = struct.unpack_from("<I", data, 60)[0]
        return offset + 4 <= len(data) and data[offset:offset+4] == b"PE\0\0"
    return False

def screenshot(data):
    need(data.startswith(b"\x89PNG\r\n\x1a\n"), "Invalid screenshot signature")
    offset, seen_header, ended = 8, False, False
    while offset < len(data):
        need(offset+12 <= len(data), "Truncated screenshot chunk")
        length = struct.unpack_from(">I", data, offset)[0]
        kind = data[offset+4:offset+8];end = offset+12+length
        need(end <= len(data) and length <= 32_000_000, "Invalid screenshot chunk length")
        payload = data[offset+8:offset+8+length]
        need(struct.unpack_from(">I", data, offset+8+length)[0] == binascii.crc32(kind+payload)&0xffffffff, "Screenshot CRC mismatch")
        need(kind in {b"IHDR",b"IDAT",b"IEND",b"sRGB",b"gAMA",b"pHYs",b"PLTE",b"tRNS",b"cHRM",b"iCCP"}, "Unexpected screenshot metadata")
        if not seen_header:
            need(kind==b"IHDR" and length==13, "Missing screenshot header")
            width,height=struct.unpack_from(">II",payload)
            need(0<width<=20000 and 0<height<=20000 and width*height<=40_000_000,"Screenshot dimension budget exceeded")
            seen_header=True
        if kind==b"IEND":
            need(length==0 and end==len(data),"Trailing payload in screenshot")
            ended=True
        offset=end
    need(ended,"Missing screenshot end marker")

def validate_blob(name, data, policy=POLICY, evidence=False):
    basename = pathlib.PurePosixPath(name).name.casefold()
    need(basename not in {x.casefold() for x in policy["forbiddenNames"]}, "Forbidden game/SDK/runtime file: " + name)
    suffix = pathlib.PurePosixPath(name).suffix.casefold()
    is_binary = executable(data) or suffix in {".exe", ".dll", ".asi", ".so", ".dylib", ".luac", ".wasm"}
    if is_binary:
        approved = policy.get("approvedOwnedPluginOutputs", {}).get(name)
        need(approved is not None and approved.get("license") == "MIT" and approved.get("provenance") == "original project build", "Unapproved executable payload: " + name)
        need(approved.get("sha256") == hashlib.sha256(data).hexdigest() and all(x in approved.get("notices", []) for x in NOTICES), "Owned output lacks matching provenance/hash/notices")
        return
    need(suffix not in {".rpf", ".ytd", ".ydd", ".yft", ".rsc", ".rsc7", ".pak", ".pdb", ".db", ".sqlite", ".pem", ".key"}, "Forbidden file class: " + name)
    if evidence and suffix == ".png":
        need(name in policy["evidenceFiles"], "Unapproved screenshot evidence")
        screenshot(data)
        return
    need(b"\0" not in data, "Unexpected binary data: " + name)
    try:
        source = data.decode("utf-8")
    except UnicodeError as error:
        raise ValueError("Non-text package payload: " + name) from error
    need(not any(ord(c) < 32 and c not in "\t\n\r" for c in source), "Unexpected control bytes: " + name)
    if suffix == ".svg":
        need(not re.search(r"<!DOCTYPE|<!ENTITY|@import|@font-face|data:", source, re.I), "Unsafe SVG resource")
        tree = ET.fromstring(source)
        for node in tree.iter():
            need(node.tag.split("}")[-1] not in {"script", "foreignObject", "image", "iframe"}, "Unsafe SVG element")
            for key, value in node.attrib.items():
                need(not key.lower().startswith("on"), "SVG event handler")
                if key.split("}")[-1] in {"href", "src"}:
                    need(value.startswith("#"), "External SVG reference")
        for reference in re.findall(r"url\(([^)]+)\)", source):
            need(reference.strip(" '\"").startswith("#"), "External SVG resource")

def names_for(kind):
    version = json.loads((ROOT / "package.json").read_text())["version"]
    need(re.fullmatch(r"\d+\.\d+\.\d+", version) is not None, "Invalid package version")
    source = f"Leonida_Field_Journal_v{version}_Public_Source.zip"
    lua = f"Leonida_Field_Journal_v{version}_ViceHook_Lua.zip"
    evidence = f"Leonida_Field_Journal_v{version}_Check_Evidence.zip"
    if kind == "source":
        prefix = POLICY["sourcePrefix"]
        return {prefix + x for x in POLICY["sourceFiles"]}, {prefix + x for x in NOTICES}
    if kind == "lua":
        return set(POLICY["luaFiles"]), set(NOTICES)
    if kind == "evidence":
        return set(NOTICES) | {source, lua, "game-manifest.json", "public-manifest.json", "package-audit.json"} | set(POLICY["evidenceFiles"]), set(NOTICES) | {source, lua, "package-audit.json"} | set(POLICY["requiredEvidenceFiles"])
    if kind == "actions":
        return set(NOTICES) | {evidence, "ci-artifact-inventory.json"}, set(NOTICES) | {evidence, "ci-artifact-inventory.json"}
    raise ValueError("Unknown package kind")

def audit_archive(archive, kind, depth=0):
    need(depth <= 4, "Nested archive depth exceeded")
    allowed, required = names_for(kind)
    result = {"kind": kind, "files": [], "nested": []}
    with zipfile.ZipFile(archive) as z:
        entries = z.infolist()
        need(len(entries) <= 300, "Too many package entries")
        seen, files, total = set(), set(), 0
        for item in entries:
            name = safe_path(item.filename)
            need(name.casefold() not in seen, "Duplicate/case-colliding package path")
            seen.add(name.casefold())
            mode = item.external_attr >> 16
            need(not stat.S_ISLNK(mode) and (stat.S_IFMT(mode) in (0, stat.S_IFREG, stat.S_IFDIR)), "Link/device in package")
            if item.is_dir():
                need(any(p.startswith(name) for p in allowed), "Unexpected package directory")
                continue
            need(name in allowed, "Unreviewed package path: " + name)
            need(not item.flag_bits & 1, "Encrypted package entry")
            total += item.file_size
            need(item.file_size <= 32_000_000 and total <= 64_000_000, "Package size budget exceeded")
            data = z.read(item)
            files.add(name)
            if name.endswith(".zip"):
                nested_kind = "source" if name.endswith("_Public_Source.zip") else "lua" if name.endswith("_ViceHook_Lua.zip") else "evidence" if name.endswith("_Check_Evidence.zip") else None
                need(nested_kind is not None and kind in {"evidence", "actions"}, "Unexpected nested archive")
                result["nested"].append(audit_archive(io.BytesIO(data), nested_kind, depth+1))
            else:
                validate_blob(name, data, evidence=kind == "evidence")
            result["files"].append({"path": name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
        need(required <= files, "Required notices/evidence missing")
        if kind in {"source", "lua"}:
            need(files == allowed, "Incomplete source/Lua package")
        prefix = POLICY["sourcePrefix"] if kind == "source" else ""
        for notice in NOTICES:
            need(z.read(prefix + notice) == (ROOT / notice).read_bytes(), "Notice/license bytes differ from reviewed source")
            if kind=="lua":
                need(z.read("scripts/leonida-field-journal/"+notice)==(ROOT/notice).read_bytes(),"Installed mod notice/license bytes differ")
    return result

def source_paths(files):
    need(set(files) == set(POLICY["sourceFiles"]), "Tracked tree differs from the explicit package allowlist")
    for name in files:
        safe_path(name)
        path = ROOT / name
        need(path.is_file() and not path.is_symlink(), "Unexpected source entry")
        validate_blob(name, path.read_bytes())
