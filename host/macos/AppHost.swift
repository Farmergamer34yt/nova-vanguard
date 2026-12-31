import Cocoa
import WebKit
import AVFoundation

// Crash-proof Native macOS Audio Engine:
// - Pre-converts all SFX PCM buffers to exact hardware mixer format at startup (NEVER disconnects/reconnects nodes while running!)
// - Dual-Deck AVAudioPlayer smooth crossfader (1.1s fade between Menu, 6 Galaxies, Shop, Bonus & 10 Unique Boss themes!)
class NativeAudioEngine: NSObject {
    private var audioURLs: [String: URL] = [:]
    private var pcmBuffers: [String: AVAudioPCMBuffer] = [:]
    private let engine = AVAudioEngine()
    private var playerNodes: [AVAudioPlayerNode] = []
    private var nodeCursor = 0
    private var engineReady = false
    private var mixerFormat: AVAudioFormat?

    // Dual-Deck BGM Crossfader
    private var deckA: AVAudioPlayer?
    private var deckB: AVAudioPlayer?
    private var activeDeckIsA = true
    private var currentBgmName = ""
    private var fadeTimer: Timer?
    private var fadeProgress: Float = 1.0
    private var fadeOutPlayer: AVAudioPlayer?
    private var fadeInPlayer: AVAudioPlayer?

    private var fallbackSounds: [NSSound] = []
    private var assetRoots: [URL]
    private var logURL: URL

    var masterVolume: Float = 1.0
    var sfxVolume: Float = 0.85
    var bgmVolume: Float = 0.45
    var sfxMuted: Bool = false
    var bgmMuted: Bool = false
    var lastMethod: String = "AVEngine"
    var lastError: String = ""

    private let supportedExts = Set(["wav", "mp3", "m4a", "aiff", "aif", "caf", "aac"])

    init(assetRoots: [URL]) {
        self.assetRoots = assetRoots
        let logs = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first!
            .appendingPathComponent("Logs", isDirectory: true)
        try? FileManager.default.createDirectory(at: logs, withIntermediateDirectories: true)
        self.logURL = logs.appendingPathComponent("NovaVanguard.log")
        super.init()
        setupEngine()
        rescan()
    }

    func log(_ msg: String) {
        let line = "[\(Date())] \(msg)\n"
        if let d = line.data(using: .utf8) {
            if FileManager.default.fileExists(atPath: logURL.path),
               let fh = try? FileHandle(forWritingTo: logURL) {
                fh.seekToEndOfFile(); fh.write(d); fh.closeFile()
            } else { try? d.write(to: logURL) }
        }
    }

    private func setupEngine() {
        let mixer = engine.mainMixerNode
        let hwFmt = mixer.outputFormat(forBus: 0)
        guard hwFmt.sampleRate > 0 && hwFmt.channelCount > 0 else {
            log("Hardware mixer format invalid; falling back to NSSound.")
            return
        }
        // Standard stereo Float32 matching hardware sample rate — all nodes permanently connected once!
        let fmt = AVAudioFormat(standardFormatWithSampleRate: hwFmt.sampleRate, channels: hwFmt.channelCount) ?? hwFmt
        self.mixerFormat = fmt

        for _ in 0..<12 {
            let node = AVAudioPlayerNode()
            engine.attach(node)
            engine.connect(node, to: mixer, format: fmt)
            playerNodes.append(node)
        }
        engine.prepare()
        do {
            try engine.start()
            engineReady = true
            log("AVAudioEngine locked @ \(fmt.sampleRate)Hz \(fmt.channelCount)ch")
        } catch {
            engineReady = false
            lastError = error.localizedDescription
            log("AVAudioEngine start error: \(lastError)")
        }
    }

    // Safely convert ANY wav/mp3/m4a file into the fixed mixerFormat at startup
    private func decodeToFixedBuffer(url: URL, targetFmt: AVAudioFormat) -> AVAudioPCMBuffer? {
        do {
            let file = try AVAudioFile(forReading: url)
            let srcFmt = file.processingFormat
            let srcFrames = AVAudioFrameCount(file.length)
            guard srcFrames > 0, let srcBuf = AVAudioPCMBuffer(pcmFormat: srcFmt, frameCapacity: srcFrames) else { return nil }
            try file.read(into: srcBuf)
            if srcFmt == targetFmt { return srcBuf }

            guard let converter = AVAudioConverter(from: srcFmt, to: targetFmt) else { return nil }
            let ratio = targetFmt.sampleRate / srcFmt.sampleRate
            let dstCap = AVAudioFrameCount(Double(srcFrames) * ratio) + 128
            guard let dstBuf = AVAudioPCMBuffer(pcmFormat: targetFmt, frameCapacity: dstCap) else { return nil }

            var consumed = false
            var convErr: NSError?
            let status = converter.convert(to: dstBuf, error: &convErr) { _, outStatus in
                if consumed {
                    outStatus.pointee = .endOfStream
                    return nil
                }
                consumed = true
                outStatus.pointee = .haveData
                return srcBuf
            }
            if status == .error || dstBuf.frameLength == 0 { return nil }
            return dstBuf
        } catch {
            return nil
        }
    }

