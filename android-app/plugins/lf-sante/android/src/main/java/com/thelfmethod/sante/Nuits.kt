package com.thelfmethod.sante

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** Mêmes règles que Nuits.swift (app iPhone), sans Santé Connect pour pouvoir les vérifier seules. */
object Nuits {
    /** Durée totale en heures. Montre, téléphone et app de sommeil notent souvent la même nuit : les périodes qui se chevauchent ne comptent qu'une fois. */
    fun heures(periodes: List<Pair<Instant, Instant>>): Double {
        var total = Duration.ZERO
        var courant: Pair<Instant, Instant>? = null
        for (p in periodes.filter { it.second.isAfter(it.first) }.sortedBy { it.first }) {
            val c = courant
            courant = if (c != null && !p.first.isAfter(c.second)) {
                c.first to maxOf(c.second, p.second)
            } else {
                if (c != null) total += Duration.between(c.first, c.second)
                p
            }
        }
        courant?.let { total += Duration.between(it.first, it.second) }
        return total.seconds / 3600.0
    }

    /** La nuit d'un jour va de la veille 18 h au jour même 18 h (couvre aussi les horaires décalés). */
    fun fenetre(jour: LocalDate, zone: ZoneId): Pair<Instant, Instant> =
        jour.minusDays(1).atTime(18, 0).atZone(zone).toInstant() to jour.atTime(18, 0).atZone(zone).toInstant()
}
