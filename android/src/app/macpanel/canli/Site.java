package app.macpanel.canli;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/**
 * Sitenin dosyaları uygulamanın içindedir; sayfa kendi adresinden açılıyormuş gibi buradan verilir.
 * Böylece uygulama internetsiz de açılır ve ekran ile arka plan izleyicisi aynı kayıtları (favori, kupon) görür.
 */
final class Site {
    static final String HOST = "enesthehacker.github.io";
    static final String ORIGIN = "https://" + HOST;
    static final String ROOT = "/macpanel/";
    static final String BASE = ORIGIN + ROOT;

    private Site() { }

    static boolean own(Uri u) {
        String p = u == null ? null : u.getPath();
        return p != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && p.startsWith(ROOT);
    }

    /** Sitenin kendi dosyasıysa uygulamanın içinden verir; değilse null döner ve istek internete gider. */
    static WebResourceResponse serve(Context c, Uri u) {
        if (!own(u)) return null;
        String p = u.getPath().substring(ROOT.length());
        if (p.equals("surum.json")) return null; // yeni sürüm bilgisi siteden sorulur
        if (p.isEmpty()) p = "index.html";
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        if (p.equals("bg.html")) h.put("Content-Security-Policy", "default-src 'none'; script-src 'self' 'unsafe-inline'; worker-src blob:; connect-src https://sportsbookv2.iddaa.com https://statisticsv2.iddaa.com https://sportscore.com");
        if (p.equals("saha.html")) h.put("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; frame-src https://sportscore.com");
        try {
            if (p.contains("..")) throw new IOException(p);
            String t = type(p);
            return new WebResourceResponse(t, t.startsWith("text/") || t.contains("json") || t.contains("svg") ? "utf-8" : null, 200, "OK", h, c.getAssets().open("site/" + p));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String type(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1);
        if (e.equals("html")) return "text/html";
        if (e.equals("js")) return "text/javascript";
        if (e.equals("css")) return "text/css";
        if (e.equals("svg")) return "image/svg+xml";
        if (e.equals("png")) return "image/png";
        if (e.equals("woff2")) return "font/woff2";
        if (e.equals("json") || e.equals("webmanifest")) return "application/json";
        return "text/plain";
    }

    // ---------- tek ayar: bildirimler açık mı ----------
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("app", Context.MODE_PRIVATE);
    }

    static boolean on(Context c) {
        return prefs(c).getBoolean("on", false);
    }

    static void on(Context c, boolean v) {
        prefs(c).edit().putBoolean("on", v).apply();
    }

    /** Bildirim izni daha önce soruldu mu? Reddedildiyse telefon bir daha sormaz, ayar ekranı açılır. */
    static boolean asked(Context c) {
        boolean r = prefs(c).getBoolean("asked", false);
        if (!r) prefs(c).edit().putBoolean("asked", true).apply();
        return r;
    }
}
