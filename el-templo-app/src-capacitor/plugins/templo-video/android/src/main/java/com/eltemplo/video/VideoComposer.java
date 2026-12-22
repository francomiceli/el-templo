package com.eltemplo.video;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.OptIn;
import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;
import androidx.media3.effect.FrameDropEffect;
import androidx.media3.effect.OverlayEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.effect.TextureOverlay;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.EditedMediaItemSequence;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;
import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Armado del video con el sticker encima (fase 229 plan 04), con Media3 Transformer.
 *
 * <p>Hilos: el Transformer se crea, arranca, consulta y cancela SIEMPRE en el hilo principal (Media3 lo
 * exige: cancel y getProgress tiran IllegalStateException desde otro hilo). La parte pesada (leer el
 * sticker, medir el video, escalar el bitmap) corre en un hilo de fondo propio del armado, que salta al
 * principal solo para armar y arrancar el Transformer. Todo el estado de {@link Session} se toca solo en
 * el hilo principal, salvo lo que el hilo de fondo deja listo antes de hacer post.
 *
 * <p>No depende de Capacitor: lo usan el plugin y el test instrumentado.
 */
@OptIn(markerClass = UnstableApi.class)
final class VideoComposer {

    private static final String TAG = "TemploVideo";

    /** Intento 0: 1080x1920 a 5 Mbps. Intento 1 (respaldo si falla el codificador): 720x1280 a 3 Mbps. */
    private static final int[] WIDTHS = { 1080, 720 };
    private static final int[] HEIGHTS = { 1920, 1280 };
    private static final int[] BITRATES = { 5000000, 3000000 };
    private static final float MAX_FPS = 30f;
    private static final long PROGRESS_INTERVAL_MS = 250L;

    interface Listener {
        void onProgress(int percent);

        void onDone(Result result);

        void onError(String code, String message);
    }

    static final class Result {

        String path;
        long durationMs;
        int width;
        int height;
        long sizeBytes;
    }

    /** Estado de UN armado. Se toca solo en el hilo principal (ver nota de la clase). */
    private static final class Session {

        final Uri source;
        final File sticker;
        final File output;
        final long maxDurationMs;
        final long timeoutMs;
        final Listener listener;
        final ExecutorService worker = Executors.newSingleThreadExecutor();
        final ProgressHolder holder = new ProgressHolder();

        Bitmap original;
        Bitmap scaled;
        long sourceDurationMs;
        int attempt;
        Transformer transformer;
        boolean finished;
        String abortCode;
        String abortMessage;
        Runnable progressTick;
        Runnable timeoutTask;

        Session(Uri source, File sticker, File output, long maxDurationMs, long timeoutMs, Listener listener) {
            this.source = source;
            this.sticker = sticker;
            this.output = output;
            this.maxDurationMs = maxDurationMs;
            this.timeoutMs = timeoutMs;
            this.listener = listener;
        }
    }

    private final Context appContext;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private volatile Session current;

    VideoComposer(Context context) {
        this.appContext = context.getApplicationContext() != null ? context.getApplicationContext() : context;
    }

    boolean isBusy() {
        return busy.get();
    }

    /** Se puede llamar desde cualquier hilo. Exactamente una de onDone/onError, siempre en el hilo principal. */
    void start(Uri source, File sticker, File output, long maxDurationMs, long timeoutMs, Listener listener) {
        if (!busy.compareAndSet(false, true)) {
            final Listener rejected = listener;
            main.post(
                () -> {
                    safeError(rejected, "BUSY", "Another video is being composed");
                }
            );
            return;
        }
        final Session s = new Session(source, sticker, output, maxDurationMs, timeoutMs, listener);
        current = s;
        s.timeoutTask = () -> abort(s, "TIMEOUT", "Composing took too long");
        main.postDelayed(s.timeoutTask, timeoutMs);
        try {
            s.worker.execute(() -> prepare(s));
        } catch (RuntimeException e) {
            main.post(() -> finishError(s, "FAILED", "Cannot start composing"));
        }
    }

    /** Se puede llamar desde cualquier hilo: hace post al hilo principal, donde vive el Transformer. */
    void cancel() {
        main.post(
            () -> {
                Session s = current;
                if (s != null) abort(s, "CANCELED", "Canceled");
            }
        );
    }

    // ---- hilo de fondo -------------------------------------------------------------------------

