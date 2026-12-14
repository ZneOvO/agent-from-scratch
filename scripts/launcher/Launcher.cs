using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Runtime.InteropServices;

namespace AgentLearningLauncher
{
    internal static class Program
    {
        internal const string Title = "从零开始的 Agent 学习";
        internal static JavaScriptSerializer Json { get { return new JavaScriptSerializer { MaxJsonLength = 1048576 }; } }
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();
        /** Pixels per logical pixel on the system (primary) display: 1.5 at 150% scaling. */
        internal static float Scale = 1F;
        [STAThread]
        private static int Main(string[] args)
        {
            // Without this Windows renders the window at 96 DPI and stretches the bitmap, so on a scaled
            // display every line of text is blurred. It must run before the first window exists. The executable
            // carries no manifest, so the declaration is made here. System awareness (not per-monitor) keeps
            // WinForms layout simple: a second display with another scale is stretched by Windows as before.
            try { SetProcessDPIAware(); using (var screen = System.Drawing.Graphics.FromHwnd(IntPtr.Zero)) Scale = Math.Max(1F, screen.DpiX / 96F); } catch (Exception) { Scale = 1F; }
            DesktopSettings settings = null;
            bool testRequested = Array.Exists(args, arg => arg.StartsWith("--desktop-test=", StringComparison.Ordinal));
            try
            {
                settings = new DesktopSettings(args);
                string identity = "Local\\AgentLearning.Desktop.v2." + settings.UserIdentity + "." + settings.ProfileName;
                using (var reopen = new EventWaitHandle(false, EventResetMode.AutoReset, identity + ".open"))
                {
                    bool first;
                    using (var single = new Mutex(true, identity, out first))
                    {
                        if (!first) { reopen.Set(); return 0; }
                        try
                        {
                            Application.EnableVisualStyles();
                            Application.SetCompatibleTextRenderingDefault(false);
                            using (var window = new DesktopWindow(settings, reopen)) Application.Run(window);
                            return Environment.ExitCode;
                        }
                        finally { single.ReleaseMutex(); }
                    }
                }
            }
            catch (Exception error)
            {
                if (settings != null && settings.Test) settings.Record("fatal", new { message = error.Message });
                else if (!testRequested) MessageBox.Show(error.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }
    }

    // Closing this handle terminates only the child processes assigned to it.
    // Windows also closes it when the launcher crashes or is ended in Task Manager.
    internal sealed class OwnedJob : IDisposable
    {
        private IntPtr handle;
        internal OwnedJob()
        {
            handle = CreateJobObject(IntPtr.Zero, null);
            if (handle == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
            var limits = new ExtendedLimits();
            limits.Basic.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
            int size = Marshal.SizeOf(typeof(ExtendedLimits));
            IntPtr memory = Marshal.AllocHGlobal(size);
            try
            {
                Marshal.StructureToPtr(limits, memory, false);
                if (!SetInformationJobObject(handle, 9, memory, (uint)size)) { Dispose(); throw new System.ComponentModel.Win32Exception(); }
            }
            finally { Marshal.FreeHGlobal(memory); }
        }
        internal void Assign(Process process)
        {
            if (!AssignProcessToJobObject(handle, process.Handle)) throw new System.ComponentModel.Win32Exception();
        }
        public void Dispose() { if (handle != IntPtr.Zero) { CloseHandle(handle); handle = IntPtr.Zero; } }
        [StructLayout(LayoutKind.Sequential)] private struct BasicLimits
        {
            internal long PerProcessUserTimeLimit, PerJobUserTimeLimit;
            internal uint LimitFlags;
            internal UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
            internal uint ActiveProcessLimit;
            internal UIntPtr Affinity;
            internal uint PriorityClass, SchedulingClass;
        }
        [StructLayout(LayoutKind.Sequential)] private struct IoCounters { internal ulong ReadOperationCount, WriteOperationCount, OtherOperationCount, ReadTransferCount, WriteTransferCount, OtherTransferCount; }
        [StructLayout(LayoutKind.Sequential)] private struct ExtendedLimits
        {
            internal BasicLimits Basic;
            internal IoCounters Io;
            internal UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
        }
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] private static extern IntPtr CreateJobObject(IntPtr attributes, string name);
        [DllImport("kernel32.dll", SetLastError = true)] private static extern bool SetInformationJobObject(IntPtr job, int informationClass, IntPtr information, uint length);
        [DllImport("kernel32.dll", SetLastError = true)] private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
        [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
    }
}
