package io.github.einzglozz.stickmansiege;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Offline-Rahmen für das Web-Spiel. Alle Dateien kommen aus den App-Assets (assets/www, aus dist/ kopiert)
 * und werden unter einer festen https-Adresse ausgeliefert; die App hat keine Internet-Berechtigung.
 */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String PREFIX = "/assets/";
    private static final String START_URL = "https://" + HOST + PREFIX + "index.html";
    private static final Pattern ASSET_PATH = Pattern.compile("[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*(/[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*)*");
    private static final Pattern FILE_NAME = Pattern.compile("[A-Za-z0-9._-]{1,96}\\.json");
    private static final int MAX_FILE_BYTES = 1024 * 1024;
    private static final int IMPORT_FILE = 41;
    private static final int EXPORT_FILE = 42;
    private static final String BACK_SCRIPT =
        "(function(){try{return !!(window.SiegeApp&&window.SiegeApp.back());}catch(e){return false;}})()";

    private WebView game;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingExport;
    private OnBackInvokedCallback backCallback;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(8, 15, 29));
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // Nur vom Nutzer gewählte Dokumente beim Import einer Sicherung.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebViewClient(new LocalAssets());
        game.setWebChromeClient(new FilePicker());
        game.addJavascriptInterface(new FileBridge(), "SiegeAndroid");

        // Die Spielfläche weicht Kamera-Aussparungen aus; die Ränder füllt die Hintergrundfarbe.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(8, 15, 29));
        root.addView(game, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int left = 0, top = 0, right = 0, bottom = 0;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                DisplayCutout cutout = insets.getDisplayCutout();
                if (cutout != null) {
                    left = cutout.getSafeInsetLeft(); top = cutout.getSafeInsetTop();
                    right = cutout.getSafeInsetRight(); bottom = cutout.getSafeInsetBottom();
                }
            }
            view.setPadding(left, top, right, bottom);
            return insets;
        });
        setContentView(root);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams attributes = getWindow().getAttributes();
            attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(attributes);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            backCallback = this::handleBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }
        hideSystemBars();
        game.loadUrl(START_URL);
    }

    /** Zurück verhält sich wie die Zurück-Knöpfe im Spiel; im Hauptmenü geht die App in den Hintergrund. */
    private void handleBack() {
        if (game == null) { finish(); return; }
        game.evaluateJavascript(BACK_SCRIPT, handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    // Nur bis Android 12. Ab Android 13 ist backCallback registriert, dann ruft Android diese Methode nicht mehr auf.
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        handleBack();
    }

    private static boolean ownPage(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
            && uri.getPort() == -1 && uri.getUserInfo() == null;
    }

    private static String mime(String file) {
        if (file.endsWith(".html")) return "text/html";
        if (file.endsWith(".js")) return "text/javascript";
        if (file.endsWith(".css")) return "text/css";
        if (file.endsWith(".png")) return "image/png";
        if (file.endsWith(".svg")) return "image/svg+xml";
        if (file.endsWith(".webmanifest")) return "application/manifest+json";
        if (file.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    private final class LocalAssets extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !(ownPage(request.getUrl()) && (PREFIX + "index.html").equals(request.getUrl().getPath()));
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (ownPage(uri) && "GET".equals(request.getMethod()) && path != null && path.startsWith(PREFIX)) {
                String file = path.substring(PREFIX.length());
                if (ASSET_PATH.matcher(file).matches()) {
                    try {
                        InputStream stream = getAssets().open("www/" + file);
                        return new WebResourceResponse(mime(file), "UTF-8", 200, "OK",
                            Collections.singletonMap("Cache-Control", "no-cache"), stream);
                    } catch (IOException missing) {
                        // Fällt auf 404 durch.
                    }
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    /** Import einer Sicherung oder eines Geisterlaufs über die Android-Dateiauswahl. */
    private final class FilePicker extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*"); // Das Spiel prüft Format und Größe selbst.
            try {
                startActivityForResult(intent, IMPORT_FILE);
            } catch (ActivityNotFoundException missing) {
                fileCallback.onReceiveValue(null);
                fileCallback = null;
                message(R.string.no_file_picker);
            }
            return true;
        }
    }

    /** window.SiegeAndroid: speichert Sicherungen und Geisterläufe über die Android-Dateiauswahl. */
    public final class FileBridge {
        @JavascriptInterface public void saveFile(String name, String text) {
            if (name == null || text == null) return;
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_FILE_BYTES) return;
            try {
                new JSONObject(text);
            } catch (JSONException invalid) {
                return;
            }
            String title = FILE_NAME.matcher(name).matches() ? name : "Stickman-Siege.json";
            runOnUiThread(() -> {
                if (isFinishing() || game == null || !ownPage(Uri.parse(String.valueOf(game.getUrl())))) return;
                pendingExport = bytes;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, title);
                try {
                    startActivityForResult(intent, EXPORT_FILE);
                } catch (ActivityNotFoundException missing) {
                    pendingExport = null;
                    message(R.string.no_file_picker);
                }
            });
        }
    }

    @SuppressWarnings("deprecation")
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) {
            uri = null;
            message(R.string.pick_document);
        }
        if (request == IMPORT_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
            fileCallback = null;
        } else if (request == EXPORT_FILE) {
            if (uri != null && pendingExport != null) {
                try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                    if (stream == null) throw new IOException("Kein Ausgabestrom");
                    stream.write(pendingExport);
                    message(R.string.file_saved);
                } catch (IOException | SecurityException failed) {
                    message(R.string.file_not_saved);
                }
            }
            pendingExport = null;
        }
    }

    @Override protected void onPause() {
        if (game != null) {
            // Wie beim Wechsel in einen anderen Browser-Tab: laufender Kampf pausiert, Fortschritt wird gespeichert.
            game.evaluateJavascript("window.dispatchEvent(new Event('blur'));", null);
            game.onPause();
            game.pauseTimers();
        }
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (game != null) { game.onResume(); game.resumeTimers(); }
        hideSystemBars();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideSystemBars();
    }

    @Override protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        }
        if (fileCallback != null) { fileCallback.onReceiveValue(null); fileCallback = null; }
        if (game != null) {
            game.removeJavascriptInterface("SiegeAndroid");
            game.destroy();
            game = null;
        }
        super.onDestroy();
    }

    /** Vollbild: Status- und Navigationsleiste erscheinen nur kurz nach einem Wisch vom Rand. */
    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    private void message(int text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }
}
