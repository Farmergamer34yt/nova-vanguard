#pragma once

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

#include <algorithm>
#include <atomic>
#include <cctype>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

namespace fs = std::filesystem;

class LocalGameServer {
public:
    LocalGameServer(std::string webRoot, std::string assetsRoot, std::string savePath)
        : webRoot_(fs::weakly_canonical(webRoot)),
          assetsRoot_(fs::weakly_canonical(assetsRoot)),
          savePath_(std::move(savePath)), userCustomDir_(fs::path(savePath_).parent_path() / "custom") {
        std::error_code ec; fs::create_directories(userCustomDir_, ec);
    }

    ~LocalGameServer() { stop(); }

    bool start() {
        listenFd_ = ::socket(AF_INET, SOCK_STREAM, 0);
        if (listenFd_ < 0) return false;
        int opt = 1;
        ::setsockopt(listenFd_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        addr.sin_port = 0; // Ephemeral free port

        if (::bind(listenFd_, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) {
            ::close(listenFd_); listenFd_ = -1; return false;
        }
        socklen_t len = sizeof(addr);
        if (::getsockname(listenFd_, reinterpret_cast<sockaddr*>(&addr), &len) < 0) {
            ::close(listenFd_); listenFd_ = -1; return false;
        }
        port_ = ntohs(addr.sin_port);
        if (::listen(listenFd_, 32) < 0) {
            ::close(listenFd_); listenFd_ = -1; return false;
        }

        running_ = true;
        thread_ = std::thread([this]() { serveLoop(); });
        return true;
    }

    void stop() {
        running_ = false;
        if (listenFd_ >= 0) {
            ::shutdown(listenFd_, SHUT_RDWR);
            ::close(listenFd_);
            listenFd_ = -1;
        }
        if (thread_.joinable()) thread_.join();
    }

    int port() const { return port_; }
    std::string baseUrl() const { return "http://127.0.0.1:" + std::to_string(port_) + "/"; }

private:
    fs::path webRoot_;
    fs::path assetsRoot_;
    std::string savePath_;
    fs::path userCustomDir_;
    int listenFd_ = -1;
    int port_ = 0;
    std::atomic<bool> running_{false};
    std::thread thread_;

    static std::string toLower(std::string s) {
        std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
        return s;
    }

    static std::string jsonEscape(const std::string& s) {
        std::string out;
        out.reserve(s.size() + 8);
        for (unsigned char c : s) {
            switch (c) {
                case '"':  out += "\\\""; break;
                case '\\': out += "\\\\"; break;
                case '\n': out += "\\n"; break;
                case '\r': out += "\\r"; break;
                case '\t': out += "\\t"; break;
                default: out += static_cast<char>(c); break;
            }
        }
        return out;
    }

    static std::string base64Encode(const std::string& in) {
        static const char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        std::string out;
        out.reserve(((in.size() + 2) / 3) * 4);
        int val = 0, valb = -6;
        for (unsigned char c : in) {
            val = (val << 8) + c;
            valb += 8;
            while (valb >= 0) { out.push_back(tbl[(val >> valb) & 0x3F]); valb -= 6; }
        }
        if (valb > -6) out.push_back(tbl[((val << 8) >> (valb + 8)) & 0x3F]);
        while (out.size() % 4) out.push_back('=');
        return out;
    }

    static std::string readFileBytes(const fs::path& p) {
        std::ifstream f(p, std::ios::binary);
        if (!f) return {};
        std::ostringstream ss;
        ss << f.rdbuf();
        return ss.str();
    }

    static std::string mimeFor(const std::string& ext) {
        std::string e = toLower(ext);
        if (e == ".html") return "text/html; charset=utf-8";
        if (e == ".css")  return "text/css; charset=utf-8";
        if (e == ".js")   return "application/javascript; charset=utf-8";
        if (e == ".json") return "application/json; charset=utf-8";
        if (e == ".png")  return "image/png";
        if (e == ".jpg" || e == ".jpeg") return "image/jpeg";
        if (e == ".webp") return "image/webp";
        if (e == ".gif")  return "image/gif";
        if (e == ".svg")  return "image/svg+xml";
        if (e == ".wav")  return "audio/wav";
        if (e == ".mp3")  return "audio/mpeg";
        if (e == ".m4a")  return "audio/mp4";
        if (e == ".ogg")  return "audio/ogg";
        if (e == ".aac")  return "audio/aac";
        if (e == ".aiff") return "audio/aiff";
        return "application/octet-stream";
    }

    static std::string urlDecode(const std::string& s) {
        std::string out;
        for (size_t i = 0; i < s.size(); ++i) {
            if (s[i] == '%' && i + 2 < s.size()) {
                int v = 0;
                std::istringstream iss(s.substr(i + 1, 2));
                if (iss >> std::hex >> v) { out.push_back(static_cast<char>(v)); i += 2; continue; }
            }
            out.push_back(s[i]);
        }
        return out;
    }

    std::string buildBootstrapJs() const {
        static const std::set<std::string> imgExts{".png", ".webp", ".jpg", ".jpeg", ".gif"};
        static const std::set<std::string> audExts{".wav", ".mp3", ".m4a", ".ogg", ".aac", ".aiff"};

        std::map<std::string, std::string> spriteMap;
        std::map<std::string, std::string> audioMap;
        std::map<std::string, std::string> dataMap;
        std::vector<std::string> customMods;

        auto scanSprites = [&](const fs::path& dir, const std::string& prefix) {
            if (!fs::exists(dir)) return;
            for (const auto& entry : fs::recursive_directory_iterator(dir)) {
                if (!entry.is_regular_file()) continue;
                if (!imgExts.count(toLower(entry.path().extension().string()))) continue;
                std::string rel = fs::relative(entry.path(), dir).generic_string();
                size_t dot = rel.find_last_of('.');
                std::string key = (dot == std::string::npos) ? rel : rel.substr(0, dot);
                spriteMap[key] = prefix + rel;
            }
        };
        auto scanAudio = [&](const fs::path& dir, const std::string& prefix) {
            if (!fs::exists(dir)) return;
            for (const auto& entry : fs::directory_iterator(dir)) {
                if (!entry.is_regular_file()) continue;
                if (!audExts.count(toLower(entry.path().extension().string()))) continue;
                audioMap[entry.path().stem().string()] = prefix + entry.path().filename().string();
            }
        };
        auto scanData = [&](const fs::path& dir) {
            if (!fs::exists(dir)) return;
            for (const auto& entry : fs::directory_iterator(dir)) {
                if (!entry.is_regular_file() || toLower(entry.path().extension().string()) != ".json") continue;
                std::string raw = readFileBytes(entry.path());
                if (!raw.empty()) dataMap[entry.path().stem().string()] = raw;
            }
        };

        scanSprites(assetsRoot_ / "sprites", "/assets/sprites/");
        scanSprites(assetsRoot_ / "custom" / "sprites", "/assets/custom/sprites/");
        scanAudio(assetsRoot_ / "audio" / "sfx", "/assets/audio/sfx/");
        scanAudio(assetsRoot_ / "audio" / "bgm", "/assets/audio/bgm/");
        scanAudio(assetsRoot_ / "custom" / "audio" / "sfx", "/assets/custom/audio/sfx/");
        scanAudio(assetsRoot_ / "custom" / "audio" / "bgm", "/assets/custom/audio/bgm/");
        scanData(assetsRoot_ / "data");
        scanData(assetsRoot_ / "custom" / "data");
        scanData(userCustomDir_ / "data");
        auto scanMods = [&](const fs::path& modsDir) {
            if (!fs::exists(modsDir)) return;
            for (const auto& entry : fs::directory_iterator(modsDir)) {
                if (!entry.is_directory()) continue;
                fs::path mf = entry.path() / "mod.json";
                if (!fs::exists(mf)) continue;
                std::string raw = readFileBytes(mf);
                if (!raw.empty()) customMods.push_back(raw);
                std::string mn = entry.path().filename().string();
                scanSprites(entry.path() / "sprites", "/assets/custom/mods/" + mn + "/sprites/");
                scanAudio(entry.path() / "audio", "/assets/custom/mods/" + mn + "/audio/");
            }
        };
        scanMods(assetsRoot_ / "custom" / "mods");
        scanMods(userCustomDir_ / "mods");

        std::ostringstream js;
        js << "window.__BRIDGE__ = 'http';\n";
        js << "window.__NATIVE_HOST__ = 'linux-webkitgtk';\n";
        js << "window.__AUDIO_COUNT__ = " << audioMap.size() << ";\n";
        js << "window.__SAVE_PATH__ = \"" << jsonEscape(savePath_) << "\";\n";

        js << "window.__ASSET_URLS__ = {";
        bool first = true;
        for (const auto& [k, v] : spriteMap) {
            if (!first) js << ",";
            first = false;
            js << "\"" << jsonEscape(k) << "\":\"" << jsonEscape(v) << "\"";
        }
        js << "};\n";

        js << "window.__AUDIO_URLS__ = {";
        first = true;
        for (const auto& [k, v] : audioMap) {
            if (!first) js << ",";
            first = false;
            js << "\"" << jsonEscape(k) << "\":\"" << jsonEscape(v) << "\"";
        }
        js << "};\n";

        js << "window.__DATA_JSON__ = {";
        first = true;
        for (const auto& [k, v] : dataMap) {
            if (!first) js << ",";
            first = false;
            js << "\"" << jsonEscape(k) << "\":" << v;
        }
        js << "};\n";

        js << "window.__CUSTOM_MODS__ = [";
        for (size_t mi = 0; mi < customMods.size(); ++mi) { if (mi) js << ","; js << customMods[mi]; }
        js << "];\n";
        if (fs::exists(savePath_)) {
            std::string saved = readFileBytes(savePath_);
            if (!saved.empty()) js << "window.__NATIVE_SAVE_B64__ = '" << base64Encode(saved) << "';\n";
        }
        return js.str();
    }

    fs::path resolveStatic(const std::string& rawPath) const {
        std::string clean = urlDecode(rawPath);
        size_t q = clean.find('?');
        if (q != std::string::npos) clean = clean.substr(0, q);
        while (!clean.empty() && clean[0] == '/') clean.erase(clean.begin());
        if (clean.empty()) clean = "index.html";
        if (clean.find("..") != std::string::npos) return {};

        if (clean.rfind("assets/", 0) == 0) {
            std::string rel = clean.substr(7);
            if (rel.rfind("custom/", 0) != 0) {
                fs::path uCustom = userCustomDir_ / rel;
                if (fs::exists(uCustom) && fs::is_regular_file(uCustom)) return uCustom;
                fs::path customP = assetsRoot_ / "custom" / rel;
                if (fs::exists(customP) && fs::is_regular_file(customP)) return customP;
            }
            fs::path p = assetsRoot_ / rel;
            if (fs::exists(p) && fs::is_regular_file(p)) return p;
            return {};
        }
        fs::path p = webRoot_ / clean;
        if (fs::exists(p) && fs::is_regular_file(p)) return p;
        return {};
    }

    static void sendResponse(int fd, int code, const std::string& ctype, const std::string& body) {
        std::ostringstream hdr;
        hdr << "HTTP/1.1 " << code << (code == 200 ? " OK" : " Not Found") << "\r\n"
            << "Content-Type: " << ctype << "\r\n"
            << "Content-Length: " << body.size() << "\r\n"
            << "Cache-Control: no-store\r\n"
            << "Connection: close\r\n\r\n";
        std::string h = hdr.str();
        ::send(fd, h.data(), h.size(), MSG_NOSIGNAL);
        if (!body.empty()) ::send(fd, body.data(), body.size(), MSG_NOSIGNAL);
    }

    void handleClient(int fd) {
        std::string req;
        char buf[4096];
        size_t headerEnd = std::string::npos;
        size_t contentLength = 0;

        while (true) {
            ssize_t n = ::recv(fd, buf, sizeof(buf), 0);
            if (n <= 0) break;
            req.append(buf, static_cast<size_t>(n));
            if (headerEnd == std::string::npos) {
                headerEnd = req.find("\r\n\r\n");
                if (headerEnd != std::string::npos) {
                    std::string low = toLower(req.substr(0, headerEnd));
                    size_t clPos = low.find("content-length:");
                    if (clPos != std::string::npos) {
                        contentLength = static_cast<size_t>(std::strtoull(low.c_str() + clPos + 15, nullptr, 10));
                    }
                }
            }
            if (headerEnd != std::string::npos && req.size() >= headerEnd + 4 + contentLength) break;
            if (req.size() > 8 * 1024 * 1024) break;
        }

        if (headerEnd == std::string::npos) { ::close(fd); return; }
        std::istringstream lineStream(req.substr(0, req.find("\r\n")));
        std::string method, path;
        lineStream >> method >> path;
        std::string body = req.substr(headerEnd + 4, contentLength);

        if (path == "/api/bootstrap.js") {
            sendResponse(fd, 200, "application/javascript; charset=utf-8", buildBootstrapJs());
        } else if (path == "/api/save" && method == "POST") {
            fs::create_directories(fs::path(savePath_).parent_path());
            std::string tmp = savePath_ + ".tmp";
            { std::ofstream out(tmp, std::ios::binary); out << body; }
            std::error_code ec;
            fs::rename(tmp, savePath_, ec);
            sendResponse(fd, 200, "text/plain", "ok");
        } else if (path == "/api/reset" && method == "POST") {
            std::error_code ec;
            fs::remove(savePath_, ec);
            sendResponse(fd, 200, "text/plain", "ok");
        } else if (path == "/api/open-url" && method == "POST") {
            size_t p1 = body.find("http");
            if (p1 != std::string::npos) {
                size_t p2 = body.find('"', p1);
                std::string u = body.substr(p1, p2 == std::string::npos ? std::string::npos : p2 - p1);
                std::string cmd = "xdg-open \"" + u + "\" >/dev/null 2>&1 &";
                (void)std::system(cmd.c_str());
            }
            sendResponse(fd, 200, "text/plain", "ok");
        } else if (path == "/api/open-custom" && method == "POST") {
            fs::path cdir = userCustomDir_;
            fs::create_directories(cdir);
            std::string cmd = "xdg-open \"" + cdir.string() + "\" >/dev/null 2>&1 &";
            (void)std::system(cmd.c_str());
            sendResponse(fd, 200, "text/plain", "ok");
        } else {
            fs::path file = resolveStatic(path);
            if (file.empty()) sendResponse(fd, 404, "text/plain", "Not Found");
            else sendResponse(fd, 200, mimeFor(file.extension().string()), readFileBytes(file));
        }
        ::close(fd);
    }

    void serveLoop() {
        while (running_) {
            sockaddr_in cli{};
            socklen_t clen = sizeof(cli);
            int fd = ::accept(listenFd_, reinterpret_cast<sockaddr*>(&cli), &clen);
            if (fd < 0) continue;
            std::thread([this, fd]() { handleClient(fd); }).detach();
        }
    }
};
