package com.anandkumar.personalfinance;

import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import android.util.Base64;

public class MainActivity extends BridgeActivity {

    private class AndroidBridge {
        @JavascriptInterface
        public boolean shareJson(String rawFilename, String jsonContent) {
            try {
                String safeName = (rawFilename == null || rawFilename.trim().isEmpty())
                    ? "Personal Finance Backup.json"
                    : rawFilename.replaceAll("[^a-zA-Z0-9 ._-]", "_");
                if (!safeName.toLowerCase().endsWith(".json")) {
                    safeName = safeName + ".json";
                }

                File backupDir = new File(getCacheDir(), "backups");
                if (!backupDir.exists() && !backupDir.mkdirs()) {
                    return false;
                }
                File outFile = new File(backupDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(jsonContent.getBytes(StandardCharsets.UTF_8));
                }

                Uri uri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );
                String finalName = safeName;
                runOnUiThread(() -> {
                    Intent shareIntent = new Intent(Intent.ACTION_SEND);
                    shareIntent.setType("application/json");
                    shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
                    shareIntent.putExtra(Intent.EXTRA_TITLE, finalName);
                    shareIntent.setClipData(ClipData.newRawUri(finalName, uri));
                    shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    Intent chooser = Intent.createChooser(shareIntent, "Save or Share JSON Backup");
                    startActivity(chooser);
                });
                return true;
            } catch (Exception exc) {
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this, "Could not export backup JSON", Toast.LENGTH_SHORT).show()
                );
                return false;
            }
        }

        @JavascriptInterface
        public boolean shareFile(String rawFilename, String mimeType, String base64Content) {
            try {
                String safeName = (rawFilename == null || rawFilename.trim().isEmpty())
                    ? "Personal Finance Records"
                    : rawFilename.replaceAll("[^a-zA-Z0-9 ._-]", "_");
                String safeMime = (mimeType == null || !mimeType.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+"))
                    ? "application/octet-stream"
                    : mimeType;
                File exportDir = new File(getCacheDir(), "exports");
                if (!exportDir.exists() && !exportDir.mkdirs()) {
                    return false;
                }
                File outFile = new File(exportDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(Base64.decode(base64Content, Base64.DEFAULT));
                }

                Uri uri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );
                runOnUiThread(() -> {
                    Intent shareIntent = new Intent(Intent.ACTION_SEND);
                    shareIntent.setType(safeMime);
                    shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
                    shareIntent.putExtra(Intent.EXTRA_TITLE, safeName);
                    shareIntent.setClipData(ClipData.newRawUri(safeName, uri));
                    shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(shareIntent, "Save or Share Export"));
                });
                return true;
            } catch (Exception exc) {
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this, "Could not export file", Toast.LENGTH_SHORT).show()
                );
                return false;
            }
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.AppTheme_NoActionBar);
        int bgColor = Color.parseColor("#060B16");
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(bgColor),
            SystemBarStyle.dark(bgColor)
        );
        super.onCreate(savedInstanceState);

        if (getActionBar() != null) {
            getActionBar().hide();
        }
        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }

        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(bgColor);

        // Respect status bar, display cutout, navigation bar, and soft keyboard insets cleanly.
        ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
            Insets insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime()
            );
            v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        // Prevent Android WebView auto-zoom / trapped pinch-zoom on form input focus.
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.setBackgroundColor(bgColor);
            webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
            WebSettings settings = webView.getSettings();
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setTextZoom(100);
        }
    }
}