    func rescan() {
        audioURLs.removeAll()
        pcmBuffers.removeAll()
        let fm = FileManager.default
        for root in assetRoots {
            for rel in ["audio/sfx", "audio/bgm", "custom/audio/sfx", "custom/audio/bgm"] {
                let dir = root.appendingPathComponent(rel, isDirectory: true)
                guard let files = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else { continue }
                for url in files {
                    if supportedExts.contains(url.pathExtension.lowercased()) {
                        audioURLs[url.deletingPathExtension().lastPathComponent] = url
                    }
                }
            }
        }
        if engineReady, let fmt = mixerFormat {
            for (key, url) in audioURLs where !key.hasPrefix("bgm_") {
                if let buf = decodeToFixedBuffer(url: url, targetFmt: fmt) {
                    pcmBuffers[key] = buf
                }
            }
        }
        log("Audio loaded: \(audioURLs.count) total files, \(pcmBuffers.count) pre-converted RAM SFX buffers.")
    }

    var loadedCount: Int { audioURLs.count }

    private var effectiveBgmVol: Float {
        return bgmMuted ? 0.0 : min(1.0, max(0.0, masterVolume * bgmVolume))
    }

    func playSfx(name: String, vol: Float = 1.0) -> Bool {
        if sfxMuted || masterVolume <= 0.001 || sfxVolume <= 0.001 { lastMethod = "MUTED"; return true }
        let gain = min(1.0, max(0.0, masterVolume * sfxVolume * vol))

        // 1. Primary: Pre-converted Fixed-Format AVAudioEngine (ZERO dynamic graph mutations -> 0 crashes!)
        if engineReady, let buf = pcmBuffers[name], !playerNodes.isEmpty {
            if !engine.isRunning { try? engine.start() }
            if engine.isRunning {
                let node = playerNodes[nodeCursor]
                nodeCursor = (nodeCursor + 1) % playerNodes.count
                node.volume = gain
                node.scheduleBuffer(buf, at: nil, options: .interrupts, completionHandler: nil)
                if !node.isPlaying { node.play() }
                lastMethod = "AVEngine"
                return true
            }
        }

        guard let url = audioURLs[name] else { lastError = "Missing '\(name)'"; return false }
        // 2. Fallback: NSSound
        fallbackSounds.removeAll { !$0.isPlaying }
        if fallbackSounds.count < 14, let snd = NSSound(contentsOf: url, byReference: false) {
            snd.volume = gain
            if snd.play() { fallbackSounds.append(snd); lastMethod = "NSSound"; return true }
        }
        return false
    }

    func crossfadeBgm(name: String, fadeSec: Double = 1.1) -> Bool {
        if name == currentBgmName {
            let cur = activeDeckIsA ? deckA : deckB
            if let p = cur {
                p.volume = effectiveBgmVol
                if !bgmMuted && !p.isPlaying { p.play() }
                return true
            }
        }
        guard let url = audioURLs[name] else {
            lastError = "Missing BGM '\(name)'"
            return false
        }

        fadeTimer?.invalidate()
        fadeTimer = nil
        fadeOutPlayer?.stop()
        fadeOutPlayer = nil

        let outgoing = activeDeckIsA ? deckA : deckB
        guard let incoming = try? AVAudioPlayer(contentsOf: url) else { return false }
        incoming.numberOfLoops = -1
        incoming.volume = 0.0
        incoming.prepareToPlay()
        if !bgmMuted { incoming.play() }

        if activeDeckIsA { deckB = incoming } else { deckA = incoming }
        activeDeckIsA = !activeDeckIsA
        currentBgmName = name

        if outgoing == nil || fadeSec <= 0.05 {
            outgoing?.stop()
            incoming.volume = effectiveBgmVol
            return true
        }

        fadeOutPlayer = outgoing
        fadeInPlayer = incoming
        fadeProgress = 0.0
        let startOutVol = outgoing?.volume ?? effectiveBgmVol
        let stepInterval = 0.04
        let stepInc = Float(stepInterval / max(0.1, fadeSec))

        fadeTimer = Timer.scheduledTimer(withTimeInterval: stepInterval, repeats: true) { [weak self] timer in
            guard let self = self else { timer.invalidate(); return }
            self.fadeProgress = min(1.0, self.fadeProgress + stepInc)
            let t = self.fadeProgress
            self.fadeOutPlayer?.volume = startOutVol * (1.0 - t)
            self.fadeInPlayer?.volume = self.effectiveBgmVol * t
            if t >= 1.0 {
                self.fadeOutPlayer?.stop()
                self.fadeOutPlayer = nil
                self.fadeInPlayer = nil
                timer.invalidate()
                self.fadeTimer = nil
            }
        }
        return true
    }

