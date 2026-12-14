"""Inspect/resize only this test PID on the already isolated Windows desktop."""
import ctypes, json, sys, platform
from ctypes import wintypes as w
u=ctypes.WinDLL('user32',use_last_error=True)
k=ctypes.WinDLL('kernel32',use_last_error=True)
s=ctypes.WinDLL('shcore',use_last_error=True)
u.GetThreadDesktop.argtypes=[w.DWORD];u.GetThreadDesktop.restype=w.HANDLE
u.OpenInputDesktop.argtypes=[w.DWORD,w.BOOL,w.DWORD];u.OpenInputDesktop.restype=w.HANDLE
u.CloseDesktop.argtypes=[w.HANDLE]
u.GetUserObjectInformationW.argtypes=[w.HANDLE,ctypes.c_int,w.LPVOID,w.DWORD,ctypes.POINTER(w.DWORD)]
def name(h):
    b=ctypes.create_unicode_buffer(256);needed=w.DWORD()
    assert u.GetUserObjectInformationW(h,2,b,ctypes.sizeof(b),ctypes.byref(needed))
    return b.value
desk=u.GetThreadDesktop(k.GetCurrentThreadId());inp=u.OpenInputDesktop(0,False,1)
assert name(desk)!=name(inp)
result={'os':platform.platform(),'desktop':name(desk),'inputDesktop':name(inp)}
u.CloseDesktop(inp)
pid=int(sys.argv[1]);handles=[];callback=ctypes.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
u.GetWindowThreadProcessId.argtypes=[w.HWND,ctypes.POINTER(w.DWORD)]
u.GetClassNameW.argtypes=[w.HWND,w.LPWSTR,ctypes.c_int]
u.GetWindowTextW.argtypes=[w.HWND,w.LPWSTR,ctypes.c_int]
@callback
def visit(h,_):
    owner=w.DWORD();u.GetWindowThreadProcessId(h,ctypes.byref(owner))
    if owner.value==pid:
        c=ctypes.create_unicode_buffer(256);t=ctypes.create_unicode_buffer(256)
        u.GetClassNameW(h,c,256);u.GetWindowTextW(h,t,256)
        if c.value.startswith('WindowsForms10.Window') and 'Agent' in t.value:handles.append(h)
    return True
u.EnumDesktopWindows.argtypes=[w.HANDLE,callback,w.LPARAM]
assert u.EnumDesktopWindows(desk,visit,0) and len(handles)==1
h=handles[0]
u.IsWindowVisible.argtypes=[w.HWND];u.IsWindowVisible.restype=w.BOOL
result['windowVisible']=bool(u.IsWindowVisible(h))
u.GetWindowRect.argtypes=[w.HWND,ctypes.POINTER(w.RECT)]
u.GetClientRect.argtypes=[w.HWND,ctypes.POINTER(w.RECT)]
u.ClientToScreen.argtypes=[w.HWND,ctypes.POINTER(w.POINT)]
def rects():
    outer=w.RECT();client=w.RECT();u.GetWindowRect(h,ctypes.byref(outer));u.GetClientRect(h,ctypes.byref(client))
    a=w.POINT(0,0);b=w.POINT(client.right,client.bottom);u.ClientToScreen(h,ctypes.byref(a));u.ClientToScreen(h,ctypes.byref(b))
    return {'window':{'x':outer.left,'y':outer.top,'width':outer.right-outer.left,'height':outer.bottom-outer.top},'client':{'width':client.right,'height':client.bottom},'clientScreenCorners':[[a.x,a.y],[b.x,b.y]]}
u.SetThreadDpiAwarenessContext.argtypes=[w.HANDLE];u.SetThreadDpiAwarenessContext.restype=w.HANDLE
if len(sys.argv)>=4 and sys.argv[2].isdigit():
    before_resize=u.SetThreadDpiAwarenessContext(ctypes.c_void_p(-4)) if '--physical' in sys.argv else None
    width,height=map(int,sys.argv[2:4]);r=rects()
    u.SetWindowPos.argtypes=[w.HWND,w.HWND,ctypes.c_int,ctypes.c_int,ctypes.c_int,ctypes.c_int,w.UINT]
    assert u.SetWindowPos(h,None,0,0,width+r['window']['width']-r['client']['width'],height+r['window']['height']-r['client']['height'],0x16)
    if before_resize:u.SetThreadDpiAwarenessContext(before_resize)
    result['requestedClient']={'width':width,'height':height,'coordinateSpace':'physical' if '--physical' in sys.argv else 'logical'}
