import AVFoundation
import CoreImage
import CoreMedia
import Foundation

/// Arma un MP4 vertical (H.264 + AAC) con el sticker encima usando AVFoundation y CoreImage.
/// Fase 229, plan 05. Clase suelta: no conoce Capacitor.
///
/// Hilos: `compose` y `cancel` se pueden llamar desde cualquier hilo. Todo el estado interno se toca
/// solo desde el hilo principal, y `progress` y `completion` llegan siempre por el hilo principal,
/// `completion` exactamente una vez por llamada a `compose`.
final class TemploVideoComposer {

    enum ComposerError: String, Error {
        case canceled = "CANCELED"
        case unreadable = "UNREADABLE"
        case timeout = "TIMEOUT"
        case encoder = "ENCODER"
        case busy = "BUSY"
        case failed = "FAILED"
    }

    struct Composed {
        let url: URL
        let durationMs: Int
        let width: Int
        let height: Int
        let sizeBytes: Int
    }

    /// Un armado en curso. Solo se toca desde el hilo principal.
    private final class Run {
        let asset: AVURLAsset
        let sticker: CIImage
        let output: URL
        let limit: CMTime
        let progress: (Int) -> Void
        let completion: (Result<Composed, ComposerError>) -> Void
        var session: AVAssetExportSession?
        var timer: Timer?
        var timeoutItem: DispatchWorkItem?
        /// Por que se pidio cortar (cancelar o tiempo maximo). El primero que llega manda.
        var stopReason: ComposerError?
        var isRetry = false

        init(
            asset: AVURLAsset,
            sticker: CIImage,
            output: URL,
            limit: CMTime,
            progress: @escaping (Int) -> Void,
            completion: @escaping (Result<Composed, ComposerError>) -> Void
        ) {
            self.asset = asset
            self.sticker = sticker
            self.output = output
            self.limit = limit
            self.progress = progress
            self.completion = completion
        }
    }

    // Medidas: primero 1080 x 1920, y si el codificador falla una vez, 720 x 1280.
    private static let primaryWidth = 1080
    private static let primaryHeight = 1920
    private static let fallbackWidth = 720
    private static let fallbackHeight = 1280
    private static let progressInterval: TimeInterval = 0.25

    /// Solo se lee y se escribe desde el hilo principal.
    private var current: Run?

    private let stateLock = NSLock()
    private var busyFlag = false

    /// Se puede leer desde cualquier hilo.
    var isBusy: Bool {
        stateLock.lock()
        defer { stateLock.unlock() }
        return busyFlag
    }

    private func setBusy(_ value: Bool) {
        stateLock.lock()
        busyFlag = value
        stateLock.unlock()
    }

    // MARK: - API

    func compose(
        source: URL,
        sticker: URL,
        output: URL,
        maxDurationMs: Int,
        timeoutMs: Int,
        progress: @escaping (Int) -> Void,
        completion: @escaping (Result<Composed, ComposerError>) -> Void
    ) {
        runOnMain {
            self.begin(
                source: source,
                sticker: sticker,
                output: output,
                maxDurationMs: maxDurationMs,
                timeoutMs: timeoutMs,
                progress: progress,
                completion: completion
            )
        }
    }

    /// Se puede llamar desde cualquier hilo y cuantas veces se quiera. Sin armado en curso no hace nada.
    func cancel() {
        runOnMain { [weak self] in
            guard let self = self, let run = self.current else { return }
            self.stop(run, reason: .canceled)
        }
    }

    // MARK: - Hilo principal

    private func runOnMain(_ block: @escaping () -> Void) {
        if Thread.isMainThread {
            block()
        } else {
            DispatchQueue.main.async(execute: block)
        }
    }

    /// El resultado siempre se entrega en la siguiente vuelta del hilo principal.
    private func deliver(
        _ completion: @escaping (Result<Composed, ComposerError>) -> Void,
        _ result: Result<Composed, ComposerError>
    ) {
        DispatchQueue.main.async {
            completion(result)
        }
    }

    // MARK: - Armado

    private func begin(
        source: URL,
        sticker: URL,
        output: URL,
        maxDurationMs: Int,
        timeoutMs: Int,
        progress: @escaping (Int) -> Void,
        completion: @escaping (Result<Composed, ComposerError>) -> Void
    ) {
        if current != nil {
            deliver(completion, .failure(.busy))
            return
        }
        let prepared = prepare(
            source: source,
            sticker: sticker,
            output: output,
            maxDurationMs: maxDurationMs,
            progress: progress,
            completion: completion
        )
        switch prepared {
        case .failure(let error):
            deliver(completion, .failure(error))
        case .success(let run):
            current = run
            setBusy(true)
            startClocks(run, timeoutMs: timeoutMs)
            startAttempt(run, retry: false)
        }
    }