    private void prepare(final Session s) {
        try {
            File parent = s.output.getParentFile();
            if (parent != null && !parent.exists()) {
                //noinspection ResultOfMethodCallIgnored
                parent.mkdirs();
            }
            if (s.output.exists()) {
                //noinspection ResultOfMethodCallIgnored
                s.output.delete();
            }
            Bitmap decoded = BitmapFactory.decodeFile(s.sticker.getAbsolutePath());
            if (decoded == null) {
                main.post(() -> finishError(s, "UNREADABLE", "Cannot read the sticker"));
                return;
            }
            s.original = decoded;
            VideoProbe.Info info = VideoProbe.probe(appContext, s.source);
            s.sourceDurationMs = info.durationMs;
            final Bitmap scaled = Bitmap.createScaledBitmap(decoded, WIDTHS[0], HEIGHTS[0], true);
            main.post(() -> proceed(s, scaled));
        } catch (IOException e) {
            main.post(() -> finishError(s, "UNREADABLE", "Cannot read the video"));
        } catch (Exception e) {
            main.post(() -> finishError(s, "FAILED", "Cannot prepare the video"));
        } catch (OutOfMemoryError e) {
            main.post(() -> finishError(s, "FAILED", "Out of memory preparing the video"));
        }
    }

    /** Reintento a 720x1280: el escalado del sticker tambien va fuera del hilo principal. */
    private void rescaleForRetry(final Session s) {
        try {
            s.worker.execute(
                () -> {
                    try {
                        final Bitmap scaled = Bitmap.createScaledBitmap(s.original, WIDTHS[1], HEIGHTS[1], true);
                        main.post(() -> proceed(s, scaled));
                    } catch (Exception e) {
                        main.post(() -> finishError(s, "ENCODER", "Cannot prepare the fallback size"));
                    } catch (OutOfMemoryError e) {
                        main.post(() -> finishError(s, "ENCODER", "Out of memory preparing the fallback size"));
                    }
                }
            );
        } catch (RuntimeException e) {
            finishError(s, "ENCODER", "Cannot prepare the fallback size");
        }
    }

    // ---- hilo principal ------------------------------------------------------------------------

    /** La preparacion termino (o el reescalado del reintento): arranca, salvo que lo hayan cancelado. */
    private void proceed(Session s, Bitmap scaled) {
        if (s.finished) return;
        s.scaled = scaled;
        if (s.abortCode != null) {
            finishError(s, s.abortCode, s.abortMessage);
            return;
        }
        startAttempt(s);
    }

