import CoreGraphics
import Foundation
import ImageIO
import Photos
import UniformTypeIdentifiers

/// Fotos del telefono (fase 232): preparar la foto elegida y guardar el sticker. Sin Capacitor.
enum TemploVideoPhotos {
    /// Medidas de la foto que quedo escrita.
    struct PreparedSize {
        let width: Int
        let height: Int
    }

    enum SaveOutcome {
        case saved
        case denied
        case failed
    }

    private static let maxNameLength = 80
    private static let nameCharacters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-"

    /// Deja en `destination` un JPEG derecho, con el lado mayor de `maxSide` como tope (nunca agranda) y
    /// sobre blanco. ImageIO decodifica ya achicada: abrir entera una foto de 48 MP puede cerrar la app.
    /// Devuelve las medidas, o nil si el archivo no se puede leer.
    static func prepare(from source: URL, to destination: URL, maxSide: Int) -> PreparedSize? {
        let sourceOptions: [CFString: Any] = [kCGImageSourceShouldCache: false]
        guard let input = CGImageSourceCreateWithURL(source as CFURL, sourceOptions as CFDictionary) else {
            return nil
        }
        let thumbnailOptions: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxSide
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(input, 0, thumbnailOptions as CFDictionary),
              let flat = onWhite(image),
              let output = CGImageDestinationCreateWithURL(destination as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else {
            return nil
        }
        let properties: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: 0.85]
        CGImageDestinationAddImage(output, flat, properties as CFDictionary)
        guard CGImageDestinationFinalize(output) else {
            try? FileManager.default.removeItem(at: destination)
            return nil
        }
        return PreparedSize(width: flat.width, height: flat.height)
    }

    /// JPEG no tiene transparencia: se aplana sobre blanco.
    private static func onWhite(_ image: CGImage) -> CGImage? {
        guard let context = CGContext(
            data: nil,
            width: image.width,
            height: image.height,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
        ) else {
            return nil
        }
        let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
        context.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
        context.fill(bounds)
        context.draw(image, in: bounds)
        return context.makeImage()
    }

    /// Solo letras, numeros, guion y guion bajo, mas `.png`: el nombre llega de la app web.
    static func fileName(from name: String) -> String {
        let allowed = CharacterSet(charactersIn: nameCharacters)
        let clean = String(name.unicodeScalars.filter { allowed.contains($0) })
        let base = clean.isEmpty ? "sticker" : String(clean.prefix(maxNameLength))
        return base + ".png"
    }

    /// Pide permiso solo para agregar y copia el archivo tal cual, asi conserva la transparencia.
    /// `completion` llega en un hilo cualquiera.
    static func savePNG(at file: URL, name: String, completion: @escaping (SaveOutcome) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                completion(.denied)
                return
            }
            PHPhotoLibrary.shared().performChanges({
                let options = PHAssetResourceCreationOptions()
                options.originalFilename = name
                PHAssetCreationRequest.forAsset().addResource(with: .photo, fileURL: file, options: options)
            }, completionHandler: { success, _ in
                completion(success ? .saved : .failed)
            })
        }
    }
}
