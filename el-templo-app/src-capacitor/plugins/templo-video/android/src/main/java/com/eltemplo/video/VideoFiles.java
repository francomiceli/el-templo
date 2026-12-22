package com.eltemplo.video;

import android.content.Context;
import java.io.File;

/** Carpeta de trabajo del video en la caché de la app. Sin dependencias de Capacitor. */
final class VideoFiles {

    private static final String DIR_NAME = "share-video";

    private VideoFiles() {}

    /** `cache/share-video/`; la crea si no existe. */
    static File dir(Context context) {
        File dir = new File(context.getCacheDir(), DIR_NAME);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    static File captureFile(Context context) {
        return new File(dir(context), "captura.mp4");
    }

    static File posterFile(Context context) {
        return new File(dir(context), "cuadro.jpg");
    }

    /** La foto elegida de la galería, ya derecha y achicada. */
    static File photoFile(Context context) {
        return new File(dir(context), "foto.jpg");
    }

    static File outputFile(Context context) {
        return new File(dir(context), "salida.mp4");
    }

    /** Borra todos los archivos de la carpeta. Nunca tira. */
    static void clear(Context context) {
        try {
            File[] children = dir(context).listFiles();
            if (children == null) return;
            for (File child : children) {
                try {
                    //noinspection ResultOfMethodCallIgnored
                    child.delete();
                } catch (Exception ignored) {
                    // seguir con el resto
                }
            }
        } catch (Exception ignored) {
            // limpiar nunca debe fallar
        }
    }
}
