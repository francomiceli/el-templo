package com.eltemplo.video;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.MediaStore;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Plugin TemploVideo (Android), fase 229 plan 03: elegir un video, grabarlo y limpiar la cache.
 * Solo devuelve rutas y medidas: el video nunca viaja como datos. Las pantallas del sistema se
 * abren con startActivityForResult del plugin para que el resultado sobreviva a un reinicio.
 */
@CapacitorPlugin(
    name = "TemploVideo",
    permissions = { @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }) }
)
public class TemploVideoPlugin extends Plugin {

    private static final int POSTER_MAX_SIDE = 1920;
    private static final int DEFAULT_MAX_SECONDS = 30;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private boolean canRecord() {
        PackageManager pm = getContext().getPackageManager();
        if (!pm.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) return false;
        Intent probe = new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
        return probe.resolveActivity(pm) != null;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("available", true);
            result.put("canRecord", canRecord());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Cannot check availability", "FAILED", e);
        }
    }

    @PluginMethod
    public void pickVideo(PluginCall call) {
        try {
            Intent intent = new ActivityResultContracts.PickVisualMedia()
                .createIntent(
                    getContext(),
                    new PickVisualMediaRequest.Builder().setMediaType(ActivityResultContracts.PickVisualMedia.VideoOnly.INSTANCE).build()
                );
            startActivityForResult(call, intent, "onPickResult");
        } catch (ActivityNotFoundException e) {
            call.reject("No app to pick videos", "UNAVAILABLE", e);
        } catch (Exception e) {
            call.reject("Cannot open the gallery", "FAILED", e);
        }
    }

    @ActivityCallback
    private void onPickResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            Uri uri = null;
            Intent data = result == null ? null : result.getData();
            if (result != null && result.getResultCode() == Activity.RESULT_OK && data != null) {
                uri = data.getData();
                if (uri == null) {
                    ClipData clip = data.getClipData();
                    if (clip != null && clip.getItemCount() > 0) {
                        uri = clip.getItemAt(0).getUri();
                    }
                }
            }
            if (uri == null) {
                call.reject("Canceled", "CANCELED");
                return;
            }
            describe(call, uri);
        } catch (Exception e) {
            call.reject("Cannot read the picked video", "UNREADABLE", e);
        }
    }

    @PluginMethod
    public void recordVideo(PluginCall call) {
        try {
            if (getPermissionState("camera") != PermissionState.GRANTED) {
                call.reject("Camera permission not granted", "PERMISSION");
                return;
            }
            if (!canRecord()) {
                call.reject("No camera to record video", "NO_CAMERA");
                return;
            }
            Context context = getContext();
            File capture = VideoFiles.captureFile(context);
            if (capture.exists() && !capture.delete()) {
                call.reject("Cannot prepare the capture file", "FAILED");
                return;
            }
            Float requested = call.getFloat("maxSeconds", (float) DEFAULT_MAX_SECONDS);
            int seconds = DEFAULT_MAX_SECONDS;
            if (requested != null && !requested.isNaN()) {
                seconds = Math.min(DEFAULT_MAX_SECONDS, Math.max(1, Math.round(requested)));
            }
            Uri output = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", capture);
            Intent intent = new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, output);
            intent.putExtra(MediaStore.EXTRA_DURATION_LIMIT, seconds);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(call, intent, "onRecordResult");
        } catch (ActivityNotFoundException e) {
            call.reject("No camera app", "NO_CAMERA", e);
        } catch (Exception e) {
            call.reject("Cannot open the camera", "FAILED", e);
        }
    }

    @ActivityCallback
    private void onRecordResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            File capture = VideoFiles.captureFile(getContext());
            if (result == null || result.getResultCode() != Activity.RESULT_OK) {
                if (capture.exists() && capture.length() == 0L) {
                    //noinspection ResultOfMethodCallIgnored
                    capture.delete();
                }
                call.reject("Canceled", "CANCELED");
                return;
            }
            Uri uri = null;
            if (capture.exists() && capture.length() > 0L) {
                uri = Uri.fromFile(capture);
            } else {
                Intent data = result.getData();
                if (data != null) uri = data.getData();
            }
            if (uri == null) {
                call.reject("No video was recorded", "UNREADABLE");
                return;
            }
            describe(call, uri);
        } catch (Exception e) {
            call.reject("Cannot read the recorded video", "UNREADABLE", e);
        }
    }

    /** Lee las medidas y deja el cuadro de vista previa, fuera del hilo principal. */
    private void describe(final PluginCall call, final Uri source) {
        final Context context = getContext();
        try {
            executor.execute(
                () -> {
                    try {
                        VideoProbe.Info info = VideoProbe.probe(context, source);
                        File poster = VideoFiles.posterFile(context);
                        VideoProbe.writePoster(context, source, poster, POSTER_MAX_SIDE);
                        JSObject out = new JSObject();
                        out.put("source", source.toString());
                        out.put("posterPath", Uri.fromFile(poster).toString());
                        out.put("durationMs", info.durationMs);
                        out.put("width", info.width);
                        out.put("height", info.height);
                        call.resolve(out);
                    } catch (Exception e) {
                        call.reject("Cannot read the video", "UNREADABLE", e);
                    }
                }
            );
        } catch (Exception e) {
            call.reject("Cannot read the video", "UNREADABLE", e);
        }
    }

    @PluginMethod
    public void clearCache(PluginCall call) {
        VideoFiles.clear(getContext());
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdown();
    }
}
