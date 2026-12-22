package app.macpanel.canli;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;

/** Telefon açılınca, uygulama güncellenince ve kurulan saat gelince izleyiciyi uyandırır. */
public final class Wake extends BroadcastReceiver {
    static final String ALARM = "app.macpanel.canli.WAKE", OFF = "app.macpanel.canli.OFF";

    @Override
    public void onReceive(Context c, Intent i) {
        if (OFF.equals(i.getAction())) { // bildirimdeki "Durdur"
            Site.on(c, false);
            WatchService.stop(c);
            MainActivity.changed();
            return;
        }
        if (!Site.on(c)) return;
        WatchService s = WatchService.me;
        if (s != null) s.wake();
        else WatchService.start(c);
    }

    private static PendingIntent intent(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, Wake.class).setAction(ALARM), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void at(Context c, int seconds) {
        AlarmManager a = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        a.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + seconds * 1000L, intent(c));
    }

    static void cancel(Context c) {
        ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(intent(c));
    }
}
