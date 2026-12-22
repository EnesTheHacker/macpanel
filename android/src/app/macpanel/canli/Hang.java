package app.macpanel.canli;

import android.annotation.TargetApi;
import android.os.SystemClock;
import android.webkit.WebView;
import android.webkit.WebViewRenderProcess;
import android.webkit.WebViewRenderProcessClient;

/**
 * Sayfa 15 saniye boyunca dokunmalara yanıt veremezse (Android 10 ve üstü haber verir) tarayıcı sürecini kapatır.
 * Ekran ve arka plan izleyicisi onRenderProcessGone ile kaldığı yerden yeniden açılır.
 * Çok yavaş bir telefonda sayfa üst üste baştan başlamasın diye süre her seferinde iki katına çıkar (15, 30, 60, en çok 120 sn);
 * 10 dakika sorunsuz geçince yine 15 saniyeye iner.
 */
@TargetApi(29)
final class Hang extends WebViewRenderProcessClient {
    private static final int FIRST = 3, MOST = 24; // 5 saniyelik uyarı sayısı
    private static int need = FIRST;
    private static long last = -1;
    private int n;

    static void watch(WebView w) {
        w.setWebViewRenderProcessClient(new Hang());
    }

    @Override
    public void onRenderProcessUnresponsive(WebView v, WebViewRenderProcess p) { // en az 5 saniye arayla yinelenir
        long now = SystemClock.elapsedRealtime();
        if (last >= 0 && now - last > 10 * 60000L) need = FIRST;
        if (++n < need || p == null) return;
        n = 0;
        last = now;
        need = Math.min(MOST, need * 2);
        p.terminate();
    }

    @Override
    public void onRenderProcessResponsive(WebView v, WebViewRenderProcess p) {
        n = 0;
    }
}
