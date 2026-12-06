package com.prafka.strike16mobile;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "StrikeStorage")
public class StrikeStoragePlugin extends Plugin {
    private static final String PREFS_NAME = "strike16_persistent_prefs";

    private File getBackupFile(Context context, String safeKey) {
        return new File(context.getFilesDir(), "strike16_" + safeKey + ".json");
    }

    private String sanitizeKey(String raw) {
        return raw.replaceAll("[^a-zA-Z0-9_-]", "_");
    }

    @PluginMethod
    public void setItem(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");
        if (key == null || key.trim().isEmpty() || value == null) {
            call.reject("Missing key or value");
            return;
        }
        String cleanKey = sanitizeKey(key.trim());
        Context context = getContext();

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(cleanKey, value).apply();

        try {
            File file = getBackupFile(context, cleanKey);
            try (FileOutputStream fos = new FileOutputStream(file, false)) {
                fos.write(value.getBytes(StandardCharsets.UTF_8));
                fos.getFD().sync();
            }
        } catch (Exception ignored) {
            // SharedPreferences already succeeded
        }

        call.resolve();
    }

    @PluginMethod
    public void getItem(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.trim().isEmpty()) {
            call.reject("Missing key");
            return;
        }
        String cleanKey = sanitizeKey(key.trim());
        Context context = getContext();

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String value = prefs.getString(cleanKey, null);

        if (value == null) {
            File file = getBackupFile(context, cleanKey);
            if (file.exists()) {
                try (FileInputStream fis = new FileInputStream(file);
                     ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096];
                    int read;
                    while ((read = fis.read(buffer)) != -1) {
                        baos.write(buffer, 0, read);
                    }
                    value = baos.toString(StandardCharsets.UTF_8.name());
                    prefs.edit().putString(cleanKey, value).apply();
                } catch (Exception ignored) {
                    value = null;
                }
            }
        }

        JSObject ret = new JSObject();
        ret.put("value", value);
        call.resolve(ret);
    }
}
