using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace NovaVanguard;

internal static class Program
{
    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new GameForm());
    }
}

internal sealed class LocalGameServer : IDisposable
{
    private readonly HttpListener _listener = new();
    private readonly CancellationTokenSource _cts = new();
    private readonly string _webRoot;
    private readonly string _assetsRoot;
    private readonly string _savePath;

    public int Port { get; }
    public string BaseUrl => $"http://127.0.0.1:{Port}/";
    public string CustomAssetsDir => Path.Combine(Path.GetDirectoryName(_savePath)!, "custom");

    private static readonly Dictionary<string, string> MimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".html"] = "text/html; charset=utf-8",
        [".css"]  = "text/css; charset=utf-8",
        [".js"]   = "application/javascript; charset=utf-8",
        [".json"] = "application/json; charset=utf-8",
        [".png"]  = "image/png",
        [".jpg"]  = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".webp"] = "image/webp",
        [".gif"]  = "image/gif",
        [".svg"]  = "image/svg+xml",
        [".ico"]  = "image/x-icon",
        [".wav"]  = "audio/wav",
        [".mp3"]  = "audio/mpeg",
        [".m4a"]  = "audio/mp4",
        [".ogg"]  = "audio/ogg",
        [".aac"]  = "audio/aac",
        [".aiff"] = "audio/aiff"
    };

    private static readonly HashSet<string> ImgExts = new(StringComparer.OrdinalIgnoreCase) { ".png", ".webp", ".jpg", ".jpeg", ".gif" };
    private static readonly HashSet<string> AudioExts = new(StringComparer.OrdinalIgnoreCase) { ".wav", ".mp3", ".m4a", ".ogg", ".aac", ".aiff" };

    public LocalGameServer(string webRoot, string assetsRoot, string savePath)
    {
        _webRoot = Path.GetFullPath(webRoot);
        _assetsRoot = Path.GetFullPath(assetsRoot);
        _savePath = savePath;

        // Allocate an ephemeral free loopback port
        using var sock = new TcpListener(IPAddress.Loopback, 0);
        sock.Start();
        Port = ((IPEndPoint)sock.LocalEndpoint).Port;
        sock.Stop();

        _listener.Prefixes.Add(BaseUrl);
        _listener.Start();
        _ = Task.Run(() => ListenLoopAsync(_cts.Token));
    }

    private async Task ListenLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            HttpListenerContext ctx;
            try { ctx = await _listener.GetContextAsync().ConfigureAwait(false); }
            catch { break; }
            _ = Task.Run(() => HandleRequestAsync(ctx), ct);
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext ctx)
    {
        var req = ctx.Request;
        var res = ctx.Response;
        res.Headers["Cache-Control"] = "no-store";
        res.Headers["Access-Control-Allow-Origin"] = "*";

        try
        {
            string rawPath = Uri.UnescapeDataString(req.Url?.AbsolutePath ?? "/");
            if (rawPath == "/api/bootstrap.js")
            {
                byte[] js = Encoding.UTF8.GetBytes(BuildBootstrapJs());
                res.ContentType = "application/javascript; charset=utf-8";
                res.ContentLength64 = js.Length;
                await res.OutputStream.WriteAsync(js).ConfigureAwait(false);
                res.Close();
                return;
            }
            if (rawPath == "/api/save" && req.HttpMethod == "POST")
            {
                using var reader = new StreamReader(req.InputStream, Encoding.UTF8);
                string body = await reader.ReadToEndAsync().ConfigureAwait(false);
                Directory.CreateDirectory(Path.GetDirectoryName(_savePath)!);
                string tmp = _savePath + ".tmp";
                await File.WriteAllTextAsync(tmp, body, Encoding.UTF8).ConfigureAwait(false);
                File.Move(tmp, _savePath, true);
                res.StatusCode = 200;
                res.Close();
                return;
            }
            if (rawPath == "/api/reset" && req.HttpMethod == "POST")
            {
                if (File.Exists(_savePath)) File.Delete(_savePath);
                res.StatusCode = 200;
                res.Close();
                return;
            }
            if (rawPath == "/api/open-url" && req.HttpMethod == "POST")
            {
                using var reader = new StreamReader(req.InputStream, Encoding.UTF8);
                string body = await reader.ReadToEndAsync().ConfigureAwait(false);
                using var doc = JsonDocument.Parse(body);
                if (doc.RootElement.TryGetProperty("url", out var uEl))
                {
                    string u = uEl.GetString() ?? "";
                    if (u.StartsWith("https://") || u.StartsWith("http://"))
                        Process.Start(new ProcessStartInfo(u) { UseShellExecute = true });
                }
                res.StatusCode = 200; res.Close(); return;
            }
            if (rawPath == "/api/open-custom" && req.HttpMethod == "POST")
            {
                Directory.CreateDirectory(CustomAssetsDir);
                Process.Start(new ProcessStartInfo("explorer.exe", CustomAssetsDir) { UseShellExecute = true });
                res.StatusCode = 200;
                res.Close();
                return;
            }

            // Static file resolution (assets/custom overrides assets/ automatically!)
            string? filePath = ResolveStaticFile(rawPath);
            if (filePath == null || !File.Exists(filePath))
            {
                res.StatusCode = 404;
                res.Close();
                return;
            }

            string ext = Path.GetExtension(filePath);
            res.ContentType = MimeTypes.TryGetValue(ext, out var mime) ? mime : "application/octet-stream";
            byte[] bytes = await File.ReadAllBytesAsync(filePath).ConfigureAwait(false);
            res.ContentLength64 = bytes.Length;
            await res.OutputStream.WriteAsync(bytes).ConfigureAwait(false);
            res.Close();
        }
        catch
        {
            try { res.StatusCode = 500; res.Close(); } catch { }
        }
    }

    private string? ResolveStaticFile(string urlPath)
    {
        string clean = urlPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
        if (string.IsNullOrEmpty(clean)) clean = "index.html";
        if (clean.Contains("..")) return null;

        if (clean.StartsWith("assets" + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
        {
            string rel = clean.Substring("assets".Length + 1);
            // Custom override check first!
            if (!rel.StartsWith("custom" + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            {
                string userCustom = Path.GetFullPath(Path.Combine(CustomAssetsDir, rel));
                if (userCustom.StartsWith(CustomAssetsDir) && File.Exists(userCustom)) return userCustom;
                string customCandidate = Path.GetFullPath(Path.Combine(_assetsRoot, "custom", rel));
                if (customCandidate.StartsWith(_assetsRoot) && File.Exists(customCandidate)) return customCandidate;
            }
            string assetCandidate = Path.GetFullPath(Path.Combine(_assetsRoot, rel));
            return assetCandidate.StartsWith(_assetsRoot) ? assetCandidate : null;
        }

        string webCandidate = Path.GetFullPath(Path.Combine(_webRoot, clean));
        return webCandidate.StartsWith(_webRoot) ? webCandidate : null;
    }

    private string BuildBootstrapJs()
    {
        var spriteMap = new Dictionary<string, string>();
        var audioMap = new Dictionary<string, string>();
        var dataMap = new Dictionary<string, JsonElement>();
        var customMods = new List<Dictionary<string, object>>();

        // 1. Scan sprites & custom/sprites
        ScanSprites(Path.Combine(_assetsRoot, "sprites"), "/assets/sprites/", spriteMap);
        ScanSprites(Path.Combine(_assetsRoot, "custom", "sprites"), "/assets/custom/sprites/", spriteMap);
        ScanSprites(Path.Combine(CustomAssetsDir, "sprites"), "/assets/custom/sprites/", spriteMap);

        // 2. Scan audio & custom/audio
        ScanAudio(Path.Combine(_assetsRoot, "audio", "sfx"), "/assets/audio/sfx/", audioMap);
        ScanAudio(Path.Combine(_assetsRoot, "audio", "bgm"), "/assets/audio/bgm/", audioMap);
        ScanAudio(Path.Combine(_assetsRoot, "custom", "audio", "sfx"), "/assets/custom/audio/sfx/", audioMap);
        ScanAudio(Path.Combine(_assetsRoot, "custom", "audio", "bgm"), "/assets/custom/audio/bgm/", audioMap);

        // 3. Scan JSON data & custom/data
        ScanData(Path.Combine(_assetsRoot, "data"), dataMap);
        ScanData(Path.Combine(_assetsRoot, "custom", "data"), dataMap);
        ScanData(Path.Combine(CustomAssetsDir, "data"), dataMap);

        var sb = new StringBuilder();
        sb.AppendLine("window.__BRIDGE__ = 'http';");
        sb.AppendLine("window.__NATIVE_HOST__ = 'windows-webview2';");
        sb.AppendLine($"window.__AUDIO_COUNT__ = {audioMap.Count};");
        sb.AppendLine($"window.__SAVE_PATH__ = {JsonSerializer.Serialize(_savePath)};");
        sb.AppendLine($"window.__ASSET_URLS__ = {JsonSerializer.Serialize(spriteMap)};");
        sb.AppendLine($"window.__AUDIO_URLS__ = {JsonSerializer.Serialize(audioMap)};");
        ScanMods(Path.Combine(_assetsRoot, "custom", "mods"), "/assets/custom/mods/", spriteMap, audioMap, customMods);
        ScanMods(Path.Combine(CustomAssetsDir, "mods"), "/assets/custom/mods/", spriteMap, audioMap, customMods);
        sb.AppendLine($"window.__DATA_JSON__ = {JsonSerializer.Serialize(dataMap)};");
        sb.AppendLine($"window.__CUSTOM_MODS__ = {JsonSerializer.Serialize(customMods)};");

        if (File.Exists(_savePath))
        {
            try
            {
                string b64 = Convert.ToBase64String(File.ReadAllBytes(_savePath));
                sb.AppendLine($"window.__NATIVE_SAVE_B64__ = '{b64}';");
            }
            catch { }
        }
        return sb.ToString();
    }

    private static void ScanSprites(string dir, string urlPrefix, Dictionary<string, string> map)
    {
        if (!Directory.Exists(dir)) return;
        foreach (string file in Directory.EnumerateFiles(dir, "*.*", SearchOption.AllDirectories))
        {
            if (!ImgExts.Contains(Path.GetExtension(file))) continue;
            string rel = Path.GetRelativePath(dir, file).Replace('\\', '/');
            string key = Path.ChangeExtension(rel, null);
            map[key] = urlPrefix + rel;
        }
    }

    private static void ScanAudio(string dir, string urlPrefix, Dictionary<string, string> map)
    {
        if (!Directory.Exists(dir)) return;
        foreach (string file in Directory.EnumerateFiles(dir, "*.*", SearchOption.TopDirectoryOnly))
        {
            if (!AudioExts.Contains(Path.GetExtension(file))) continue;
            string name = Path.GetFileName(file);
            string key = Path.GetFileNameWithoutExtension(file);
            map[key] = urlPrefix + name;
        }
    }

    private static void ScanMods(string modsDir, string urlBase, Dictionary<string, string> spriteMap, Dictionary<string, string> audioMap, List<Dictionary<string, object>> mods)
    {
        if (!Directory.Exists(modsDir)) return;
        foreach (string dir in Directory.EnumerateDirectories(modsDir))
        {
            string modFile = Path.Combine(dir, "mod.json");
            if (!File.Exists(modFile)) continue;
            try
            {
                var obj = JsonSerializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(modFile, Encoding.UTF8));
                if (obj == null) continue;
                bool enabled = !obj.TryGetValue("enabled", out var enEl) || enEl?.ToString()?.ToLowerInvariant() != "false";
                string modName = Path.GetFileName(dir);
                if (enabled)
                {
                    ScanSprites(Path.Combine(dir, "sprites"), urlBase + modName + "/sprites/", spriteMap);
                    ScanAudio(Path.Combine(dir, "audio"), urlBase + modName + "/audio/", audioMap);
                    string pJs = Path.Combine(dir, "plugin.js");
                    if (File.Exists(pJs)) obj["_pluginJs"] = File.ReadAllText(pJs, Encoding.UTF8);
                }
                mods.Add(obj);
            }
            catch { }
        }
    }

    private static void ScanData(string dir, Dictionary<string, JsonElement> map)
    {
        if (!Directory.Exists(dir)) return;
        foreach (string file in Directory.EnumerateFiles(dir, "*.json", SearchOption.TopDirectoryOnly))
        {
            try
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(file, Encoding.UTF8));
                map[Path.GetFileNameWithoutExtension(file)] = doc.RootElement.Clone();
            }
            catch { }
        }
    }

    public void Dispose()
    {
        _cts.Cancel();
        try { _listener.Stop(); _listener.Close(); } catch { }
    }
}

