import Foundation
import HealthKit

/// Lit Apple Santé et envoie les totaux du jour au serveur LF (fonction sante-raccourci, la même que le Raccourci iPhone).
/// Lecture seule : rien n'est jamais écrit dans Santé. Seuls des totaux par jour partent, jamais le détail heure par heure.
public final class MoteurSante {
    public static let partage = MoteurSante()

    public enum Erreur: LocalizedError {
        case indisponible, pasConnecte, serveur(String)
        public var errorDescription: String? {
            switch self {
            case .indisponible: return "Apple Santé n'est pas disponible sur cet appareil."
            case .pasConnecte: return "Apple Santé n'est pas connecté."
            case .serveur(let m): return m
            }
        }
    }

    private let magasin = HKHealthStore()
    private let reglages = UserDefaults.standard
    private let cleURL = "lf.sante.url", cleDernier = "lf.sante.dernier", clePoids = "lf.sante.poids"
    private var observateurs: [HKObserverQuery] = []
    private var enCours: Task<[String: Any], Error>?
    private let verrou = NSLock()

    private let pas = HKQuantityType(.stepCount)
    private let kcal = HKQuantityType(.activeEnergyBurned)
    private let poids = HKQuantityType(.bodyMass)
    private let fcRepos = HKQuantityType(.restingHeartRate)
    private let vfc = HKQuantityType(.heartRateVariabilitySDNN)
    private let sommeil = HKCategoryType(.sleepAnalysis)
    private var types: [HKSampleType] { [pas, kcal, poids, fcRepos, vfc, sommeil] }

    public var disponible: Bool { HKHealthStore.isHealthDataAvailable() }
    public var connecte: Bool { Coffre.lit() != nil && reglages.string(forKey: cleURL) != nil }
    public var dernierEnvoi: Date? { reglages.object(forKey: cleDernier) as? Date }

    // MARK: connexion

    public func connecter(url: String, jeton: String) async throws {
        guard disponible else { throw Erreur.indisponible }
        try await magasin.requestAuthorization(toShare: [], read: Set(types))
        reglages.set(url, forKey: cleURL)
        reglages.removeObject(forKey: clePoids)
        guard Coffre.garde(jeton) else { throw Erreur.serveur("Le code n'a pas pu être gardé sur l'iPhone.") }
        demarrer()
    }

    public func deconnecter() {
        observateurs.forEach { magasin.stop($0) }
        observateurs = []
        if disponible { magasin.disableAllBackgroundDelivery { _, _ in } }
        Coffre.efface()
        [cleURL, cleDernier, clePoids].forEach { reglages.removeObject(forKey: $0) }
    }

    /// À appeler à chaque lancement : iOS réveille l'app en arrière-plan et attend que les observateurs soient déjà là.
    public func demarrer() {
        guard disponible, connecte, observateurs.isEmpty else { return }
        for t in types {
            let q = HKObserverQuery(sampleType: t, predicate: nil) { [weak self] _, fin, erreur in
                guard let self, erreur == nil else { fin(); return }
                Task { _ = try? await self.synchroniser(); fin() }
            }
            magasin.execute(q)
            observateurs.append(q)
            magasin.enableBackgroundDelivery(for: t, frequency: .hourly) { _, _ in }
        }
    }

    // MARK: envoi

    /// Aujourd'hui et hier : la veille se complète souvent dans la nuit (montre synchronisée tard).
    @discardableResult
    public func synchroniser() async throws -> [String: Any] {
        try await tacheUnique().value
    }

    /// Plusieurs données changent en même temps : un seul envoi à la fois, les autres attendent le même.
    private func tacheUnique() -> Task<[String: Any], Error> {
        verrou.lock(); defer { verrou.unlock() }
        if let t = enCours { return t }
        let t = Task { () throws -> [String: Any] in
            defer { self.verrou.lock(); self.enCours = nil; self.verrou.unlock() }
            return try await self.envoie()
        }
        enCours = t
        return t
    }

    private func envoie() async throws -> [String: Any] {
        guard let jeton = Coffre.lit(), let u = reglages.string(forKey: cleURL), let url = URL(string: u) else { throw Erreur.pasConnecte }
        let cal = Calendar.current, auj = Date()
        var resultat: [String: Any] = [:]
        for decalage in [-1, 0] {
            let jour = cal.date(byAdding: .day, value: decalage, to: auj)!
            let cle = Nuits.cle(jour, calendrier: cal)
            var (valeurs, idPoids) = try await lit(jour: jour, calendrier: cal)
            if valeurs.isEmpty { continue }
            valeurs["jeton"] = jeton
            valeurs["jour"] = cle
            try await poste(valeurs, url: url)
            if let id = idPoids { retientPoids(id, jour: cle) }
            valeurs["jeton"] = nil
            resultat[cle] = valeurs
        }
        reglages.set(Date(), forKey: cleDernier)
        return resultat
    }

