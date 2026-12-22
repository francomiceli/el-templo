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
import android.util.Log;
import android.view.Window;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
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
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Plugin TemploVideo (Android), fase 229: elegir un video, grabarlo, armarlo con el sticker encima y
 * limpiar la cache. Solo devuelve rutas y medidas: el video nunca viaja como datos. Las pantallas del
 * sistema se abren con startActivityForResult del plugin para que el resultado sobreviva a un reinicio.
 * El armado (compose) lo hace VideoComposer, que mueve solo al hilo principal lo que lo necesita.
 */
@CapacitorPlugin(
    name = "TemploVideo",
    permissions = { @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }) }
)
public class TemploVideoPlugin extends Plugin {

    private static final int POSTER_MAX_SIDE = 1920;
    private static final int DEFAULT_MAX_SECONDS = 30;

    private static final String TAG = "TemploVideo";
    private static final long DEFAULT_MAX_DURATION_MS = 30000L;
    private static final long DEFAULT_TIMEOUT_MS = 120000L;

    /**
     * Tope para leer el video recien elegido (medidas y cuadro). Corre desde que el alumno eligio:
     * nunca mientras la galeria o la camara estan abiertas. Un solo lugar para el numero.
     */
    private static final long PREPARE_TIMEOUT_MS = 60000L;

    private ExecutorService executor = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor();
    private final AtomicInteger describeCount = new AtomicInteger();
    private VideoComposer composer;

    @Override
    public void load() {
        composer = new VideoComposer(getContext());
    }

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

    private synchronized ExecutorService workers() {
        return executor;
    }

    /** Despues de un corte por tiempo el hilo viejo puede seguir colgado: los proximos van a un hilo nuevo. */
    private synchronized void replaceWorkers(ExecutorService stuck) {
        stuck.shutdownNow();
        if (executor == stuck) executor = Executors.newSingleThreadExecutor();
    }

    private static void discardPoster(File poster) {
        try {
            if (poster.exists()) {
                //noinspection ResultOfMethodCallIgnored
                poster.delete();
            }
        } catch (Exception e) {
            Log.w(TAG, "Cannot delete the poster", e);
        }
    }

    private static void stopTimer(AtomicReference<ScheduledFuture<?>> timer) {
        ScheduledFuture<?> pending = timer.get();
        if (pending != null) pending.cancel(false);
    }

    /**
     * Lee las medidas y deja el cuadro de vista previa, fuera del hilo principal, con un tope de
     * PREPARE_TIMEOUT_MS. La llamada se cierra una sola vez: gana el trabajo o gana el reloj, y lo que
     * llegue despues se ignora (el reloj ya borro el cuadro parcial).
     */
    private void describe(final PluginCall call, final Uri source) {
        final Context context = getContext();
        final AtomicBoolean settled = new AtomicBoolean(false);
        final AtomicReference<ScheduledFuture<?>> timer = new AtomicReference<>();
        final int mine = describeCount.incrementAndGet();
        try {
            final File poster = VideoFiles.posterFile(context);
            final ExecutorService worker = workers();
            final Future<?> job = worker.submit(
                () -> {
                    try {
                        VideoProbe.Info info = VideoProbe.probe(context, source);
                        VideoProbe.writePoster(context, source, poster, POSTER_MAX_SIDE);
                        JSObject out = new JSObject();
                        out.put("source", source.toString());
                        out.put("posterPath", Uri.fromFile(poster).toString());
                        out.put("durationMs", info.durationMs);
                        out.put("width", info.width);
                        out.put("height", info.height);
                        if (!settled.compareAndSet(false, true)) {
                            // Llego tarde: el reloj ya rechazo. Se borra el cuadro solo si nadie eligio otro video despues.
                            if (describeCount.get() == mine) discardPoster(poster);
                            return;
                        }
                        stopTimer(timer);
                        call.resolve(out);
                    } catch (Exception e) {
                        if (!settled.compareAndSet(false, true)) return;
                        stopTimer(timer);
                        discardPoster(poster);
                        call.reject("Cannot read the video", "UNREADABLE", e);
                    }
                }
            );
            timer.set(
                watchdog.schedule(
                    () -> {
                        if (!settled.compareAndSet(false, true)) return;
                        job.cancel(true);
                        replaceWorkers(worker);
                        discardPoster(poster);
                        call.reject("Timed out reading the video", "UNREADABLE");
                    },
                    PREPARE_TIMEOUT_MS,
                    TimeUnit.MILLISECONDS
                )
            );
        } catch (Exception e) {
            if (settled.compareAndSet(false, true)) {
                stopTimer(timer);
                call.reject("Cannot read the video", "UNREADABLE", e);
            }
        }
    }

