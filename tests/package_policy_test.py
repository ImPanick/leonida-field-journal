"""Synthetic archive fixtures; never consumes a game or external runtime."""
import copy
import hashlib
import io
import json
import pathlib
import stat
import struct
import sys
import unittest
import zipfile
import zlib
import binascii

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from package_policy import POLICY, NOTICES, audit_archive, names_for, validate_blob

def archive(items):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        for name, value in items.items():
            z.writestr(name, value)
    buffer.seek(0)
    return buffer

def lua_items():
    return {name: (ROOT / source).read_bytes() for name, source in POLICY["luaFiles"].items()}

def png():
    def chunk(kind,payload):return struct.pack('>I',len(payload))+kind+payload+struct.pack('>I',binascii.crc32(kind+payload)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',1,1,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b'\x00\0\0\0'))+chunk(b'IEND',b'')

def evidence_items():
    version = json.loads((ROOT / "package.json").read_text())["version"]
    items = {name: (ROOT / name).read_bytes() for name in NOTICES}
    items[f"Leonida_Field_Journal_v{version}_Public_Source.zip"] = archive({POLICY["sourcePrefix"] + name: (ROOT / name).read_bytes() for name in POLICY["sourceFiles"]}).getvalue()
    items[f"Leonida_Field_Journal_v{version}_ViceHook_Lua.zip"] = archive(lua_items()).getvalue()
    items["package-audit.json"] = b'{}'
    for name in POLICY["requiredEvidenceFiles"]:
        items[name] = b'{"passed":true}' if name.endswith('.json') else b'Synthetic test log\n'
    return items

class PackagePolicyTests(unittest.TestCase):
    def test_readme_footer_and_original_license_stay_scoped(self):
        readme=(ROOT/'README.md').read_text()
        self.assertEqual(readme.count(POLICY['legalFooter']),1)
        self.assertEqual([line for line in readme.splitlines() if line.startswith('## ')],['## What is it?','## What does it do?','## How to use it in the game?','## How to install it?'])
        self.assertIn('Copyright (c) 2026 ImPanick',(ROOT/'LICENSE').read_text())
        self.assertIn('does not relicense third-party material',(ROOT/'NOTICE.md').read_text())

    def test_complete_original_lua_distribution_has_notices(self):
        report = audit_archive(archive(lua_items()), "lua")
        self.assertTrue(set(NOTICES) <= {x["path"] for x in report["files"]})

    def test_source_and_nested_evidence_are_checked(self):
        report = audit_archive(archive(evidence_items()), "evidence")
        self.assertEqual({x["kind"] for x in report["nested"]}, {"source", "lua"})

    def test_actual_actions_wrapper_shape_is_closed(self):
        version = json.loads((ROOT / "package.json").read_text())["version"]
        items = {name: (ROOT / name).read_bytes() for name in NOTICES}
        items[f"Leonida_Field_Journal_v{version}_Check_Evidence.zip"] = archive(evidence_items()).getvalue()
        items["ci-artifact-inventory.json"] = b'{}'
        self.assertEqual(audit_archive(archive(items), "actions")["nested"][0]["kind"], "evidence")

    def test_notice_license_and_cc_terms_are_mandatory(self):
        for name in NOTICES:
            with self.subTest(name=name):
                items=lua_items();del items[name]
                with self.assertRaises(ValueError):audit_archive(archive(items), "lua")

    def test_notice_bytes_must_match_reviewed_source(self):
        items=lua_items();items["NOTICE.md"]=b'No attribution'
        with self.assertRaises(ValueError):audit_archive(archive(items), "lua")

    def test_extra_loader_or_game_file_is_rejected(self):
        for name in ["ViceHook.dll","scripts/leonida-field-journal/ViceLua.asi","game_scarlett_master.exe","scripts/leonida-field-journal/map.rpf",".development/notes.md"]:
            with self.subTest(name=name):
                items=lua_items();items[name]=b'forbidden fixture'
                with self.assertRaises(ValueError):audit_archive(archive(items), "lua")

    def test_traversal_absolute_and_windows_paths_are_rejected(self):
        for name in ["../NOTICE.md","/NOTICE.md","C:/NOTICE.md","scripts\\NOTICE.md"]:
            items=lua_items();items[name]=b'fixture'
            with self.assertRaises(ValueError):audit_archive(archive(items), "lua")

    def test_symlink_cannot_enter_package(self):
        buffer=io.BytesIO()
        with zipfile.ZipFile(buffer,"w") as z:
            for name,data in lua_items().items():
                info=zipfile.ZipInfo(name);info.external_attr=(stat.S_IFLNK|0o777)<<16;z.writestr(info,data)
        buffer.seek(0)
        with self.assertRaises(ValueError):audit_archive(buffer,"lua")

    def test_case_colliding_entries_are_rejected(self):
        items=lua_items();items["notice.md"]=items["NOTICE.md"]
        with self.assertRaises(ValueError):audit_archive(archive(items),"lua")

    def test_binary_disguised_as_owned_source_is_rejected(self):
        items=lua_items();items["scripts/leonida-field-journal/journal_core.lua"]=b'\x7fELF'+b'\0'*80
        with self.assertRaises(ValueError):audit_archive(archive(items),"lua")

    def test_nested_runtime_cannot_hide_inside_ci_zip(self):
        items=evidence_items();version=json.loads((ROOT/'package.json').read_text())["version"]
        nested=lua_items();nested["ViceHook.dll"]=b'MZ'+b'\0'*80
        items[f"Leonida_Field_Journal_v{version}_ViceHook_Lua.zip"]=archive(nested).getvalue()
        with self.assertRaises(ValueError):audit_archive(archive(items),"evidence")

    def test_only_owned_known_screenshot_paths_are_accepted(self):
        validate_blob("test-results/regression/journal-desktop.png",png(),evidence=True)
        with self.assertRaises(ValueError):validate_blob("test-results/game-screenshot.png",png(),evidence=True)
        with self.assertRaises(ValueError):validate_blob("test-results/regression/journal-desktop.png",png()+b'MZ hidden payload',evidence=True)

    def test_external_svg_resources_are_rejected(self):
        for payload in [b'<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>',b'<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.invalid/x.png"/></svg>']:
            with self.assertRaises(ValueError):validate_blob("assets/banner.svg",payload)

    def test_owned_plugin_is_not_misclassified_as_runtime_loader(self):
        # Non-executable synthetic PE-shaped bytes exercise classification only.
        data=bytearray(100);data[:2]=b'MZ';struct.pack_into('<I',data,60,64);data[64:68]=b'PE\0\0';data=bytes(data)
        path="plugins/leonida-field-journal.asi";policy=copy.deepcopy(POLICY)
        policy['approvedOwnedPluginOutputs'][path]={'license':'MIT','provenance':'original project build','sha256':hashlib.sha256(data).hexdigest(),'notices':list(NOTICES)}
        validate_blob(path,data,policy=policy)
        with self.assertRaises(ValueError):validate_blob(path,data)
        policy['approvedOwnedPluginOutputs']['ViceHook.dll']=policy['approvedOwnedPluginOutputs'][path]
        with self.assertRaises(ValueError):validate_blob('ViceHook.dll',data,policy=policy)

    def test_plain_lua_identifier_is_not_a_binary_false_positive(self):
        validate_blob("scripts/leonida-field-journal/journal_core.lua",b'MZ = "ordinary text"\n')

if __name__ == "__main__":unittest.main()