    func stopBgm() {
        fadeTimer?.invalidate(); fadeTimer = nil
        deckA?.stop(); deckA = nil
        deckB?.stop(); deckB = nil
        fadeOutPlayer = nil; fadeInPlayer = nil
        currentBgmName = ""
    }

    func updateAudioSettings(master: Float, sfx: Float, bgm: Float, sfxMute: Bool, bgmMute: Bool) {
        masterVolume = min(1.0, max(0.0, master))
        sfxVolume = min(1.0, max(0.0, sfx))
        bgmVolume = min(1.0, max(0.0, bgm))
        sfxMuted = sfxMute
        bgmMuted = bgmMute

        let cur = activeDeckIsA ? deckA : deckB
        if bgmMuted {
            cur?.pause()
            fadeOutPlayer?.pause()
        } else {
            cur?.volume = effectiveBgmVol
            if let p = cur, !p.isPlaying { p.play() }
        }
    }
}

class SaveStore {
    let fileURL: URL
    private let legacyURL: URL

    init() {
        let appSup = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dir = appSup.appendingPathComponent("NovaVanguard", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        self.fileURL = dir.appendingPathComponent("save.json")
        self.legacyURL = appSup.appendingPathComponent("GalagaUltra/save.json")
    }

    func loadRawJSON() -> String? {
        if let d = try? Data(contentsOf: fileURL), let s = String(data: d, encoding: .utf8) { return s }
        // Auto-migrate previous GalagaUltra progress seamlessly!
        if let d = try? Data(contentsOf: legacyURL), let s = String(data: d, encoding: .utf8) { return s }
        return nil
    }

    func saveRawJSON(_ json: String) {
        guard let d = json.data(using: .utf8) else { return }
        try? d.write(to: fileURL, options: .atomic)
    }

    func deleteSave() {
        try? FileManager.default.removeItem(at: fileURL)
    }
}

class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var webView: WKWebView!
    var audio: NativeAudioEngine!
    let saveStore = SaveStore()
    var resURL: URL!
    var projectRoot: URL?
    var assetRoots: [URL] = []

    func resolveAssetRoots() {
        resURL = Bundle.main.resourceURL ?? URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        var roots: [URL] = [resURL.appendingPathComponent("assets", isDirectory: true)]
        let candidateProj = Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent()
        let liveAssets = candidateProj.appendingPathComponent("assets", isDirectory: true)
        if FileManager.default.fileExists(atPath: liveAssets.path) {
            projectRoot = candidateProj
            roots.append(liveAssets)
        }
        // Always-writable user custom mods directory (works even when installed to /Applications!)
        let appSup = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
            .appendingPathComponent("NovaVanguard", isDirectory: true)
        let userCustomRoot = appSup.appendingPathComponent("custom", isDirectory: true)
        try? FileManager.default.createDirectory(at: userCustomRoot, withIntermediateDirectories: true)
        roots.append(appSup)
        assetRoots = roots
    }

