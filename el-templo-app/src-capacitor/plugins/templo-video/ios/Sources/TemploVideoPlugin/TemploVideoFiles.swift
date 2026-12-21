import Foundation

/// Carpeta de trabajo del video en la cache y rutas con nombre fijo (fase 229).
/// Todo vive en `<cache>/share-video/` y se borra al salir de Compartir y al arrancar la app.
enum TemploVideoFiles {
    private static let fileScheme = "file://"

    /// `<cache>/share-video/`, creada si no existe.
    static func directory() -> URL {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)
        let base = caches.first ?? URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
        let dir = base.appendingPathComponent("share-video", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: nil)
        return dir
    }

    /// Copia del video elegido de la galeria: `elegido.<ext>`.
    static func pickedURL(ext: String) -> URL {
        let clean = ext.trimmingCharacters(in: CharacterSet(charactersIn: ". ")).lowercased()
        let name = clean.isEmpty ? "elegido" : "elegido." + clean
        return directory().appendingPathComponent(name, isDirectory: false)
    }

    /// Cuadro de vista previa: `cuadro.jpg`.
    static func posterURL() -> URL {
        return directory().appendingPathComponent("cuadro.jpg", isDirectory: false)
    }

    /// Resultado del armado: `salida.mp4`.
    static func outputURL() -> URL {
        return directory().appendingPathComponent("salida.mp4", isDirectory: false)
    }

    /// Borra todo lo que hay en la carpeta. Atrapa cualquier error: limpiar nunca rompe nada.
    static func clear() {
        let dir = directory()
        let items = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil, options: [])) ?? []
        for item in items {
            try? FileManager.default.removeItem(at: item)
        }
    }

    /// Acepta una ruta suelta o una direccion `file://` (con o sin caracteres escapados).
    static func fileURL(from path: String) -> URL {
        if path.hasPrefix(fileScheme) {
            if let url = URL(string: path), url.isFileURL {
                return url
            }
            let stripped = String(path.dropFirst(fileScheme.count))
            let decoded = stripped.removingPercentEncoding ?? stripped
            return URL(fileURLWithPath: decoded)
        }
        return URL(fileURLWithPath: path)
    }

    /// Todo lo que el plugin le devuelve a la app sale como direccion `file://`.
    static func uriString(_ url: URL) -> String {
        return URL(fileURLWithPath: url.path).absoluteString
    }
}
