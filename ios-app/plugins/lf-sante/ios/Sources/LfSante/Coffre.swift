import Foundation
import Security

/// Le code perso de l'élève, dans le trousseau de l'iPhone. Lisible après le premier déverrouillage, pour l'envoi en arrière-plan ; jamais copié sur un autre appareil.
enum Coffre {
    private static let base: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.thelfmethod.coaching.sante",
        kSecAttrAccount as String: "jeton"
    ]

    @discardableResult
    static func garde(_ valeur: String) -> Bool {
        SecItemDelete(base as CFDictionary)
        var q = base
        q[kSecValueData as String] = Data(valeur.utf8)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    static func lit() -> String? {
        var q = base
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var r: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    static func efface() { SecItemDelete(base as CFDictionary) }
}