    /// Lee el video y el sticker. No arranca nada: si falla, no queda ningun estado.
    private func prepare(
        source: URL,
        sticker: URL,
        output: URL,
        maxDurationMs: Int,
        progress: @escaping (Int) -> Void,
        completion: @escaping (Result<Composed, ComposerError>) -> Void
    ) -> Result<Run, ComposerError> {
        let asset = AVURLAsset(url: source)
        let videoTracks = asset.tracks(withMediaType: .video)
        if videoTracks.isEmpty {
            return .failure(.unreadable)
        }
        let seconds = CMTimeGetSeconds(asset.duration)
        if !seconds.isFinite || seconds <= 0 {
            return .failure(.unreadable)
        }
        guard FileManager.default.fileExists(atPath: sticker.path),
            let stickerImage = CIImage(contentsOf: sticker)
        else {
            return .failure(.unreadable)
        }
        let stickerExtent = stickerImage.extent
        if !stickerExtent.width.isFinite || !stickerExtent.height.isFinite
            || stickerExtent.width <= 0 || stickerExtent.height <= 0
        {
            return .failure(.unreadable)
        }
        let maxTime = CMTime(value: CMTimeValue(max(1, maxDurationMs)), timescale: 1000)
        let limit = CMTimeMinimum(asset.duration, maxTime)
        let run = Run(
            asset: asset,
            sticker: stickerImage,
            output: output,
            limit: limit,
            progress: progress,
            completion: completion
        )
        return .success(run)
    }