result['logicalUnawareCaller']=rects()
k.OpenProcess.argtypes=[w.DWORD,w.BOOL,w.DWORD];k.OpenProcess.restype=w.HANDLE
k.CloseHandle.argtypes=[w.HANDLE]
ph=k.OpenProcess(0x1000,False,pid);aw=ctypes.c_int();s.GetProcessDpiAwareness.argtypes=[w.HANDLE,ctypes.POINTER(ctypes.c_int)]
assert s.GetProcessDpiAwareness(ph,ctypes.byref(aw))==0;k.CloseHandle(ph)
result['processDpiAwareness']=aw.value
u.GetWindowDpiAwarenessContext.argtypes=[w.HWND];u.GetWindowDpiAwarenessContext.restype=w.HANDLE
u.GetAwarenessFromDpiAwarenessContext.argtypes=[w.HANDLE];u.GetAwarenessFromDpiAwarenessContext.restype=ctypes.c_int
result['windowDpiAwareness']=u.GetAwarenessFromDpiAwarenessContext(u.GetWindowDpiAwarenessContext(h))
u.GetDpiForWindow.argtypes=[w.HWND];u.GetDpiForWindow.restype=w.UINT
result['windowDpi']=u.GetDpiForWindow(h)
u.SetThreadDpiAwarenessContext.argtypes=[w.HANDLE];u.SetThreadDpiAwarenessContext.restype=w.HANDLE
old=u.SetThreadDpiAwarenessContext(ctypes.c_void_p(-4))
result['perMonitorAwareCaller']=rects()
u.MonitorFromWindow.argtypes=[w.HWND,w.DWORD];u.MonitorFromWindow.restype=w.HANDLE
mon=u.MonitorFromWindow(h,2);scale=ctypes.c_int();s.GetScaleFactorForMonitor.argtypes=[w.HANDLE,ctypes.POINTER(ctypes.c_int)]
result['monitorScaleResult']=s.GetScaleFactorForMonitor(mon,ctypes.byref(scale));result['monitorScalePercent']=scale.value
x=w.UINT();y=w.UINT();s.GetDpiForMonitor.argtypes=[w.HANDLE,ctypes.c_int,ctypes.POINTER(w.UINT),ctypes.POINTER(w.UINT)]
result['monitorEffectiveDpiResult']=s.GetDpiForMonitor(mon,0,ctypes.byref(x),ctypes.byref(y));result['monitorEffectiveDpi']=[x.value,y.value]
if '--capture' in sys.argv:
    from PIL import Image
    path=sys.argv[sys.argv.index('--capture')+1]
    g=ctypes.WinDLL('gdi32',use_last_error=True)
    u.GetDC.argtypes=[w.HWND];u.GetDC.restype=w.HDC
    u.ReleaseDC.argtypes=[w.HWND,w.HDC]
    u.PrintWindow.argtypes=[w.HWND,w.HDC,w.UINT]
    g.CreateCompatibleDC.argtypes=[w.HDC];g.CreateCompatibleDC.restype=w.HDC
    g.CreateCompatibleBitmap.argtypes=[w.HDC,ctypes.c_int,ctypes.c_int];g.CreateCompatibleBitmap.restype=w.HANDLE
    g.SelectObject.argtypes=[w.HDC,w.HANDLE];g.SelectObject.restype=w.HANDLE
    g.DeleteObject.argtypes=[w.HANDLE];g.DeleteDC.argtypes=[w.HDC]
    class Header(ctypes.Structure):
        _fields_=[('size',w.DWORD),('width',w.LONG),('height',w.LONG),('planes',w.WORD),('bits',w.WORD),('compression',w.DWORD),('imageSize',w.DWORD),('xppm',w.LONG),('yppm',w.LONG),('used',w.DWORD),('important',w.DWORD)]
    width=result['perMonitorAwareCaller']['client']['width'];height=result['perMonitorAwareCaller']['client']['height']
    dc=u.GetDC(h);mem=g.CreateCompatibleDC(dc);bitmap=g.CreateCompatibleBitmap(dc,width,height);previous=g.SelectObject(mem,bitmap)
    try:
        assert u.PrintWindow(h,mem,3)
        header=Header(ctypes.sizeof(Header),width,-height,1,32,0,0,0,0,0,0)
        buffer=ctypes.create_string_buffer(width*height*4)
        g.GetDIBits.argtypes=[w.HDC,w.HANDLE,w.UINT,w.UINT,w.LPVOID,w.LPVOID,w.UINT]
        assert g.GetDIBits(mem,bitmap,0,height,buffer,ctypes.byref(header),0)==height
        pixels=Image.frombuffer('RGB',(width,height),buffer.raw,'raw','BGRX',0,1)
        pixels.save(path)
        result['physicalCaptureHasPixels']=pixels.getbbox() is not None
        result['physicalClientCapture']=path
    finally:g.SelectObject(mem,previous);g.DeleteObject(bitmap);g.DeleteDC(mem);u.ReleaseDC(h,dc)
u.SetThreadDpiAwarenessContext(old)
print(json.dumps(result))
