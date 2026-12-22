// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "TemploVideo",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "TemploVideo",
            targets: ["TemploVideoPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "TemploVideoPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/TemploVideoPlugin"),
        .testTarget(
            name: "TemploVideoPluginTests",
            dependencies: ["TemploVideoPlugin"],
            path: "ios/Tests/TemploVideoPluginTests",
            resources: [.copy("Fixtures")])
    ]
)
