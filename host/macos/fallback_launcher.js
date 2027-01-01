ObjC.import('Cocoa');
ObjC.import('WebKit');

function run(argv) {
  var htmlPath = argv[0], resDir = argv[1], iconPath = argv[2];
  var fm = $.NSFileManager.defaultManager;
  var roots = [resDir + '/assets'];
  var projRoot = $(resDir).stringByDeletingLastPathComponent.stringByDeletingLastPathComponent.stringByDeletingLastPathComponent.stringByDeletingLastPathComponent.js;
  if (fm.fileExistsAtPath($(projRoot + '/assets'))) {
    roots.push(projRoot + '/assets');
    if (fm.fileExistsAtPath($(projRoot + '/src/index.html'))) htmlPath = projRoot + '/src/index.html';
  }

  var audioMap = {}, spriteMap = {}, dataMap = {};
  var audioExts = { wav:1, mp3:1, m4a:1, aiff:1, aif:1, caf:1 };
  var imgExts = { png:1, webp:1, jpg:1, jpeg:1, gif:1 };

  function listFiles(dir) {
    if (!fm.fileExistsAtPath($(dir))) return [];
    var arr = fm.contentsOfDirectoryAtPathError($(dir), null);
    if (!arr || arr.isNil()) return [];
    var out = [];
    for (var i = 0; i < arr.count; i++) out.push(arr.objectAtIndex(i).js);
    return out;
  }

  for (var ri = 0; ri < roots.length; ri++) {
    var rt = roots[ri];
    ['audio/sfx', 'audio/bgm', 'custom/audio/sfx', 'custom/audio/bgm'].forEach(function(sub) {
      var d = rt + '/' + sub;
      listFiles(d).forEach(function(fn) {
        var dot = fn.lastIndexOf('.');
        if (dot > 0 && audioExts[fn.slice(dot + 1).toLowerCase()]) audioMap[fn.slice(0, dot)] = d + '/' + fn;
      });
    });
    ['sprites', 'custom/sprites'].forEach(function(sr) {
      ['ships', 'enemies', 'bosses', 'rovers', 'items', 'labyrinth', 'portraits', 'busts', 'subterra', 'drift', 'crossing'].forEach(function(sc) {
        var sd = rt + '/' + sr + '/' + sc;
        listFiles(sd).forEach(function(fn) {
          var dot = fn.lastIndexOf('.');
          if (dot > 0 && imgExts[fn.slice(dot + 1).toLowerCase()]) {
            spriteMap[sc + '/' + fn.slice(0, dot)] = $.NSURL.fileURLWithPath($(sd + '/' + fn)).absoluteString.js;
          }
        });
      });
    });
    ['data', 'custom/data'].forEach(function(sub) {
      var dd = rt + '/' + sub;
      listFiles(dd).forEach(function(fn) {
        if (!fn.endsWith('.json')) return;
        var str = $.NSString.stringWithContentsOfFileEncodingError($(dd + '/' + fn), 4, null);
        if (str && !str.isNil()) { try { dataMap[fn.slice(0, -5)] = JSON.parse(str.js); } catch (_) {} }
      });
    });
  }

  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy(0);
  if (iconPath) { var ic = $.NSImage.alloc.initWithContentsOfFile($(iconPath)); if (ic) app.setApplicationIconImage(ic); }
  var mainMenu = $.NSMenu.alloc.init, appItem = $.NSMenuItem.alloc.init; mainMenu.addItem(appItem);
  var appMenu = $.NSMenu.alloc.init;
  appMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($('Quit Nova Vanguard'), 'terminate:', $('q')));
  appItem.submenu = appMenu;
  var editItem = $.NSMenuItem.alloc.init; mainMenu.addItem(editItem);
  var editMenu = $.NSMenu.alloc.initWithTitle($('Edit'));
  [['Cut', 'cut:', 'x'], ['Copy', 'copy:', 'c'], ['Paste', 'paste:', 'v'], ['Select All', 'selectAll:', 'a']].forEach(function(m) {
    editMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($(m[0]), m[1], $(m[2])));
  });
  editItem.submenu = editMenu; app.mainMenu = mainMenu;

  var activeSfx = [], bgmSound = null, currentBgm = '';
  var masterVol = 1.0, sfxVol = 0.85, bgmVol = 0.45, sfxMuted = false, bgmMuted = false;

  var appSup = fm.URLsForDirectoryInDomains(14, 1).objectAtIndex(0).path.js + '/NovaVanguard';
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(appSup), true, null, null);
  var savePath = appSup + '/save.json';

  function playSfx(name, vol) {
    if (sfxMuted) return { ok: true, method: 'MUTED' };
    var path = audioMap[name]; if (!path) return { ok: false, method: 'MISSING' };
    var gain = Math.min(1.0, masterVol * sfxVol * (vol || 1.0));
    try {
      var snd = $.NSSound.alloc.initWithContentsOfFileByReference($(path), false);
      if (snd && !snd.isNil()) { snd.volume = gain; if (snd.play) { activeSfx.push(snd); if (activeSfx.length > 14) activeSfx.shift(); return { ok: true, method: 'NSSound' }; } }
    } catch (_) {}
    return { ok: false, method: 'FAIL' };
  }
  function stopBgm() { if (bgmSound) { try { bgmSound.stop; } catch (_) {} bgmSound = null; } currentBgm = ''; }
  function playBgm(name) {
    if (name === currentBgm && bgmSound) { bgmSound.volume = bgmMuted ? 0 : masterVol * bgmVol; return; }
    stopBgm(); currentBgm = name; if (bgmMuted) return;
    var path = audioMap[name]; if (!path) return;
    var snd = $.NSSound.alloc.initWithContentsOfFileByReference($(path), false);
    if (snd && !snd.isNil()) { snd.loops = true; snd.volume = masterVol * bgmVol; if (snd.play) bgmSound = snd; }
  }

  var webViewRef = null;
  ObjC.registerSubclass({
    name: 'NovaVanguardFallbackV6', superclass: 'NSObject',
    protocols: ['NSApplicationDelegate', 'NSWindowDelegate', 'WKScriptMessageHandler'],
    methods: {
      'applicationShouldTerminateAfterLastWindowClosed:': { types: ['bool', ['id']], implementation: function() { stopBgm(); return true; } },
      'applicationWillTerminate:': { types: ['void', ['id']], implementation: function() { stopBgm(); } },
      'userContentController:didReceiveScriptMessage:': {
        types: ['void', ['id', 'id']],
        implementation: function(ucc, msg) {
          var name = msg.name.js;
          if (name === 'nativeSave') $(msg.body.js).writeToFileAtomicallyEncodingError($(savePath), true, 4, null);
          else if (name === 'nativeAudio') {
            var body = ObjC.deepUnwrap(msg.body); if (!body || !body.cmd) return;
            if (body.cmd === 'sfx') playSfx(body.name, body.vol);
            else if (body.cmd === 'bgm') playBgm(body.name);
            else if (body.cmd === 'bgmStop') stopBgm();
            else if (body.cmd === 'settings') {
              if (typeof body.master === 'number') masterVol = body.master;
              if (typeof body.sfx === 'number') sfxVol = body.sfx;
              if (typeof body.bgm === 'number') bgmVol = body.bgm;
              sfxMuted = !!body.sfxMute; bgmMuted = !!body.bgmMute;
              if (bgmMuted) stopBgm(); else if (bgmSound) bgmSound.volume = masterVol * bgmVol;
            } else if (body.cmd === 'test') {
              var res = playSfx('victory', 1.0);
              if (webViewRef) webViewRef.evaluateJavaScriptCompletionHandler($("window.__onAudioStatus && window.__onAudioStatus({ok:" + res.ok + ",count:" + Object.keys(audioMap).length + ",host:'" + res.method + "',err:''});"), null);
            } else if (body.cmd === 'openCustom') $.NSWorkspace.sharedWorkspace.openFile($(roots[roots.length - 1] + '/custom'));
            else if (body.cmd === 'resetSave') fm.removeItemAtPathError($(savePath), null);
            else if (body.cmd === 'openUrl' && body.url) $.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString($(body.url)));
          }
        }
      }
    }
  });
  var delegate = $.NovaVanguardFallbackV6.alloc.init; app.delegate = delegate;
  var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0, 0, 670, 900), 1 | 2 | 4 | 8, 2, false);
  win.title = $('NOVA VANGUARD // GALACTIC ODYSSEY');
  win.backgroundColor = $.NSColor.colorWithRedGreenBlueAlpha(0.012, 0.018, 0.045, 1.0);
  win.minSize = $.NSMakeSize(500, 660); win.collectionBehavior = (1 << 7); win.center; win.delegate = delegate;

  var config = $.WKWebViewConfiguration.alloc.init;
  config.userContentController.addScriptMessageHandlerName(delegate, $('nativeAudio'));
  config.userContentController.addScriptMessageHandlerName(delegate, $('nativeSave'));

  var initJS = "window.__NATIVE_AUDIO__=true;window.__NATIVE_HOST__='jxa';window.__AUDIO_COUNT__=" + Object.keys(audioMap).length +
    ";window.__SAVE_PATH__='" + savePath + "';window.__ASSET_URLS__=" + JSON.stringify(spriteMap) + ";window.__DATA_JSON__=" + JSON.stringify(dataMap) + ";";
  if (fm.fileExistsAtPath($(savePath))) {
    var d = $.NSData.dataWithContentsOfFile($(savePath));
    if (d && !d.isNil()) initJS += "window.__NATIVE_SAVE_B64__='" + d.base64EncodedStringWithOptions(0).js + "';";
  }
  config.userContentController.addUserScript($.WKUserScript.alloc.initWithSourceInjectionTimeForMainFrameOnly($(initJS), 0, true));

  var webView = $.WKWebView.alloc.initWithFrameConfiguration(win.contentView.bounds, config);
  webViewRef = webView; webView.autoresizingMask = 2 | 16;
  try { webView.setValueForKey($.NO, $('drawsBackground')); } catch (e) {}
  var accessDir = fm.fileExistsAtPath($(projRoot + '/assets')) ? projRoot : resDir;
  webView.loadFileURLAllowingReadAccessToURL($.NSURL.fileURLWithPath($(htmlPath)), $.NSURL.fileURLWithPath($(accessDir)));
  win.contentView.addSubview(webView); win.makeKeyAndOrderFront(null); win.makeFirstResponder(webView);
  app.activateIgnoringOtherApps(true); app.run;
}
