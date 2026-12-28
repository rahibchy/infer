package io.github.rahibchy.wordgame;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Shows the game in web/, which is packed inside the app. Nothing is loaded from the internet. */
public class MainActivity extends Activity {
    // Never contacted: every request to it is answered from the app's own files.
    private static final String HOST = "wordgame.invalid";
    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        TYPES.put("css", "text/css");
        TYPES.put("js", "text/javascript");
        TYPES.put("webmanifest", "application/manifest+json");
        TYPES.put("png", "image/png");
        TYPES.put("wav", "audio/wav");
    }

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setTextZoom(100);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new Files());
        keepClearOfSystemBars();
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** From Android 15 apps draw behind the status and navigation bars, so leave room for them. */
    private void keepClearOfSystemBars() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        getWindow().setDecorFitsSystemWindows(false);
        getWindow().getDecorView().setOnApplyWindowInsetsListener((view, insets) -> {
            Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            findViewById(android.R.id.content).setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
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

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.closePanel && closePanel()", closed -> {
            if (!"true".equals(closed)) moveTaskToBack(true);
        });
    }

    private class Bridge {
        /** Matches the bars around the page to the theme picked in the game. */
        @JavascriptInterface
        public void setDark(boolean dark) {
            runOnUiThread(() -> {
                View decor = getWindow().getDecorView();
                decor.setBackgroundColor(Color.parseColor(dark ? "#17191b" : "#eceff0"));
                int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) light |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                int flags = decor.getSystemUiVisibility();
                decor.setSystemUiVisibility(dark ? flags & ~light : flags | light);
            });
        }
    }

    private class Files extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String path = request.getUrl().getPath();
            String type = path == null ? null : TYPES.get(path.substring(path.lastIndexOf('.') + 1));
            try {
                if (HOST.equals(request.getUrl().getHost()) && type != null) {
                    String encoding = type.startsWith("image") || type.startsWith("audio") ? null : "utf-8";
                    return new WebResourceResponse(type, encoding, getAssets().open("web" + path));
                }
            } catch (IOException missing) {
                // Falls through to the empty 404 below.
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", new HashMap<>(), null);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true;
        }
    }
}
