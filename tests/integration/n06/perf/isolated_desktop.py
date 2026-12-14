"""Run a test process on a separate Windows desktop without switching desktops.

Environment helper only. No SendInput, foreground activation, or user-profile access.
References: Microsoft CreateDesktopW and STARTUPINFOW documentation.
"""
import argparse
import ctypes
from ctypes import wintypes as w
import json
from pathlib import Path
import re
import subprocess
import sys
import time

u = ctypes.WinDLL('user32', use_last_error=True)
k = ctypes.WinDLL('kernel32', use_last_error=True)
u.GetThreadDesktop.argtypes = [w.DWORD]
u.GetThreadDesktop.restype = w.HANDLE
k.GetCurrentThreadId.restype = w.DWORD
u.GetUserObjectInformationW.argtypes = [w.HANDLE, ctypes.c_int, w.LPVOID, w.DWORD, ctypes.POINTER(w.DWORD)]
u.GetUserObjectInformationW.restype = w.BOOL
u.OpenInputDesktop.argtypes = [w.DWORD, w.BOOL, w.DWORD]
u.OpenInputDesktop.restype = w.HANDLE
u.CloseDesktop.argtypes = [w.HANDLE]

def name_of(handle):
    buf = ctypes.create_unicode_buffer(256)
    needed = w.DWORD()
    if not u.GetUserObjectInformationW(handle, 2, buf, ctypes.sizeof(buf), ctypes.byref(needed)):
        raise ctypes.WinError(ctypes.get_last_error())
    return buf.value

def input_desktop():
    h = u.OpenInputDesktop(0, False, 0x0001)
    if not h:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return name_of(h)
    finally:
        u.CloseDesktop(h)

def child(config):
    spec = json.loads(config.read_text(encoding='utf-8-sig'))
    current = name_of(u.GetThreadDesktop(k.GetCurrentThreadId()))
    if current != spec['desktop'] or current == input_desktop():
        raise RuntimeError('Test process did not land on an isolated desktop')
    log = Path(spec['log'])
    log.parent.mkdir(parents=True, exist_ok=True)
    result = {'desktop': current, 'input_desktop_before': input_desktop(), 'command': spec['command'], 'cwd': spec['cwd']}
    started = time.monotonic()
    with log.open('w', encoding='utf-8') as output:
        proc = subprocess.Popen(spec['command'], cwd=spec['cwd'], stdout=output, stderr=subprocess.STDOUT, creationflags=0x08000000)
        try:
            result['exit_code'] = proc.wait(timeout=spec.get('timeout_seconds', 300))
        except subprocess.TimeoutExpired:
            subprocess.run(['taskkill.exe', '/PID', str(proc.pid), '/T', '/F'], capture_output=True, creationflags=0x08000000)
            proc.wait(timeout=10)
            result['exit_code'] = 124
            result['timed_out'] = True
    result['elapsed_seconds'] = time.monotonic() - started
    result['input_desktop_after'] = input_desktop()
    result['desktop_was_not_switched'] = result['input_desktop_before'] == result['input_desktop_after'] != current
    config.with_suffix('.result.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
    return result['exit_code']

class Startup(ctypes.Structure):
    _fields_ = [('cb',w.DWORD),('lpReserved',w.LPWSTR),('lpDesktop',w.LPWSTR),('lpTitle',w.LPWSTR),('dwX',w.DWORD),('dwY',w.DWORD),('dwXSize',w.DWORD),('dwYSize',w.DWORD),('dwXCountChars',w.DWORD),('dwYCountChars',w.DWORD),('dwFillAttribute',w.DWORD),('dwFlags',w.DWORD),('wShowWindow',w.WORD),('cbReserved2',w.WORD),('lpReserved2',w.LPBYTE),('hStdInput',w.HANDLE),('hStdOutput',w.HANDLE),('hStdError',w.HANDLE)]

class ProcessInfo(ctypes.Structure):
    _fields_ = [('hProcess',w.HANDLE),('hThread',w.HANDLE),('dwProcessId',w.DWORD),('dwThreadId',w.DWORD)]

def parent(config):
    spec = json.loads(config.read_text(encoding='utf-8-sig'))
    desktop = spec['desktop']
    if not re.fullmatch(r'codex-real-player-[a-z0-9-]+', desktop) or desktop == input_desktop():
        raise ValueError('Require a dedicated task desktop name')
    u.CreateDesktopW.argtypes = [w.LPCWSTR,w.LPCWSTR,w.LPVOID,w.DWORD,w.DWORD,w.LPVOID]
    u.CreateDesktopW.restype = w.HANDLE
    desk = u.CreateDesktopW(desktop, None, None, 0, 0x10000000, None)
    if not desk:
        raise ctypes.WinError(ctypes.get_last_error())
    info = ProcessInfo()
    try:
        start = Startup()
        start.cb = ctypes.sizeof(start)
        start.lpDesktop = 'winsta0\\' + desktop
        start.dwFlags = 0x00000080
        command = ctypes.create_unicode_buffer(subprocess.list2cmdline([sys.executable, str(Path(__file__).resolve()), '--child', str(config)]))
        k.CreateProcessW.argtypes = [w.LPCWSTR,w.LPWSTR,w.LPVOID,w.LPVOID,w.BOOL,w.DWORD,w.LPVOID,w.LPCWSTR,ctypes.POINTER(Startup),ctypes.POINTER(ProcessInfo)]
        k.CreateProcessW.restype = w.BOOL
        if not k.CreateProcessW(sys.executable,command,None,None,False,0x08000000,None,str(config.parent),ctypes.byref(start),ctypes.byref(info)):
            raise ctypes.WinError(ctypes.get_last_error())
        k.WaitForSingleObject.argtypes = [w.HANDLE,w.DWORD]
        k.WaitForSingleObject.restype = w.DWORD
        timeout = (spec.get('timeout_seconds',300)+30)*1000
        status = k.WaitForSingleObject(info.hProcess, timeout)
        if status != 0:
            subprocess.run(['taskkill.exe','/PID',str(info.dwProcessId),'/T','/F'],capture_output=True,creationflags=0x08000000)
            raise TimeoutError('Isolated test process watchdog expired')
        code = w.DWORD()
        k.GetExitCodeProcess.argtypes = [w.HANDLE,ctypes.POINTER(w.DWORD)]
        k.GetExitCodeProcess(info.hProcess,ctypes.byref(code))
        result_path = config.with_suffix('.result.json')
        if result_path.exists():
            print(result_path.read_text(encoding='utf-8'))
        return code.value
    finally:
        k.CloseHandle.argtypes = [w.HANDLE]
        if info.hThread:
            k.CloseHandle(info.hThread)
        if info.hProcess:
            k.CloseHandle(info.hProcess)
        u.CloseDesktop(desk)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--child', action='store_true')
    parser.add_argument('config', type=Path)
    args = parser.parse_args()
    raise SystemExit(child(args.config.resolve()) if args.child else parent(args.config.resolve()))