    private func startClocks(_ run: Run, timeoutMs: Int) {
        let timer = Timer(timeInterval: TemploVideoComposer.progressInterval, repeats: true) { [weak self, weak run] _ in
            guard let self = self, let run = run else { return }
            self.tick(run)
        }
        RunLoop.main.add(timer, forMode: .common)
        run.timer = timer

        let item = DispatchWorkItem { [weak self, weak run] in
            guard let self = self, let run = run else { return }
            self.stop(run, reason: .timeout)
        }
        run.timeoutItem = item
        let delay = DispatchTimeInterval.milliseconds(max(1, timeoutMs))
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: item)
    }

    private func tick(_ run: Run) {
        guard current === run, let session = run.session else { return }
        let fraction = Double(session.progress)
        if !fraction.isFinite { return }
        let clamped = min(max(fraction, 0.0), 1.0)
        run.progress(Int(clamped * 100.0))
    }

    /// Pide cortar (cancelar o tiempo maximo). El resultado llega cuando la sesion avisa que termino.
    private func stop(_ run: Run, reason: ComposerError) {
        guard current === run, run.stopReason == nil else { return }
        run.stopReason = reason
        run.session?.cancelExport()
    }

    // MARK: - Un intento de exportacion

    private func startAttempt(_ run: Run, retry: Bool) {
        run.isRetry = retry
        let width = retry ? TemploVideoComposer.fallbackWidth : TemploVideoComposer.primaryWidth
        let height = retry ? TemploVideoComposer.fallbackHeight : TemploVideoComposer.primaryHeight
        let preset = retry ? AVAssetExportPreset1280x720 : AVAssetExportPreset1920x1080

        // AVFoundation falla si el archivo de salida ya existe.
        removeFile(run.output)

        guard let session = makeSession(asset: run.asset, preset: preset) else {
            attemptFailed(run)
            return
        }
        session.videoComposition = makeComposition(run, width: width, height: height)
        session.outputFileType = .mp4
        session.outputURL = run.output
        session.shouldOptimizeForNetworkUse = true
        session.timeRange = CMTimeRange(start: CMTime.zero, duration: run.limit)
        run.session = session

        session.exportAsynchronously {
            // El bloque llega en un hilo cualquiera: volver al principal antes de tocar estado.
            DispatchQueue.main.async { [weak self] in
                self?.exportEnded(run, session: session)
            }
        }
    }

    private func makeSession(asset: AVAsset, preset: String) -> AVAssetExportSession? {
        if let session = AVAssetExportSession(asset: asset, presetName: preset) {
            return session
        }
        return AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetHighestQuality)
    }

    /// La imagen de entrada ya viene derecha (con la rotacion aplicada). Se escala para cubrir
    /// todo el cuadro, se centra, se recorta y se le pone el sticker encima.
    private func makeComposition(_ run: Run, width: Int, height: Int) -> AVMutableVideoComposition {
        let targetWidth = CGFloat(width)
        let targetHeight = CGFloat(height)
        let bounds = CGRect(x: 0, y: 0, width: targetWidth, height: targetHeight)

        let stickerExtent = run.sticker.extent
        let stickerScaleX = targetWidth / stickerExtent.width
        let stickerScaleY = targetHeight / stickerExtent.height
        let stickerTransform = CGAffineTransform(translationX: -stickerExtent.origin.x, y: -stickerExtent.origin.y)
            .concatenating(CGAffineTransform(scaleX: stickerScaleX, y: stickerScaleY))
        let fittedSticker = run.sticker.transformed(by: stickerTransform).cropped(to: bounds)

        let composition = AVMutableVideoComposition(
            asset: run.asset,
            applyingCIFiltersWithHandler: { request in
                let input = request.sourceImage
                let extent = input.extent
                if !extent.width.isFinite || !extent.height.isFinite || extent.width <= 0 || extent.height <= 0 {
                    request.finish(with: fittedSticker, context: nil)
                    return
                }
                let scale = max(targetWidth / extent.width, targetHeight / extent.height)
                let scaledWidth = extent.width * scale
                let scaledHeight = extent.height * scale
                let moveX = (targetWidth - scaledWidth) / 2.0 - extent.origin.x * scale
                let moveY = (targetHeight - scaledHeight) / 2.0 - extent.origin.y * scale
                let fit = CGAffineTransform(scaleX: scale, y: scale)
                    .concatenating(CGAffineTransform(translationX: moveX, y: moveY))
                let cropped = input.transformed(by: fit).cropped(to: bounds)
                let result = fittedSticker.composited(over: cropped)
                request.finish(with: result, context: nil)
            }
        )
        composition.renderSize = CGSize(width: targetWidth, height: targetHeight)
        composition.frameDuration = CMTime(value: 1, timescale: 30)
        // Color SDR fijo: un video HDR del iPhone no tiene que salir con colores raros.
        composition.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        composition.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        composition.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
        return composition
    }

    // MARK: - Fin de un intento

    private func exportEnded(_ run: Run, session: AVAssetExportSession) {
        // Si el armado ya termino o este intento fue reemplazado, el aviso llega tarde: se ignora.
        guard current === run, run.session === session else { return }

        if let reason = run.stopReason {
            removeFile(run.output)
            finish(run, .failure(reason))
            return
        }

        switch session.status {
        case .completed:
            if let composed = measure(run.output) {
                finish(run, .success(composed))
            } else {
                removeFile(run.output)
                finish(run, .failure(.failed))
            }
        case .cancelled:
            removeFile(run.output)
            finish(run, .failure(.canceled))
        case .failed:
            attemptFailed(run)
        default:
            removeFile(run.output)
            finish(run, .failure(.failed))
        }
    }

    /// Primer fallo: una vez mas a 720 x 1280. Segundo fallo: error de codificador.
    private func attemptFailed(_ run: Run) {
        removeFile(run.output)
        if run.isRetry {
            finish(run, .failure(.encoder))
        } else {
            startAttempt(run, retry: true)
        }
    }

    private func finish(_ run: Run, _ result: Result<Composed, ComposerError>) {
        guard current === run else { return }
        run.timer?.invalidate()
        run.timer = nil
        run.timeoutItem?.cancel()
        run.timeoutItem = nil
        run.session = nil
        current = nil
        setBusy(false)
        deliver(run.completion, result)
    }

    // MARK: - Medidas y archivos

    /// Medidas, duracion y peso salen del archivo ya armado, no de lo que se pidio.
    private func measure(_ url: URL) -> Composed? {
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        let attributes = try? FileManager.default.attributesOfItem(atPath: url.path)
        guard let bytes = (attributes?[.size] as? NSNumber)?.intValue, bytes > 0 else { return nil }

        let asset = AVURLAsset(url: url)
        guard let track = asset.tracks(withMediaType: .video).first else { return nil }
        let size = track.naturalSize.applying(track.preferredTransform)
        let seconds = CMTimeGetSeconds(asset.duration)
        let width = abs(size.width)
        let height = abs(size.height)
        if !seconds.isFinite || seconds <= 0 || !width.isFinite || !height.isFinite {
            return nil
        }
        return Composed(
            url: url,
            durationMs: Int((seconds * 1000.0).rounded()),
            width: Int(width.rounded()),
            height: Int(height.rounded()),
            sizeBytes: bytes
        )
    }

    private func removeFile(_ url: URL) {
        if FileManager.default.fileExists(atPath: url.path) {
            try? FileManager.default.removeItem(at: url)
        }
    }
}