    private void startAttempt(final Session s) {
        try {
            final int attempt = s.attempt;
            final int width = WIDTHS[attempt];
            final int height = HEIGHTS[attempt];

            MediaItem.Builder itemBuilder = new MediaItem.Builder().setUri(s.source);
            if (s.sourceDurationMs > s.maxDurationMs) {
                itemBuilder.setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder().setEndPositionMs(s.maxDurationMs).build());
            }
            MediaItem item = itemBuilder.build();

            List<TextureOverlay> overlays = Collections.<TextureOverlay>singletonList(BitmapOverlay.createStaticBitmapOverlay(s.scaled));
            List<Effect> videoEffects = Arrays.<Effect>asList(
                FrameDropEffect.createDefaultFrameDropEffect(MAX_FPS),
                Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
                new OverlayEffect(overlays)
            );
            EditedMediaItem edited = new EditedMediaItem.Builder(item)
                .setEffects(new Effects(Collections.<AudioProcessor>emptyList(), videoEffects))
                .build();
            Composition composition = new Composition.Builder(EditedMediaItemSequence.withAudioAndVideoFrom(Collections.singletonList(edited)))
                .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
                .build();

            Transformer transformer = new Transformer.Builder(appContext)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(
                    new DefaultEncoderFactory.Builder(appContext)
                        .setEnableFallback(true)
                        .setRequestedVideoEncoderSettings(new VideoEncoderSettings.Builder().setBitrate(BITRATES[attempt]).build())
                        .build()
                )
                .addListener(
                    new Transformer.Listener() {
                        @Override
                        public void onCompleted(Composition composition, ExportResult exportResult) {
                            onExportCompleted(s, attempt, exportResult);
                        }

                        @Override
                        public void onError(Composition composition, ExportResult exportResult, ExportException exportException) {
                            onExportError(s, attempt, exportException);
                        }
                    }
                )
                .build();

            s.transformer = transformer;
            scheduleProgress(s, transformer);
            transformer.start(composition, s.output.getAbsolutePath());
        } catch (Exception e) {
            Log.w(TAG, "Cannot start the transformer", e);
            finishError(s, "FAILED", "Cannot start composing");
        }
    }

    private void scheduleProgress(final Session s, final Transformer transformer) {
        if (s.progressTick != null) main.removeCallbacks(s.progressTick);
        s.progressTick = new Runnable() {
            @Override
            public void run() {
                if (s.finished || s.transformer != transformer) return;
                try {
                    if (transformer.getProgress(s.holder) == Transformer.PROGRESS_STATE_AVAILABLE) {
                        s.listener.onProgress(s.holder.progress);
                    }
                } catch (RuntimeException e) {
                    Log.w(TAG, "Progress check failed", e);
                }
                if (!s.finished && s.transformer == transformer) {
                    main.postDelayed(this, PROGRESS_INTERVAL_MS);
                }
            }
        };
        main.postDelayed(s.progressTick, PROGRESS_INTERVAL_MS);
    }

    private void onExportCompleted(Session s, int attempt, ExportResult exportResult) {
        if (s.finished || s.attempt != attempt) return;
        long size = s.output.exists() ? s.output.length() : 0L;
        if (size <= 0L) {
            finishError(s, "FAILED", "The video came out empty");
            return;
        }
        Result result = new Result();
        result.path = s.output.getAbsolutePath();
        result.durationMs = exportResult.approximateDurationMs > 0 ? exportResult.approximateDurationMs : Math.min(s.sourceDurationMs, s.maxDurationMs);
        // Media3 codifica el video vertical acostado (por ejemplo 1920x1080) y le anota un giro de
        // 90 grados. La salida siempre es vertical, asi que se informan las medidas como se ven.
        int encodedWidth = exportResult.width > 0 ? exportResult.width : WIDTHS[attempt];
        int encodedHeight = exportResult.height > 0 ? exportResult.height : HEIGHTS[attempt];
        result.width = Math.min(encodedWidth, encodedHeight);
        result.height = Math.max(encodedWidth, encodedHeight);
        result.sizeBytes = size;
        finishOk(s, result);
    }

    private void onExportError(Session s, int attempt, ExportException error) {
        if (s.finished || s.attempt != attempt) return;
        Log.w(TAG, "Export failed: " + error.getErrorCodeName(), error);
        int code = error.errorCode;
        boolean encoderFailure =
            code == ExportException.ERROR_CODE_ENCODER_INIT_FAILED ||
            code == ExportException.ERROR_CODE_ENCODING_FAILED ||
            code == ExportException.ERROR_CODE_ENCODING_FORMAT_UNSUPPORTED;
        if (encoderFailure) {
            if (attempt == 0) {
                // El Transformer ya termino: se limpia la salida parcial y se reintenta una vez a 720x1280.
                s.transformer = null;
                deleteOutput(s);
                recycleScaled(s);
                s.attempt = 1;
                if (s.abortCode != null) {
                    finishError(s, s.abortCode, s.abortMessage);
                    return;
                }
                rescaleForRetry(s);
            } else {
                finishError(s, "ENCODER", "The encoder failed: " + error.getErrorCodeName());
            }
            return;
        }
        if (code == ExportException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED || code == ExportException.ERROR_CODE_IO_FILE_NOT_FOUND) {
            finishError(s, "UNREADABLE", "Cannot read the video: " + error.getErrorCodeName());
            return;
        }
        finishError(s, "FAILED", "Cannot compose the video: " + error.getErrorCodeName());
    }

    /** Cancelacion o tiempo maximo. Con Transformer: lo corta y termina. Sin Transformer: se anota y termina al volver la preparacion. */
    private void abort(Session s, String code, String message) {
        if (s.finished) return;
        if (s.transformer != null) {
            try {
                s.transformer.cancel();
            } catch (RuntimeException e) {
                Log.w(TAG, "Transformer.cancel failed", e);
            }
            // El Transformer sigue liberando el pipeline de GL: no se recicla el bitmap del sticker aca.
            finish(s, code, message, null, false);
        } else if (s.abortCode == null) {
            s.abortCode = code;
            s.abortMessage = message;
        }
    }

    private void finishOk(Session s, Result result) {
        finish(s, null, null, result, true);
    }

    private void finishError(Session s, String code, String message) {
        finish(s, code, message, null, true);
    }

    private void finish(Session s, String code, String message, Result result, boolean recycle) {
        if (s.finished) return;
        s.finished = true;
        if (s.progressTick != null) main.removeCallbacks(s.progressTick);
        if (s.timeoutTask != null) main.removeCallbacks(s.timeoutTask);
        s.transformer = null;
        if (result == null) deleteOutput(s);
        if (recycle) {
            recycleScaled(s);
            if (s.original != null) {
                s.original.recycle();
            }
        }
        s.scaled = null;
        s.original = null;
        s.worker.shutdown();
        if (current == s) current = null;
        busy.set(false);
        if (result != null) {
            try {
                s.listener.onDone(result);
            } catch (RuntimeException e) {
                Log.w(TAG, "onDone listener failed", e);
            }
        } else {
            safeError(s.listener, code, message);
        }
    }

    private void recycleScaled(Session s) {
        if (s.scaled != null && s.scaled != s.original) {
            s.scaled.recycle();
        }
        s.scaled = null;
    }

    private void deleteOutput(Session s) {
        try {
            if (s.output.exists()) {
                //noinspection ResultOfMethodCallIgnored
                s.output.delete();
            }
        } catch (Exception e) {
            Log.w(TAG, "Cannot delete the partial output", e);
        }
    }

    private void safeError(Listener listener, String code, String message) {
        try {
            listener.onError(code, message);
        } catch (RuntimeException e) {
            Log.w(TAG, "onError listener failed", e);
        }
    }
}
