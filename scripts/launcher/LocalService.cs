using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;

namespace AgentLearningLauncher
{
    internal sealed class LocalService : IDisposable
    {
        private readonly DesktopSettings settings;
        private readonly object sync = new object();
        private readonly Dictionary<string, TaskCompletionSource<Dictionary<string, object>>> pending = new Dictionary<string, TaskCompletionSource<Dictionary<string, object>>>();
        private readonly TaskCompletionSource<Dictionary<string, object>> ready = new TaskCompletionSource<Dictionary<string, object>>(TaskCreationOptions.RunContinuationsAsynchronously);
        private readonly TaskCompletionSource<bool> exited = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        private Process child;
        private OwnedJob job;
        private bool addressInUse;
        private bool stopping;
        internal bool ForcedStop { get; private set; }
        internal int Pid { get { return child == null ? 0 : child.Id; } }
        internal readonly string LogPath;
        internal event Action<int> Exited;
        internal LocalService(DesktopSettings settings)
        {
            this.settings = settings;
            string logs = Path.Combine(settings.Root, "logs"); Directory.CreateDirectory(logs);
            LogPath = Path.Combine(logs, DateTime.UtcNow.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N") + ".log");
        }
        private void Log(string line)
        {
            lock (sync)
            {
                try { if (!File.Exists(LogPath) || new FileInfo(LogPath).Length < 1048576) File.AppendAllText(LogPath, line + Environment.NewLine, Encoding.UTF8); }
                catch (IOException) { } catch (UnauthorizedAccessException) { }
            }
        }
        internal async Task StartAsync()
        {
            string root = settings.PackageRoot;
            foreach (string file in new[] { "runtime/node.exe", "app/dist/server/index.js", "app/dist/web/index.html", "app/node_modules/jsdom/package.json", "release.json" })
                if (!File.Exists(Path.Combine(root, file))) throw new InvalidOperationException("应用文件缺失：" + file + "。请完整解压后重试。");
            var start = new ProcessStartInfo(Path.Combine(root, "runtime", "node.exe"), "dist/server/index.js --launcher") {
                WorkingDirectory = Path.Combine(root, "app"), UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
            };
            start.EnvironmentVariables.Remove("NODE_OPTIONS"); start.EnvironmentVariables.Remove("NODE_PATH");
            start.EnvironmentVariables["NODE_ENV"] = "production"; start.EnvironmentVariables["PORT"] = "3210";
            // V8 code cache for the server bundle: later launches skip most JavaScript compilation.
            // Node keys entries by file content and version, so a new package never reuses stale code.
            string compileCache = Path.Combine(settings.Root, "cache", "node-compile");
            try { Directory.CreateDirectory(compileCache); start.EnvironmentVariables["NODE_COMPILE_CACHE"] = compileCache; }
            catch (IOException) { } catch (UnauthorizedAccessException) { }
            job = new OwnedJob(); child = new Process { StartInfo = start, EnableRaisingEvents = true };
            child.OutputDataReceived += ReadOutput;
            child.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e) {
                if (e.Data == null) return;
                if (e.Data.Contains("EADDRINUSE")) addressInUse = true;
                // Do not persist arbitrary backend output: it may contain model/credential material.
                Log(e.Data.Contains("EADDRINUSE") ? "EADDRINUSE" : "Backend diagnostic emitted (content suppressed).");
            };
            child.Exited += delegate {
                ready.TrySetException(new InvalidOperationException("本地服务启动失败，请查看日志。"));
                lock (sync) foreach (var waiter in pending.Values) waiter.TrySetException(new InvalidOperationException("本地服务已退出。"));
                exited.TrySetResult(true); if (Exited != null) Exited(child.ExitCode);
            };
            child.Start(); try { job.Assign(child); } catch { if (!child.HasExited) child.Kill(); throw; }
            child.BeginOutputReadLine(); child.BeginErrorReadLine();
            Send(new { v = 1, type = "bootstrap", token = settings.Token, workspaceId = settings.WorkspaceId, dataRoot = settings.DataRoot, receiptKey = settings.ReceiptKey(), test = settings.Test });
            try
            {
                var announcement = await Deadline(ready.Task, 60000, "启动超过 60 秒，请完整解压并查看日志后重试。");
                using (var handler = new HttpClientHandler { UseProxy = false, AllowAutoRedirect = false })
                using (var http = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(5) })
                using (var response = await http.GetAsync(DesktopSettings.Origin + "/api/v1/health"))
                {
                    response.EnsureSuccessStatusCode(); IEnumerable<string> values;
                    if (!response.Headers.TryGetValues("X-Agent-Learning-Service-Instance", out values) || String.Join("", values) != (string)announcement["instance"])
                        throw new InvalidOperationException("本地服务所有权校验失败。");
                }
            }
            catch
            {
                if (child.HasExited) child.WaitForExit();
                if (addressInUse) throw new InvalidOperationException("端口 3210 已被其他程序占用。请关闭占用程序后重试。本应用不会接管或关闭其他程序。");
                throw;
            }
        }
        internal static async Task<T> Deadline<T>(Task<T> task, int ms, string message)
        {
            if (await Task.WhenAny(task, Task.Delay(ms)) != task) throw new TimeoutException(message);
            return await task;
        }
        private void Send(object payload)
        {
            lock (sync) { child.StandardInput.WriteLine(Program.Json.Serialize(payload)); child.StandardInput.Flush(); }
        }
        private void ReadOutput(object sender, DataReceivedEventArgs e)
        {
            const string prefix = "AGENT_LEARNING_LAUNCHER ";
            if (e.Data == null || !e.Data.StartsWith(prefix, StringComparison.Ordinal)) return;
            try
            {
                var data = Program.Json.Deserialize<Dictionary<string, object>>(e.Data.Substring(prefix.Length));
                if (!data.ContainsKey("token") || (string)data["token"] != settings.Token || Convert.ToInt32(data["v"]) != 1) return;
                string type = (string)data["type"];
                if (type == "ready" && (string)data["url"] == DesktopSettings.Origin && Convert.ToInt32(data["pid"]) == child.Id) ready.TrySetResult(data);
                if (type == "result")
                {
                    TaskCompletionSource<Dictionary<string, object>> waiter;
                    lock (sync) if (pending.TryGetValue((string)data["id"], out waiter)) waiter.TrySetResult(data);
                }
            }
            catch { Log("Invalid private control message."); }
        }
        internal async Task<object> Request(string method, object payload)
        {
            string id = Guid.NewGuid().ToString("N");
            var waiter = new TaskCompletionSource<Dictionary<string, object>>(TaskCreationOptions.RunContinuationsAsynchronously);
            lock (sync) pending.Add(id, waiter);
            try
            {
                Send(new { v = 1, token = settings.Token, type = "request", id = id, method = method, payload = payload });
                var response = await Deadline(waiter.Task, 15000, "服务保存或取消超时；窗口仍保持打开，请重试。");
                if (!(bool)response["ok"]) throw new InvalidOperationException("桌面后端操作未完成：" + (string)response["error"]);
                return response.ContainsKey("value") ? response["value"] : null;
            }
            finally { lock (sync) pending.Remove(id); }
        }
        internal async Task StopAsync()
        {
            if (stopping || child == null) return; stopping = true;
            if (!child.HasExited)
            {
                try { Send(new { v = 1, type = "shutdown", token = settings.Token }); } catch (IOException) { }
                if (await Task.WhenAny(exited.Task, Task.Delay(12000)) != exited.Task) { ForcedStop = true; job.Dispose(); await Task.WhenAny(exited.Task, Task.Delay(3000)); }
            }
            if (child.HasExited && child.ExitCode != 0) ForcedStop = true;
        }
        public void Dispose() { if (job != null) job.Dispose(); if (child != null) child.Dispose(); }
    }
}
