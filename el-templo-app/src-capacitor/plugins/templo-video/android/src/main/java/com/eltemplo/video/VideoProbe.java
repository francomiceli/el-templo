package com.eltemplo.video;

import android.content.Context;
import android.graphics.Bitmap;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/** Lee medidas de un video y saca un cuadro de vista previa. Sin dependencias de Capacitor. */
final class VideoProbe {

    /** Medidas ya giradas según la rotación del video. */
    static final class Info {

        final long durationMs;
        final int width;
        final int height;

        Info(long durationMs, int width, int height) {
            this.durationMs = durationMs;
            this.width = width;
            this.height = height;
        }
    }

    private VideoProbe() {}

    private static int parseInt(String value) {
        if (value == null) return 0;
        try {
            return Integer.parseInt(value.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static long parseLong(String value) {
        if (value == null) return 0L;
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException e) {
            return 0L;
        }
    }

    private static void release(MediaMetadataRetriever retriever) {
        try {
            retriever.release();
        } catch (Exception ignored) {
            // nada que hacer
        }
    }

    static Info probe(Context context, Uri uri) throws IOException {
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(context, uri);
            long durationMs = parseLong(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            int width = parseInt(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int height = parseInt(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            int rotation = parseInt(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION));
            if (durationMs <= 0 || width <= 0 || height <= 0) {
                throw new IOException("Video has no duration or size");
            }
            if (rotation == 90 || rotation == 270) {
                int swap = width;
                width = height;
                height = swap;
            }
            return new Info(durationMs, width, height);
        } catch (RuntimeException e) {
            throw new IOException("Cannot read video", e);
        } finally {
            release(retriever);
        }
    }

    /** Cuadro en `min(1 s, duración / 2)`, con lado mayor `ladoMayor` como tope, JPEG calidad 85. */
    static void writePoster(Context context, Uri uri, File out, int maxSide) throws IOException {
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(context, uri);
            long durationMs = parseLong(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            long atUs = Math.min(1000L, Math.max(0L, durationMs / 2)) * 1000L;
            Bitmap frame = retriever.getFrameAtTime(atUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (frame == null) {
                throw new IOException("No frame available");
            }
            Bitmap toWrite = frame;
            int longest = Math.max(frame.getWidth(), frame.getHeight());
            if (longest > maxSide) {
                float scale = (float) maxSide / (float) longest;
                int w = Math.max(1, Math.round(frame.getWidth() * scale));
                int h = Math.max(1, Math.round(frame.getHeight() * scale));
                toWrite = Bitmap.createScaledBitmap(frame, w, h, true);
            }
            try (FileOutputStream stream = new FileOutputStream(out)) {
                if (!toWrite.compress(Bitmap.CompressFormat.JPEG, 85, stream)) {
                    throw new IOException("Cannot write poster");
                }
            } finally {
                if (toWrite != frame) toWrite.recycle();
                frame.recycle();
            }
        } catch (RuntimeException e) {
            throw new IOException("Cannot read video", e);
        } finally {
            release(retriever);
        }
    }
}
