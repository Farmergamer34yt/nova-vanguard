# Nova Vanguard on Android

**Status: beta.** The full game runs, with touch controls for every mode.

## Install
1. Download `NovaVanguard-<version>-Android.apk` on your phone.
2. Open it. Android asks you to allow installs from the app you downloaded it with. Allow it, then tap **Install**.
3. Later versions install over the top and keep your progress.

Needs Android 8.0 or newer with an up-to-date *Android System WebView* (it updates itself through the Play Store). A Bluetooth or USB gamepad works too.

To bring progress from a computer, use **Settings → Save Transfer** on both.

## Build
You need Node 22, a JDK (17 or newer) and the Android SDK, which comes with Android Studio. `ffmpeg` is optional and makes the app much smaller.

```bash
node tools/build-android.mjs                                  # dist/NovaVanguard-<version>-Android.apk
node tools/touch-test.mjs --apk dist/NovaVanguard-*-Android.apk   # plays the packed app with touch events
adb install -r dist/NovaVanguard-*-Android.apk                # put it on a connected phone
```

There is no Gradle project and there are no libraries to download. The script calls the SDK tools directly.

## How it works
- `android/java/…/MainActivity.java` is the whole native app. It shows the game full screen in a WebView, serves the files from inside the APK, writes the save file, and sends Back to the game.
- `src/js/touch.js` is the touch layer. It is shared with the website, so phone browsers get the same controls. Add `?touch` to the address to try it on a computer.
- The app only uses the internet for **Check Updates**.

## Signing
Builds are signed with `android/beta.keystore`. That key is public so anyone's test build installs over anyone else's. It proves nothing about who made an app, so only install builds from the official Releases page.

Before publishing on Google Play, create a private key and keep it out of this repository:

```bash
NOVA_KEYSTORE=/path/to/private.keystore NOVA_KEYSTORE_PASS=… NOVA_KEY_ALIAS=… node tools/build-android.mjs
```

An app signed with a different key can't update an installed beta. Players would need to export a save code, uninstall the beta, then install the new one.

## Not done yet
- Google Play release: needs an app bundle (`.aab`), a private key and a store listing.
- Custom mod folders. The Mod Manager is hidden on Android.
