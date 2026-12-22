package com.eltemplo.video;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.media.ExifInterface;
import android.net.Uri;
import android.provider.MediaStore;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Prueba real de la preparacion de la foto y del guardado en la galeria (fase 232). Las imagenes se
 * generan aca mismo. NO se corre en esta maquina: la corre el workflow con emulador Android 14.
 */
@RunWith(AndroidJUnit4.class)
public class PhotoAndGalleryTest {

    private static final int MAX_SIDE = 1920;

    private Context target;
    private File source;
    private File output;
    private Uri saved;

    @Before
    public void setUp() {
        target = InstrumentationRegistry.getInstrumentation().getTargetContext();
        source = new File(target.getCacheDir(), "prueba-foto-origen");
        output = new File(target.getCacheDir(), "prueba-foto-salida.jpg");
    }

    @After
    public void tearDown() {
        if (saved != null) target.getContentResolver().delete(saved, null, null);
        //noinspection ResultOfMethodCallIgnored
        source.delete();
        //noinspection ResultOfMethodCallIgnored
        output.delete();
    }

    private void write(Bitmap bitmap, Bitmap.CompressFormat format) throws IOException {
        try (FileOutputStream stream = new FileOutputStream(source)) {
            assertTrue(bitmap.compress(format, 90, stream));
        } finally {
            bitmap.recycle();
        }
    }

    /** Izquierda roja y derecha azul: despues de girar 90 grados el rojo queda arriba. */
    private void writeSidewaysJpeg() throws IOException {
        Bitmap bitmap = Bitmap.createBitmap(3000, 2000, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.drawColor(Color.BLUE);
        Paint red = new Paint();
        red.setColor(Color.RED);
        canvas.drawRect(0f, 0f, 1500f, 2000f, red);
        write(bitmap, Bitmap.CompressFormat.JPEG);
        ExifInterface exif = new ExifInterface(source.getAbsolutePath());
        exif.setAttribute(ExifInterface.TAG_ORIENTATION, String.valueOf(ExifInterface.ORIENTATION_ROTATE_90));
        exif.saveAttributes();
    }

    private static void assertRedOnTopOfBlue(Bitmap bitmap) {
        int top = bitmap.getPixel(bitmap.getWidth() / 2, bitmap.getHeight() / 4);
        int bottom = bitmap.getPixel(bitmap.getWidth() / 2, bitmap.getHeight() * 3 / 4);
        assertTrue(Color.red(top) > 200 && Color.blue(top) < 60);
        assertTrue(Color.blue(bottom) > 200 && Color.red(bottom) < 60);
    }

    @Test
    public void unaFotoAcostadaSaleDerechaYAchicada() throws IOException {
        writeSidewaysJpeg();

        PhotoPrep.Size size = PhotoPrep.prepare(target, Uri.fromFile(source), output, MAX_SIDE);

        assertEquals(1280, size.width);
        assertEquals(1920, size.height);
        Bitmap result = BitmapFactory.decodeFile(output.getAbsolutePath());
        assertNotNull(result);
        assertEquals(1280, result.getWidth());
        assertEquals(1920, result.getHeight());
        assertRedOnTopOfBlue(result);
        result.recycle();
    }

    @Test
    public void elCaminoDeAndroidViejoTambienEndereza() throws IOException {
        writeSidewaysJpeg();

        Bitmap result = PhotoPrep.decodeLegacy(target, Uri.fromFile(source), MAX_SIDE);

        assertEquals(1280, result.getWidth());
        assertEquals(1920, result.getHeight());
        assertRedOnTopOfBlue(result);
        result.recycle();
    }

    @Test
    public void unaFotoChicaNoSeAgranda() throws IOException {
        Bitmap bitmap = Bitmap.createBitmap(800, 600, Bitmap.Config.ARGB_8888);
        bitmap.eraseColor(Color.GREEN);
        write(bitmap, Bitmap.CompressFormat.JPEG);

        PhotoPrep.Size size = PhotoPrep.prepare(target, Uri.fromFile(source), output, MAX_SIDE);

        assertEquals(800, size.width);
        assertEquals(600, size.height);
    }

    @Test
    public void unArchivoQueNoEsImagenTira() throws IOException {
        try (FileOutputStream stream = new FileOutputStream(source)) {
            stream.write("esto no es una imagen".getBytes("UTF-8"));
        }

        assertThrows(IOException.class, () -> PhotoPrep.prepare(target, Uri.fromFile(source), output, MAX_SIDE));
    }

    private static byte[] readAll(InputStream stream) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int read;
        while ((read = stream.read(buffer)) != -1) {
            bytes.write(buffer, 0, read);
        }
        return bytes.toByteArray();
    }

    @Test
    public void elPngGuardadoConservaLaTransparencia() throws IOException {
        Bitmap bitmap = Bitmap.createBitmap(100, 100, Bitmap.Config.ARGB_8888);
        bitmap.eraseColor(Color.RED);
        for (int x = 0; x < 10; x++) {
            for (int y = 0; y < 10; y++) {
                bitmap.setPixel(x, y, Color.TRANSPARENT);
            }
        }
        write(bitmap, Bitmap.CompressFormat.PNG);

        saved = GallerySaver.save(target, source, "../prueba 232");

        byte[] original;
        byte[] stored;
        try (InputStream stream = new FileInputStream(source)) {
            original = readAll(stream);
        }
        try (InputStream stream = target.getContentResolver().openInputStream(saved)) {
            assertNotNull(stream);
            stored = readAll(stream);
        }
        assertArrayEquals(original, stored);
        Bitmap reread = BitmapFactory.decodeByteArray(stored, 0, stored.length);
        assertEquals(0, Color.alpha(reread.getPixel(0, 0)));
        assertEquals(255, Color.alpha(reread.getPixel(50, 50)));
        reread.recycle();

        String[] columns = { MediaStore.Images.Media.DISPLAY_NAME };
        try (Cursor cursor = target.getContentResolver().query(saved, columns, null, null, null)) {
            assertNotNull(cursor);
            assertTrue(cursor.moveToFirst());
            String name = cursor.getString(0);
            assertTrue(name, name.startsWith("prueba232") && name.endsWith(".png"));
        }

        assertEquals(1, target.getContentResolver().delete(saved, null, null));
        saved = null;
    }
}
