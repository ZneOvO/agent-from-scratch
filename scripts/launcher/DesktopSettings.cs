using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;

namespace AgentLearningLauncher
{
    internal sealed class DesktopSettings
    {
        internal readonly bool Test;
        internal readonly string ProfileName, Root, DataRoot, ProfileRoot, ConnectionRoot, WorkspaceId, UserIdentity, Token;
        internal readonly int DebugPort;
        internal const string Origin = "http://127.0.0.1:3210";
        internal readonly string PackageRoot = Path.GetFullPath(AppDomain.CurrentDomain.BaseDirectory);
        internal DesktopSettings(string[] args)
        {
            ProfileName = "production";
            foreach (string arg in args)
            {
                if (arg.StartsWith("--desktop-test=", StringComparison.Ordinal))
                {
                    ProfileName = arg.Substring(15);
                    if (!Regex.IsMatch(ProfileName, "^[a-z0-9][a-z0-9-]{0,63}$")) throw new ArgumentException("Invalid isolated test profile.");
                    Test = true;
                }
            }
            foreach (string arg in args)
                if (arg.StartsWith("--test-cdp=", StringComparison.Ordinal))
                {
                    int port;
                    if (!Test || !Int32.TryParse(arg.Substring(11), out port) || port < 1024 || port > 65535) throw new ArgumentException("CDP requires an explicit isolated test profile and valid port.");
                    DebugPort = port;
                }
            if (Test)
            {
                IntPtr current = GetThreadDesktop(GetCurrentThreadId()), input = OpenInputDesktop(0, false, 1);
                try { if (input == IntPtr.Zero || DesktopName(current) == DesktopName(input)) throw new InvalidOperationException("Native test mode must run on a separate Windows desktop; use isolated_desktop.py."); }
                finally { if (input != IntPtr.Zero) CloseDesktop(input); }
            }
            if (PackageRoot.StartsWith(@"\\") || new DriveInfo(Path.GetPathRoot(PackageRoot)).DriveType == DriveType.Network)
                throw new InvalidOperationException("请将完整 ZIP 解压到本地磁盘；不支持网络或 UNC 路径。");
            // Reject inherited switches that can replace the runtime/profile or disable sandboxing.
            foreach (string variable in new[] { "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", "WEBVIEW2_USER_DATA_FOLDER", "WEBVIEW2_RELEASE_CHANNEL_PREFERENCE", "WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER" })
                Environment.SetEnvironmentVariable(variable, null);
            Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AgentLearningDesktop");
            if (Test) Root = Path.Combine(Root, "tests", ProfileName);
            DataRoot = Path.Combine(Root, "data-v2"); ProfileRoot = Path.Combine(Root, "profile-v2"); ConnectionRoot = Path.Combine(Root, "connections");
            Directory.CreateDirectory(DataRoot); Directory.CreateDirectory(ConnectionRoot);
            string identityPath = Path.Combine(DataRoot, "workspace-id.txt");
            using (var identityLock = new System.Threading.Mutex(false, "Local\\AgentLearning.WorkspaceInit." + WindowsIdentity.GetCurrent().User.Value + "." + ProfileName))
            {
                try { try { identityLock.WaitOne(); } catch (System.Threading.AbandonedMutexException) { }
                    if (!File.Exists(identityPath)) AtomicWrite(identityPath, Encoding.UTF8.GetBytes(Guid.NewGuid().ToString("D")));
                } finally { identityLock.ReleaseMutex(); }
            }
            WorkspaceId = File.ReadAllText(identityPath).Trim();
            Guid parsed; if (!Guid.TryParse(WorkspaceId, out parsed)) throw new InvalidOperationException("本地 workspace identity 损坏；请保留数据目录并联系支持。");
            UserIdentity = WindowsIdentity.GetCurrent().User.Value;
            Token = RandomSecret();
        }
        private static string DesktopName(IntPtr desktop)
        {
            var buffer = new StringBuilder(256); uint needed;
            if (!GetUserObjectInformation(desktop, 2, buffer, 512, out needed)) throw new System.ComponentModel.Win32Exception();
            return buffer.ToString();
        }
        [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr GetThreadDesktop(uint id);
        [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
        [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
        [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] private static extern bool GetUserObjectInformation(IntPtr handle, int index, StringBuilder data, uint length, out uint needed);
        [DllImport("user32.dll")] private static extern bool CloseDesktop(IntPtr desktop);
        internal static string RandomSecret()
        {
            byte[] value = new byte[32]; using (var random = RandomNumberGenerator.Create()) random.GetBytes(value);
            return Convert.ToBase64String(value);
        }
        internal static void AtomicWrite(string path, byte[] bytes)
        {
            string temp = path + ".pending-" + Guid.NewGuid().ToString("N");
            try
            {
                using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None)) { stream.Write(bytes, 0, bytes.Length); stream.Flush(true); }
                if (File.Exists(path)) File.Replace(temp, path, null); else File.Move(temp, path);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        internal string ReceiptKey()
        {
            string path = Path.Combine(DataRoot, "receipt-key.dpapi");
            if (!File.Exists(path))
            {
                foreach (string existing in Directory.GetFiles(DataRoot, "*", SearchOption.AllDirectories))
                    if (!String.Equals(existing, Path.Combine(DataRoot, "workspace-id.txt"), StringComparison.OrdinalIgnoreCase))
                        throw new InvalidOperationException("本地证据验证密钥缺失。请保留数据目录并恢复备份；不会重新调用模型或伪造验证。");
                Protect(path, RandomSecret());
            }
            return Unprotect(path);
        }
        internal void Protect(string path, string text)
        {
            byte[] bytes = Encoding.UTF8.GetBytes(text);
            try { AtomicWrite(path, ProtectedData.Protect(bytes, Encoding.UTF8.GetBytes("AgentLearningDesktop.v2:" + WorkspaceId), DataProtectionScope.CurrentUser)); }
            finally { Array.Clear(bytes, 0, bytes.Length); }
        }
        internal string Unprotect(string path)
        {
            byte[] bytes = ProtectedData.Unprotect(File.ReadAllBytes(path), Encoding.UTF8.GetBytes("AgentLearningDesktop.v2:" + WorkspaceId), DataProtectionScope.CurrentUser);
            try { return Encoding.UTF8.GetString(bytes); } finally { Array.Clear(bytes, 0, bytes.Length); }
        }
        // Offline packages ship a Fixed Runtime in runtime/webview2. The standard package has no such
        // directory and returns null, which makes WebView2 use the system Evergreen runtime.
        internal string BundledRuntimeDirectory()
        {
            string runtime = Path.GetFullPath(Path.Combine(PackageRoot, "runtime", "webview2"));
            if (!runtime.StartsWith(PackageRoot, StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("Runtime 目录无效。");
            if (!Directory.Exists(runtime)) return null;
            if (!File.Exists(Path.Combine(runtime, "msedgewebview2.exe")))
                throw new InvalidOperationException("随包 WebView2 Fixed Runtime 不完整，请完整解压后重试。");
            // No junction/symlink may redirect these ACL changes outside this package.
            var directories = new List<string> { PackageRoot, Path.Combine(PackageRoot, "runtime"), runtime };
            directories.AddRange(Directory.GetDirectories(runtime, "*", SearchOption.AllDirectories));
            foreach (string directory in directories)
                if ((File.GetAttributes(directory) & FileAttributes.ReparsePoint) != 0) throw new InvalidOperationException("Runtime 目录不得包含链接或 junction。");
            foreach (string file in Directory.GetFiles(runtime, "*", SearchOption.AllDirectories))
                if ((File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) throw new InvalidOperationException("Runtime 文件不得是链接。");
            // Microsoft Fixed Runtime >=120 on Win10 requires these two AppContainer groups.
            // Writing the ACL re-propagates it to every runtime file, so only write when a grant is missing.
            var info = new DirectoryInfo(runtime); var acl = info.GetAccessControl(); bool changed = false;
            foreach (string sid in new[] { "S-1-15-2-1", "S-1-15-2-2" })
            {
                var identity = new SecurityIdentifier(sid);
                if (Granted(acl, identity)) continue;
                acl.AddAccessRule(new FileSystemAccessRule(identity, FileSystemRights.ReadAndExecute, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
                changed = true;
            }
            if (changed) info.SetAccessControl(acl);
            return runtime;
        }
        private static bool Granted(DirectorySecurity acl, SecurityIdentifier identity)
        {
            foreach (FileSystemAccessRule rule in acl.GetAccessRules(true, false, typeof(SecurityIdentifier)))
                if (rule.AccessControlType == AccessControlType.Allow && identity.Equals(rule.IdentityReference)
                    && (rule.FileSystemRights & FileSystemRights.ReadAndExecute) == FileSystemRights.ReadAndExecute
                    && rule.InheritanceFlags == (InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit) && rule.PropagationFlags == PropagationFlags.None) return true;
            return false;
        }
        // Chromium records the browser version that last opened the profile; null for a new profile.
        internal string ProfileBrowserVersion()
        {
            try
            {
                string text = File.ReadAllText(Path.Combine(ProfileRoot, "EBWebView", "Last Version")).Trim();
                return Regex.IsMatch(text, @"^\d+(\.\d+){3}$") ? text : null;
            }
            catch (IOException) { return null; }
            catch (UnauthorizedAccessException) { return null; }
        }
        internal void Record(string type, object detail)
        {
            if (!Test) return;
            lock (this) File.AppendAllText(Path.Combine(Root, "native-events.jsonl"), Program.Json.Serialize(new { type = type, detail = detail, at = DateTime.UtcNow.ToString("O") }) + "\n", new UTF8Encoding(false));
        }
    }
}
