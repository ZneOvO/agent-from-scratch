"""Read-only native display/process awareness audit. No display changes or input."""
import ctypes as c
from ctypes import wintypes as w
import json, sys
u=c.WinDLL('user32',use_last_error=True)
s=c.WinDLL('shcore',use_last_error=True)
k=c.WinDLL('kernel32',use_last_error=True)
u.SetThreadDpiAwarenessContext.argtypes=[w.HANDLE];u.SetThreadDpiAwarenessContext.restype=w.HANDLE
prior=u.SetThreadDpiAwarenessContext(w.HANDLE(-4))
class Monitor(c.Structure):
    _fields_=[('cbSize',w.DWORD),('rcMonitor',w.RECT),('rcWork',w.RECT),('dwFlags',w.DWORD),('szDevice',w.WCHAR*32)]
rows=[]
callback=c.WINFUNCTYPE(w.BOOL,w.HMONITOR,w.HDC,c.POINTER(w.RECT),w.LPARAM)
u.GetMonitorInfoW.argtypes=[w.HMONITOR,c.POINTER(Monitor)]
s.GetScaleFactorForMonitor.argtypes=[w.HMONITOR,c.POINTER(c.c_int)]
def monitor(handle,dc,rect,data):
    info=Monitor();info.cbSize=c.sizeof(info);u.GetMonitorInfoW(handle,c.byref(info));scale=c.c_int();result=s.GetScaleFactorForMonitor(handle,c.byref(scale))
    rows.append({'device':info.szDevice,'physicalBounds':[info.rcMonitor.left,info.rcMonitor.top,info.rcMonitor.right,info.rcMonitor.bottom],'scalePercent':scale.value,'scaleHresult':result});return True
u.EnumDisplayMonitors(None,None,callback(monitor),0)
report={'monitors':rows,'probeAwareness':'per-monitor-v2 for measurement only; target app unchanged','requestedScales':[100,125],'scaleSettingsChanged':False}
if len(sys.argv)>1:
    pid=int(sys.argv[1]);k.OpenProcess.argtypes=[w.DWORD,w.BOOL,w.DWORD];k.OpenProcess.restype=w.HANDLE
    handle=k.OpenProcess(0x1000,False,pid);aware=c.c_int();s.GetProcessDpiAwareness.argtypes=[w.HANDLE,c.POINTER(c.c_int)];hr=s.GetProcessDpiAwareness(handle,c.byref(aware));k.CloseHandle.argtypes=[w.HANDLE];k.CloseHandle(handle)
    report.update(pid=pid,processAwareness=aware.value,awarenessHresult=hr)
    windows=[]
    u.GetWindowDpiAwarenessContext.argtypes=[w.HWND];u.GetWindowDpiAwarenessContext.restype=w.HANDLE
    u.GetAwarenessFromDpiAwarenessContext.argtypes=[w.HANDLE];u.GetAwarenessFromDpiAwarenessContext.restype=c.c_int
    u.GetDpiForWindow.argtypes=[w.HWND];u.GetDpiForWindow.restype=w.UINT
    cb=c.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
    def enum(hwnd,param):
        owner=w.DWORD();u.GetWindowThreadProcessId(hwnd,c.byref(owner))
        if owner.value==pid:windows.append({'hwnd':int(hwnd),'visible':bool(u.IsWindowVisible(hwnd)),'dpi':u.GetDpiForWindow(hwnd),'awareness':u.GetAwarenessFromDpiAwarenessContext(u.GetWindowDpiAwarenessContext(hwnd))})
        return True
    u.GetWindowThreadProcessId.argtypes=[w.HWND,c.POINTER(w.DWORD)]
    u.IsWindowVisible.argtypes=[w.HWND];u.IsWindowVisible.restype=w.BOOL
    u.GetThreadDesktop.argtypes=[w.DWORD];u.GetThreadDesktop.restype=w.HANDLE
    k.GetCurrentThreadId.restype=w.DWORD
    u.EnumDesktopWindows.argtypes=[w.HANDLE,cb,w.LPARAM]
    u.EnumDesktopWindows(u.GetThreadDesktop(k.GetCurrentThreadId()),cb(enum),0);report['windows']=windows
u.SetThreadDpiAwarenessContext(prior)
print(json.dumps(report))