    func buildBootstrapScript() -> String {
        let fm = FileManager.default
        let imgExts = Set(["png", "webp", "jpg", "jpeg", "gif"])
        var spriteMap: [String: String] = [:]
        var dataMap: [String: Any] = [:]
        var customMods: [[String: Any]] = []
        for root in assetRoots {
            for prefix in ["sprites", "custom/sprites"] {
                let base = root.appendingPathComponent(prefix, isDirectory: true)
                if let en = fm.enumerator(at: base, includingPropertiesForKeys: nil) {
                    for case let fileURL as URL in en {
                        guard imgExts.contains(fileURL.pathExtension.lowercased()) else { continue }
                        let rel = fileURL.path.replacingOccurrences(of: base.path + "/", with: "")
                        spriteMap[(rel as NSString).deletingPathExtension] = fileURL.absoluteString
                    }
                }
            }
            for prefix in ["data", "custom/data"] {
                let dir = root.appendingPathComponent(prefix, isDirectory: true)
                guard let files = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else { continue }
                for fileURL in files where fileURL.pathExtension.lowercased() == "json" {
                    let key = fileURL.deletingPathExtension().lastPathComponent
                    if let d = try? Data(contentsOf: fileURL), let obj = try? JSONSerialization.jsonObject(with: d) {
                        dataMap[key] = obj
                    }
                }
            }
        }
        // 3. Scan additive mod packs in custom/mods/*/mod.json (+ optional sprites/audio/plugin.js!)
        for root in assetRoots {
            let modsDir = root.appendingPathComponent("custom/mods", isDirectory: true)
            guard let dirs = try? fm.contentsOfDirectory(at: modsDir, includingPropertiesForKeys: nil) else { continue }
            for modDir in dirs {
                let modFile = modDir.appendingPathComponent("mod.json")
                guard let md = try? Data(contentsOf: modFile),
                      var mObj = (try? JSONSerialization.jsonObject(with: md)) as? [String: Any] else { continue }
                let enabled = (mObj["enabled"] as? Bool) ?? true
                if enabled {
                    // Register mod sprites
                    let mSpr = modDir.appendingPathComponent("sprites", isDirectory: true)
                    if let en = fm.enumerator(at: mSpr, includingPropertiesForKeys: nil) {
                        for case let fu as URL in en {
                            guard imgExts.contains(fu.pathExtension.lowercased()) else { continue }
                            let rel = fu.path.replacingOccurrences(of: mSpr.path + "/", with: "")
                            spriteMap[(rel as NSString).deletingPathExtension] = fu.absoluteString
                        }
                    }
                    // Load optional plugin.js
                    let pFile = modDir.appendingPathComponent("plugin.js")
                    if let pStr = try? String(contentsOf: pFile, encoding: .utf8) {
                        mObj["_pluginJs"] = pStr
                    }
                }
                customMods.append(mObj)
            }
        }
        let modsJSON = (try? JSONSerialization.data(withJSONObject: customMods)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        let spriteJSON = (try? JSONSerialization.data(withJSONObject: spriteMap)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        let dataJSON = (try? JSONSerialization.data(withJSONObject: dataMap)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        var js = """
        window.__NATIVE_AUDIO__ = true;
        window.__NATIVE_HOST__ = 'swift';
        window.__AUDIO_COUNT__ = \(audio.loadedCount);
        window.__SAVE_PATH__ = '\(saveStore.fileURL.path.replacingOccurrences(of: "'", with: ""))';
        window.__ASSET_URLS__ = \(spriteJSON);
        window.__DATA_JSON__ = \(dataJSON);
        window.__CUSTOM_MODS__ = \(modsJSON);
        """
        if let saved = saveStore.loadRawJSON() {
            js += "\nwindow.__NATIVE_SAVE_B64__ = '\(Data(saved.utf8).base64EncodedString())';"
        }
        return js
    }

    func loadGamePage() {
        audio.rescan()
        let ucc = webView.configuration.userContentController
        ucc.removeAllUserScripts()
        ucc.addUserScript(WKUserScript(source: buildBootstrapScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let liveIndex = projectRoot?.appendingPathComponent("src/index.html")
        if let li = liveIndex, FileManager.default.fileExists(atPath: li.path), let pr = projectRoot {
            webView.loadFileURL(li, allowingReadAccessTo: pr)
        } else {
            webView.loadFileURL(resURL.appendingPathComponent("web/index.html"), allowingReadAccessTo: resURL)
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        resolveAssetRoots()
        audio = NativeAudioEngine(assetRoots: assetRoots)
        setupMenuBar()

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 670, height: 900), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "NOVA VANGUARD // ARCADE MULTIVERSE"
        window.backgroundColor = NSColor(calibratedRed: 0.012, green: 0.018, blue: 0.045, alpha: 1.0)
        window.minSize = NSSize(width: 500, height: 660)
        window.collectionBehavior = [.fullScreenPrimary]
        window.center(); window.delegate = self

        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "nativeAudio")
        config.userContentController.add(self, name: "nativeSave")

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.setValue(false, forKey: "drawsBackground")
        window.contentView?.addSubview(webView)
        loadGamePage()

        window.makeKeyAndOrderFront(nil); window.makeFirstResponder(webView)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationWillTerminate(_ notification: Notification) { audio.stopBgm() }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    @objc func reloadCustomAssets(_ sender: Any?) { audio.stopBgm(); loadGamePage() }
    @objc func openCustomFolder(_ sender: Any?) {
        NSWorkspace.shared.open(projectRoot?.appendingPathComponent("assets/custom", isDirectory: true) ?? resURL.appendingPathComponent("assets", isDirectory: true))
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "nativeAudio", let dict = message.body as? [String: Any], let cmd = dict["cmd"] as? String {
            switch cmd {
            case "sfx": if let n = dict["name"] as? String { _ = audio.playSfx(name: n, vol: (dict["vol"] as? NSNumber)?.floatValue ?? 1.0) }
            case "bgm":
                if let n = dict["name"] as? String {
                    let fade = (dict["fade"] as? NSNumber)?.doubleValue ?? 1.1
                    _ = audio.crossfadeBgm(name: n, fadeSec: fade)
                }
            case "bgmStop": audio.stopBgm()
            case "settings":
                audio.updateAudioSettings(
                    master: (dict["master"] as? NSNumber)?.floatValue ?? audio.masterVolume,
                    sfx:    (dict["sfx"] as? NSNumber)?.floatValue ?? audio.sfxVolume,
                    bgm:    (dict["bgm"] as? NSNumber)?.floatValue ?? audio.bgmVolume,
                    sfxMute:(dict["sfxMute"] as? Bool) ?? audio.sfxMuted,
                    bgmMute:(dict["bgmMute"] as? Bool) ?? audio.bgmMuted
                )
            case "test":
                let ok = audio.playSfx(name: "victory", vol: 1.0)
                let errEsc = audio.lastError.replacingOccurrences(of: "'", with: "")
                webView.evaluateJavaScript("window.__onAudioStatus && window.__onAudioStatus({ok:\(ok ? "true" : "false"),count:\(audio.loadedCount),host:'\(audio.lastMethod)',err:'\(errEsc)'});", completionHandler: nil)
            case "openCustom": openCustomFolder(nil)
            case "reloadAssets": reloadCustomAssets(nil)
            case "resetSave": saveStore.deleteSave()
            case "openUrl":
                if let uStr = dict["url"] as? String, let u = URL(string: uStr) {
                    NSWorkspace.shared.open(u)
                }
            case "selfUpdate":
                if let uStr = dict["url"] as? String, let u = URL(string: uStr) {
                    let appPath = Bundle.main.bundleURL.path
                    let script = """
                    set -e
                    TMPDIR="/tmp/nv_self_update"
                    rm -rf "$TMPDIR" && mkdir -p "$TMPDIR"
                    curl -fL "$1" -o "$TMPDIR/update.zip"
                    ditto -x -k "$TMPDIR/update.zip" "$TMPDIR/extract"
                    NEWAPP=$(find "$TMPDIR/extract" -maxdepth 3 -name "Nova Vanguard.app" -print -quit)
                    if [ -n "$NEWAPP" ]; then
                      sleep 1
                      rm -rf "$2"
                      cp -R "$NEWAPP" "$2"
                      xattr -cr "$2" 2>/dev/null || true
                      open "$2"
                    fi
                    """
                    let p = Process()
                    p.executableURL = URL(fileURLWithPath: "/bin/bash")
                    p.arguments = ["-c", script, "_", u.absoluteString, appPath]
                    try? p.run()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { NSApp.terminate(nil) }
                }
            default: break
            }
        } else if message.name == "nativeSave", let jsonStr = message.body as? String {
            saveStore.saveRawJSON(jsonStr)
        }
    }

    private func setupMenuBar() {
        let mainMenu = NSMenu()
        let appItem = NSMenuItem(); mainMenu.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Open Custom Assets Folder...", action: #selector(openCustomFolder(_:)), keyEquivalent: "o")
        appMenu.addItem(withTitle: "Reload Custom Assets & Code", action: #selector(reloadCustomAssets(_:)), keyEquivalent: "r")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quit Nova Vanguard", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu

        // Standard Edit menu: without it Cmd+C / Cmd+V never reach text fields (save codes, bug reports)
        let editItem = NSMenuItem(); mainMenu.addItem(editItem)
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu

        let winItem = NSMenuItem(); mainMenu.addItem(winItem)
        let winMenu = NSMenu(title: "Window")
        let fsItem = NSMenuItem(title: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fsItem.keyEquivalentModifierMask = [.command, .control]
        winMenu.addItem(fsItem)
        winMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        winMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        winItem.submenu = winMenu
        NSApp.mainMenu = mainMenu
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
