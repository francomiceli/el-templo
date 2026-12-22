package com.eltemplo.video;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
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
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.IOException;
import java.util.List;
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
 * limpiar la cache. Fase 232: elegir foto o video en una sola galeria y guardar el sticker en las
 * fotos. Solo devuelve rutas y medidas: el video nunca viaja como datos. Las pantallas del
 * sistema se abren con startActivityForResult del plugin para que el resultado sobreviva a un reinicio.
 * El armado (compose) lo hace VideoComposer, que mueve solo al hilo principal lo que lo necesita.
 */
@CapacitorPlugin(
    name = "TemploVideo",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
    }
)
public class TemploVideoPlugin extends Plugin {

    private static final int POSTER_MAX_SIDE = 1920;
    private static final int PHOTO_MAX_SIDE = 1920;
    private static final int DEFAULT_MAX_SECONDS = 30;

    private static final String TAG = "TemploVideo";
    private static final long DEFAULT_MAX_DURATION_MS = 30000L;
    private static final long DEFAULT_TIMEOUT_MS = 120000L;

    /**
     * Tope para leer lo recien elegido (video: medidas y cuadro; foto: prepararla). Corre desde que el alumno eligio:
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
            result.put("canPickMedia", true);
            result.put("canSaveImage", true);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Cannot check availability", "FAILED", e);
        }
    }

    /** Selector de fotos del sistema, sin permisos. Solo arma el Intent: lo abre quien lo llama. */
    private Intent pickerIntent(ActivityResultContracts.PickVisualMedia.VisualMediaType type) {
        return new ActivityResultContracts.PickVisualMedia()
            .createIntent(getContext(), new PickVisualMediaRequest.Builder().setMediaType(type).build());
    }

    /** Lo elegido en el selector, o null si se cancelo. */
    private static Uri pickedUri(ActivityResult result) {
        if (result == null || result.getResultCode() != Activity.RESULT_OK) return null;
        Intent data = result.getData();
        if (data == null) return null;
        Uri uri = data.getData();
        if (uri != null) return uri;
        ClipData clip = data.getClipData();
        return clip != null && clip.getItemCount() > 0 ? clip.getItemAt(0).getUri() : null;
    }

    @PluginMethod
    public void pickVideo(PluginCall call) {
        try {
            Intent intent = pickerIntent(ActivityResultContracts.PickVisualMedia.VideoOnly.INSTANCE);
            startActivityForResult(call, intent, "onPickResult");
        } catch (ActivityNotFoundException e) {
            call.reject("No app to pick videos", "UNAVAILABLE", e);
        } catch (Exception e) {
            call.reject("Cannot open the gallery", "FAILED", e);
        }
    }

    /** Una sola galeria para fotos y videos. */
    @PluginMethod
    public void pickMedia(PluginCall call) {
        try {
            Intent intent = pickerIntent(ActivityResultContracts.PickVisualMedia.ImageAndVideo.INSTANCE);
            startActivityForResult(call, intent, "onPickMediaResult");
        } catch (ActivityNotFoundException e) {
            call.reject("No app to pick photos or videos", "UNAVAILABLE", e);
        } catch (Exception e) {
            call.reject("Cannot open the gallery", "FAILED", e);
        }
    }

