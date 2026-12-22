import AVFoundation
import UIKit
import XCTest

@testable import TemploVideoPlugin

/// Prueba real del armado (fase 229, plan 05, D-08): arma videos de muestra de verdad en el simulador.
/// Los mismos 8 casos que el test instrumentado de Android. NO se corre en la maquina de desarrollo
/// (no hay Xcode): la corre el workflow del plan 07.
final class TemploVideoComposerTests: XCTestCase {

    private static let waitSeconds: TimeInterval = 150
    private static let defaultMaxMs = 30000
    private static let defaultTimeoutMs = 120000

    private enum TestError: Error {
        case missingFixture(String)
    }

    /// Junta lo que informa el compositor. Todo llega por el hilo principal; si no, `offMain` lo marca.
    private final class Recorder {
        let done: XCTestExpectation
        var result: Result<TemploVideoComposer.Composed, TemploVideoComposer.ComposerError>?
        var completions = 0
        var progressCalls = 0
        var badProgress = false
        var offMain = false

        init(done: XCTestExpectation) {
            self.done = done
            done.assertForOverFulfill = false
        }
    }

    private var composer = TemploVideoComposer()
    private var stickerURL = URL(fileURLWithPath: "/")
    private var outputURL = URL(fileURLWithPath: "/")

    override func setUpWithError() throws {
        continueAfterFailure = false
        TemploVideoFiles.clear()
        composer = TemploVideoComposer()
        stickerURL = try makeSticker()
        outputURL = TemploVideoFiles.outputURL()
    }

    override func tearDown() {
        TemploVideoFiles.clear()
        super.tearDown()
    }

    // MARK: - Ayudas

    private func fixture(_ name: String) throws -> URL {
        let bundle = Bundle.module
        if let url = bundle.url(forResource: name, withExtension: "mp4", subdirectory: "Fixtures") {
            return url
        }
        if let url = bundle.url(forResource: name, withExtension: "mp4") {
            return url
        }
        throw TestError.missingFixture(name)
    }

