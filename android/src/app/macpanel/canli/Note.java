package app.macpanel.canli;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONObject;

/** Telefon bildirimleri. */
final class Note {
    static final int WATCH = 1;
    private static final int EVENT = 2;
    private static final int GREEN = 0xFF1C6631;

    private Note() { }

    static NotificationManager nm(Context c) {
        return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    static boolean allowed(Context c) {
        return nm(c).areNotificationsEnabled();
    }

    static void channels(Context c) {
        channel(c, "tip", "Canlı tavsiyeler", "Oynanan maçlarda uygun bahis çıkınca", NotificationManager.IMPORTANCE_HIGH);
        channel(c, "mac", "Favori ve kupon maçları", "Gol, kırmızı kart, devre arası ve maç sonu", NotificationManager.IMPORTANCE_HIGH);
        channel(c, "kupon", "Kupon sonuçları", "Takip ettiğin kupon tutunca ya da yatınca", NotificationManager.IMPORTANCE_HIGH);
        channel(c, "sonuc", "Tavsiye sonuçları", "Verilen tavsiye tuttu mu? Sessiz gelir.", NotificationManager.IMPORTANCE_LOW);
        channel(c, "izle", "Arka plan izleme", "Uygulama canlı maçları izlerken duran sessiz bildirim", NotificationManager.IMPORTANCE_LOW);
    }

    private static void channel(Context c, String id, String name, String about, int importance) {
        NotificationChannel ch = new NotificationChannel(id, name, importance);
        ch.setDescription(about);
        boolean loud = importance >= NotificationManager.IMPORTANCE_HIGH;
        ch.enableVibration(loud);
        ch.setShowBadge(loud);
        nm(c).createNotificationChannel(ch);
    }

    /** Dokununca uygulamada açılacak yer: "m=<maç>", "kupon" ya da boş. */
    private static PendingIntent open(Context c, String go) {
        Intent i = new Intent(c, MainActivity.class).setAction("ac:" + go).putExtra("go", go)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** İzleme sürerken duran sessiz bildirim. */
    static Notification watch(Context c, String status) {
        PendingIntent off = PendingIntent.getBroadcast(c, 0, new Intent(c, Wake.class).setAction(Wake.OFF),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, "izle")
                .setSmallIcon(R.drawable.ic_stat).setColor(GREEN)
                .setContentTitle(status)
                .setContentText("Bildirimler açık")
                .setOngoing(true).setShowWhen(false).setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setContentIntent(open(c, ""))
                .addAction(new Notification.Action.Builder(null, "Durdur", off).build());
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    /** Sayfadan gelen haberi bildirime çevirir. Alanlar için js/watch.js'e bak. */
    static void show(Context c, JSONObject e) {
        String ch = e.optString("ch"), id = e.optString("id"), title = e.optString("title"), body = e.optString("body"), more = e.optString("more"), sub = e.optString("sub");
        if (title.isEmpty()) return;
        boolean tip = ch.equals("tip");
        String go = ch.equals("kupon") ? "kupon" : id.isEmpty() ? "" : "m=" + id;
        Notification.Builder b = new Notification.Builder(c, tip && e.optBoolean("quiet") ? "sonuc" : tip || ch.equals("kupon") ? ch : "mac")
                .setSmallIcon(R.drawable.ic_stat).setColor(GREEN)
                .setContentTitle(title).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(more.isEmpty() ? body : body + "\n" + more))
                .setAutoCancel(true).setShowWhen(true).setWhen(System.currentTimeMillis())
                .setCategory(tip ? Notification.CATEGORY_RECOMMENDATION : Notification.CATEGORY_EVENT)
                .setContentIntent(open(c, go));
        if (!sub.isEmpty()) b.setSubText(sub);
        nm(c).notify(e.optString("tag", title), EVENT, b.build());
    }
}
