import AVFoundation
import Capacitor
import Foundation
import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// Plugin `TemploVideo` de iOS (fase 229, plan 06): elegir de la galeria, grabar, armar con el sticker
/// encima y limpiar. Fase 232: elegir foto o video en una sola galeria y guardar el sticker en las fotos.
/// Mismo contrato y mismos codigos de error que Android. El video nunca viaja como datos: solo rutas
/// `file://`, numeros y textos cortos.
@objc(TemploVideoPlugin)
public class TemploVideoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TemploVideoPlugin"
    public let jsName = "TemploVideo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recordVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "compose", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearCache", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickMedia", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise)
    ]

    private static let maxSeconds = 30
    private static let maxDurationMs = 30000
    private static let defaultTimeoutMs = 120000
    private static let maxTimeoutMs = 300000
    private static let posterMaxSide = 1920
    private static let photoMaxSide = 1920
    /// Tope para dejar listo lo recien elegido (copia desde la galeria o iCloud; video: medidas y cuadro).
    /// Empieza a contar cuando el alumno ya eligio, nunca mientras el selector o la camara estan abiertos.
    private static let prepareTimeoutSeconds: TimeInterval = 60

    private let composer = TemploVideoComposer()

    /// Llamada que espera el resultado de una pantalla (galeria o camara). Solo se toca desde el hilo principal.
    private var pendingCall: CAPPluginCall?

    /// Si la galeria abierta tambien deja elegir fotos (`pickMedia`). Solo se toca desde el hilo principal.
    private var acceptsPhotos = false

    /// Marca de la preparacion en curso: un resultado que llega con otra marca ya no cuenta. Solo en el hilo principal.
    private var prepareToken = 0
    private var prepareProgress: Progress?
    private var prepareTimeout: DispatchWorkItem?

    // MARK: - Metodos

    @objc func isAvailable(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve([
                "available": true,
                "canRecord": UIImagePickerController.isSourceTypeAvailable(.camera),
                "canPickMedia": true,
                "canSaveImage": true
            ])
        }
    }

    @objc func pickVideo(_ call: CAPPluginCall) {
        presentLibrary(call, photos: false)
    }

    /// Una sola galeria para fotos y videos.
    @objc func pickMedia(_ call: CAPPluginCall) {
        presentLibrary(call, photos: true)
    }

    private func presentLibrary(_ call: CAPPluginCall, photos: Bool) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("No pudimos abrir la galeria", "FAILED")
                return
            }
            guard let host = self.bridge?.viewController else {
                call.reject("No pudimos abrir la galeria", "UNAVAILABLE")
                return
            }
            if self.pendingCall != nil || host.presentedViewController != nil {
                call.reject("Ya hay una pantalla abierta", "BUSY")
                return
            }
            var configuration = PHPickerConfiguration()
            configuration.filter = photos ? PHPickerFilter.any(of: [.images, .videos]) : .videos
            configuration.selectionLimit = 1
            configuration.preferredAssetRepresentationMode = .current
            let picker = PHPickerViewController(configuration: configuration)
            picker.delegate = self
            self.bridge?.saveCall(call)
            self.pendingCall = call
            self.acceptsPhotos = photos
            host.present(picker, animated: true, completion: nil)
        }
    }

    @objc func recordVideo(_ call: CAPPluginCall) {
        let requested = call.getInt("maxSeconds", TemploVideoPlugin.maxSeconds)
        let seconds = min(TemploVideoPlugin.maxSeconds, max(1, requested))
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("No pudimos abrir la camara", "FAILED")
                return
            }
            guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
                call.reject("Este dispositivo no tiene camara", "NO_CAMERA")
                return
            }
            let movieType = UTType.movie.identifier
            let types = UIImagePickerController.availableMediaTypes(for: .camera) ?? []
            guard types.contains(movieType) else {
                call.reject("Este dispositivo no puede grabar video", "NO_CAMERA")
                return
            }
            let status = AVCaptureDevice.authorizationStatus(for: .video)
            if status == .denied || status == .restricted {
                call.reject("Sin permiso para usar la camara", "PERMISSION")
                return
            }
            guard let host = self.bridge?.viewController else {
                call.reject("No pudimos abrir la camara", "UNAVAILABLE")
                return
            }
            if self.pendingCall != nil || host.presentedViewController != nil {
                call.reject("Ya hay una pantalla abierta", "BUSY")
                return
            }
            let picker = UIImagePickerController()
            picker.sourceType = .camera
            picker.mediaTypes = [movieType]
            picker.cameraCaptureMode = .video
            picker.videoQuality = .typeHigh
            picker.videoMaximumDuration = TimeInterval(seconds)
            picker.delegate = self
            self.bridge?.saveCall(call)
            self.pendingCall = call
            host.present(picker, animated: true, completion: nil)
        }
    }

    @objc func compose(_ call: CAPPluginCall) {
        guard let sourcePath = call.getString("source"), let stickerPath = call.getString("stickerPath"),
              sourcePath.isEmpty == false, stickerPath.isEmpty == false else {
            call.reject("Faltan el video o el sticker", "UNREADABLE")
            return
        }
        let maxDurationMs = min(TemploVideoPlugin.maxDurationMs, max(1000, call.getInt("maxDurationMs", TemploVideoPlugin.maxDurationMs)))
        let timeoutMs = min(TemploVideoPlugin.maxTimeoutMs, max(1000, call.getInt("timeoutMs", TemploVideoPlugin.defaultTimeoutMs)))
        let source = TemploVideoFiles.fileURL(from: sourcePath)
        let sticker = TemploVideoFiles.fileURL(from: stickerPath)
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("No pudimos armar el video", "FAILED")
                return
            }
            self.bridge?.saveCall(call)
            UIApplication.shared.isIdleTimerDisabled = true
            self.composer.compose(
                source: source,
                sticker: sticker,
                output: TemploVideoFiles.outputURL(),
                maxDurationMs: maxDurationMs,
                timeoutMs: timeoutMs,
                progress: { [weak self] percent in
                    self?.notifyListeners("progress", data: ["percent": percent])
                },
                completion: { [weak self] result in
                    switch result {
                    case .success(let composed):
                        UIApplication.shared.isIdleTimerDisabled = false
                        call.resolve([
                            "uri": composed.url.absoluteString,
                            "durationMs": composed.durationMs,
                            "width": composed.width,
                            "height": composed.height,
                            "sizeBytes": composed.sizeBytes
                        ])
                    case .failure(let error):
                        // BUSY: el otro armado sigue en curso y necesita la pantalla encendida.
                        if error != .busy {
                            UIApplication.shared.isIdleTimerDisabled = false
                        }
                        call.reject("No pudimos armar el video", error.rawValue)
                    }
                    self?.bridge?.releaseCall(call)
                }
            )
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        composer.cancel()
        call.resolve()
    }

    @objc func clearCache(_ call: CAPPluginCall) {
        TemploVideoFiles.clear()
        call.resolve()
    }

    /// Guarda en las fotos del telefono un PNG que esta en la cache de la app. Pide permiso solo para agregar.
    @objc func saveImage(_ call: CAPPluginCall) {
        guard let path = call.getString("path"), path.isEmpty == false else {
            call.reject("No pudimos leer la imagen", "UNREADABLE")
            return
        }
        let file = TemploVideoFiles.fileURL(from: path)
        guard TemploVideoFiles.isCacheFile(file) else {
            call.reject("No pudimos leer la imagen", "UNREADABLE")
            return
        }
        let name = TemploVideoPhotos.fileName(from: call.getString("name") ?? "")
        bridge?.saveCall(call)
        TemploVideoPhotos.savePNG(at: file, name: name) { [weak self] outcome in
            DispatchQueue.main.async {
                switch outcome {
                case .saved:
                    call.resolve(["saved": true])
                case .denied:
                    call.reject("Sin permiso para guardar en tus fotos", "PERMISSION")
                case .failed:
                    call.reject("No pudimos guardar la imagen", "FAILED")
                }
                self?.bridge?.releaseCall(call)
            }
        }
    }

    // MARK: - Resultado de las pantallas

    /// Arranca la preparacion de lo elegido y su tope de espera. Solo en el hilo principal.
    private func beginPrepare() -> Int {
        endPrepare()
        let token = prepareToken
        let work = DispatchWorkItem { [weak self] in
            self?.expirePrepare(token)
        }
        prepareTimeout = work
        DispatchQueue.main.asyncAfter(deadline: .now() + TemploVideoPlugin.prepareTimeoutSeconds, execute: work)
        return token
    }

    /// Apaga el reloj y deja vieja la marca actual: lo que llegue despues se ignora. Solo en el hilo principal.
    private func endPrepare() {
        prepareTimeout?.cancel()
        prepareTimeout = nil
        prepareProgress = nil
        prepareToken += 1
    }

    /// Se cumplio el tope: corta la lectura y rechaza una sola vez. Solo en el hilo principal.
    private func expirePrepare(_ token: Int) {
        guard token == prepareToken, let call = pendingCall else { return }
        prepareProgress?.cancel()
        pendingCall = nil
        endPrepare()
        bridge?.releaseCall(call)
        call.reject("No pudimos leer el video a tiempo", "UNREADABLE")
    }

    /// Cierra la llamada pendiente (si sigue ahi) en el hilo principal y la limpia.
    /// Con `token`, un resultado de una preparacion ya vencida o reemplazada no hace nada y corre `stale`.
    private func settle(_ token: Int? = nil, stale: (() -> Void)? = nil, _ block: @escaping (CAPPluginCall) -> Void) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                stale?()
                return
            }
            // Si ya empezo otra preparacion, los archivos de la vieja pueden ser los de la nueva: no se tocan.
            let canDiscard = self.prepareTimeout == nil
            if let token = token, token != self.prepareToken {
                if canDiscard { stale?() }
                return
            }
            guard let call = self.pendingCall else {
                if canDiscard { stale?() }
                return
            }
            self.pendingCall = nil
            self.endPrepare()
            self.bridge?.releaseCall(call)
            block(call)
        }
    }

    private func fail(_ code: String, _ message: String, token: Int? = nil, stale: (() -> Void)? = nil) {
        settle(token, stale: stale) { call in
            call.reject(message, code)
        }
    }

    /// Copia o mueve el archivo a la carpeta de trabajo y resuelve con los datos del video.
    /// Se llama desde un hilo de fondo; el resultado vuelve por el hilo principal.
    private func ingest(_ url: URL, moving: Bool, token: Int) {
        let destination = TemploVideoFiles.pickedURL(ext: url.pathExtension)
        let poster = TemploVideoFiles.posterURL()
        // Si el resultado llega despues del corte, no queda nada en la carpeta de trabajo.
        let discard: () -> Void = {
            try? FileManager.default.removeItem(at: destination)
            try? FileManager.default.removeItem(at: poster)
        }
        do {
            try? FileManager.default.removeItem(at: destination)
            if moving {
                do {
                    try FileManager.default.moveItem(at: url, to: destination)
                } catch {
                    try FileManager.default.copyItem(at: url, to: destination)
                }
            } else {
                try FileManager.default.copyItem(at: url, to: destination)
            }
        } catch {
            fail("UNREADABLE", "No pudimos leer el video", token: token, stale: discard)
            return
        }
        guard let info = TemploVideoProbe.info(url: destination),
              TemploVideoProbe.writePoster(from: destination, to: poster, maxSide: TemploVideoPlugin.posterMaxSide) else {
            discard()
            fail("UNREADABLE", "No pudimos leer el video", token: token)
            return
        }
        let sourceString = destination.absoluteString
        let posterString = poster.absoluteString
        settle(token, stale: discard) { call in
            call.resolve([
                "source": sourceString,
                "posterPath": posterString,
                "durationMs": info.durationMs,
                "width": info.width,
                "height": info.height
            ])
        }
    }
}