internal sealed class GameForm : Form
{
    private readonly WebView2 _webView = new() { Dock = DockStyle.Fill };
    private readonly LocalGameServer _server;
    private bool _fullscreen = false;
    private FormWindowState _prevState;

    public GameForm()
    {
        Text = "NOVA VANGUARD // ARCADE MULTIVERSE";
        BackColor = Color.FromArgb(4, 6, 16);
        ClientSize = new Size(670, 900);
        MinimumSize = new Size(500, 660);
        StartPosition = FormStartPosition.CenterScreen;
        KeyPreview = true;

        string exeDir = AppContext.BaseDirectory;
        string webRoot = Directory.Exists(Path.Combine(exeDir, "web"))
            ? Path.Combine(exeDir, "web")
            : Path.GetFullPath(Path.Combine(exeDir, "..", "..", "src"));
        string assetsRoot = Directory.Exists(Path.Combine(exeDir, "assets"))
            ? Path.Combine(exeDir, "assets")
            : Path.GetFullPath(Path.Combine(exeDir, "..", "..", "assets"));

        string iconPath = Path.Combine(assetsRoot, "icon", "AppIcon.ico");
        if (File.Exists(iconPath))
        {
            try { Icon = new Icon(iconPath); } catch { }
        }

        string appData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "NovaVanguard");
        Directory.CreateDirectory(appData);
        _server = new LocalGameServer(webRoot, assetsRoot, Path.Combine(appData, "save.json"));

