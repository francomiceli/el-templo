package com.eltemplo.video;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Guarda un PNG en las fotos del telefono (fase 232). Copia los bytes tal cual, sin decodificarlos, para
 * no perder la transparencia. Sin dependencias de Capacitor. Antes de Android 10 quien llama ya tiene
 * que tener el permiso de escritura.
 */
final class GallerySaver {

    private static final String ALBUM = "El Templo";
    private static final String MIME = "image/png";
    private static final String DEFAULT_NAME = "sticker";
    private static final int MAX_NAME = 80;

    private GallerySaver() {}

    /** Devuelve la direccion de la imagen guardada. */
    static Uri save(Context context, File source, String name) throws IOException {
        String base = safeName(name);
        try (InputStream input = new FileInputStream(source)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                return saveWithMediaStore(context, input, base + ".png");
            }
            return saveToPublicFolder(context, input, base);
        }
    }

    /** Solo letras, numeros, guion y guion bajo: el nombre llega de la app web. */
    private static String safeName(String name) {
        String clean = name == null ? "" : name.replaceAll("[^A-Za-z0-9_-]", "");
        if (clean.isEmpty()) return DEFAULT_NAME;
        return clean.length() > MAX_NAME ? clean.substring(0, MAX_NAME) : clean;
    }

    private static void copy(InputStream input, OutputStream output) throws IOException {
        byte[] buffer = new byte[64 * 1024];
        int read;
        while ((read = input.read(buffer)) != -1) {
            output.write(buffer, 0, read);
        }
    }

    /** Android 10 o mas: sin permiso. La fila queda oculta (pendiente) hasta que la copia termina. */
    private static Uri saveWithMediaStore(Context context, InputStream input, String fileName) throws IOException {
        ContentResolver resolver = context.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
        values.put(MediaStore.Images.Media.MIME_TYPE, MIME);
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + ALBUM);
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri row = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
        if (row == null) throw new IOException("Cannot create the gallery entry");
        boolean published = false;
        try {
            try (OutputStream output = resolver.openOutputStream(row)) {
                if (output == null) throw new IOException("Cannot write the gallery entry");
                copy(input, output);
            }
            ContentValues ready = new ContentValues();
            ready.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (resolver.update(row, ready, null, null) < 1) throw new IOException("Cannot publish the image");
            published = true;
            return row;
        } finally {
            if (!published) resolver.delete(row, null, null);
        }
    }

    /** Android 7 a 9: carpeta publica de imagenes y aviso a la galeria. */
    @SuppressWarnings("deprecation")
    private static Uri saveToPublicFolder(Context context, InputStream input, String base) throws IOException {
        File album = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM);
        if (!album.isDirectory() && !album.mkdirs()) throw new IOException("Cannot create the album");
        File target = new File(album, base + ".png");
        // No pisar un sticker guardado antes con el mismo nombre.
        for (int copyNumber = 2; target.exists(); copyNumber++) {
            target = new File(album, base + "-" + copyNumber + ".png");
        }
        boolean written = false;
        try {
            try (OutputStream output = new FileOutputStream(target)) {
                copy(input, output);
            }
            written = true;
        } finally {
            if (!written && target.exists()) {
                //noinspection ResultOfMethodCallIgnored
                target.delete();
            }
        }
        MediaScannerConnection.scanFile(context, new String[] { target.getAbsolutePath() }, new String[] { MIME }, null);
        return Uri.fromFile(target);
    }
}
