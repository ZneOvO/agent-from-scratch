"""Minimize/restore only the task PID on the existing isolated desktop."""
import ctypes
from ctypes import wintypes as w
from pathlib import Path
import runpy
import sys

action = sys.argv[2]
sys.argv = [sys.argv[0], sys.argv[1]]
ns = runpy.run_path(str(Path(__file__).parents[1] / 'canvas-g01' / 'dpi.py'))
u, handle = ns['u'], ns['h']
u.ShowWindow.argtypes = [w.HWND, ctypes.c_int]
u.ShowWindow(handle, 6 if action == 'minimize' else 9)
u.IsIconic.argtypes = [w.HWND]
u.IsIconic.restype = w.BOOL
import json
print(json.dumps({'action': action, 'isIconic': bool(u.IsIconic(handle)), 'isWindowVisible': bool(u.IsWindowVisible(handle)), 'desktop': ns['result']['desktop'], 'inputDesktop': ns['result']['inputDesktop']}))
