package app.macpanel.canli;

import android.annotation.SuppressLint;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Uygulama kapalıyken de canlı maçları izler. İşi görünmeyen bir sayfa (bg.html) yapar:
 * oranları ve skorları alır, tavsiyeyi hesaplar, haber çıkınca buraya bildirir.
 */
public final class WatchService extends Service {
    static WatchService me;

    private final Handler h = new Handler(Looper.getMainLooper());
    private WebView web;
    private PowerManager.WakeLock lock;
    private volatile long beat;
    private long alarm;
    private boolean waiting;
    private String status = "Canlı maçlar izleniyor";

    static void start(Context c) {
        if (me != null) return;
        try {
            c.startForegroundService(new Intent(c, WatchService.class));
        } catch (RuntimeException e) { // Android arka plandan başlatmaya izin vermedi: biraz sonra yine dene
            Wake.at(c, 900);
        }
    }

    static void stop(Context c) {
        Wake.cancel(c);
        c.stopService(new Intent(c, WatchService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        me = this;
        Note.channels(this);
        lock = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "macpanel:izle");
        lock.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(Note.WATCH, Note.watch(this, status), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(Note.WATCH, Note.watch(this, status));
        } catch (RuntimeException e) {
            Wake.at(this, 900);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!Site.on(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (web == null && !waiting) {
            if (MainActivity.front) { // uygulamanın ekranı da şimdi açılıyor: işlemciyi önce ona bırak
                waiting = true;
                lock.acquire(20000);
                h.postDelayed(first, 5000);
            } else load();
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void load() {
        h.removeCallbacks(reload);
        h.removeCallbacks(first);
        waiting = false;
        lock.acquire(90000);
        beat = SystemClock.uptimeMillis();
        sleepUntil(900);
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // telefonun tarayıcı bileşeni o an güncelleniyor olabilir
            web = null;
            h.postDelayed(reload, 60000);
            return;
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setLoadsImagesAutomatically(false);
        web.addJavascriptInterface(new Bridge(), "App");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return Site.serve(WatchService.this, r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !Site.own(r.getUrl()); // izleyici sayfası başka yere gidemez
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                if (v == web) {
                    drop();
                    h.postDelayed(reload, 3000);
                }
                return true;
            }
        });
        web.loadUrl(Site.BASE + "bg.html");
        h.removeCallbacks(guard);
        h.postDelayed(guard, 60000);
    }

    private void drop() {
        WebView v = web;
        web = null;
        if (v != null) v.destroy();
    }

    private final Runnable first = new Runnable() {
        @Override
        public void run() {
            waiting = false;
            if (web == null) load();
        }
    };

    private final Runnable reload = new Runnable() {
        @Override
        public void run() {
            drop();
            load();
        }
    };

    /** Sayfa 3 dakika ses vermezse yeniden açılır. */
    private final Runnable guard = new Runnable() {
        @Override
        public void run() {
            if (SystemClock.uptimeMillis() - beat > 180000) reload.run();
            else h.postDelayed(this, 60000);
        }
    };

    /** Saat geldi: telefonu bir süre uyanık tut, sayfa verileri tazelesin. */
    void wake() {
        alarm = 0;
        lock.acquire(60000);
        sleepUntil(900);
        if (web == null) load();
        else web.evaluateJavascript("window.MT&&MT.bg&&MT.bg.wake()", null);
    }

    private void sleepUntil(int seconds) {
        long t = SystemClock.elapsedRealtime() + seconds * 1000L;
        if (alarm > SystemClock.elapsedRealtime() && alarm <= t + 30000 && alarm > t - 300000) return; // yeterince yakın bir uyanma zaten kurulu
        alarm = t;
        Wake.at(this, seconds);
    }

    private void plan(int seconds) {
        if (seconds <= 0) { // canlı maç var: ekran kapalıyken de çalış. Sayfa susarsa kilit kendiliğinden kalkar.
            lock.acquire(120000);
            sleepUntil(900);
        } else {
            if (lock.isHeld()) lock.acquire(10000);
            sleepUntil(seconds);
        }
    }

    /** Uygulamadan kapatılınca (son kullanılanlardan silinince) bazı telefonlar servisi de durdurur; birazdan geri gel. */
    @Override
    public void onTaskRemoved(Intent i) {
        alarm = 0;
        sleepUntil(60);
    }

    @Override
    public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        drop();
        if (lock.isHeld()) lock.release();
        me = null;
        super.onDestroy();
    }

    /** bg.html'in çağırdıkları. Yalnızca uygulamanın içindeki o sayfa erişebilir. */
    private final class Bridge {
        @JavascriptInterface
        public void beat() {
            beat = SystemClock.uptimeMillis();
        }

        @JavascriptInterface
        public void post(final String json) {
            h.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        JSONObject e = new JSONObject(json);
                        if (MainActivity.front && !"tip".equals(e.optString("ch"))) return; // uygulama açıkken ekranda zaten görünüyor
                        Note.show(WatchService.this, e);
                    } catch (JSONException ignored) {
                        // bozuk haber gösterilmez
                    }
                }
            });
        }

        @JavascriptInterface
        public void status(final String s) {
            h.post(new Runnable() {
                @Override
                public void run() {
                    if (me == null || s == null || s.equals(status)) return;
                    status = s;
                    Note.nm(WatchService.this).notify(Note.WATCH, Note.watch(WatchService.this, s));
                }
            });
        }

        @JavascriptInterface
        public void plan(final int seconds) {
            h.post(new Runnable() {
                @Override
                public void run() {
                    if (me != null) WatchService.this.plan(seconds);
                }
            });
        }
    }
}
