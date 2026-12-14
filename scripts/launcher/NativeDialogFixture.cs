// Scoped fixture driver; instantiated only by an isolated DesktopSettings.Test host.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
namespace AgentLearningLauncher
{
    internal sealed class NativeDialogFixture : IDisposable
    {
        private readonly Timer timer = new Timer { Interval = 150 };
        private readonly IntPtr owner;
        private readonly string path;
        private readonly DesktopSettings settings;
        private int attempts;
        internal NativeDialogFixture(Form owner, string path, DesktopSettings settings)
        {
            if (!settings.Test) throw new InvalidOperationException("Test only.");
            this.owner = owner.Handle; this.path = path; this.settings = settings;
            timer.Tick += Tick; timer.Start();
        }
        private void Tick(object sender, EventArgs e)
        {
            if (++attempts > 60) { timer.Stop(); settings.Record("native-picker-driver-error", new { reason = "Owned filename/accept controls unavailable" }); return; }
            EnumWindows(delegate(IntPtr dialog, IntPtr unused) {
                uint pid; GetWindowThreadProcessId(dialog, out pid);
                if (pid == Process.GetCurrentProcess().Id && (attempts == 1 || attempts == 10)) settings.Record("native-picker-window", new { kind = Class(dialog), owner = GetWindow(dialog, 4).ToInt64(), expected = owner.ToInt64(), handle = dialog.ToInt64(), visible = IsWindowVisible(dialog) });
                if (pid != Process.GetCurrentProcess().Id || Class(dialog) != "#32770" || GetWindow(dialog, 4) != owner || !IsWindowVisible(dialog)) return true;
                var controls = new List<IntPtr>(); EnumChildWindows(dialog, delegate(IntPtr child, IntPtr arg) { controls.Add(child); return true; }, IntPtr.Zero);
                IntPtr edit = IntPtr.Zero, accept = IntPtr.Zero;
                var inventory = new List<object>();
                foreach (IntPtr child in controls)
                {
                    int id = GetDlgCtrlID(child); string name = Class(child);
                    if (path == null && id == 2 && name == "Button") {
                        timer.Stop(); settings.Record("native-picker-cancelled", new { ownedPid = pid });
                        SendMessage(child, 0x00F5, IntPtr.Zero, IntPtr.Zero); return false;
                    }
                    inventory.Add(new { id = id, kind = name });
                    if (id == 1 && name == "Button") accept = child;
                    if (name == "Edit" && (GetDlgCtrlID(GetParent(child)) == 1148 || GetDlgCtrlID(GetParent(GetParent(child))) == 1148)) edit = child;
                }
                if (attempts <= 10 || (edit != IntPtr.Zero && accept != IntPtr.Zero)) settings.Record("native-picker-controls", new { controls = inventory });
                if (edit == IntPtr.Zero || accept == IntPtr.Zero) return true;
                timer.Stop();
                SendMessageText(edit, 0x000C, IntPtr.Zero, path); // WM_SETTEXT, owned filename only
                settings.Record("native-picker-selected", new { ownedPid = pid, filenameSet = true });
                SendMessage(accept, 0x00F5, IntPtr.Zero, IntPtr.Zero); // BM_CLICK, owned accept only
                return false;
            }, IntPtr.Zero);
        }
        private static string Class(IntPtr window) { var text = new StringBuilder(256); GetClassName(window, text, text.Capacity); return text.ToString(); }
        public void Dispose() { timer.Dispose(); }
        private delegate bool EnumWindow(IntPtr window, IntPtr arg);
        [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindow callback, IntPtr arg);
        [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumWindow callback, IntPtr arg);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
        [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr window, uint command);
        [DllImport("user32.dll")] private static extern IntPtr GetParent(IntPtr window);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
        [DllImport("user32.dll")] private static extern int GetDlgCtrlID(IntPtr window);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder name, int length);
        [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageW")] private static extern IntPtr SendMessageText(IntPtr window, uint message, IntPtr wparam, string lparam);
        [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wparam, IntPtr lparam);
    }
}