    /// PNG 1080 x 1920 transparente con un rectangulo magenta opaco en x 400 a 680, y 800 a 1120.
    private func makeSticker() throws -> URL {
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        format.opaque = false
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 1080, height: 1920), format: format)
        let data = renderer.pngData { context in
            UIColor(red: 1.0, green: 0.0, blue: 1.0, alpha: 1.0).setFill()
            context.fill(CGRect(x: 400, y: 800, width: 280, height: 320))
        }
        let url = TemploVideoFiles.directory().appendingPathComponent("sticker-test.png", isDirectory: false)
        try data.write(to: url)
        return url
    }

    /// Arranca el armado y devuelve el registro; la espera la hace cada caso.
    private func start(
        source: URL,
        maxMs: Int,
        timeoutMs: Int,
        label: String
    ) -> Recorder {
        let expectation = XCTestExpectation(description: label)
        let recorder = Recorder(done: expectation)
        composer.compose(
            source: source,
            sticker: stickerURL,
            output: outputURL,
            maxDurationMs: maxMs,
            timeoutMs: timeoutMs,
            progress: { percent in
                if !Thread.isMainThread { recorder.offMain = true }
                if percent < 0 || percent > 100 { recorder.badProgress = true }
                recorder.progressCalls += 1
            },
            completion: { result in
                if !Thread.isMainThread { recorder.offMain = true }
                recorder.completions += 1
                recorder.result = result
                expectation.fulfill()
            }
        )
        return recorder
    }

    private func waitFor(_ recorder: Recorder, seconds: TimeInterval = TemploVideoComposerTests.waitSeconds) {
        wait(for: [recorder.done], timeout: seconds)
        XCTAssertEqual(recorder.completions, 1, "tiene que haber exactamente un resultado")
        XCTAssertFalse(recorder.offMain, "los avisos tienen que llegar por el hilo principal")
        XCTAssertFalse(recorder.badProgress, "avance fuera de 0 a 100")
    }

    private func composedOrFail(_ recorder: Recorder) -> TemploVideoComposer.Composed? {
        guard let result = recorder.result else {
            XCTFail("el armado no termino a tiempo")
            return nil
        }
        switch result {
        case .success(let composed):
            return composed
        case .failure(let error):
            XCTFail("fallo el armado: \(error.rawValue)")
            return nil
        }
    }

    private func errorOrFail(_ recorder: Recorder) -> TemploVideoComposer.ComposerError? {
        guard let result = recorder.result else {
            XCTFail("el armado no termino a tiempo")
            return nil
        }
        switch result {
        case .success:
            XCTFail("no tendria que haber armado nada")
            return nil
        case .failure(let error):
            return error
        }
    }

    private func fourCC(_ text: String) -> UInt32 {
        var value: UInt32 = 0
        for scalar in text.unicodeScalars {
            value = (value << 8) | (scalar.value & 0xFF)
        }
        return value
    }

    /// Codigo del primer formato de la pista (por ejemplo avc1 o mp4a); nil si no se puede leer.
    private func codec(of track: AVAssetTrack) -> UInt32? {
        guard let descriptions = track.formatDescriptions as? [CMFormatDescription],
            let first = descriptions.first
        else {
            return nil
        }
        return CMFormatDescriptionGetMediaSubType(first)
    }

    private func trackSize(_ track: AVAssetTrack) -> (width: Int, height: Int) {
        let size = track.naturalSize.applying(track.preferredTransform)
        return (Int(abs(size.width).rounded()), Int(abs(size.height).rounded()))
    }

    /// Cajas del primer nivel del MP4, en orden.
    private func topLevelBoxes(_ url: URL) -> [String] {
        guard let data = try? Data(contentsOf: url) else { return [] }
        let bytes = [UInt8](data)
        var boxes: [String] = []
        var offset = 0
        while offset + 8 <= bytes.count {
            var size = 0
            for index in 0..<4 {
                size = (size << 8) | Int(bytes[offset + index])
            }
            let typeBytes = Array(bytes[(offset + 4)..<(offset + 8)])
            boxes.append(String(bytes: typeBytes, encoding: .isoLatin1) ?? "????")
            if size == 1 {
                if offset + 16 > bytes.count { break }
                var big = 0
                for index in 8..<16 {
                    big = (big << 8) | Int(bytes[offset + index])
                }
                size = big
            } else if size == 0 {
                size = bytes.count - offset
            }
            if size < 8 { break }
            offset += size
        }
        return boxes
    }

    /// Rojo, verde y azul (0 a 255) de un pixel de la imagen; nil si no se puede leer.
    private func pixel(_ image: CGImage, x: Int, y: Int) -> (red: Int, green: Int, blue: Int)? {
        var pixels = [UInt8](repeating: 0, count: 4)
        var drawn = false
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        let info = CGImageAlphaInfo.premultipliedLast.rawValue
        pixels.withUnsafeMutableBytes { raw in
            guard
                let context = CGContext(
                    data: raw.baseAddress,
                    width: 1,
                    height: 1,
                    bitsPerComponent: 8,
                    bytesPerRow: 4,
                    space: colorSpace,
                    bitmapInfo: info
                )
            else {
                return
            }
            context.interpolationQuality = .none
            // el origen de CoreGraphics esta abajo a la izquierda
            let originX = -x
            let originY = -(image.height - 1 - y)
            context.draw(image, in: CGRect(x: originX, y: originY, width: image.width, height: image.height))
            drawn = true
        }
        if !drawn { return nil }
        return (Int(pixels[0]), Int(pixels[1]), Int(pixels[2]))
    }

    private func isMagenta(_ color: (red: Int, green: Int, blue: Int)) -> Bool {
        return color.red > 170 && color.green < 100 && color.blue > 170
    }

    /// MP4 vertical con video H.264 y las medidas informadas por el compositor.
    private func assertVerticalMp4(_ composed: TemploVideoComposer.Composed) {
        let file = composed.url
        XCTAssertTrue(FileManager.default.fileExists(atPath: file.path), "falta el archivo de salida")
        let asset = AVURLAsset(url: file)
        let videoTracks = asset.tracks(withMediaType: .video)
        XCTAssertEqual(videoTracks.count, 1, "tiene que haber una pista de video")
        guard let video = videoTracks.first else { return }
        XCTAssertEqual(codec(of: video), fourCC("avc1"), "el video tiene que ser H.264")
        let size = trackSize(video)
        XCTAssertTrue(size.height > size.width, "tiene que ser vertical: \(size.width)x\(size.height)")
        let isPrimary = size.width == 1080 && size.height == 1920
        let isFallback = size.width == 720 && size.height == 1280
        XCTAssertTrue(isPrimary || isFallback, "medidas inesperadas: \(size.width)x\(size.height)")
        XCTAssertEqual(composed.width, size.width)
        XCTAssertEqual(composed.height, size.height)
        let attributes = try? FileManager.default.attributesOfItem(atPath: file.path)
        let bytes = (attributes?[.size] as? NSNumber)?.intValue ?? -1
        XCTAssertEqual(composed.sizeBytes, bytes)
    }

    // MARK: - Casos

    func testArmaUnMp4VerticalConSonidoYStickerPintado() throws {
        let source = try fixture("muestra-horizontal")
        // la ruta se acepta como direccion file://
        let recorder = start(
            source: TemploVideoFiles.fileURL(from: source.absoluteString),
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "armado completo"
        )
        waitFor(recorder)
        guard let composed = composedOrFail(recorder) else { return }
        XCTAssertFalse(composer.isBusy, "tras terminar no puede quedar ocupado")

        XCTAssertEqual(composed.url.path, outputURL.path)
        XCTAssertTrue(composed.sizeBytes > 20 * 1024, "pesa muy poco: \(composed.sizeBytes)")
        XCTAssertTrue(
            composed.durationMs >= 2600 && composed.durationMs <= 3400,
            "duracion \(composed.durationMs)"
        )
        assertVerticalMp4(composed)

        let asset = AVURLAsset(url: composed.url)
        let audioTracks = asset.tracks(withMediaType: .audio)
        XCTAssertEqual(audioTracks.count, 1, "falta la pista de audio")
        if let audio = audioTracks.first {
            // CoreMedia nombra al AAC con el código "aac " (kAudioFormatMPEG4AAC), no con "mp4a".
            XCTAssertEqual(codec(of: audio), fourCC("aac "), "el audio tiene que ser AAC")
        }

        // MP4 normal, no fragmentado: ftyp primero, moov y mdat presentes y ningun moof
        let boxes = topLevelBoxes(composed.url)
        XCTAssertEqual(boxes.first, "ftyp")
        XCTAssertTrue(boxes.contains("moov"), "falta moov: \(boxes)")
        XCTAssertTrue(boxes.contains("mdat"), "falta mdat: \(boxes)")
        XCTAssertFalse(boxes.contains("moof"), "es un MP4 fragmentado: \(boxes)")

        // el sticker esta pintado: magenta en el centro del rectangulo y no arriba al medio.
        // (El video de muestra son barras de colores y su borde izquierdo ya es magenta: por eso
        // el punto de control va arriba al medio, donde la muestra es gris.)
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        let frame = try generator.copyCGImage(at: CMTime(seconds: 1.0, preferredTimescale: 600), actualTime: nil)
        guard
            let center = pixel(frame, x: frame.width / 2, y: frame.height / 2),
            let corner = pixel(frame, x: frame.width / 2, y: frame.height / 20)
        else {
            XCTFail("no se pudo leer un pixel del cuadro")
            return
        }
        XCTAssertTrue(isMagenta(center), "el centro no es magenta: \(center)")
        XCTAssertFalse(isMagenta(corner), "arriba al medio no tendria que ser magenta: \(corner)")
    }

    func testRecortaAlMaximoDeDuracion() throws {
        let source = try fixture("muestra-horizontal")
        let recorder = start(
            source: source,
            maxMs: 1500,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "recorte a 1,5 s"
        )
        waitFor(recorder)
        guard let composed = composedOrFail(recorder) else { return }
        XCTAssertTrue(composed.durationMs >= 1100 && composed.durationMs <= 1900, "duracion \(composed.durationMs)")
        assertVerticalMp4(composed)
    }

    func testArmaUnVideoSinAudio() throws {
        let source = try fixture("muestra-sin-audio")
        // la ruta tambien se acepta suelta, sin file://
        let recorder = start(
            source: TemploVideoFiles.fileURL(from: source.path),
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "video sin audio"
        )
        waitFor(recorder)
        guard let composed = composedOrFail(recorder) else { return }
        assertVerticalMp4(composed)
        // con o sin pista de audio en la salida: no se afirma
    }

    func testUnArchivoQueNoEsUnVideoTerminaEnError() throws {
        let fake = TemploVideoFiles.directory().appendingPathComponent("falso.mp4", isDirectory: false)
        try Data("esto no es un video, es texto".utf8).write(to: fake)
        let recorder = start(
            source: fake,
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "archivo ilegible"
        )
        waitFor(recorder, seconds: 60)
        guard let error = errorOrFail(recorder) else { return }
        XCTAssertTrue(error == .unreadable || error == .failed, "codigo inesperado: \(error.rawValue)")
        XCTAssertFalse(FileManager.default.fileExists(atPath: outputURL.path), "no tendria que quedar salida")
        XCTAssertFalse(composer.isBusy, "tras terminar no puede quedar ocupado")
    }

    func testCancelarCortaElArmadoYNoDejaArchivo() throws {
        let source = try fixture("muestra-horizontal")
        let recorder = start(
            source: source,
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "cancelar"
        )
        composer.cancel()
        waitFor(recorder, seconds: 60)
        guard let error = errorOrFail(recorder) else { return }
        XCTAssertEqual(error, .canceled)
        XCTAssertFalse(FileManager.default.fileExists(atPath: outputURL.path), "no tendria que quedar salida")
        XCTAssertFalse(composer.isBusy, "tras terminar no puede quedar ocupado")
    }

    func testElTiempoMaximoCortaElArmado() throws {
        let source = try fixture("muestra-horizontal")
        let recorder = start(
            source: source,
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: 1,
            label: "tiempo maximo"
        )
        waitFor(recorder, seconds: 60)
        guard let error = errorOrFail(recorder) else { return }
        XCTAssertEqual(error, .timeout)
        XCTAssertFalse(FileManager.default.fileExists(atPath: outputURL.path), "no tendria que quedar salida")
        XCTAssertFalse(composer.isBusy, "tras terminar no puede quedar ocupado")
    }

    func testUnSegundoArmadoSimultaneoDaBusyYElPrimeroTermina() throws {
        let source = try fixture("muestra-horizontal")
        let first = start(
            source: source,
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "primer armado"
        )
        let second = start(
            source: source,
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "segundo armado"
        )
        waitFor(second, seconds: 60)
        guard let error = errorOrFail(second) else { return }
        XCTAssertEqual(error, .busy)
        waitFor(first)
        guard let composed = composedOrFail(first) else { return }
        assertVerticalMp4(composed)
        XCTAssertEqual(second.completions, 1, "el segundo tiene que dar un solo aviso")
        XCTAssertFalse(composer.isBusy, "tras terminar no puede quedar ocupado")
    }

    func testCancelarDesdeUnHiloDeFondoCortaSinExcepcionYNoDejaArchivo() throws {
        let source = try fixture("muestra-horizontal")
        let recorder = start(
            source: source,
            maxMs: TemploVideoComposerTests.defaultMaxMs,
            timeoutMs: TemploVideoComposerTests.defaultTimeoutMs,
            label: "cancelar desde un hilo de fondo"
        )

        // cancel desde un hilo que no es el principal: asi ejecuta Capacitor los metodos del plugin
        let firstCancel = XCTestExpectation(description: "primer cancel")
        let cancelComposer = composer
        DispatchQueue.global().async {
            XCTAssertFalse(Thread.isMainThread)
            cancelComposer.cancel()
            firstCancel.fulfill()
        }
        wait(for: [firstCancel], timeout: 10)

        waitFor(recorder, seconds: 60)
        guard let error = errorOrFail(recorder) else { return }
        XCTAssertEqual(error, .canceled)
        XCTAssertFalse(FileManager.default.fileExists(atPath: outputURL.path), "no tendria que quedar salida")

        // un segundo cancel, desde otro hilo y despues del fin, no hace nada
        let lateCancel = XCTestExpectation(description: "cancel tardio")
        DispatchQueue.global().async {
            cancelComposer.cancel()
            lateCancel.fulfill()
        }
        wait(for: [lateCancel], timeout: 10)
        // deja pasar lo que el cancel tardio puso en la cola del hilo principal
        let flushed = XCTestExpectation(description: "cola principal vacia")
        DispatchQueue.main.async {
            flushed.fulfill()
        }
        wait(for: [flushed], timeout: 10)

        XCTAssertEqual(recorder.completions, 1, "el cancel tardio no tiene que dar otro aviso")
        XCTAssertFalse(composer.isBusy)
    }
}
