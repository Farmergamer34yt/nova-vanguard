#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <gdk/gdkkeysyms.h>
#include <limits.h>
#include <unistd.h>

#include "server.hpp"

static bool g_fullscreen = false;

static std::string getExeDir() {
    char buf[PATH_MAX];
    ssize_t n = ::readlink("/proc/self/exe", buf, sizeof(buf) - 1);
    if (n > 0) {
        buf[n] = '\0';
        return fs::path(buf).parent_path().string();
    }
    return fs::current_path().string();
}

static std::string getSavePath() {
    const char* xdg = std::getenv("XDG_DATA_HOME");
    fs::path base;
    if (xdg && xdg[0] != '\0') base = fs::path(xdg);
    else {
        const char* home = std::getenv("HOME");
        base = fs::path(home ? home : ".") / ".local" / "share";
    }
    fs::path dir = base / "NovaVanguard";
    std::error_code ec;
    fs::create_directories(dir, ec);
    return (dir / "save.json").string();
}

static gboolean onKeyPress(GtkWidget* win, GdkEventKey* ev, gpointer userData) {
    if (ev->keyval == GDK_KEY_F11) {
        g_fullscreen = !g_fullscreen;
        if (g_fullscreen) gtk_window_fullscreen(GTK_WINDOW(win));
        else gtk_window_unfullscreen(GTK_WINDOW(win));
        return TRUE;
    }
    if ((ev->state & GDK_CONTROL_MASK) && (ev->keyval == GDK_KEY_r || ev->keyval == GDK_KEY_R)) {
        webkit_web_view_reload_bypass_cache(WEBKIT_WEB_VIEW(userData));
        return TRUE;
    }
    if ((ev->state & GDK_CONTROL_MASK) && (ev->keyval == GDK_KEY_q || ev->keyval == GDK_KEY_Q)) {
        gtk_main_quit();
        return TRUE;
    }
    return FALSE;
}

int main(int argc, char* argv[]) {
    gtk_init(&argc, &argv);

    std::string exeDir = getExeDir();
    fs::path webRoot = fs::exists(fs::path(exeDir) / "web") ? (fs::path(exeDir) / "web")
        : (fs::exists("/usr/lib/nova-vanguard/web") ? fs::path("/usr/lib/nova-vanguard/web")
        : (fs::path(exeDir).parent_path() / "src"));
    fs::path assetsRoot = fs::exists(fs::path(exeDir) / "assets") ? (fs::path(exeDir) / "assets")
        : (fs::exists("/usr/lib/nova-vanguard/assets") ? fs::path("/usr/lib/nova-vanguard/assets")
        : (fs::path(exeDir).parent_path() / "assets"));

    LocalGameServer server(webRoot.string(), assetsRoot.string(), getSavePath());
    if (!server.start()) {
        g_printerr("Nova Vanguard: failed to start local loopback server.\n");
        return 1;
    }

    GtkWidget* window = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(window), "NOVA VANGUARD // ARCADE MULTIVERSE");
    gtk_window_set_default_size(GTK_WINDOW(window), 670, 900);
    gtk_window_set_position(GTK_WINDOW(window), GTK_WIN_POS_CENTER);
    gtk_widget_set_size_request(window, 500, 660);

    fs::path iconPath = assetsRoot / "icon" / "AppIcon.png";
    if (fs::exists(iconPath)) {
        gtk_window_set_icon_from_file(GTK_WINDOW(window), iconPath.c_str(), nullptr);
    }

    WebKitSettings* settings = webkit_settings_new();
    webkit_settings_set_enable_javascript(settings, TRUE);
    webkit_settings_set_enable_webgl(settings, TRUE);
    webkit_settings_set_hardware_acceleration_policy(settings, WEBKIT_HARDWARE_ACCELERATION_POLICY_ALWAYS);
    webkit_settings_set_media_playback_requires_user_gesture(settings, FALSE);

    GtkWidget* webView = webkit_web_view_new_with_settings(settings);
    GdkRGBA bg = {0.012, 0.018, 0.045, 1.0};
    webkit_web_view_set_background_color(WEBKIT_WEB_VIEW(webView), &bg);

    g_signal_connect(window, "destroy", G_CALLBACK(gtk_main_quit), nullptr);
    g_signal_connect(window, "key-press-event", G_CALLBACK(onKeyPress), webView);
    g_signal_connect(webView, "context-menu", G_CALLBACK(+[]() -> gboolean { return TRUE; }), nullptr);

    gtk_container_add(GTK_CONTAINER(window), webView);
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(webView), server.baseUrl().c_str());

    gtk_widget_show_all(window);
    gtk_main();
    server.stop();
    return 0;
}
