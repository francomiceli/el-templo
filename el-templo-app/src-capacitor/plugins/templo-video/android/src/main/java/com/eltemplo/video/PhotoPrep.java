package com.eltemplo.video;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Deja una foto de la galeria lista para la pieza (fase 232): derecha segun sus datos EXIF, con el
 * lado mayor acotado (nunca agranda), sobre blanco si tiene transparencia y en JPEG. Siempre decodifica
 * ya achicada para que una foto enorme no agote la memoria. Sin dependencias de Capacitor.
 */
final class PhotoPrep {

    /** Medidas de la foto que quedo escrita. */
    static final class Size {

        final int width;
        final int height;

        Size(int width, int height) {
            this.width = width;
            this.height = height;
        }
    }

    private PhotoPrep() {}

    static Size prepare(Context context, Uri source, File out, int maxSide) throws IOException {
        try {
            Bitmap photo = Build.VERSION.SDK_INT >= 28
                ? decodeModern(context, source, maxSide)
                : decodeLegacy(context, source, maxSide);
            try {
                if (photo.hasAlpha()) {
                    Bitmap flat = onWhite(photo);
                    photo.recycle();
                    photo = flat;
                }
                try (FileOutputStream stream = new FileOutputStream(out)) {
                    if (!photo.compress(Bitmap.CompressFormat.JPEG, 85, stream)) {
                        throw new IOException("Cannot write the photo");
                    }
                }
                return new Size(photo.getWidth(), photo.getHeight());
            } finally {
                photo.recycle();
            }
        } catch (RuntimeException | OutOfMemoryError e) {
            throw new IOException("Cannot read the photo", e);
        }
    }

    /** Factor para que el lado mayor no pase de `maxSide`. Nunca mas de 1. */
    private static float scaleFor(int width, int height, int maxSide) {
        return Math.min(1f, (float) maxSide / (float) Math.max(width, height));
    }

    /** Android 9 o mas: ImageDecoder endereza solo y lee HEIC. */
    private static Bitmap decodeModern(Context context, Uri source, int maxSide) throws IOException {
        ImageDecoder.Source input = ImageDecoder.createSource(context.getContentResolver(), source);
        return ImageDecoder.decodeBitmap(
            input,
            (decoder, info, unused) -> {
                // Memoria comun: un bitmap de la placa de video no se puede dibujar sobre el blanco.
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                int width = info.getSize().getWidth();
                int height = info.getSize().getHeight();
                float scale = scaleFor(width, height, maxSide);
                decoder.setTargetSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
            }
        );
    }

    private static InputStream open(Context context, Uri source) throws IOException {
        InputStream stream = context.getContentResolver().openInputStream(source);
        if (stream == null) throw new IOException("Cannot open the photo");
        return stream;
    }

    /** Android 7 y 8: medir, leer achicada y girar a mano. Visible en el paquete para probarla. */
    static Bitmap decodeLegacy(Context context, Uri source, int maxSide) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream stream = open(context, source)) {
            BitmapFactory.decodeStream(stream, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw new IOException("Not an image");

        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = 1;
        int longest = Math.max(bounds.outWidth, bounds.outHeight);
        // La mayor potencia de dos que todavia deja el lado mayor en `maxSide` o mas.
        while (longest / (options.inSampleSize * 2) >= maxSide) {
            options.inSampleSize *= 2;
        }
        Bitmap decoded;
        try (InputStream stream = open(context, source)) {
            decoded = BitmapFactory.decodeStream(stream, null, options);
        }
        if (decoded == null) throw new IOException("Cannot decode the photo");

        Matrix matrix = new Matrix();
        float scale = scaleFor(decoded.getWidth(), decoded.getHeight(), maxSide);
        matrix.postScale(scale, scale);
        straighten(matrix, orientationOf(context, source));
        Bitmap result = Bitmap.createBitmap(decoded, 0, 0, decoded.getWidth(), decoded.getHeight(), matrix, true);
        if (result != decoded) decoded.recycle();
        return result;
    }

    private static int orientationOf(Context context, Uri source) {
        try (InputStream stream = open(context, source)) {
            return new ExifInterface(stream).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (IOException | RuntimeException e) {
            // Sin datos legibles la foto queda como vino.
            return ExifInterface.ORIENTATION_NORMAL;
        }
    }

    /** Agrega a la matriz el giro o el espejo que pide la orientacion EXIF. */
    private static void straighten(Matrix matrix, int orientation) {
        switch (orientation) {
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
                matrix.postScale(-1f, 1f);
                break;
            case ExifInterface.ORIENTATION_ROTATE_180:
                matrix.postRotate(180f);
                break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL:
                matrix.postScale(1f, -1f);
                break;
            case ExifInterface.ORIENTATION_TRANSPOSE:
                matrix.postRotate(90f);
                matrix.postScale(-1f, 1f);
                break;
            case ExifInterface.ORIENTATION_ROTATE_90:
                matrix.postRotate(90f);
                break;
            case ExifInterface.ORIENTATION_TRANSVERSE:
                matrix.postRotate(270f);
                matrix.postScale(-1f, 1f);
                break;
            case ExifInterface.ORIENTATION_ROTATE_270:
                matrix.postRotate(270f);
                break;
            default:
                break;
        }
    }

    private static Bitmap onWhite(Bitmap photo) {
        Bitmap flat = Bitmap.createBitmap(photo.getWidth(), photo.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(flat);
        canvas.drawColor(Color.WHITE);
        canvas.drawBitmap(photo, 0f, 0f, null);
        return flat;
    }
}
