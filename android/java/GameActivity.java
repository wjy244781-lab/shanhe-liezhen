package com.shanhe.liezhen;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

public final class GameActivity extends Activity {
    private static final int IMPORT = 31;
    private static final int EXPORT = 32;
    private static final int LIMIT = 8_000_000;
    private static final Uri ORIGIN = Uri.parse(BuildSettings.ORIGIN);
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private FrameLayout parent;
    private WebView game;
    private WebMessagePort port;
    private ValueCallback<Uri[]> picker;
    private byte[] pendingSave;
    private int rendererRestarts;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        parent = new FrameLayout(this);
        parent.setBackgroundColor(Color.rgb(16, 29, 28));
        setContentView(parent);

        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            parent.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::gameBack);
        }
        PackageInfo engine = WebView.getCurrentWebViewPackage();
        int major = 0;
        try {
            if (engine != null) major = Integer.parseInt(engine.versionName.split("\\.")[0]);
        } catch (RuntimeException outdated) { /* Show update help below. */ }
        if (major < 110) {
            new AlertDialog.Builder(this).setTitle("请更新系统网页组件")
                .setMessage("游戏需要 Android System WebView 或 Chrome 110 及以上版本。请在系统应用商店更新后重新打开。")
                .setPositiveButton("知道了", (dialog, button) -> finish())
                .setOnCancelListener(dialog -> finish()).show();
            return;
        }
        open();
    }

    private void open() {
        final WebView view = new WebView(this);
        game = view;
        view.setBackgroundColor(Color.rgb(16, 29, 28));
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebView.setWebContentsDebuggingEnabled(BuildSettings.QA);
        WebSettings config = view.getSettings();
        config.setJavaScriptEnabled(true);
        config.setDomStorageEnabled(true);
        config.setAllowFileAccess(false);
        config.setAllowContentAccess(false);
        config.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        config.setJavaScriptCanOpenWindowsAutomatically(false);
        config.setSupportMultipleWindows(false);
        config.setMediaPlaybackRequiresUserGesture(true);
        config.setSupportZoom(false);
        config.setCacheMode(WebSettings.LOAD_NO_CACHE);
        config.setTextZoom(100);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);

        final GameAssets assets = new GameAssets(getAssets(), ORIGIN);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                // No external pages, redirects, popups or app deep-links.
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                return assets.open(req);
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (game == v && url.equals(ORIGIN.toString() + "/")) connect(v);
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                if (v != game) return true;
                disconnect();
                game = null;
                parent.removeView(v);
                v.destroy();
                if (++rendererRestarts <= 2) {
                    notifyUser("画面已重载，可从标题继续征战");
                    parent.post(() -> { if (!isFinishing() && !isDestroyed()) open(); });
                } else {
                    notifyUser("系统内存不足，请关闭其他程序后重试");
                    finish();
                }
                return true;
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (v != game || picker != null || pendingSave != null || params.getMode() != FileChooserParams.MODE_OPEN) {
                    cb.onReceiveValue(null);
                    return true;
                }
                picker = cb;
                Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/json", "text/plain", "application/octet-stream"});
                try { startActivityForResult(choose, IMPORT); }
                catch (ActivityNotFoundException unavailable) {
                    picker = null;
                    cb.onReceiveValue(null);
                    notifyUser("找不到系统文件选择器");
                }
                return true;
            }
        });
        parent.addView(view, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        view.loadUrl(ORIGIN.toString() + "/");
        fullscreen();
    }

    // A one-page message channel handles export and Android back gestures.
    // No Java objects, URL execution or generic file access are exposed to JS.
    private void connect(WebView v) {
        disconnect();
        WebMessagePort[] channel = v.createWebMessageChannel();
        port = channel[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort source, WebMessage event) {
                if (port != source || event == null || event.getData() == null) return;
                String raw = event.getData();
                if (raw.length() > LIMIT * 2) { notifyUser("导出内容过大"); return; }
                try {
                    JSONObject request = new JSONObject(raw);
                    if ("archive".equals(request.optString("action"))) export(request);
                    else if ("portrait".equals(request.optString("action"))) exportPortrait(request);
                } catch (JSONException ex) { notifyUser("导出内容无法读取"); }
            }
        });
        v.postWebMessage(new WebMessage("shanhe.android.v1", new WebMessagePort[]{channel[1]}), ORIGIN);
    }

    private void disconnect() {
        if (port != null) { port.close(); port = null; }
        if (picker != null) { picker.onReceiveValue(null); picker = null; }
        pendingSave = null;
    }

    private void export(JSONObject request) throws JSONException {
        if (picker != null || pendingSave != null) return;
        String name = request.getString("name");
        String text = request.getString("data");
        if (!name.matches("[\\p{L}\\p{N}_-]{1,80}\\.json") || !text.startsWith("{")) {
            notifyUser("无效的存档"); return;
        }
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > LIMIT) { notifyUser("存档超出 8 MB"); return; }
        saveDocument(name, "application/json", bytes);
    }

    private void exportPortrait(JSONObject request) throws JSONException {
        if (picker != null || pendingSave != null) return;
        String name = request.getString("name");
        String data = request.getString("data");
        if (!name.matches("[\\p{L}\\p{N}_-]{1,80}\\.jpg") ||
                data.length() > LIMIT * 4 / 3 + 4) {
            notifyUser("留影名称或大小无效"); return;
        }
        byte[] bytes;
        try { bytes = android.util.Base64.decode(data, android.util.Base64.NO_WRAP); }
        catch (IllegalArgumentException ex) { notifyUser("留影数据无效"); return; }
        if (bytes.length < 4 || bytes.length > LIMIT ||
                bytes[0] != (byte)0xff || bytes[1] != (byte)0xd8 ||
                bytes[bytes.length - 2] != (byte)0xff || bytes[bytes.length - 1] != (byte)0xd9) {
            notifyUser("留影数据无效"); return;
        }
        android.graphics.BitmapFactory.Options info = new android.graphics.BitmapFactory.Options();
        info.inJustDecodeBounds = true;
        android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.length, info);
        if (!"image/jpeg".equals(info.outMimeType) || info.outWidth <= 0 ||
                info.outHeight <= 0 || info.outWidth > 4096 || info.outHeight > 4096) {
            notifyUser("留影尺寸或格式无效"); return;
        }
        saveDocument(name, "image/jpeg", bytes);
    }

    private void saveDocument(String name, String mime, byte[] bytes) {
        pendingSave = bytes;
        Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
            .putExtra(Intent.EXTRA_TITLE, name);
        try { startActivityForResult(save, EXPORT); }
        catch (ActivityNotFoundException ex) {
            pendingSave = null;
            notifyUser("找不到系统文件选择器");
        }
    }

    @Override protected void onActivityResult(int type, int result, Intent data) {
        super.onActivityResult(type, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        boolean valid = uri != null && "content".equals(uri.getScheme());
        if (type == IMPORT && picker != null) {
            ValueCallback<Uri[]> current = picker;
            picker = null;
            current.onReceiveValue(valid ? new Uri[]{uri} : null);
        } else if (type == EXPORT && pendingSave != null) {
            final byte[] bytes = pendingSave;
            pendingSave = null;
            if (!valid) return;
            files.execute(() -> {
                try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                    if (stream == null) throw new IOException("No stream");
                    stream.write(bytes);
                    stream.flush();
                } catch (IOException | RuntimeException ex) {
                    runOnUiThread(() -> notifyUser("导出失败，请检查剩余空间和保存位置"));
                    return;
                }
                runOnUiThread(() -> notifyUser(bytes[0] == (byte)0xff ? "武将留影已保存" : "征战存档已导出"));
            });
        }
    }

    private void gameBack() {
        if (game == null) { moveTaskToBack(true); return; }
        game.evaluateJavascript("window.dispatchEvent(new CustomEvent('shanhe:back',{cancelable:true}))",
            result -> { if (!"false".equals(result)) moveTaskToBack(true); });
    }
    @Override public void onBackPressed() { gameBack(); }

    private void fullscreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ui = getWindow().getInsetsController();
            if (ui != null) {
                ui.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                ui.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    private void notifyUser(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }
    @Override public void onWindowFocusChanged(boolean active) {
        super.onWindowFocusChanged(active);
        if (active) fullscreen();
    }
    @Override public void onConfigurationChanged(Configuration change) {
        super.onConfigurationChanged(change);
        fullscreen();
        parent.requestApplyInsets();
    }
    @Override protected void onPause() {
        if (game != null) {
            game.evaluateJavascript("window.dispatchEvent(new Event('shanhe:sleep'))", null);
            game.onPause();
            CookieManager.getInstance().flush();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (game != null) {
            game.onResume();
            game.evaluateJavascript("window.dispatchEvent(new Event('shanhe:wake'))", null);
        }
        fullscreen();
    }
    @Override protected void onDestroy() {
        disconnect();
        if (game != null) {
            parent.removeView(game);
            game.destroy();
            game = null;
        }
        files.shutdown();
        super.onDestroy();
    }
}