    private func poste(_ corps: [String: Any], url: URL) async throws {
        var r = URLRequest(url: url, timeoutInterval: 20)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try JSONSerialization.data(withJSONObject: corps)
        let (d, rep) = try await URLSession.shared.data(for: r)
        guard let h = rep as? HTTPURLResponse, h.statusCode == 200 else {
            let m = (try? JSONSerialization.jsonObject(with: d) as? [String: Any])?["erreur"] as? String
            throw Erreur.serveur(m ?? "L'envoi n'est pas passé.")
        }
    }

    /// Une pesée déjà envoyée ne repart pas : si l'élève la corrige dans l'app, sa correction reste.
    private func retientPoids(_ id: String, jour: String) {
        var m = (reglages.dictionary(forKey: clePoids) as? [String: String]) ?? [:]
        m[jour] = id
        for k in m.keys.sorted().dropLast(7) { m[k] = nil }
        reglages.set(m, forKey: clePoids)
    }

    // MARK: lecture

    private func lit(jour: Date, calendrier cal: Calendar) async throws -> ([String: Any], String?) {
        let debut = cal.startOfDay(for: jour), fin = cal.date(byAdding: .day, value: 1, to: debut)!
        var v: [String: Any] = [:]
        if let x = try await statistique(pas, debut, fin, .cumulativeSum, .count()) { v["pas"] = Int(x.rounded()) }
        if let x = try await statistique(kcal, debut, fin, .cumulativeSum, .kilocalorie()) { v["kcal_actives"] = Int(x.rounded()) }
        if let x = try await statistique(fcRepos, debut, fin, .discreteAverage, HKUnit.count().unitDivided(by: .minute())) { v["fc_repos"] = Int(x.rounded()) }
        if let x = try await statistique(vfc, debut, fin, .discreteAverage, .secondUnit(with: .milli)) { v["vfc_ms"] = (x * 10).rounded() / 10 }

        let f = Nuits.fenetre(jour: jour, calendrier: cal)
        let nuit = try await echantillons(sommeil, f.debut, f.fin, limite: HKObjectQueryNoLimit)
            .compactMap { $0 as? HKCategorySample }
            .filter { Self.dort($0.value) }
            .map { (debut: max($0.startDate, f.debut), fin: min($0.endDate, f.fin)) }
        let h = Nuits.heures(nuit)
        if h > 0 { v["sommeil_h"] = (h * 10).rounded() / 10 }

        var id: String?
        if let s = try await echantillons(poids, debut, fin, limite: 1).first as? HKQuantitySample {
            let deja = (reglages.dictionary(forKey: clePoids) as? [String: String])?[Nuits.cle(jour, calendrier: cal)]
            if deja != s.uuid.uuidString {
                v["poids"] = (s.quantity.doubleValue(for: .gramUnit(with: .kilo)) * 10).rounded() / 10
                id = s.uuid.uuidString
            }
        }
        return (v, id)
    }

    /// Endormi, toutes phases ; « au lit » et « réveillé » ne comptent pas.
    private static func dort(_ v: Int) -> Bool {
        HKCategoryValueSleepAnalysis.allAsleepValues.map(\.rawValue).contains(v)
    }

    /// HealthKit retire lui-même les doublons entre la montre et l'iPhone dans ces totaux.
    private func statistique(_ t: HKQuantityType, _ debut: Date, _ fin: Date, _ o: HKStatisticsOptions, _ unite: HKUnit) async throws -> Double? {
        try await withCheckedThrowingContinuation { c in
            let p = HKQuery.predicateForSamples(withStart: debut, end: fin, options: .strictStartDate)
            magasin.execute(HKStatisticsQuery(quantityType: t, quantitySamplePredicate: p, options: o) { _, s, e in
                if let e, (e as? HKError)?.code != .errorNoData { c.resume(throwing: e); return }
                let q = o.contains(.cumulativeSum) ? s?.sumQuantity() : s?.averageQuantity()
                c.resume(returning: q?.doubleValue(for: unite))
            })
        }
    }

    private func echantillons(_ t: HKSampleType, _ debut: Date, _ fin: Date, limite: Int) async throws -> [HKSample] {
        try await withCheckedThrowingContinuation { c in
            let p = HKQuery.predicateForSamples(withStart: debut, end: fin, options: [])
            let tri = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
            magasin.execute(HKSampleQuery(sampleType: t, predicate: p, limit: limite, sortDescriptors: [tri]) { _, r, e in
                if let e { c.resume(throwing: e) } else { c.resume(returning: r ?? []) }
            })
        }
    }
}
