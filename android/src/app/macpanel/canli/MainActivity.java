package app.macpanel.canli;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

/** Uygulamanın ekranı: site, uygulamanın içinden açılır. Sayfa ile uygulama bir mesaj kanalından konuşur. */
public final class MainActivity extends Activity {
    static MainActivity me;
    static boolean front;
    private static boolean pitch; // saha penceresi üstte açık; uygulama arkada hâlâ görünüyor
    private static final String GO = "(m=[A-Za-z0-9]{1,40}|bulten|canli|tavsiye|kupon)";

    private final Handler h = new Handler(Looper.getMainLooper());
    private LinearLayout root;
    private FrameLayout box;
    private View top, bottom;
    private WebView web;
    private WebMessagePort port;
    private String go = "";
    private boolean batteryAsked;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        me = this;
        Note.channels(this);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        top = new View(this);
        box = new FrameLayout(this);
        bottom = new View(this);
        root.addView(top, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));
        root.addView(box, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(bottom, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));
        setContentView(root);
        edges();
        paint(getColor(R.color.green), getColor(R.color.bar), Color.luminance(getColor(R.color.bar)) < 0.5f);
        go = b != null ? clean(b.getString("go")) : clean(getIntent().getStringExtra("go"));
        open();
    }

    // ---------- ekran kenarları ----------
    /** Yeni Android sürümlerinde sayfa durum çubuğunun altına da uzanır; üstte ve altta o kadar boşluk bırakılır. */
    private void edges() {
        if (Build.VERSION.SDK_INT < 30) return;
        getWindow().setDecorFitsSystemWindows(false);
        getWindow().setNavigationBarContrastEnforced(false);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                Insets s = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()), k = in.getInsets(WindowInsets.Type.ime());
                height(top, s.top);
                height(bottom, Math.max(s.bottom, k.bottom));
                root.setPadding(s.left, 0, s.right, 0);
                return WindowInsets.CONSUMED;
            }
        });
    }

    private static void height(View v, int px) {
        ViewGroup.LayoutParams p = v.getLayoutParams();
        if (p.height == px) return;
        p.height = px;
        v.setLayoutParams(p);
    }

    private void paint(int up, int down, boolean dark) {
        top.setBackgroundColor(up);
        bottom.setBackgroundColor(down);
        root.setBackgroundColor(up);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            WindowInsetsController c = getWindow().getInsetsController();
            int nav = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(dark ? 0 : nav, nav | WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
        } else {
            getWindow().setStatusBarColor(up);
            getWindow().setNavigationBarColor(down);
            getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
    }

    // ---------- sayfa ----------
    @SuppressLint("SetJavaScriptEnabled")
    private void open() {
        port = null;
        try {
            web = new WebView(this);
        } catch (RuntimeException e) {
            TextView t = new TextView(this);
            t.setText("Ekran açılamadı. Play Store'dan \"Android System WebView\" uygulamasını güncelleyip yeniden dene.");
            t.setPadding(60, 60, 60, 60);
            t.setGravity(Gravity.CENTER);
            t.setBackgroundColor(getColor(R.color.page));
            box.addView(t);
            return;
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false); // gol sesi
        s.setTextZoom(Math.min(120, s.getTextZoom())); // çok büyük yazı boyutunda oranlar taşmasın
        web.setBackgroundColor(getColor(R.color.page));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return Site.serve(MainActivity.this, r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!r.isForMainFrame() || (Site.own(u) && !u.getPath().endsWith(".apk"))) return false;
                browser(u);
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                port = null;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (v == web && port == null) connect();
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                if (v == web) {
                    go = place();
                    drop();
                    h.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            if (web == null && !isDestroyed()) open();
                        }
                    }, 800);
                }
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 29) Hang.watch(web);
        box.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(Site.BASE + "index.html?app=1" + (go.isEmpty() ? "" : "#" + go));
        go = "";
    }

    private void drop() {
        WebView v = web;
        web = null;
        port = null;
        if (v == null) return;
        box.removeView(v);
        v.destroy();
    }

    /** Sayfada açık olan yer ("m=…", "kupon" gibi). */
    private String place() {
        String u = web == null ? null : web.getUrl();
        return u == null ? "" : clean(Uri.parse(u).getFragment());
    }

    private static String clean(String s) {
        return s != null && s.matches(GO) ? s : "";
    }

    private void browser(Uri u) {
        String s = u.getScheme();
        if (!"https".equals(s) && !"http".equals(s)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException e) {
            say("Bu bağlantıyı açacak bir tarayıcı bulunamadı.");
        }
    }

    // ---------- sayfayla konuşma ----------
    private void connect() {
        WebMessagePort[] p = web.createWebMessageChannel();
        port = p[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override
            public void onMessage(WebMessagePort q, WebMessage m) {
                try {
                    hear(new JSONObject(m.getData()));
                } catch (JSONException ignored) {
                    // tanınmayan mesaj
                }
            }
        });
        web.postWebMessage(new WebMessage("macpanel", new WebMessagePort[]{p[1]}), Uri.parse(Site.ORIGIN));
    }

    private void send(JSONObject o) {
        if (port == null) return;
        try {
            port.postMessage(new WebMessage(o.toString()));
        } catch (IllegalStateException e) { // sayfa o arada kapandı
            port = null;
        }
    }

    private void send(String k, Object v) {
        try {
            send(new JSONObject().put(k, v));
        } catch (JSONException ignored) {
            // olamaz: anahtar sabit
        }
    }

    private void say(String s) {
        send("say", s);
    }

    /** Uygulamanın durumu: izleme açık mı, izinler tamam mı, sürüm. */
    private void state() {
        try {
            PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
            send("st", new JSONObject().put("on", Site.on(this)).put("perm", Note.allowed(this)).put("bat", freeBattery()).put("saha", Build.VERSION.SDK_INT >= 28).put("ver", p.versionName).put("code", p.versionCode));
        } catch (JSONException | PackageManager.NameNotFoundException ignored) {
            // kendi paketimiz hep bulunur
        }
    }

    static void changed() {
        if (me != null) me.state();
    }

    private void hear(JSONObject o) {
        String c = o.optString("c");
        if (c.equals("hi")) {
            state();
        } else if (c.equals("on")) {
            Site.on(this, true);
            if (Note.allowed(this)) ready();
            else permission();
            state();
        } else if (c.equals("off")) {
            Site.on(this, false);
            WatchService.stop(this);
            state();
        } else if (c.equals("perm")) {
            permission();
        } else if (c.equals("bat")) {
            battery();
        } else if (c.equals("test")) {
            try {
                Note.show(this, new JSONObject().put("ch", "tip").put("tag", "deneme").put("sub", "Deneme").put("title", "Bildirimler çalışıyor").put("body", "Canlı tavsiyeler bu şekilde gelecek."));
            } catch (JSONException ignored) {
                // olamaz
            }
        } else if (c.equals("saha")) {
            String id = o.optString("id");
            if (Build.VERSION.SDK_INT < 28 || !id.matches(SahaActivity.ID)) return;
            pitch = true;
            startActivity(new Intent(this, SahaActivity.class).putExtra("id", id).putExtra("t", o.optString("t")));
        } else if (c.equals("copy")) {
            ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Kupon", o.optString("t")));
        } else if (c.equals("col")) {
            try {
                paint(Color.parseColor(o.optString("top")), Color.parseColor(o.optString("bot")), o.optInt("dark") == 1);
            } catch (IllegalArgumentException ignored) {
                // renk okunamadı: olduğu gibi kalsın
            }
        }
    }

    // ---------- izinler ----------
    private void ready() {
        WatchService.start(this);
        if (!freeBattery() && !batteryAsked) battery();
    }

    private void permission() {
        if (Note.allowed(this)) {
            state();
            return;
        }
        String p = Manifest.permission.POST_NOTIFICATIONS;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED && (!Site.asked(this) || shouldShowRequestPermissionRationale(p))) {
            requestPermissions(new String[]{p}, 1);
            return;
        }
        try {
            startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } catch (ActivityNotFoundException e) {
            say("Telefonun ayarlarından MaçPanel bildirimlerine izin ver.");
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        super.onRequestPermissionsResult(code, p, r);
        if (Site.on(this)) {
            if (Note.allowed(this)) ready();
            else WatchService.start(this);
        }
        state();
    }

    private boolean freeBattery() {
        return ((PowerManager) getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName());
    }

    @SuppressLint("BatteryLife")
    private void battery() {
        batteryAsked = true;
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (ActivityNotFoundException | SecurityException e) {
            try {
                startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            } catch (ActivityNotFoundException x) {
                say("Telefonun pil ayarlarından MaçPanel için kısıtlamayı kaldır.");
            }
        }
    }

    // ---------- yaşam döngüsü ----------
    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        String g = clean(i.getStringExtra("go"));
        if (g.isEmpty()) return;
        if (port != null) send("go", g);
        else if (web != null) web.loadUrl(Site.BASE + "index.html?app=1#" + g);
        else go = g;
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web != null) web.onResume();
    }

    @Override
    protected void onResume() {
        super.onResume();
        front = true;
        pitch = false;
        if (Site.on(this)) WatchService.start(this);
        state();
    }

    @Override
    protected void onPause() {
        if (!pitch) front = false;
        super.onPause();
    }

    @Override
    protected void onStop() {
        front = pitch = false;
        if (web != null) web.onPause();
        super.onStop();
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        b.putString("go", place());
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        drop();
        if (me == this) me = null;
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("!!(window.MT&&MT.app&&MT.app.back())", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if ("true".equals(v)) return;
                if (web != null && web.canGoBack()) web.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
