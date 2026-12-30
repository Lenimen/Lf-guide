package com.thelfmethod.sante

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class NuitsTest {
    private fun h(x: String) = Instant.parse("2026-12-29T00:00:00Z").plusSeconds((x.toDouble() * 3600).toLong())

    @Test fun deux_sources_la_meme_nuit_comptent_une_fois() =
        assertEquals(8.0, Nuits.heures(listOf(h("0") to h("7"), h("1") to h("8"), h("2") to h("3"))), 0.001)

    @Test fun un_reveil_au_milieu_n_est_pas_compte() =
        assertEquals(7.0, Nuits.heures(listOf(h("0") to h("3"), h("4") to h("8"), h("9") to h("9"))), 0.001)

    @Test fun la_fenetre_va_de_la_veille_18h_au_jour_18h() {
        val (debut, fin) = Nuits.fenetre(LocalDate.of(2026, 12, 30), ZoneId.of("Europe/Brussels"))
        assertEquals("2026-12-29T17:00:00Z", debut.toString())
        assertEquals("2026-12-30T17:00:00Z", fin.toString())
    }
}
