package io.github.farmergamer34yt.novavanguard;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Android host for Nova Vanguard. Shows the game full screen in a WebView and serves its files
 * straight from the APK, so it plays offline. The page gets two native abilities: save the game,
 * and open a GitHub link in the browser. Deliberately uses no libraries beyond the Android platform.
 */
public class MainActivity extends Activity {
    // Google reserves this domain for in-app content, so it never reaches the network
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        drawBehindCutout();

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(2, 3, 8));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100); // large system fonts would break the HUD layout
        web.addJavascriptInterface(new Bridge(), "NovaAndroid");
        web.setWebViewClient(new Client());
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Uses the full screen on phones with a notch. The field exists from Android 9. */
    private void drawBehindCutout() {
        try {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1); // SHORT_EDGES
            getWindow().setAttributes(p);
        } catch (ReflectiveOperationException e) {
            // Older Android has no cutouts to draw behind
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onPause() {
        web.onPause(); // the page sees itself hidden, pauses the run and silences the music
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** Back pauses a run or leaves a menu. On the home screen it puts the game in the background. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.NV_TOUCH && NV_TOUCH.back())", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!HOST.equals(u.getHost())) return null; // the update check may use the network
            String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
            try {
                if (path.equals("save.js")) return reply("text/javascript", new ByteArrayInputStream(saveScript()));
                return reply(typeOf(path), getAssets().open("web/" + path));
            } catch (IOException e) {
                WebResourceResponse r = reply("text/plain", new ByteArrayInputStream(new byte[0]));
                r.setStatusCodeAndReasonPhrase(404, "Not Found");
                return r;
            }
        }

        // Nothing but the game may load in this window, because this window can write the save file
        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            if (HOST.equals(Uri.parse(url).getHost())) return false;
            openLink(url);
            return true;
        }
    }

    private static WebResourceResponse reply(String type, InputStream body) {
        return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, body);
    }

    private static String typeOf(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".ogg")) return "audio/ogg";
        if (p.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    private void openLink(String url) {
        Uri u = Uri.parse(url);
        if (!"https".equals(u.getScheme())) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (android.content.ActivityNotFoundException e) {
            // No browser installed
        }
    }

    // ---------------- SAVE FILE ----------------
    private final Object saveLock = new Object();

    private File saveFile() {
        return new File(getFilesDir(), "save.json");
    }

    /** Hands the save to the page as it starts, the same way the desktop apps do. */
    private byte[] saveScript() throws IOException {
        String b64 = "";
        synchronized (saveLock) {
            if (saveFile().exists()) {
                try (InputStream in = new FileInputStream(saveFile())) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                    b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                }
            }
        }
        return ("window.__NATIVE_SAVE_B64__='" + b64 + "';").getBytes(StandardCharsets.UTF_8);
    }

    public class Bridge {
        /** Writes to a second file first, so losing power mid-save never costs you your progress. */
        @JavascriptInterface
        public void save(String json) {
            if (json == null || !json.startsWith("{")) return;
            synchronized (saveLock) {
                File tmp = new File(getFilesDir(), "save.tmp");
                try (FileOutputStream out = new FileOutputStream(tmp)) {
                    out.write(json.getBytes(StandardCharsets.UTF_8));
                    out.getFD().sync();
                } catch (IOException e) {
                    return; // storage is full: keep the previous save
                }
                if (!tmp.renameTo(saveFile())) tmp.delete();
            }
        }

        @JavascriptInterface
        public void openUrl(final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openLink(url);
                }
            });
        }
    }
}
