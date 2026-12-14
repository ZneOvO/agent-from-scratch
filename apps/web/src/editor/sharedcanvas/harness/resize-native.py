"""Resize only the enumerated test launcher HWND on this non-input desktop; never activate."""
import ctypes, sys
from ctypes import wintypes as w
u = ctypes.WinDLL('user32', use_last_error=True)
k = ctypes.WinDLL('kernel32', use_last_error=True)
u.GetThreadDesktop.argtypes = [w.DWORD]; u.GetThreadDesktop.restype = w.HANDLE
u.OpenInputDesktop.argtypes = [w.DWORD, w.BOOL, w.DWORD]; u.OpenInputDesktop.restype = w.HANDLE
u.GetUserObjectInformationW.argtypes = [w.HANDLE, ctypes.c_int, w.LPVOID, w.DWORD, ctypes.POINTER(w.DWORD)]
def name(h):
    b = ctypes.create_unicode_buffer(256); size = w.DWORD()
    if not u.GetUserObjectInformationW(h, 2, b, ctypes.sizeof(b), ctypes.byref(size)): raise ctypes.WinError(ctypes.get_last_error())
    return b.value
input_h = u.OpenInputDesktop(0, False, 1)
assert name(input_h) != name(u.GetThreadDesktop(k.GetCurrentThreadId()))
u.CloseDesktop.argtypes = [w.HANDLE]; u.CloseDesktop(input_h)
pid, width, height = map(int, sys.argv[1:])
handles = []
callback = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
u.GetWindowThreadProcessId.argtypes = [w.HWND, ctypes.POINTER(w.DWORD)]
u.GetClassNameW.argtypes = [w.HWND, w.LPWSTR, ctypes.c_int]
u.GetWindowTextW.argtypes = [w.HWND, w.LPWSTR, ctypes.c_int]
@callback
def visit(hwnd, _):
    owner = w.DWORD(); u.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
    if owner.value == pid:
        cls = ctypes.create_unicode_buffer(256); title = ctypes.create_unicode_buffer(256)
        u.GetClassNameW(hwnd, cls, 256); u.GetWindowTextW(hwnd, title, 256)
        if cls.value.startswith('WindowsForms10.Window') and 'Agent' in title.value: handles.append(hwnd)
    return True
u.IsWindowVisible.argtypes = [w.HWND]; u.IsWindowVisible.restype = w.BOOL
u.EnumDesktopWindows.argtypes = [w.HANDLE, callback, w.LPARAM]
assert u.EnumDesktopWindows(u.GetThreadDesktop(k.GetCurrentThreadId()), visit, 0)
assert len(handles) == 1, handles
hwnd = handles[0]; outer = w.RECT(); client = w.RECT()
u.GetWindowRect.argtypes = [w.HWND, ctypes.POINTER(w.RECT)]; u.GetClientRect.argtypes = [w.HWND, ctypes.POINTER(w.RECT)]
u.GetWindowRect(hwnd, ctypes.byref(outer)); u.GetClientRect(hwnd, ctypes.byref(client))
u.SetWindowPos.argtypes = [w.HWND, w.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, w.UINT]
assert u.SetWindowPos(hwnd, None, 0, 0, width + outer.right - outer.left - client.right, height + outer.bottom - outer.top - client.bottom, 0x16)
print('Resized owned HWND without activation:', pid, width, height)
