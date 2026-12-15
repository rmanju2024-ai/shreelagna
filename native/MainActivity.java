package in.marriageconnect.app;

import android.Manifest;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.Spannable;
import android.text.SpannableString;
import android.text.style.ForegroundColorSpan;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.LinearInterpolator;
import android.webkit.PermissionRequest;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.getcapacitor.WebViewListener;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;

public class MainActivity extends BridgeActivity {
    private static final int APP_PERMISSIONS = 4102;
    private PermissionRequest pendingWebPermission;
    private boolean askedRuntime;
    private View splash;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        showLaunchSplash();
        attachMicChromeClient();
        askRuntimePermissions();
        loadAuthCallback(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        askRuntimePermissions();
    }

    /** Brand screen shown until the site has loaded, so the WebView never flashes black or blank. */
    private void showLaunchSplash() {
        final int cream = 0xFFFFFAF2;
        getWindow().setBackgroundDrawable(new ColorDrawable(cream));
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setBackgroundColor(cream);
        }

        final float density = getResources().getDisplayMetrics().density;
        final FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(cream);
        overlay.setClickable(true);

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER);

        HeartView heart = new HeartView(this);
        column.addView(heart, new LinearLayout.LayoutParams((int) (112 * density), (int) (104 * density)));

        TextView name = new TextView(this);
        SpannableString brand = new SpannableString("MarriageConnect.in");
        brand.setSpan(new ForegroundColorSpan(0xFFA02030), 0, 15, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        brand.setSpan(new ForegroundColorSpan(0xFFB8860B), 15, brand.length(), Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        name.setText(brand);
        name.setTypeface(Typeface.create("serif", Typeface.BOLD));
        name.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        name.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams nameParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nameParams.topMargin = (int) (14 * density);
        column.addView(name, nameParams);

        TextView tagline = new TextView(this);
        final String line = "Love begins here";
        tagline.setText(fillTagline(line, 0f));
        tagline.setTypeface(Typeface.create("serif", Typeface.BOLD_ITALIC));
        tagline.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        tagline.setLetterSpacing(0.04f);
        tagline.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lineParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lineParams.topMargin = (int) (10 * density);
        column.addView(tagline, lineParams);

        overlay.addView(column, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        addContentView(overlay, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        splash = overlay;

        column.setAlpha(0f);
        column.setTranslationY(12 * density);
        column.animate().alpha(1f).translationY(0f).setDuration(450).start();
        heart.startPulse();

        ValueAnimator fill = ValueAnimator.ofFloat(0f, line.length());
        fill.setStartDelay(350);
        fill.setDuration(line.length() * 80L);
        fill.setInterpolator(new LinearInterpolator());
        fill.addUpdateListener(a -> tagline.setText(fillTagline(line, (float) a.getAnimatedValue())));
        fill.start();

        final long shownAt = SystemClock.uptimeMillis();
        if (bridge != null) {
            bridge.addWebViewListener(new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    long wait = Math.max(0, 1900 - (SystemClock.uptimeMillis() - shownAt));
                    uiHandler.postDelayed(MainActivity.this::hideLaunchSplash, wait);
                }
            });
        }
        uiHandler.postDelayed(this::hideLaunchSplash, 12000);
    }

    /** Letters fill in one by one: those before `progress` are solid, the next fades in, the rest are faint. */
    private static SpannableString fillTagline(String text, float progress) {
        SpannableString out = new SpannableString(text);
        for (int i = 0; i < text.length(); i++) {
            float t = Math.max(0f, Math.min(1f, progress - i));
            int alpha = 0x26 + Math.round((0xFF - 0x26) * t);
            out.setSpan(new ForegroundColorSpan((alpha << 24) | 0x8F5A14), i, i + 1, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return out;
    }

    private void hideLaunchSplash() {
        final View view = splash;
        if (view == null) return;
        splash = null;
        view.animate().alpha(0f).setDuration(300).withEndAction(() -> {
            ViewGroup parent = (ViewGroup) view.getParent();
            if (parent != null) parent.removeView(view);
        }).start();
    }

    /** The two-tone brand heart, drawn from the same paths as the website logo. */
    private static final class HeartView extends View {
        private final Paint wine = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint gold = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path left = new Path();
        private final Path right = new Path();

        HeartView(Context context) {
            super(context);
            wine.setColor(0xFFA02030);
            gold.setColor(0xFFE8B23A);
            left.moveTo(36, 60);
            left.cubicTo(22, 52, 6, 40, 4, 24);
            left.cubicTo(3, 13, 11, 5, 20, 5);
            left.cubicTo(26, 5, 31, 9, 36, 16);
            left.close();
            right.moveTo(36, 60);
            right.cubicTo(50, 52, 66, 40, 68, 24);
            right.cubicTo(69, 13, 61, 5, 52, 5);
            right.cubicTo(46, 5, 41, 9, 36, 16);
            right.close();
        }

        void startPulse() {
            setCameraDistance(getResources().getDisplayMetrics().density * 8000f);
            ObjectAnimator spin = ObjectAnimator.ofFloat(this, View.ROTATION_Y, 0f, 360f);
            spin.setDuration(1600);
            spin.setRepeatCount(ValueAnimator.INFINITE);
            spin.setInterpolator(new LinearInterpolator());
            spin.start();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float scale = Math.min(getWidth() / 72f, getHeight() / 68f);
            canvas.save();
            canvas.translate((getWidth() - 72f * scale) / 2f, (getHeight() - 68f * scale) / 2f);
            canvas.scale(scale, scale);
            canvas.drawPath(left, wine);
            canvas.drawPath(right, gold);
            canvas.restore();
        }
    }

    private void attachMicChromeClient() {
        if (bridge == null || bridge.getWebView() == null) return;
        bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(bridge) {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> handleWebPermission(request));
            }
        });
    }

    private void handleWebPermission(PermissionRequest request) {
        if (request == null) return;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED) {
            request.grant(request.getResources());
            return;
        }
        pendingWebPermission = request;
        ActivityCompat.requestPermissions(
                this,
                new String[]{Manifest.permission.RECORD_AUDIO},
                APP_PERMISSIONS);
    }

    private void askRuntimePermissions() {
        if (askedRuntime) return;
        ArrayList<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (needed.isEmpty()) return;
        askedRuntime = true;
        ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), APP_PERMISSIONS);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != APP_PERMISSIONS) return;
        if (pendingWebPermission == null) return;
        boolean micOk = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
        if (micOk) {
            pendingWebPermission.grant(pendingWebPermission.getResources());
        } else {
            pendingWebPermission.deny();
        }
        pendingWebPermission = null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        loadAuthCallback(intent);
    }

    private void loadAuthCallback(Intent intent) {
        if (intent == null || bridge == null || bridge.getWebView() == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        String url = rewriteAuthCallback(data);
        if (url == null) return;
        bridge.getWebView().post(() -> bridge.getWebView().loadUrl(url));
    }

    /** Sideloaded APKs open marriageconnect://; finish OAuth in the WebView over https. */
    static String rewriteAuthCallback(Uri data) {
        if (data == null) return null;
        String raw = data.toString();
        if (raw.startsWith("https://www.marriageconnect.in/auth/callback")) return raw;
        if (!"marriageconnect".equals(data.getScheme())) return null;
        if (!"auth".equals(data.getHost())) return null;
        String path = data.getPath() == null ? "" : data.getPath();
        if (!path.startsWith("/callback")) return null;
        Uri.Builder https = Uri.parse("https://www.marriageconnect.in/auth/callback").buildUpon();
        https.appendQueryParameter("inapp", "1");
        String code = data.getQueryParameter("code");
        String state = data.getQueryParameter("state");
        if (code != null) https.appendQueryParameter("code", code);
        if (state != null) https.appendQueryParameter("state", state);
        return https.build().toString();
    }
}
