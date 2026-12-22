package com.eltemplo.video;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Looper;
import android.util.Log;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Prueba real del armado (fase 229, plan 04, D-08): arma videos de muestra de verdad en un emulador.
 * NO se corre en esta maquina: la corre el workflow del plan 07.
 */
@RunWith(AndroidJUnit4.class)
public class VideoComposerTest {

    private static final String TAG = "VideoComposerTest";
    private static final long WAIT_MS = 150000L;
    private static final long DEFAULT_MAX_MS = 30000L;
    private static final long DEFAULT_TIMEOUT_MS = 120000L;

    private Instrumentation instrumentation;
    private Context target;
    private Context testContext;
    private VideoComposer composer;
    private File sticker;
    private File output;

    /** Junta lo que informa el compositor y comprueba que la salida llegue siempre por el hilo principal. */
    private static final class Outcome implements VideoComposer.Listener {

        final CountDownLatch latch = new CountDownLatch(1);
        final AtomicInteger terminalCalls = new AtomicInteger();
        final AtomicInteger progressCalls = new AtomicInteger();
        volatile VideoComposer.Result result;
        volatile String code;
        volatile String message;
        volatile boolean offMainThread;
        volatile boolean badProgress;

        @Override
        public void onProgress(int percent) {
            if (Looper.myLooper() != Looper.getMainLooper()) offMainThread = true;
            if (percent < 0 || percent > 100) badProgress = true;
            progressCalls.incrementAndGet();
        }

        @Override
        public void onDone(VideoComposer.Result r) {
            if (Looper.myLooper() != Looper.getMainLooper()) offMainThread = true;
            terminalCalls.incrementAndGet();
            result = r;
            latch.countDown();
        }

        @Override
        public void onError(String errorCode, String errorMessage) {
            if (Looper.myLooper() != Looper.getMainLooper()) offMainThread = true;
            terminalCalls.incrementAndGet();
            code = errorCode;
            message = errorMessage;
            latch.countDown();
        }

        boolean await(long millis) throws InterruptedException {
            return latch.await(millis, TimeUnit.MILLISECONDS);
        }
    }

    @Before
    public void setUp() throws Exception {
        instrumentation = InstrumentationRegistry.getInstrumentation();
        target = instrumentation.getTargetContext();
        testContext = instrumentation.getContext();
        VideoFiles.clear(target);
        composer = new VideoComposer(target);
        sticker = createSticker();
        output = VideoFiles.outputFile(target);
    }

    @After
    public void tearDown() {
        deleteShareVideo();
    }

    // ---- ayudas --------------------------------------------------------------------------------

    private void deleteShareVideo() {
        VideoFiles.clear(target);
        File dir = new File(target.getCacheDir(), "share-video");
        //noinspection ResultOfMethodCallIgnored
        dir.delete();
    }

