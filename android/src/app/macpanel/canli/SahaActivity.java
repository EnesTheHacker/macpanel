package app.macpanel.canli;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Canlı saha görüntüsü. Dışarıdan gelen bu sayfa durmadan çizim yapar ve uygulamanın ekranını kilitlerdi; bu yüzden
 * ayrı bir süreçte (AndroidManifest: ":saha"), uygulamanın üstünde açılan bir pencerede çalışır.
 */
public final class SahaActivity extends Activity {
    static final String ID = "[A-Za-z0-9._-]{1,80}";
    private static final int BAR = 48, FOOT = 44; // dp
    private static boolean named;

    private TextView name;
    private WebView web;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 28 && !named) {
            named = true;
            try {
                WebView.setDataDirectorySuffix("saha"); // iki süreç aynı tarayıcı klasörünü kullanamaz
            } catch (IllegalStateException ignored) {
                // bu süreçte tarayıcı zaten açılmış
            }
        }
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundResource(R.drawable.saha);
        root.setClipToOutline(true);
        root.addView(bar(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(BAR)));
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // telefonun tarayıcı bileşeni kullanılamıyor
            finish();
            return;
        }
        settings();
        root.addView(web);
        setContentView(root);
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        getWindow().setGravity(Gravity.CENTER);
        setFinishOnTouchOutside(true);
        size();
        load();
    }

    private View bar() {
        LinearLayout l = new LinearLayout(this);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setBackgroundColor(getColor(R.color.green));
        l.setPadding(px(16), 0, 0, 0);
        name = new TextView(this);
        name.setTextColor(Color.WHITE);
        name.setTextSize(16);
        name.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        l.addView(name, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageButton x = new ImageButton(this);
        x.setImageResource(R.drawable.ic_x);
        x.setBackgroundColor(Color.TRANSPARENT);
        x.setContentDescription("Kapat");
        x.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });
        l.addView(x, new LinearLayout.LayoutParams(px(BAR), px(BAR)));
        return l;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void settings() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setBackgroundColor(getColor(R.color.green));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return Site.serve(SahaActivity.this, r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!r.isForMainFrame() || Site.own(u)) return false;
                try {
                    if ("https".equals(u.getScheme())) startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (ActivityNotFoundException ignored) {
                    // tarayıcı yok
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                finish(); // yalnızca bu pencere kapanır, uygulama etkilenmez
                return true;
            }
        });
    }

    private void load() {
        String id = getIntent().getStringExtra("id"), t = getIntent().getStringExtra("t");
        if (id == null || !id.matches(ID)) {
            finish();
            return;
        }
        name.setText(t == null || t.isEmpty() ? "Saha görüntüsü" : t);
        web.loadUrl(Site.BASE + "saha.html?m=" + id);
    }

    /** Dikeyde telefonun eni kadar; yan çevrilince yüksekliğe sığacak kadar. */
    private void size() {
        DisplayMetrics d = getResources().getDisplayMetrics();
        int h = Math.max(px(150), Math.min(Math.round(d.widthPixels * 0.75f), d.heightPixels - px(BAR + FOOT + 56)));
        web.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, h + px(FOOT)));
        getWindow().setLayout(Math.min(d.widthPixels, Math.max(px(320), Math.round(h / 0.75f))), ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private int px(int dp) {
        return Math.round(dp * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (web != null) size();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (web != null) load();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web != null) web.onResume();
    }

    @Override
    protected void onStop() {
        if (web != null) web.onPause();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
