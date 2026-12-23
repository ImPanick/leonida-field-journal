#!/usr/bin/env python3
"""Run original SDK fixtures with Lua 5.4; no game or SDK binary is required."""
import ctypes
import ctypes.util
import pathlib
import shutil
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent.parent
syntax = sys.argv[1:] == ["--syntax"]
files = sorted((root / "game").rglob("*.lua")) if syntax else [root / "tests/game-fixture.lua"]
lua = shutil.which("lua5.4")
if lua:
    if syntax:
        for file in files:
            subprocess.run([lua, "-e", "assert(loadfile('" + file.as_posix().replace("'", "\\'") + "'))"], check=True, cwd=root)
    else:
        subprocess.run([lua, str(files[0])], check=True, cwd=root)
    sys.exit(0)
library = ctypes.util.find_library("lua5.4")
if not library:
    sys.exit("Lua 5.4 is required: install lua5.4 (or its shared library), then retry.")
lib = ctypes.CDLL(library)
lib.luaL_newstate.restype = ctypes.c_void_p
lib.luaL_openlibs.argtypes = [ctypes.c_void_p]
lib.luaL_loadfilex.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_char_p]
lib.luaL_loadfilex.restype = ctypes.c_int
lib.lua_pcallk.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_ssize_t, ctypes.c_void_p]
lib.lua_pcallk.restype = ctypes.c_int
lib.lua_tolstring.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.POINTER(ctypes.c_size_t)]
lib.lua_tolstring.restype = ctypes.c_char_p
lib.lua_close.argtypes = [ctypes.c_void_p]
import os
os.chdir(root)
for file in files:
    state = lib.luaL_newstate()
    if not state:
        sys.exit("Lua state allocation failed")
    try:
        lib.luaL_openlibs(state)
        result = lib.luaL_loadfilex(state, str(file).encode(), b"t")
        if result == 0 and not syntax:
            result = lib.lua_pcallk(state, 0, 0, 0, 0, None)
        if result:
            message = lib.lua_tolstring(state, -1, None)
            sys.exit(message.decode(errors="replace") if message else "Lua fixture failed")
    finally:
        lib.lua_close(state)
if syntax:
    print(f"Compiled {len(files)} original Lua sources with the Lua 5.4 parser.")
