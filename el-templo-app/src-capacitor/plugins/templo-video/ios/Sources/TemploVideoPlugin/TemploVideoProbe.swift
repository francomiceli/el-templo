import AVFoundation
import CoreMedia
import Foundation
import UIKit

/// Lee las medidas de un video y escribe el cuadro de vista previa (fase 229, plan 06).
/// Enum sin casos: solo funciones estaticas. No conoce Capacitor.
enum TemploVideoProbe {

    /// Duracion en milisegundos y medidas YA GIRADAS (como se ve el video). `nil` si no se puede leer.
    static func info(url: URL) -> (durationMs: Int, width: Int, height: Int)? {
        let asset = AVURLAsset(url: url)
        guard let track = asset.tracks(withMediaType: .video).first else { return nil }
        let seconds = CMTimeGetSeconds(asset.duration)
        guard seconds.isFinite, seconds > 0 else { return nil }
        let size = track.naturalSize.applying(track.preferredTransform)
        let width = Int(abs(size.width).rounded())
        let height = Int(abs(size.height).rounded())
        guard width > 0, height > 0 else { return nil }
        return (Int((seconds * 1000).rounded()), width, height)
    }

    /// Escribe un JPEG (calidad 0,85) con un cuadro del video, derecho y con el lado mayor de `maxSide`
    /// como mucho. El cuadro se toma en `min(1 s, duracion / 2)`.
    static func writePoster(from source: URL, to output: URL, maxSide: Int) -> Bool {
        let asset = AVURLAsset(url: source)
        let seconds = CMTimeGetSeconds(asset.duration)
        guard seconds.isFinite, seconds > 0 else { return false }
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: maxSide, height: maxSide)
        let at = CMTime(seconds: min(1.0, seconds / 2.0), preferredTimescale: 600)
        guard let cgImage = try? generator.copyCGImage(at: at, actualTime: nil) else { return false }
        guard let data = UIImage(cgImage: cgImage).jpegData(compressionQuality: 0.85) else { return false }
        do {
            try? FileManager.default.removeItem(at: output)
            try data.write(to: output, options: .atomic)
            return true
        } catch {
            return false
        }
    }
}
