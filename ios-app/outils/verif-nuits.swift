// Lancé par ios-app.yml avec Nuits.swift : swiftc Nuits.swift verif-nuits.swift
import Foundation

@main struct Verif {
    static func main() {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "Europe/Brussels")!
        func d(_ j: Int, _ h: Int, _ m: Int = 0, mois: Int = 12) -> Date { cal.date(from: DateComponents(year: 2026, month: mois, day: j, hour: h, minute: m))! }
        func egal(_ a: Double, _ b: Double, _ quoi: String) { precondition(abs(a - b) < 0.001, "\(quoi) : \(a) au lieu de \(b)"); print("ok  \(quoi)") }
        egal(Nuits.heures([]), 0, "aucune nuit")
        egal(Nuits.heures([(d(1, 23), d(2, 7))]), 8, "nuit simple")
        egal(Nuits.heures([(d(1, 23), d(2, 7)), (d(1, 23, 30), d(2, 6))]), 8, "montre et iPhone sur la même nuit")
        egal(Nuits.heures([(d(2, 3), d(2, 7)), (d(1, 23), d(2, 2))]), 7, "réveil au milieu, périodes dans le désordre")
        egal(Nuits.heures([(d(1, 23), d(2, 3)), (d(2, 3), d(2, 7))]), 8, "phases bout à bout")
        egal(Nuits.heures([(d(2, 7), d(2, 6))]), 0, "période à l'envers ignorée")
        let f = Nuits.fenetre(jour: d(2, 12), calendrier: cal)
        precondition(f.debut == d(1, 18) && f.fin == d(2, 18), "fenêtre de la nuit"); print("ok  fenêtre 18 h à 18 h")
        let e = Nuits.fenetre(jour: d(25, 12, mois: 10), calendrier: cal)
        egal(e.fin.timeIntervalSince(e.debut) / 3600, 25, "nuit du passage à l'heure d'hiver")
        precondition(Nuits.cle(d(5, 0), calendrier: cal) == "2026-12-05", "clé du jour"); print("ok  clé du jour")
    }
}
