package in.marriageconnect.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.PermissionRequest;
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

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        attachMicChromeClient();
        askRuntimePermissions();
        loadAuthCallback(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        askRuntimePermissions();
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
