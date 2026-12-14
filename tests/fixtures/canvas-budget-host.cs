using System;
using System.Diagnostics;
using System.IO;
using System.Web.Script.Serialization;

// The production LocalService.cs is compiled unchanged with these isolated dependencies.
// This fixture checks its real ProcessStartInfo inheritance without opening any UI or port.
namespace AgentLearningLauncher
{
    internal static class Program
    {
        internal static JavaScriptSerializer Json { get { return new JavaScriptSerializer(); } }
        private static int Main(string[] args)
        {
            var settings = new DesktopSettings(args[0]);
            using (var service = new LocalService(settings))
            {
                try { service.StartAsync().GetAwaiter().GetResult(); }
                catch { /* The fixture child writes its inherited value, then exits before ready. */ }
                service.StopAsync().GetAwaiter().GetResult();
            }
            return File.Exists(Path.Combine(args[0], "env-seen.json")) ? 0 : 1;
        }
    }
    internal sealed class DesktopSettings
    {
        internal readonly string Root, PackageRoot, WorkspaceId = "53a1f0b4-bc9f-4392-b24f-b79d01ca1461", Token = "fixture-private-bootstrap-token-0000000000000", DataRoot;
        internal readonly bool Test = true;
        internal const string Origin = "http://127.0.0.1:3210";
        internal DesktopSettings(string root) { Root = root; PackageRoot = root; DataRoot = root; }
        internal string ReceiptKey() { return "fixture-private-receipt-key-000000000000000000"; }
    }
    internal sealed class OwnedJob : IDisposable
    {
        private Process process;
        internal void Assign(Process child) { process = child; }
        public void Dispose() { if (process != null && !process.HasExited) process.Kill(); }
    }
}