    /** Lee un numero de milisegundos venga como Integer, Long, Float o Double, y lo acota. */
    private static long readMillis(PluginCall call, String name, long min, long max, long fallback) {
        long value = fallback;
        Double asDouble = call.getDouble(name);
        if (asDouble != null && !asDouble.isNaN()) {
            value = Math.round(asDouble);
        } else {
            Long asLong = call.getLong(name);
            if (asLong != null) value = asLong;
        }
        return Math.min(max, Math.max(min, value));
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    /** Pantalla encendida mientras se arma el video. Se prende y se apaga siempre en el hilo de la interfaz. */
    private void setScreenKeptOn(final boolean on) {
        try {
            final AppCompatActivity activity = getActivity();
            if (activity == null) return;
            activity.runOnUiThread(
                () -> {
                    Window window = activity.getWindow();
                    if (window == null) return;
                    if (on) {
                        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                }
            );
        } catch (Exception e) {
            Log.w(TAG, "Cannot change the keep-screen-on flag", e);
        }
    }

    /** Llega en un hilo de fondo de Capacitor: el compositor salta solo al hilo principal para el Transformer. */
    @PluginMethod
    public void compose(final PluginCall call) {
        try {
            String source = call.getString("source");
            String stickerPath = call.getString("stickerPath");
            if (isBlank(source) || isBlank(stickerPath)) {
                call.reject("Missing video or sticker", "UNREADABLE");
                return;
            }
            String stickerFilePath = stickerPath.startsWith("file:") ? Uri.parse(stickerPath).getPath() : stickerPath;
            if (isBlank(stickerFilePath)) {
                call.reject("Cannot read the sticker path", "UNREADABLE");
                return;
            }
            long maxDurationMs = readMillis(call, "maxDurationMs", 1000L, 30000L, DEFAULT_MAX_DURATION_MS);
            long timeoutMs = readMillis(call, "timeoutMs", 1000L, 300000L, DEFAULT_TIMEOUT_MS);
            File output = VideoFiles.outputFile(getContext());
            setScreenKeptOn(true);
            composer.start(
                Uri.parse(source),
                new File(stickerFilePath),
                output,
                maxDurationMs,
                timeoutMs,
                new VideoComposer.Listener() {
                    @Override
                    public void onProgress(int percent) {
                        JSObject data = new JSObject();
                        data.put("percent", percent);
                        notifyListeners("progress", data);
                    }

                    @Override
                    public void onDone(VideoComposer.Result result) {
                        setScreenKeptOn(false);
                        JSObject out = new JSObject();
                        out.put("uri", Uri.fromFile(new File(result.path)).toString());
                        out.put("durationMs", result.durationMs);
                        out.put("width", result.width);
                        out.put("height", result.height);
                        out.put("sizeBytes", result.sizeBytes);
                        call.resolve(out);
                    }

                    @Override
                    public void onError(String code, String message) {
                        // Un BUSY es de otro armado que sigue en curso: la pantalla sigue encendida.
                        if (!"BUSY".equals(code)) setScreenKeptOn(false);
                        call.reject(message, code);
                    }
                }
            );
        } catch (Exception e) {
            setScreenKeptOn(false);
            call.reject("Cannot compose the video", "FAILED", e);
        }
    }

    /** Siempre resuelve. El compositor hace el post al hilo principal, donde vive el Transformer. */
    @PluginMethod
    public void cancel(PluginCall call) {
        try {
            if (composer != null) composer.cancel();
        } catch (Exception e) {
            Log.w(TAG, "Cannot cancel the composition", e);
        }
        call.resolve();
    }

    @PluginMethod
    public void clearCache(PluginCall call) {
        VideoFiles.clear(getContext());
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (composer != null) composer.cancel();
        workers().shutdown();
        watchdog.shutdownNow();
    }
}