    @ActivityCallback
    private void onPickResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            Uri uri = pickedUri(result);
            if (uri == null) {
                call.reject("Canceled", "CANCELED");
                return;
            }
            describeVideo(call, uri);
        } catch (Exception e) {
            call.reject("Cannot read the picked video", "UNREADABLE", e);
        }
    }

    @ActivityCallback
    private void onPickMediaResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            Uri uri = pickedUri(result);
            if (uri == null) {
                call.reject("Canceled", "CANCELED");
                return;
            }
            String type = getContext().getContentResolver().getType(uri);
            if (type != null && type.startsWith("image/")) {
                describePhoto(call, uri);
            } else if (type != null && type.startsWith("video/")) {
                describeVideo(call, uri);
            } else {
                describeUnknown(call, uri);
            }
        } catch (Exception e) {
            call.reject("Cannot read the picked file", "UNREADABLE", e);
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
            describeVideo(call, uri);
        } catch (Exception e) {
            call.reject("Cannot read the recorded video", "UNREADABLE", e);
        }
    }

    private synchronized ExecutorService workers() {
        return executor;
    }

    /** Despues de un corte por tiempo el hilo viejo puede seguir colgado: los proximos van a un hilo nuevo. */
    private synchronized void replaceWorkers(ExecutorService stuck) {
        List<Runnable> queued = stuck.shutdownNow();
        if (executor == stuck) executor = Executors.newSingleThreadExecutor();
        // Lo que esperaba turno (por ejemplo un guardado) no se pierde: su promesa quedaria abierta.
        for (Runnable job : queued) executor.execute(job);
    }

    private static void discardPoster(File... posters) {
        for (File poster : posters) {
            try {
                if (poster.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    poster.delete();
                }
            } catch (Exception e) {
                Log.w(TAG, "Cannot delete the poster", e);
            }
        }
    }

    private static void stopTimer(AtomicReference<ScheduledFuture<?>> timer) {
        ScheduledFuture<?> pending = timer.get();
        if (pending != null) pending.cancel(false);
    }

    /** El trabajo de leer lo elegido: deja sus archivos y devuelve lo que se le contesta a la app. */
    private interface Prepare {
        JSObject run() throws Exception;
    }

    private static JSObject videoData(Context context, Uri source, File poster) throws IOException {
        VideoProbe.Info info = VideoProbe.probe(context, source);
        VideoProbe.writePoster(context, source, poster, POSTER_MAX_SIDE);
        JSObject out = new JSObject();
        out.put("source", source.toString());
        out.put("posterPath", Uri.fromFile(poster).toString());
        out.put("durationMs", info.durationMs);
        out.put("width", info.width);
        out.put("height", info.height);
        return out;
    }

    private static JSObject photoData(Context context, Uri source, File photo) throws IOException {
        PhotoPrep.Size size = PhotoPrep.prepare(context, source, photo, PHOTO_MAX_SIDE);
        JSObject out = new JSObject();
        out.put("photoPath", Uri.fromFile(photo).toString());
        out.put("width", size.width);
        out.put("height", size.height);
        return out;
    }

    private void describeVideo(PluginCall call, Uri source) {
        final Context context = getContext();
        final File poster = VideoFiles.posterFile(context);
        describe(call, () -> videoData(context, source, poster), poster);
    }

    private void describePhoto(PluginCall call, Uri source) {
        final Context context = getContext();
        final File photo = VideoFiles.photoFile(context);
        describe(call, () -> photoData(context, source, photo), photo);
    }

    /** La galeria no dijo el tipo: se prueba como video y, si no se puede, como foto. */
    private void describeUnknown(PluginCall call, Uri source) {
        final Context context = getContext();
        final File poster = VideoFiles.posterFile(context);
        final File photo = VideoFiles.photoFile(context);
        describe(
            call,
            () -> {
                try {
                    return videoData(context, source, poster);
                } catch (IOException notVideo) {
                    return photoData(context, source, photo);
                }
            },
            poster,
            photo
        );
    }

    /**
     * Corre el trabajo fuera del hilo principal, con un tope de PREPARE_TIMEOUT_MS. La llamada se
     * cierra una sola vez: gana el trabajo o gana el reloj, y lo que llegue despues se ignora. `poster`
     * son los archivos que deja el trabajo (el cuadro del video o la foto): se borran si falla o vence.
     */
    private void describe(final PluginCall call, final Prepare work, final File... poster) {
        final AtomicBoolean settled = new AtomicBoolean(false);
        final AtomicReference<ScheduledFuture<?>> timer = new AtomicReference<>();
        final int mine = describeCount.incrementAndGet();
        try {
            final ExecutorService worker = workers();
            final Future<?> job = worker.submit(
                () -> {
                    try {
                        JSObject out = work.run();
                        if (!settled.compareAndSet(false, true)) {
                            // Llego tarde: el reloj ya rechazo. Se borra solo si nadie eligio otra cosa despues.
                            if (describeCount.get() == mine) discardPoster(poster);
                            return;
                        }
                        stopTimer(timer);
                        call.resolve(out);
                    } catch (Exception e) {
                        if (!settled.compareAndSet(false, true)) return;
                        stopTimer(timer);
                        discardPoster(poster);
                        call.reject("Cannot read the file", "UNREADABLE", e);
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
                call.reject("Cannot read the file", "UNREADABLE", e);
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

    /** Ruta suelta a partir de una ruta o una direccion `file:`. */
    private static String plainPath(String path) {
        return path.startsWith("file:") ? Uri.parse(path).getPath() : path;
    }

    /** El archivo a guardar, solo si en forma canonica esta dentro de la cache de la app; si no, null. */
    private File cacheFile(String path) throws IOException {
        if (isBlank(path)) return null;
        String plain = plainPath(path);
        if (isBlank(plain)) return null;
        File file = new File(plain).getCanonicalFile();
        String cache = getContext().getCacheDir().getCanonicalPath() + File.separator;
        return file.getPath().startsWith(cache) && file.isFile() ? file : null;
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
            String stickerFilePath = plainPath(stickerPath);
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

    /** Guarda el PNG en las fotos del telefono. Desde Android 10 no pide permiso. */
    @PluginMethod
    public void saveImage(PluginCall call) {
        try {
            if (cacheFile(call.getString("path")) == null) {
                call.reject("Cannot read the image", "UNREADABLE");
                return;
            }
            if (Build.VERSION.SDK_INT < 29 && getPermissionState("storage") != PermissionState.GRANTED) {
                requestPermissionForAlias("storage", call, "onStoragePermission");
                return;
            }
            writeImage(call);
        } catch (IOException e) {
            call.reject("Cannot read the image", "UNREADABLE", e);
        } catch (Exception e) {
            call.reject("Cannot save the image", "FAILED", e);
        }
    }

    @PermissionCallback
    private void onStoragePermission(PluginCall call) {
        if (call == null) return;
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("Storage permission not granted", "PERMISSION");
            return;
        }
        writeImage(call);
    }

    /** Copia en el hilo de trabajo. La ruta ya se valido y se vuelve a validar aca. */
    private void writeImage(final PluginCall call) {
        try {
            final Context context = getContext();
            workers().execute(
                () -> {
                    try {
                        File source = cacheFile(call.getString("path"));
                        if (source == null) {
                            call.reject("Cannot read the image", "UNREADABLE");
                            return;
                        }
                        GallerySaver.save(context, source, call.getString("name"));
                        JSObject out = new JSObject();
                        out.put("saved", true);
                        call.resolve(out);
                    } catch (Exception e) {
                        call.reject("Cannot save the image", "FAILED", e);
                    }
                }
            );
        } catch (Exception e) {
            call.reject("Cannot save the image", "FAILED", e);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (composer != null) composer.cancel();
        workers().shutdown();
        watchdog.shutdownNow();
    }
}