// MARK: - Galeria

extension TemploVideoPlugin: PHPickerViewControllerDelegate {
    public func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true, completion: nil)
        guard let first = results.first else {
            fail("CANCELED", "Cancelado")
            return
        }
        // Primero imagen y despues video: una Live Photo declara las dos y tiene que entrar como foto.
        let wantsPhoto = acceptsPhotos && first.itemProvider.hasItemConformingToTypeIdentifier(UTType.image.identifier)
        let movieType = UTType.movie.identifier
        guard wantsPhoto || first.itemProvider.hasItemConformingToTypeIdentifier(movieType) else {
            fail("UNREADABLE", "No pudimos leer el video")
            return
        }
        // Desde aca el alumno ya eligio: empieza el tope de espera (baja de iCloud si hace falta).
        let token = beginPrepare()
        if wantsPhoto {
            loadPhoto(first.itemProvider, token: token)
            return
        }
        let progress = first.itemProvider.loadFileRepresentation(forTypeIdentifier: movieType) { [weak self] url, _ in
            // El archivo temporal desaparece al salir de este bloque: se copia aca adentro.
            guard let self = self else { return }
            guard let url = url else {
                self.fail("UNREADABLE", "No pudimos leer el video", token: token)
                return
            }
            self.ingest(url, moving: false, token: token)
        }
        prepareProgress = progress
    }

    /// Camino de la foto, con el tope de espera ya corriendo. Solo en el hilo principal.
    private func loadPhoto(_ provider: NSItemProvider, token: Int) {
        let progress = provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { [weak self] url, _ in
            // El archivo temporal desaparece al salir de este bloque: se prepara aca adentro.
            guard let self = self else { return }
            let destination = TemploVideoFiles.photoURL()
            guard let url = url,
                  let size = TemploVideoPhotos.prepare(from: url, to: destination, maxSide: TemploVideoPlugin.photoMaxSide) else {
                self.fail("UNREADABLE", "No pudimos leer la foto", token: token)
                return
            }
            let photoString = destination.absoluteString
            self.settle(token, stale: { try? FileManager.default.removeItem(at: destination) }) { call in
                call.resolve([
                    "photoPath": photoString,
                    "width": size.width,
                    "height": size.height
                ])
            }
        }
        prepareProgress = progress
    }
}

// MARK: - Camara

extension TemploVideoPlugin: UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    public func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true, completion: nil)
        fail("CANCELED", "Cancelado")
    }

    public func imagePickerController(
        _ picker: UIImagePickerController,
        didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
        picker.dismiss(animated: true, completion: nil)
        guard let url = info[UIImagePickerController.InfoKey.mediaURL] as? URL else {
            fail("UNREADABLE", "No pudimos leer el video")
            return
        }
        let token = beginPrepare()
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            self?.ingest(url, moving: true, token: token)
        }
    }
}
