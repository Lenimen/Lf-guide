import Foundation

/// Calculs sans HealthKit, pour pouvoir les vérifier seuls (outils/verif-nuits.swift).
public enum Nuits {
    /// Durée totale en heures. Montre, iPhone et app de sommeil notent souvent la même nuit : les périodes qui se chevauchent ne comptent qu'une fois.
    public static func heures(_ periodes: [(debut: Date, fin: Date)]) -> Double {
        var total: TimeInterval = 0
        var courant: (debut: Date, fin: Date)?
        for p in periodes.filter({ $0.fin > $0.debut }).sorted(by: { $0.debut < $1.debut }) {
            if let c = courant, p.debut <= c.fin {
                courant = (c.debut, max(c.fin, p.fin))
            } else {
                if let c = courant { total += c.fin.timeIntervalSince(c.debut) }
                courant = p
            }
        }
        if let c = courant { total += c.fin.timeIntervalSince(c.debut) }
        return total / 3600
    }

    /// La nuit d'un jour va de la veille 18 h au jour même 18 h (couvre aussi les horaires décalés).
    public static func fenetre(jour: Date, calendrier: Calendar) -> (debut: Date, fin: Date) {
        let minuit = calendrier.startOfDay(for: jour)
        let veille = calendrier.date(byAdding: .day, value: -1, to: minuit)!
        return (calendrier.date(bySettingHour: 18, minute: 0, second: 0, of: veille)!,
                calendrier.date(bySettingHour: 18, minute: 0, second: 0, of: minuit)!)
    }

    public static func cle(_ jour: Date, calendrier: Calendar) -> String {
        let c = calendrier.dateComponents([.year, .month, .day], from: jour)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
}