    private File copyAsset(String name) throws IOException {
        File out = new File(VideoFiles.dir(target), name);
        try (InputStream in = testContext.getAssets().open(name); OutputStream stream = new FileOutputStream(out)) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) > 0) {
                stream.write(buffer, 0, read);
            }
        }
        return out;
    }

    /** PNG 1080x1920 transparente con un rectangulo magenta opaco en x 400..680, y 800..1120. */
    private File createSticker() throws IOException {
        Bitmap bitmap = Bitmap.createBitmap(1080, 1920, Bitmap.Config.ARGB_8888);
        try {
            Canvas canvas = new Canvas(bitmap);
            Paint paint = new Paint();
            paint.setColor(Color.rgb(255, 0, 255));
            canvas.drawRect(400f, 800f, 680f, 1120f, paint);
            File file = new File(VideoFiles.dir(target), "sticker-test.png");
            try (FileOutputStream stream = new FileOutputStream(file)) {
                assertTrue("no se pudo escribir el sticker", bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream));
            }
            return file;
        } finally {
            bitmap.recycle();
        }
    }

    /** Arranca el armado desde el hilo principal, como lo hace la app. */
    private Outcome startOnMain(final File source, final long maxDurationMs, final long timeoutMs) {
        final Outcome outcome = new Outcome();
        instrumentation.runOnMainSync(
            new Runnable() {
                @Override
                public void run() {
                    composer.start(Uri.fromFile(source), sticker, output, maxDurationMs, timeoutMs, outcome);
                }
            }
        );
        return outcome;
    }

    private void assertDone(Outcome outcome) throws InterruptedException {
        assertTrue("el armado no termino a tiempo", outcome.await(WAIT_MS));
        assertEquals("tiene que haber exactamente un resultado", 1, outcome.terminalCalls.get());
        assertNull("fallo el armado: " + outcome.code + " " + outcome.message, outcome.code);
        assertNotNull(outcome.result);
        assertFalse("los avisos tienen que llegar por el hilo principal", outcome.offMainThread);
        assertFalse("avance fuera de 0..100", outcome.badProgress);
        assertFalse("tras terminar no puede quedar ocupado", composer.isBusy());
    }

    private void assertFailedWith(Outcome outcome, String... codes) throws InterruptedException {
        assertTrue("el armado no termino a tiempo", outcome.await(60000L));
        assertEquals("tiene que haber exactamente un error", 1, outcome.terminalCalls.get());
        assertNull("no tendria que haber armado nada", outcome.result);
        boolean match = false;
        for (String code : codes) {
            if (code.equals(outcome.code)) match = true;
        }
        assertTrue("codigo inesperado: " + outcome.code + " (" + outcome.message + ")", match);
        assertFalse("los avisos tienen que llegar por el hilo principal", outcome.offMainThread);
        assertFalse("tras terminar no puede quedar ocupado", composer.isBusy());
    }

    /** Medidas y tipo de la primera pista cuyo mime empieza con el prefijo; null si no hay. */
    private MediaFormat findTrack(File file, String mimePrefix) throws IOException {
        MediaExtractor extractor = new MediaExtractor();
        try {
            extractor.setDataSource(file.getAbsolutePath());
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat format = extractor.getTrackFormat(i);
                String mime = format.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith(mimePrefix)) return format;
            }
            return null;
        } finally {
            extractor.release();
        }
    }

    /** Cajas del primer nivel del MP4, en orden. */
    private List<String> topLevelBoxes(File file) throws IOException {
        List<String> boxes = new ArrayList<String>();
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            long length = raf.length();
            long offset = 0L;
            while (offset + 8L <= length) {
                raf.seek(offset);
                byte[] header = new byte[8];
                raf.readFully(header);
                long size = ((header[0] & 0xFFL) << 24) | ((header[1] & 0xFFL) << 16) | ((header[2] & 0xFFL) << 8) | (header[3] & 0xFFL);
                String type = new String(header, 4, 4, "ISO-8859-1");
                boxes.add(type);
                if (size == 1L) {
                    byte[] big = new byte[8];
                    raf.readFully(big);
                    size = 0L;
                    for (int i = 0; i < 8; i++) {
                        size = (size << 8) | (big[i] & 0xFFL);
                    }
                } else if (size == 0L) {
                    size = length - offset;
                }
                if (size < 8L) break;
                offset += size;
            }
        }
        return boxes;
    }

    private boolean isMagenta(int pixel) {
        return Color.red(pixel) > 170 && Color.green(pixel) < 100 && Color.blue(pixel) > 170;
    }

    private void assertVerticalMp4(File file, VideoComposer.Result result) throws IOException {
        MediaFormat video = findTrack(file, "video/");
        assertNotNull("falta la pista de video", video);
        assertEquals("video/avc", video.getString(MediaFormat.KEY_MIME));
        int width = video.getInteger(MediaFormat.KEY_WIDTH);
        int height = video.getInteger(MediaFormat.KEY_HEIGHT);
        Log.i(TAG, "medidas de salida " + width + "x" + height);
        // Media3 codifica el video vertical acostado (1920x1080) y le anota un giro de 90 grados,
        // porque muchos codificadores no aceptan resoluciones verticales. Lo que ve el alumno es
        // el tamaño ya girado, que es lo que se comprueba acá.
        int rotation = video.containsKey(MediaFormat.KEY_ROTATION) ? video.getInteger(MediaFormat.KEY_ROTATION) : 0;
        if (rotation == 90 || rotation == 270) {
            int swap = width;
            width = height;
            height = swap;
        }
        assertTrue("tiene que ser vertical: " + width + "x" + height + " giro " + rotation, height > width);
        assertTrue(
            "medidas inesperadas: " + width + "x" + height,
            (width == 1080 && height == 1920) || (width == 720 && height == 1280)
        );
        assertEquals(width, result.width);
        assertEquals(height, result.height);
        assertEquals(file.length(), result.sizeBytes);
    }

    // ---- casos ---------------------------------------------------------------------------------

    @Test
    public void armaUnMp4VerticalConSonidoYStickerPintado() throws Exception {
        File source = copyAsset("muestra-horizontal.mp4");
        Outcome outcome = startOnMain(source, DEFAULT_MAX_MS, DEFAULT_TIMEOUT_MS);
        assertDone(outcome);
        VideoComposer.Result result = outcome.result;

        File file = new File(result.path);
        assertTrue("falta el archivo de salida", file.exists());
        assertEquals(output.getAbsolutePath(), file.getAbsolutePath());
        assertTrue("pesa muy poco: " + file.length(), file.length() > 20 * 1024);
        assertTrue("duracion " + result.durationMs, result.durationMs >= 2600L && result.durationMs <= 3400L);

        assertVerticalMp4(file, result);
        MediaFormat audio = findTrack(file, "audio/");
        assertNotNull("falta la pista de audio", audio);
        assertEquals("audio/mp4a-latm", audio.getString(MediaFormat.KEY_MIME));

        // MP4 normal, no fragmentado: ftyp primero, moov presente y ningun moof
        List<String> boxes = topLevelBoxes(file);
        assertEquals("ftyp", boxes.isEmpty() ? "" : boxes.get(0));
        assertTrue("falta moov: " + boxes, boxes.contains("moov"));
        assertTrue("falta mdat: " + boxes, boxes.contains("mdat"));
        assertFalse("es un MP4 fragmentado: " + boxes, boxes.contains("moof"));

        // el sticker esta pintado: magenta en el centro del rectangulo y no arriba al medio.
        // (El video de muestra son barras de colores y su borde izquierdo ya es magenta: por eso
        // el punto de control va arriba al medio, donde la muestra es gris.)
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(file.getAbsolutePath());
            Bitmap frame = retriever.getFrameAtTime(1000000L, MediaMetadataRetriever.OPTION_CLOSEST);
            assertNotNull("no se pudo leer un cuadro", frame);
            try {
                int center = frame.getPixel(frame.getWidth() / 2, frame.getHeight() / 2);
                int corner = frame.getPixel(frame.getWidth() / 2, frame.getHeight() / 20);
                assertTrue("el centro no es magenta: #" + Integer.toHexString(center), isMagenta(center));
                assertFalse("arriba al medio no tendria que ser magenta: #" + Integer.toHexString(corner), isMagenta(corner));
            } finally {
                frame.recycle();
            }
        } finally {
            retriever.release();
        }

        saveSample(file);
    }

    /** Deja el video armado como salida adicional del test, para bajarlo del workflow. Nunca hace fallar el caso. */
    private void saveSample(File file) {
        try {
            String dir = InstrumentationRegistry.getArguments().getString("additionalTestOutputDir");
            if (dir == null) return;
            File out = new File(dir, "muestra-con-sticker.mp4");
            File parent = out.getParentFile();
            if (parent != null) {
                //noinspection ResultOfMethodCallIgnored
                parent.mkdirs();
            }
            try (InputStream in = new java.io.FileInputStream(file); OutputStream stream = new FileOutputStream(out)) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) > 0) {
                    stream.write(buffer, 0, read);
                }
            }
        } catch (Exception e) {
            Log.i(TAG, "no se pudo dejar el video de muestra: " + e);
        }
    }

    @Test
    public void recortaAlMaximoDeDuracion() throws Exception {
        File source = copyAsset("muestra-horizontal.mp4");
        Outcome outcome = startOnMain(source, 1500L, DEFAULT_TIMEOUT_MS);
        assertDone(outcome);
        long duration = outcome.result.durationMs;
        assertTrue("duracion " + duration, duration >= 1100L && duration <= 1900L);
        assertVerticalMp4(new File(outcome.result.path), outcome.result);
    }

    @Test
    public void armaUnVideoSinAudio() throws Exception {
        File source = copyAsset("muestra-sin-audio.mp4");
        Outcome outcome = startOnMain(source, DEFAULT_MAX_MS, DEFAULT_TIMEOUT_MS);
        assertDone(outcome);
        File file = new File(outcome.result.path);
        assertVerticalMp4(file, outcome.result);
        // con o sin pista de audio en la salida: se informa, no se afirma
        Log.i(TAG, "sin audio, pista de audio en la salida: " + (findTrack(file, "audio/") != null));
    }

    @Test
    public void unArchivoQueNoEsUnVideoTerminaEnError() throws Exception {
        File fake = new File(VideoFiles.dir(target), "falso.mp4");
        try (FileOutputStream stream = new FileOutputStream(fake)) {
            stream.write("esto no es un video, es texto".getBytes("UTF-8"));
        }
        Outcome outcome = startOnMain(fake, DEFAULT_MAX_MS, DEFAULT_TIMEOUT_MS);
        assertFailedWith(outcome, "UNREADABLE", "FAILED");
        assertFalse("no tendria que quedar salida", output.exists());
    }

    @Test
    public void cancelarCortaElArmadoYNoDejaArchivo() throws Exception {
        File source = copyAsset("muestra-horizontal.mp4");
        final Outcome outcome = new Outcome();
        final File src = source;
        instrumentation.runOnMainSync(
            new Runnable() {
                @Override
                public void run() {
                    composer.start(Uri.fromFile(src), sticker, output, DEFAULT_MAX_MS, DEFAULT_TIMEOUT_MS, outcome);
                    composer.cancel();
                }
            }
        );
        assertFailedWith(outcome, "CANCELED");
        assertFalse("no tendria que quedar salida", output.exists());
    }

    @Test
    public void elTiempoMaximoCortaElArmado() throws Exception {
        File source = copyAsset("muestra-horizontal.mp4");
        Outcome outcome = startOnMain(source, DEFAULT_MAX_MS, 1L);
        assertFailedWith(outcome, "TIMEOUT");
        assertFalse("no tendria que quedar salida", output.exists());
    }

    @Test
    public void unSegundoArmadoSimultaneoDaBusyYElPrimeroTermina() throws Exception {
        File source = copyAsset("muestra-horizontal.mp4");
        final Outcome first = new Outcome();
        final Outcome second = new Outcome();
        final File src = source;
        instrumentation.runOnMainSync(
            new Runnable() {
                @Override
                public void run() {
                    composer.start(Uri.fromFile(src), sticker, output, DEFAULT_MAX_MS, DEFAULT_TIMEOUT_MS, first);
                    composer.start(Uri.fromFile(src), sticker, output, DEFAULT_MAX_MS, DEFAULT_TIMEOUT_MS, second);
                }
            }
        );
        assertTrue("el segundo armado no respondio", second.await(60000L));
        assertEquals("BUSY", second.code);
        assertNull(second.result);
        assertDone(first);
        assertEquals("el segundo tiene que dar un solo aviso", 1, second.terminalCalls.get());
    }

    @Test
    public void cancelarDesdeUnHiloDeFondoCortaSinExcepcionYNoDejaArchivo() throws Exception {
        File source = copyAsset("muestra-horizontal.mp4");
        final AtomicReference<Throwable> escaped = new AtomicReference<Throwable>();
        Outcome outcome = startOnMain(source, DEFAULT_MAX_MS, DEFAULT_TIMEOUT_MS);

        // cancel desde un hilo comun (no el principal): Capacitor ejecuta los @PluginMethod asi
        Thread canceler = new Thread(
            new Runnable() {
                @Override
                public void run() {
                    composer.cancel();
                }
            }
        );
        canceler.setUncaughtExceptionHandler(
            new Thread.UncaughtExceptionHandler() {
                @Override
                public void uncaughtException(Thread thread, Throwable error) {
                    escaped.set(error);
                }
            }
        );
        canceler.start();
        canceler.join(10000L);
        assertNull("cancel lanzo desde el hilo de fondo: " + escaped.get(), escaped.get());

        assertFailedWith(outcome, "CANCELED");
        assertFalse("no tendria que quedar salida", output.exists());

        // un segundo cancel, desde otro hilo y despues del fin, no lanza ni hace nada
        Thread late = new Thread(
            new Runnable() {
                @Override
                public void run() {
                    composer.cancel();
                }
            }
        );
        late.setUncaughtExceptionHandler(
            new Thread.UncaughtExceptionHandler() {
                @Override
                public void uncaughtException(Thread thread, Throwable error) {
                    escaped.set(error);
                }
            }
        );
        late.start();
        late.join(10000L);
        // deja pasar lo que el cancel tardio puso en la cola del hilo principal
        instrumentation.runOnMainSync(
            new Runnable() {
                @Override
                public void run() {}
            }
        );
        assertNull("el cancel tardio lanzo: " + escaped.get(), escaped.get());
        assertEquals("el cancel tardio no tiene que dar otro aviso", 1, outcome.terminalCalls.get());
        assertFalse(composer.isBusy());
    }
}
