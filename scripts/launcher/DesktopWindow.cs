using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgentLearningLauncher
{
    internal sealed class DesktopWindow : Form
    {
        private readonly DesktopSettings settings;
        private readonly EventWaitHandleWrapper reopen;
        private readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, Visible = false };
        private readonly Label status = new Label { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter, Text = "正在启动学习工作台…" };
        private readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 300 };
        private readonly Button retry = new Button { Dock = DockStyle.Bottom, Height = 42, Text = "重新启动", Visible = false };
        private readonly Button force = new Button { Dock = DockStyle.Bottom, Height = 42, Text = "强制退出（未确认保存）", Visible = false };
        private readonly Button download = new Button { Dock = DockStyle.Bottom, Height = 42, Text = "下载 WebView2 Runtime（微软官方）", Visible = false };
        // Microsoft's Evergreen bootstrapper link; it installs or updates the system runtime.
        private const string RuntimeDownload = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";
        // Oldest runtime accepted for the system Evergreen runtime; Evergreen normally updates itself far past this.
        private const string MinimumRuntime = "120.0.0.0";
        private readonly Dictionary<string, TaskCompletionSource<bool>> flushes = new Dictionary<string, TaskCompletionSource<bool>>();
        private LocalService service;
        private Task webViewReady;
        private CoreWebView2Environment environment;
        private bool closing, canClose, ready, busy, hasDocument;
        private bool? lastTutorialVisible;
        private string closeChoice = "continue", fileChoice, nativeFileChoice;
        private bool nativeFileRequested;
        private int credentialEpoch;
        private readonly CredentialReferences credentials = new CredentialReferences();
        private int bridgeOperations;
        private bool filePickerBusy;
        private sealed class BridgeFault : Exception
        {
            internal readonly string Code;
            internal BridgeFault(string code) { Code = code; }
        }
        private sealed class RuntimeUnavailable : Exception
        {
            internal readonly bool Downloadable;
            internal RuntimeUnavailable(string message, bool downloadable) : base(message) { Downloadable = downloadable; }
        }
        private void ClearCredentials() { credentialEpoch++; credentials.Clear(); }
        // WebView2 can report document.visibilityState == visible while WinForms is minimized.
        // This notification controls tutorial media only; the service and Run keep their lifecycle.
        private bool TutorialVisible { get { return Visible && WindowState != FormWindowState.Minimized && web.Visible && web.ClientSize.Width > 0 && web.ClientSize.Height > 0; } }
        private void PublishTutorialVisibility()
        {
            if (IsDisposed || Disposing || web.IsDisposed || web.Disposing || web.CoreWebView2 == null || !Trusted(web.CoreWebView2.Source)) return;
            bool visible = TutorialVisible;
            if (lastTutorialVisible == visible) return;
            lastTutorialVisible = visible;
            web.CoreWebView2.PostWebMessageAsJson(Program.Json.Serialize(new { v = 1, type = "tutorial.visibility", id = "tutorial-visibility", visible = visible }));
            if (settings.Test) settings.Record("tutorial-visibility", new { visible = visible, minimized = WindowState == FormWindowState.Minimized });
        }
        internal DesktopWindow(DesktopSettings settings, System.Threading.EventWaitHandle reopen)
        {
            this.settings = settings; this.reopen = new EventWaitHandleWrapper(reopen);
            Text = Program.Title; Font = new Font("Microsoft YaHei UI", 10F); AutoScaleMode = AutoScaleMode.Dpi;
            // Sizes are meant in logical pixels (the page sees 1440×900 CSS pixels at any scale); the process is
            // DPI aware, so they are converted to device pixels here and kept inside the work area.
            Rectangle area = Screen.PrimaryScreen.WorkingArea;
            Func<int, int> device = logical => (int)Math.Round(logical * Program.Scale);
            MinimumSize = new Size(Math.Min(device(1024), area.Width), Math.Min(device(700), area.Height));
            ClientSize = new Size(Math.Min(device(1440), area.Width - device(16)), Math.Min(device(900), area.Height - device(48)));
            retry.Height = force.Height = download.Height = device(42);
            StartPosition = FormStartPosition.CenterScreen;
            Controls.Add(web); Controls.Add(status); Controls.Add(retry); Controls.Add(download); Controls.Add(force);
            Shown += async delegate { await StartAsync(); };
            Resize += delegate { PublishTutorialVisibility(); };
            VisibleChanged += delegate { PublishTutorialVisibility(); };
            web.VisibleChanged += delegate { PublishTutorialVisibility(); };
            web.SizeChanged += delegate { PublishTutorialVisibility(); };
            retry.Click += async delegate { await StartAsync(); };
            download.Click += delegate {
                if (settings.Test) settings.Record("runtime-download", new { }); else Process.Start(new ProcessStartInfo(RuntimeDownload) { UseShellExecute = true });
            };
            force.Click += async delegate {
                if (MessageBox.Show(this, "尚未确认所有资料保存。仍要强制退出吗？", Program.Title, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
                if (service != null) await service.StopAsync(); canClose = true; Close();
            };
            FormClosing += async delegate(object sender, FormClosingEventArgs e) { if (canClose) return; e.Cancel = true; await CloseSafely(); };
            FormClosed += delegate { ClearCredentials(); timer.Dispose(); web.Dispose(); if (service != null) service.Dispose(); };
            timer.Tick += delegate {
                credentials.Sweep();
                if (this.reopen.Signal() && !closing) { if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Show(); Activate(); settings.Record("reused", new { }); }
            }; timer.Start();
        }
        private void Failure(Exception error)
        {
            if (ready) { status.Dock = DockStyle.Top; status.Height = (int)Math.Round(100 * Program.Scale); }
            status.Text = error.Message + "\n\n日志与数据：" + settings.Root;
            status.Visible = true; status.BringToFront(); force.Visible = true;
            settings.Record("error", new { message = error.Message });
        }
        private async Task StartAsync()
        {
            ClearCredentials();
            retry.Visible = false; force.Visible = false; download.Visible = false; status.Visible = true; ready = false;
            try
            {
                if (service != null) { await service.StopAsync(); service.Dispose(); }
                service = new LocalService(settings);
                LocalService owned = service;
                service.Exited += code => { if (owned == service && ready && !closing && IsHandleCreated && !IsDisposed) BeginInvoke((Action)(() => { ready = false; Failure(new Exception("本地服务已退出（" + code + "）。请重新启动。")); retry.Visible = true; })); };
                // Browser process start-up and Node service start-up are independent: overlap them
                // instead of waiting for the service before launching WebView2. Navigation still waits for both.
                if (webViewReady == null || webViewReady.IsFaulted || webViewReady.IsCanceled) webViewReady = InitializeWebViewAsync();
                Task browser = webViewReady;
                await service.StartAsync();
                await browser;
                web.CoreWebView2.Navigate(DesktopSettings.Origin);
            }
            catch (RuntimeUnavailable error) { Failure(error); download.Visible = error.Downloadable; retry.Visible = true; }
            catch (Exception error) { Failure(error); retry.Visible = true; }
        }
        // Returns the runtime version that will open the profile, or explains why it must not.
        private string CheckRuntime(string bundled)
        {
            string version = null;
            try { version = CoreWebView2Environment.GetAvailableBrowserVersionString(bundled); }
            catch (WebView2RuntimeNotFoundException) { }
            if (version == null)
            {
                if (bundled != null) throw new InvalidOperationException("随包 WebView2 Fixed Runtime 无法加载，请完整解压后重试。");
                throw new RuntimeUnavailable("本机未安装 Microsoft Edge WebView2 Runtime（Windows 11 已自带，部分 Windows 10 需要安装）。\n请点击“下载 WebView2 Runtime”，安装完成后点击“重新启动”；无法联网时请改用离线版安装包。", true);
            }
            if (bundled == null && CoreWebView2Environment.CompareBrowserVersions(version, MinimumRuntime) < 0)
                throw new RuntimeUnavailable("本机 WebView2 Runtime 版本过旧（" + version + "）。\n请点击“下载 WebView2 Runtime”更新，完成后点击“重新启动”。", true);
            // Opening a profile with an older browser than the one that last used it can make Chromium
            // discard or fail to read it; learner drafts live in this profile.
            string last = settings.ProfileBrowserVersion();
            if (last != null && CoreWebView2Environment.CompareBrowserVersions(version, last) < 0)
                throw new RuntimeUnavailable(bundled == null
                    ? "本机 WebView2 Runtime（" + version + "）比上次打开学习资料的版本（" + last + "）旧。\n为避免草稿丢失，请点击“下载 WebView2 Runtime”更新后再启动。"
                    : "此离线包内置的 WebView2（" + version + "）比上次打开学习资料的版本（" + last + "）旧。\n为避免草稿丢失，请改用标准版或更新的离线版。", bundled == null);
            return version;
        }
        private async Task InitializeWebViewAsync()
        {
            string bundled = settings.BundledRuntimeDirectory();
            string version = CheckRuntime(bundled);
            settings.Record("runtime", new { mode = bundled == null ? "evergreen" : "fixed", version = version });
            string arguments = settings.DebugPort == 0 ? "" : "--remote-debugging-port=" + settings.DebugPort + " --remote-debugging-address=127.0.0.1";
            var options = new CoreWebView2EnvironmentOptions(arguments);
            environment = await CoreWebView2Environment.CreateAsync(bundled, settings.ProfileRoot, options);
            await web.EnsureCoreWebView2Async(environment);
            web.CoreWebView2.Settings.AreDevToolsEnabled = settings.Test;
            web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            web.CoreWebView2.Settings.AreHostObjectsAllowed = false;
            web.CoreWebView2.Settings.IsStatusBarEnabled = false;
            web.CoreWebView2.Settings.IsPasswordAutosaveEnabled = false;
            web.CoreWebView2.Settings.IsGeneralAutofillEnabled = false;
            web.CoreWebView2.NavigationStarting += (sender, e) => { ClearCredentials(); lastTutorialVisible = null; if (!Trusted(e.Uri)) { e.Cancel = true; settings.Record("navigation-blocked", new { }); } };
            web.CoreWebView2.FrameNavigationStarting += (sender, e) => { if (!Trusted(e.Uri)) e.Cancel = true; };
            web.CoreWebView2.NewWindowRequested += (sender, e) => { e.Handled = true; settings.Record("popup-blocked", new { }); };
            web.CoreWebView2.PermissionRequested += (sender, e) => { e.State = CoreWebView2PermissionState.Deny; };
            web.CoreWebView2.DownloadStarting += (sender, e) => { e.Cancel = true; };
            web.CoreWebView2.WebMessageReceived += HandleMessage;
            web.CoreWebView2.ProcessFailed += (sender, e) => Failure(new Exception("学习页面进程中断。请重新启动；未完成请求不会自动重发。"));
            web.CoreWebView2.NavigationCompleted += async (sender, e) => {
                if (!e.IsSuccess) { Failure(new Exception("学习页面加载失败：" + e.WebErrorStatus + "。请重新启动。")); return; }
                try {
                    bool populated = false;
                    for (int i = 0; i < 100; i++) {
                        // A readiness read must not grant a user gesture to the document.
                        string response = await web.CoreWebView2.CallDevToolsProtocolMethodAsync("Runtime.evaluate", Program.Json.Serialize(new { expression = "Boolean(document.querySelector('#root')?.textContent?.trim())", returnByValue = true, userGesture = false }));
                        var evaluated = Program.Json.Deserialize<Dictionary<string, object>>(response);
                        object rawResult, value;
                        var result = evaluated.TryGetValue("result", out rawResult) ? rawResult as Dictionary<string, object> : null;
                        if (result != null && result.TryGetValue("value", out value) && value is bool && (bool)value) { populated = true; break; }
                        await Task.Delay(100);
                    }
                    if (!populated) throw new Exception("页面未能完成渲染。请完整解压或查看日志后重试。");
                    status.Visible = false; force.Visible = false; web.Visible = true; ready = true; hasDocument = true;
                    PublishTutorialVisibility();
                    settings.Record("ready", new { runtime = environment.BrowserVersionString, sdk = typeof(CoreWebView2).Assembly.GetName().Version.ToString(), nodePid = service.Pid, origin = DesktopSettings.Origin, profile = settings.ProfileRoot, dataRoot = settings.DataRoot, workspaceId = settings.WorkspaceId, width = ClientSize.Width, height = ClientSize.Height, dpi = CreateGraphics().DpiX, scale = Program.Scale });
                } catch (Exception error) { Failure(error); }
            };
        }
        private static bool Trusted(string uri)
        {
            Uri parsed; return Uri.TryCreate(uri, UriKind.Absolute, out parsed) && parsed.Scheme == "http" && parsed.Host == "127.0.0.1" && parsed.Port == 3210 && parsed.UserInfo == "";
        }
        private static Dictionary<string, object> Object(object value) { var result = value as Dictionary<string, object>; if (result == null) throw new ArgumentException("Invalid object."); return result; }
        private static void Keys(Dictionary<string, object> value, params string[] keys)
        { if (value.Count != keys.Length || keys.Any(key => !value.ContainsKey(key))) throw new ArgumentException("Invalid message fields."); }
        private static string TextValue(Dictionary<string, object> value, string key, int max)
        { object item; if (!value.TryGetValue(key, out item) || !(item is string) || ((string)item).Length == 0 || ((string)item).Length > max) throw new ArgumentException("Invalid " + key); return (string)item; }
        private static Dictionary<string, object> Connection(object value)
        {
            var result = Object(value); Keys(result, "id", "provider", "endpoint", "model", "options");
            if (!Regex.IsMatch(TextValue(result, "id", 64), "^[a-zA-Z0-9_-]+$")) throw new ArgumentException("Invalid id.");
            TextValue(result, "provider", 80); TextValue(result, "model", 256);
            Uri endpoint; if (!Uri.TryCreate(TextValue(result, "endpoint", 2048), UriKind.Absolute, out endpoint) || (endpoint.Scheme != "https" && endpoint.Scheme != "http") || endpoint.UserInfo != "" || endpoint.Fragment != "") throw new ArgumentException("Invalid endpoint.");
            var options = Object(result["options"]); ValidateOptions(options);
            return result;
        }
        private static void ValidateOptions(Dictionary<string, object> options)
        {
            foreach (var pair in options)
            {
                if (Regex.IsMatch(pair.Key, "key|secret|token|password|authorization", RegexOptions.IgnoreCase)) throw new ArgumentException("Secret fields are not model options.");
                if (pair.Value is Dictionary<string, object>) ValidateOptions((Dictionary<string, object>)pair.Value);
                else if (pair.Value != null && !(pair.Value is string) && !(pair.Value is bool) && !(pair.Value is int) && !(pair.Value is long) && !(pair.Value is decimal) && !(pair.Value is double)) throw new ArgumentException("Options must contain JSON scalar values or objects.");
            }
        }
        private string ConnectionPath(string id) { if (!Regex.IsMatch(id, "^[a-zA-Z0-9_-]{1,64}$")) throw new ArgumentException("Invalid connection id."); return Path.Combine(settings.ConnectionRoot, id + ".dpapi"); }
        private Dictionary<string, object> ReadConnection(string id)
        { return Object(Program.Json.DeserializeObject(settings.Unprotect(ConnectionPath(id)))); }
        private void Reply(string id, bool ok, object value)
        { web.CoreWebView2.PostWebMessageAsJson(Program.Json.Serialize(new { v = 1, type = "result", id = id, ok = ok, value = value })); }
        private async void HandleMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!Trusted(e.Source) || !Trusted(web.CoreWebView2.Source)) return;
            string id = null;
            try
            {
                if (e.WebMessageAsJson.Length > 65536) throw new ArgumentException("Message too large.");
                var request = Object(Program.Json.DeserializeObject(e.WebMessageAsJson));
                Keys(request, "v", "id", "method", "payload"); if (!(request["v"] is int) || (int)request["v"] != 1) throw new ArgumentException("Unsupported bridge version.");
                id = TextValue(request, "id", 80); if (!Regex.IsMatch(id, "^[a-zA-Z0-9_-]+$")) throw new ArgumentException("Invalid id.");
                string method = TextValue(request, "method", 80); var payload = Object(request["payload"]);
                // Read-only state must remain available during file dialogs and close flushing.
                if (method == "tutorial.visibility") { Keys(payload); Reply(id, true, new { visible = TutorialVisible }); return; }
                if (method == "flush.ack")
                {
                    Keys(payload, "requestId", "ok"); TaskCompletionSource<bool> waiter;
                    if (!(payload["ok"] is bool)) throw new ArgumentException("Invalid ACK.");
                    if (flushes.TryGetValue(TextValue(payload, "requestId", 80), out waiter)) waiter.TrySetResult((bool)payload["ok"]);
                    Reply(id, true, null); return;
                }
                bool picker = method == "connections.import" || method == "connections.export";
                if (closing || picker && filePickerBusy) throw new InvalidOperationException("Bridge operation busy.");
                if (picker) filePickerBusy = true;
                bridgeOperations++; busy = true;
                try { Reply(id, true, await Dispatch(method, payload)); }
                finally { if (picker) filePickerBusy = false; bridgeOperations--; busy = bridgeOperations > 0; }
            }
            catch (Exception error) { if (id != null) Reply(id, false, new { error = error is BridgeFault ? ((BridgeFault)error).Code : "DESKTOP_OPERATION_FAILED" }); settings.Record("bridge-rejected", new { }); }
        }
        private async Task<object> Dispatch(string method, Dictionary<string, object> payload)
        {
            if (method == "hello") { Keys(payload); return new { version = 1, workspaceId = settings.WorkspaceId, dataRoot = settings.DataRoot, profileRoot = settings.ProfileRoot, origin = DesktopSettings.Origin, test = settings.Test }; }
            if (method == "connections.list") { Keys(payload); return Directory.GetFiles(settings.ConnectionRoot, "*.dpapi").Select(path => ReadConnection(Path.GetFileNameWithoutExtension(path))["connection"]).ToArray(); }
            if (method == "connections.save")
            {
                Keys(payload, "connection", "secret"); var connection = Connection(payload["connection"]); string secret = TextValue(payload, "secret", 16384);
                string path = ConnectionPath((string)connection["id"]); if (File.Exists(path)) throw new InvalidOperationException("Saved identity already exists.");
                settings.Protect(path, Program.Json.Serialize(new { connection = connection, secret = secret })); return new { saved = true };
            }
            if (method == "connections.remove") { Keys(payload, "id"); File.Delete(ConnectionPath(TextValue(payload, "id", 64))); return new { removed = true }; }
            if (method == "connections.restore")
            {
                Keys(payload, "connection", "target"); var target = Target(payload["target"]); var expected = Connection(payload["connection"]); var stored = ReadConnection((string)expected["id"]);
                // Canonical deep comparison, including endpoint/model/options, prevents secret reuse after edits.
                if (Canonical(expected) != Canonical(Connection(stored["connection"]))) throw new InvalidOperationException("Saved connection mismatch.");
                return await service.Request("restore", new { target = target, connection = stored["connection"], secret = stored["secret"] });
            }
            if (method == "connections.import")
            {
                Keys(payload, "target"); var target = Target(payload["target"]);
                int epoch = credentialEpoch; string path = PickFile(false); if (path == null) return new { cancelled = true };
                if (epoch != credentialEpoch) throw new BridgeFault("CREDENTIAL_REFERENCE_INVALID");
                try {
                    if (new FileInfo(path).Length > 65536) throw new ArgumentException();
                    var imported = ParseImport(Object(Program.Json.DeserializeObject(File.ReadAllText(path))));
                    imported.Target = target; credentials.AddPending(imported);
                    return new { importToken = imported.Token, connection = imported.Connection, bindingId = imported.BindingId, format = imported.Format };
                } catch (BridgeFault) { throw; } catch { throw new BridgeFault("IMPORT_FILE_INVALID"); }
            }
            if (method == "connections.import-cancel")
            {
                Keys(payload, "importToken"); string token = TextValue(payload, "importToken", 64);
                credentials.Cancel(token);
                return new { cancelled = true };
            }
            if (method == "connections.import-confirm")
            {
                // Consume only this token, including failed validation/binding.
                Keys(payload, "importToken", "connection", "target");
                string token = TextValue(payload, "importToken", 64); var imported = credentials.TakePending(token);
                int epoch = credentialEpoch;
                try {
                    MatchReference(imported, token, Connection(payload["connection"]), Target(payload["target"]));
                    var restored = Object(await service.Request("restore", new { target = imported.Target, connection = imported.Connection, secret = imported.Secret }));
                    if (epoch != credentialEpoch) throw new BridgeFault("CREDENTIAL_REFERENCE_INVALID");
                    credentials.AddImported(imported);
                    return new { restored = true, binding = restored["binding"], credential = new { token = imported.Token, connection = imported.Connection, target = imported.Target } };
                } catch { if (imported != null) imported.Secret = null; throw; }
            }
            if (method == "connections.remember-imported")
            {
                Keys(payload, "token", "connection", "target", "savedConnection");
                var imported = ImportedReference(payload, true); var saved = Connection(payload["savedConnection"]);
                var metadata = new Dictionary<string, object>(saved); metadata["id"] = imported.Connection["id"];
                if (Canonical(metadata) != Canonical(imported.Connection)) throw new BridgeFault("CREDENTIAL_METADATA_MISMATCH");
                string path = ConnectionPath((string)saved["id"]);
                if (File.Exists(path)) throw new InvalidOperationException("Saved identity already exists.");
                settings.Protect(path, Program.Json.Serialize(new { connection = saved, secret = imported.Secret }));
                return new { saved = true };
            }
            if (method == "connections.release-imported")
            {
                Keys(payload, "token"); string token = TextValue(payload, "token", 64);
                credentials.Release(token);
                return new { released = true };
            }
            if (method == "connections.export")
            {
                object stored;
                if (payload.ContainsKey("token")) { var imported = ImportedReference(payload); stored = new { connection = imported.Connection, secret = imported.Secret }; }
                else if (payload.ContainsKey("secret")) { Keys(payload, "connection", "secret"); stored = new { connection = Connection(payload["connection"]), secret = TextValue(payload, "secret", 16384) }; }
                else { Keys(payload, "id"); stored = ReadConnection(TextValue(payload, "id", 64)); }
                string path = PickFile(true); if (path == null) return new { cancelled = true };
                DesktopSettings.AtomicWrite(path, Encoding.UTF8.GetBytes(Program.Json.Serialize(stored))); return new { exported = true };
            }
            if (method == "external.open")
            {
                Keys(payload, "url"); string url = TextValue(payload, "url", 8192); Uri uri;
                if (!Uri.TryCreate(url, UriKind.Absolute, out uri) || (uri.Scheme != "http" && uri.Scheme != "https") || uri.UserInfo != "") throw new ArgumentException("Only HTTP(S) external links are allowed.");
                if (settings.Test) settings.Record("external-open", new { scheme = uri.Scheme }); else Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
                return new { opened = true };
            }
            if (method == "clipboard.write") { Keys(payload, "text"); string text = TextValue(payload, "text", 32768); if (!settings.Test) Clipboard.SetText(text); return null; }
            if (settings.Test && method == "test.configure")
            {
                Keys(payload, "closeChoice", "fileChoice"); closeChoice = (string)payload["closeChoice"]; if (closeChoice != "continue" && closeChoice != "stop") throw new ArgumentException("Invalid choice.");
                fileChoice = payload["fileChoice"] as string;
                if (fileChoice != null && !Path.GetFullPath(fileChoice).StartsWith(settings.Root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) throw new ArgumentException("Test path escaped isolated root."); return null;
            }
            if (settings.Test && method == "test.native-file")
            {
                Keys(payload, "path");
                if (payload["path"] == null) { nativeFileChoice = null; nativeFileRequested = true; return null; }
                string path = Path.GetFullPath(TextValue(payload, "path", 4096));
                if (!path.StartsWith(settings.Root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !path.EndsWith(".json", StringComparison.OrdinalIgnoreCase)) throw new ArgumentException("Test picker escaped isolated root.");
                nativeFileChoice = path; nativeFileRequested = true; return null;
            }
            if (settings.Test && method == "test.capture")
            {
                Keys(payload); string path = Path.Combine(settings.Root, "native.png"); using (var stream = File.Create(path)) await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, stream); return new { path = path };
            }
            if (settings.Test && method == "test.close") { Keys(payload); BeginInvoke((Action)(() => Close())); return null; }
            throw new ArgumentException("Unknown desktop operation.");
        }
        private Dictionary<string, object> Target(object value)
        {
            var target = Object(value); Keys(target, "workspaceId", "sessionId", "documentKey", "scopeId", "bindingId", "selectionVersion");
            if (TextValue(target, "workspaceId", 36) != settings.WorkspaceId) throw new BridgeFault("CREDENTIAL_REFERENCE_INVALID");
            TextValue(target, "sessionId", 160); TextValue(target, "documentKey", 512); TextValue(target, "bindingId", 160);
            Guid scope; if (!Guid.TryParse(TextValue(target, "scopeId", 36), out scope)) throw new ArgumentException();
            object version = target["selectionVersion"];
            if (!(version is int) && !(version is long) && !(version is decimal)) throw new ArgumentException();
            decimal number = Convert.ToDecimal(version); if (number < 1 || number > 9007199254740991m || number != Decimal.Truncate(number)) throw new ArgumentException();
            return target;
        }
        private static void MatchReference(TemporaryCredential credential, string token, Dictionary<string, object> connection, Dictionary<string, object> target)
        {
            if (credential == null || credential.Expires <= DateTime.UtcNow || credential.Token != token || Canonical(credential.Target) != Canonical(target)) throw new BridgeFault("CREDENTIAL_REFERENCE_INVALID");
            if (Canonical(credential.Connection) != Canonical(connection)) throw new BridgeFault("CREDENTIAL_METADATA_MISMATCH");
        }
        private TemporaryCredential ImportedReference(Dictionary<string, object> payload, bool saving = false)
        {
            if (!saving) Keys(payload, "token", "connection", "target");
            string token = TextValue(payload, "token", 64); var imported = credentials.GetImported(token);
            MatchReference(imported, token, Connection(payload["connection"]), Target(payload["target"]));
            return imported;
        }
        private static TemporaryCredential ParseImport(Dictionary<string, object> file)
        {
            if (!file.ContainsKey("configVersion"))
            {
                Keys(file, "connection", "secret");
                return new TemporaryCredential { Connection = Connection(file["connection"]), Secret = TextValue(file, "secret", 16384), Format = "native" };
            }
            Keys(file, "configVersion", "connections");
            if (!(file["configVersion"] is string) || (string)file["configVersion"] != "1.0.0") throw new BridgeFault("IMPORT_VERSION_UNSUPPORTED");
            var connections = file["connections"] as object[];
            if (connections == null) throw new ArgumentException();
            if (connections.Length != 1) throw new BridgeFault("IMPORT_SINGLE_CONNECTION_REQUIRED");
            var item = Object(connections[0]); Keys(item, "bindingId", "endpoint", "model", "options", "secret");
            string bindingId = TextValue(item, "bindingId", 160);
            if (!Regex.IsMatch(bindingId, "^[A-Za-z0-9][A-Za-z0-9._:/-]*$")) throw new ArgumentException();
            var options = Object(item["options"]);
            foreach (var pair in options)
            {
                if (pair.Key == "thinking") { if (!(pair.Value is string) || ((string)pair.Value != "enabled" && (string)pair.Value != "disabled")) throw new ArgumentException(); }
                else if (pair.Key == "temperature" || pair.Key == "topP") {
                    if (!(pair.Value is int) && !(pair.Value is long) && !(pair.Value is decimal) && !(pair.Value is double)) throw new ArgumentException();
                    double value = Convert.ToDouble(pair.Value); if (Double.IsNaN(value) || Double.IsInfinity(value) || value < 0 || value > (pair.Key == "topP" ? 1 : 2)) throw new ArgumentException();
                } else throw new ArgumentException();
            }
            var connection = Connection(new Dictionary<string, object> { { "id", "import-" + Guid.NewGuid().ToString("N") }, { "provider", "openai-compatible" }, { "endpoint", item["endpoint"] }, { "model", item["model"] }, { "options", options } });
            var endpoint = new Uri((string)connection["endpoint"]);
            if (endpoint.Scheme != "https" || endpoint.Query != "" || endpoint.Port != 443) throw new ArgumentException();
            return new TemporaryCredential { Connection = connection, Secret = TextValue(item, "secret", 16384), BindingId = bindingId, Format = "credential-v1" };
        }
        private static string Canonical(object value)
        {
            var dictionary = value as Dictionary<string, object>;
            return dictionary == null ? Program.Json.Serialize(value) : "{" + String.Join(",", dictionary.OrderBy(item => item.Key, StringComparer.Ordinal).Select(item => Program.Json.Serialize(item.Key) + ":" + Canonical(item.Value))) + "}";
        }
        private string PickFile(bool save)
        {
            if (settings.Test && fileChoice != null) { string chosen = fileChoice; fileChoice = null; return chosen; }
            NativeDialogFixture driver = null;
            if (settings.Test && nativeFileRequested) { driver = new NativeDialogFixture(this, nativeFileChoice, settings); nativeFileChoice = null; nativeFileRequested = false; }
            try
            {
                if (save)
                {
                    using (var dialog = new SaveFileDialog { AutoUpgradeEnabled = false, Title = "显式导出含 API Key 的连接文件（明文，请妥善保管）", Filter = "连接文件 (*.json)|*.json", FileName = "connection.json", OverwritePrompt = true }) return dialog.ShowDialog(this) == DialogResult.OK ? dialog.FileName : null;
                }
                using (var dialog = new OpenFileDialog { AutoUpgradeEnabled = false, Title = "选择要导入的连接文件", Filter = "连接文件 (*.json)|*.json", CheckFileExists = true, Multiselect = false }) return dialog.ShowDialog(this) == DialogResult.OK ? dialog.FileName : null;
            }
            finally { if (driver != null) driver.Dispose(); }
        }
        private async Task CloseSafely()
        {
            if (closing || busy) return; closing = true;
            try
            {
                if (!hasDocument) { if (service != null) await service.StopAsync(); canClose = true; Close(); return; }
                var active = Object(await service.Request("active", new { }));
                if ((bool)active["active"])
                {
                    bool stop = settings.Test ? closeChoice == "stop" : MessageBox.Show(this, "任务仍在运行。选择“是”停止并退出；选择“否”继续运行并保留窗口。", "停止并退出 / 继续运行", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.Yes;
                    if (!stop) { settings.Record("close-continued", new { }); return; }
                    await service.Request("cancel", new { });
                }
                string id = Guid.NewGuid().ToString("N"); var waiter = new TaskCompletionSource<bool>(); flushes.Add(id, waiter);
                try
                {
                    web.CoreWebView2.PostWebMessageAsJson(Program.Json.Serialize(new { v = 1, type = "flush", id = id }));
                    if (!await LocalService.Deadline(waiter.Task, 10000, "草稿保存超时，尚未确认保存。窗口保留，请重试。")) throw new IOException("草稿保存失败，窗口保留，请重试。");
                }
                finally { flushes.Remove(id); }
                await service.Request("drain", new { }); await service.StopAsync();
                if (service.ForcedStop) throw new IOException("服务未能正常退出；部分状态可能未保存。请查看日志。");
                settings.Record("closed", new { flushed = true, drained = true }); canClose = true; Close();
            }
            catch (Exception error) { Failure(error); }
            finally { closing = false; }
        }
        private sealed class EventWaitHandleWrapper
        {
            private readonly System.Threading.EventWaitHandle value;
            internal EventWaitHandleWrapper(System.Threading.EventWaitHandle value) { this.value = value; }
            internal bool Signal() { return value != null && value.WaitOne(0); }
        }
    }
}
