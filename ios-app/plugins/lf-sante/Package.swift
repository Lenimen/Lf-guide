// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "LfSante",
    platforms: [.iOS(.v16)],
    products: [.library(name: "LfSante", targets: ["LfSante"])],
    dependencies: [
        .package(name: "capacitor-ios", path: "../../ios/App/CapApp-SPM/symlinks/capacitor-ios")
    ],
    targets: [
        .target(
            name: "LfSante",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios"),
                .product(name: "Cordova", package: "capacitor-ios")
            ],
            path: "ios/Sources/LfSante")
    ]
)
