import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
import XCTest
@testable import TemploVideoPlugin

/// Preparacion de la foto y reglas del guardado (fase 232). Las imagenes se generan aca mismo. Guardar en
/// las fotos no se prueba: el simulador pide permiso en pantalla. La corre el workflow, no esta maquina.
final class TemploVideoPhotosTests: XCTestCase {
    private let maxSide = 1920
    private var folder = URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)

    override func setUpWithError() throws {
        folder = URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: nil)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: folder)
    }

    private func writeJPEG(width: Int, height: Int, orientation: Int, name: String) throws -> URL {
        let context = try XCTUnwrap(CGContext(
            data: nil,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
        ))
        context.setFillColor(red: 0, green: 0, blue: 1, alpha: 1)
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
        let image = try XCTUnwrap(context.makeImage())
        let url = folder.appendingPathComponent(name, isDirectory: false)
        let output = try XCTUnwrap(
            CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
        )
        let properties: [CFString: Any] = [kCGImagePropertyOrientation: orientation]
        CGImageDestinationAddImage(output, image, properties as CFDictionary)
        XCTAssertTrue(CGImageDestinationFinalize(output))
        return url
    }

    /// Medidas tal como quedaron escritas en el archivo.
    private func pixelSize(of url: URL) throws -> (width: Int, height: Int) {
        let input = try XCTUnwrap(CGImageSourceCreateWithURL(url as CFURL, nil))
        let image = try XCTUnwrap(CGImageSourceCreateImageAtIndex(input, 0, nil))
        return (image.width, image.height)
    }

    func testRotatedPhotoComesOutUprightAndScaled() throws {
        let source = try writeJPEG(width: 3000, height: 2000, orientation: 6, name: "acostada.jpg")
        let destination = folder.appendingPathComponent("foto.jpg", isDirectory: false)

        let size = try XCTUnwrap(TemploVideoPhotos.prepare(from: source, to: destination, maxSide: maxSide))

        XCTAssertEqual(size.width, 1280)
        XCTAssertEqual(size.height, 1920)
        let written = try pixelSize(of: destination)
        XCTAssertEqual(written.width, 1280)
        XCTAssertEqual(written.height, 1920)
    }

    func testSmallPhotoIsNotEnlarged() throws {
        let source = try writeJPEG(width: 800, height: 600, orientation: 1, name: "chica.jpg")
        let destination = folder.appendingPathComponent("foto.jpg", isDirectory: false)

        let size = try XCTUnwrap(TemploVideoPhotos.prepare(from: source, to: destination, maxSide: maxSide))

        XCTAssertEqual(size.width, 800)
        XCTAssertEqual(size.height, 600)
    }

    func testFileThatIsNotAnImageGivesNil() throws {
        let source = folder.appendingPathComponent("no-es-imagen.jpg", isDirectory: false)
        try Data("esto no es una imagen".utf8).write(to: source)
        let destination = folder.appendingPathComponent("foto.jpg", isDirectory: false)

        XCTAssertNil(TemploVideoPhotos.prepare(from: source, to: destination, maxSide: maxSide))
        XCTAssertFalse(FileManager.default.fileExists(atPath: destination.path))
    }

    func testFileNameIsCleaned() {
        XCTAssertEqual(TemploVideoPhotos.fileName(from: "../el templo sticker"), "eltemplosticker.png")
        XCTAssertEqual(TemploVideoPhotos.fileName(from: "el-templo_sticker"), "el-templo_sticker.png")
        XCTAssertEqual(TemploVideoPhotos.fileName(from: "/.."), "sticker.png")
    }

    func testOnlyCacheFilesAreAccepted() throws {
        let inside = TemploVideoFiles.directory().appendingPathComponent("prueba.png", isDirectory: false)
        try Data([0]).write(to: inside)
        defer { try? FileManager.default.removeItem(at: inside) }
        let outside = folder.appendingPathComponent("afuera.png", isDirectory: false)
        try Data([0]).write(to: outside)

        XCTAssertTrue(TemploVideoFiles.isCacheFile(inside))
        XCTAssertFalse(TemploVideoFiles.isCacheFile(outside))
        XCTAssertFalse(TemploVideoFiles.isCacheFile(TemploVideoFiles.directory()))
    }
}
