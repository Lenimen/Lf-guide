import SwiftUI
import Capacitor
import WebKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        EcranViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Donne à la page les marges réelles de l'écran (Dynamic Island en haut, barre d'accueil en bas), lues sur la fenêtre.
/// La page prend la plus grande des deux entre cette valeur et env(safe-area-inset-…), que WebKit peut laisser à zéro, au lancement ou au retour d'un écran du système.
final class EcranViewController: CAPBridgeViewController, WKScriptMessageHandler {
    override func capacitorDidLoad() {
        webView?.configuration.userContentController.add(Relais(self), name: "marges")
        NotificationCenter.default.addObserver(self, selector: #selector(marges), name: UIApplication.didBecomeActiveNotification, object: nil)
        #if DEBUG
        /* le contrôle automatique attend cette ligne : la page est affichée et son en-tête est à cette hauteur */
        Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
            self?.webView?.evaluateJavaScript("(e=>e&&e.offsetHeight?Math.round(e.getBoundingClientRect().top):-1)(document.querySelector('.top'))") { r, _ in
                print("en-tête \(r ?? "absent")")
            }
        }
        #endif
    }

    override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); marges() }
    override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); marges() }
    override func viewSafeAreaInsetsDidChange() { super.viewSafeAreaInsetsDidChange(); marges() }

    /// La page le demande quand elle est prête : avant, il n'y a rien à régler.
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) { marges() }

    @objc private func marges() {
        guard let m = view.window?.safeAreaInsets else { return }
        webView?.evaluateJavaScript("window.lfMarges&&lfMarges(\(m.top),\(m.right),\(m.bottom),\(m.left))")
        #if DEBUG
        print("marges \(Int(m.top)) \(Int(m.bottom))")
        #endif
    }
}

/// WebKit garde son destinataire en vie : ce relais évite qu'il retienne tout l'écran.
private final class Relais: NSObject, WKScriptMessageHandler {
    weak var cible: WKScriptMessageHandler?
    init(_ cible: WKScriptMessageHandler) { self.cible = cible }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) { cible?.userContentController(c, didReceive: message) }
}
