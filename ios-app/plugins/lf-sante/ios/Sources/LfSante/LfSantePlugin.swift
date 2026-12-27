import Foundation
import Capacitor

/// Pont entre la page (natif/natif.js) et MoteurSante.
@objc(LfSantePlugin)
public class LfSantePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LfSantePlugin"
    public let jsName = "LfSante"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "etat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connecter", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "synchroniser", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deconnecter", returnType: CAPPluginReturnPromise)
    ]
    private let moteur = MoteurSante.partage

    @objc func etat(_ call: CAPPluginCall) {
        var r: [String: Any] = ["disponible": moteur.disponible, "connecte": moteur.connecte]
        if let d = moteur.dernierEnvoi { r["dernier"] = ISO8601DateFormatter().string(from: d) }
        call.resolve(r)
    }

    @objc func connecter(_ call: CAPPluginCall) {
        guard let url = call.getString("url"), let jeton = call.getString("jeton"), jeton.count >= 16 else {
            call.reject("Paramètres manquants"); return
        }
        Task {
            do { try await moteur.connecter(url: url, jeton: jeton); call.resolve() }
            catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func synchroniser(_ call: CAPPluginCall) {
        Task {
            do { call.resolve(["jours": try await moteur.synchroniser()]) }
            catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func deconnecter(_ call: CAPPluginCall) {
        moteur.deconnecter()
        call.resolve()
    }
}