        Controls.Add(_webView);
        Load += async (_, _) => await InitWebViewAsync();
        KeyDown += (_, e) =>
        {
            if (e.KeyCode == Keys.F11) ToggleFullscreen();
            else if (e.Control && e.KeyCode == Keys.R) _webView.CoreWebView2?.Reload();
        };
        FormClosed += (_, _) => _server.Dispose();
    }

    private async Task InitWebViewAsync()
    {
        try {
        string userData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NovaVanguard", "WebView2");
        var opts = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
        var env = await CoreWebView2Environment.CreateAsync(null, userData, opts);
        await _webView.EnsureCoreWebView2Async(env);

        _webView.DefaultBackgroundColor = Color.FromArgb(4, 6, 16);
        _webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
        _webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
        _webView.CoreWebView2.Settings.IsZoomControlEnabled = false;
        _webView.CoreWebView2.Navigate(_server.BaseUrl);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            var r = MessageBox.Show(
                "Nova Vanguard requires the free Microsoft Edge WebView2 Runtime to run.\n\nOpen the official Microsoft download page now?",
                "Nova Vanguard — WebView2 Required",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Information
            );
            if (r == DialogResult.Yes)
                Process.Start(new ProcessStartInfo("https://developer.microsoft.com/en-us/microsoft-edge/webview2/") { UseShellExecute = true });
            Close();
        }
    }

    private void ToggleFullscreen()
    {
        _fullscreen = !_fullscreen;
        if (_fullscreen)
        {
            _prevState = WindowState;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            WindowState = _prevState;
        }
    }
}
