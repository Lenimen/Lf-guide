package com.thelfmethod.sante

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/**
 * Lit Santé Connect et envoie les totaux du jour au serveur LF (fonction sante-raccourci, la même que l'iPhone).
 * Lecture seule. Seuls des totaux par jour partent, jamais le détail heure par heure.
 * La variabilité cardiaque n'est pas lue : Android mesure le RMSSD, Apple le SDNN, les deux chiffres ne se comparent pas.
 */
object Moteur {
    val LECTURES: Set<String> = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getReadPermission(RestingHeartRateRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class)
    )
    val DEMANDES: Set<String> = LECTURES + HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND

    private const val TRAVAIL = "lf.sante.envoi"
    private val unSeul = Mutex()
    private fun reglages(c: Context) = c.getSharedPreferences("lf.sante", Context.MODE_PRIVATE)

    fun statut(c: Context) = HealthConnectClient.getSdkStatus(c)
    fun connecte(c: Context) = Coffre.lit(c) != null && reglages(c).getString("url", null) != null
    fun dernierEnvoi(c: Context): String? = reglages(c).getString("dernier", null)

    fun connecter(c: Context, url: String, jeton: String) {
        reglages(c).edit().clear().putString("url", url).apply()
        Coffre.garde(c, jeton)
        demarrer(c)
    }

    /** Envoi en arrière-plan, à peu près toutes les heures. Sans l'autorisation d'arrière-plan, la lecture échoue et l'envoi se fait à l'ouverture de l'app. */
    fun demarrer(c: Context) {
        val travail = PeriodicWorkRequestBuilder<EnvoiWorker>(1, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(TRAVAIL, ExistingPeriodicWorkPolicy.KEEP, travail)
    }

    fun deconnecter(c: Context) {
        WorkManager.getInstance(c).cancelUniqueWork(TRAVAIL)
        reglages(c).edit().clear().apply()
    }

    /** Aujourd'hui et hier : la veille se complète souvent dans la nuit. */
    suspend fun synchroniser(c: Context): JSONObject = unSeul.withLock {
        withContext(Dispatchers.IO) {
            val jeton = Coffre.lit(c)
            val url = reglages(c).getString("url", null)
            check(jeton != null && url != null) { "Santé Connect n'est pas connecté." }
            val client = HealthConnectClient.getOrCreate(c)
            val accordees = client.permissionController.getGrantedPermissions()
            val zone = ZoneId.systemDefault()
            val aujourdHui = LocalDate.now(zone)
            val resultat = JSONObject()
            for (jour in listOf(aujourdHui.minusDays(1), aujourdHui)) {
                val (valeurs, idPoids) = lit(c, client, accordees, jour, zone)
                if (valeurs.length() == 0) continue
                poste(url, JSONObject(valeurs.toString()).put("jeton", jeton).put("jour", jour.toString()))
                if (idPoids != null) reglages(c).edit().putString("poids.$jour", idPoids).remove("poids.${jour.minusDays(7)}").apply()
                resultat.put(jour.toString(), valeurs)
            }
            reglages(c).edit().putString("dernier", Instant.now().toString()).apply()
            resultat
        }
    }

    private suspend fun lit(
        c: Context, client: HealthConnectClient, accordees: Set<String>, jour: LocalDate, zone: ZoneId
    ): Pair<JSONObject, String?> {
        val v = JSONObject()
        fun accorde(p: String) = p in accordees
        val journee = TimeRangeFilter.between(jour.atStartOfDay(), jour.plusDays(1).atStartOfDay())

        /* Santé Connect retire lui-même les doublons entre la montre et le téléphone dans ces totaux */
        if (accorde(HealthPermission.getReadPermission(StepsRecord::class)))
            client.aggregate(AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), journee))[StepsRecord.COUNT_TOTAL]
                ?.let { v.put("pas", it) }
        if (accorde(HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class)))
            client.aggregate(AggregateRequest(setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL), journee))[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]
                ?.let { v.put("kcal_actives", it.inKilocalories.roundToInt()) }
        if (accorde(HealthPermission.getReadPermission(RestingHeartRateRecord::class)))
            client.aggregate(AggregateRequest(setOf(RestingHeartRateRecord.BPM_AVG), journee))[RestingHeartRateRecord.BPM_AVG]
                ?.let { v.put("fc_repos", it) }

        if (accorde(HealthPermission.getReadPermission(SleepSessionRecord::class))) {
            val (debut, fin) = Nuits.fenetre(jour, zone)
            val nuit = client.readRecords(ReadRecordsRequest(SleepSessionRecord::class, TimeRangeFilter.between(debut, fin)))
                .records.flatMap { s ->
                    /* avec des phases : seulement le temps endormi ; sans phases : la session entière */
                    if (s.stages.isEmpty()) listOf(s.startTime to s.endTime)
                    else s.stages.filter { it.stage in DORT }.map { it.startTime to it.endTime }
                }
                .map { maxOf(it.first, debut) to minOf(it.second, fin) }
            val h = Nuits.heures(nuit)
            if (h > 0) v.put("sommeil_h", (h * 10).roundToInt() / 10.0)
        }

        var idPoids: String? = null
        if (accorde(HealthPermission.getReadPermission(WeightRecord::class))) {
            val pesee = client.readRecords(
                ReadRecordsRequest(WeightRecord::class, journee, ascendingOrder = false, pageSize = 1)
            ).records.firstOrNull()
            /* une pesée déjà envoyée ne repart pas : si l'élève la corrige dans l'app, sa correction reste */
            if (pesee != null && reglages(c).getString("poids.$jour", null) != pesee.metadata.id) {
                v.put("poids", (pesee.weight.inKilograms * 10).roundToInt() / 10.0)
                idPoids = pesee.metadata.id
            }
        }
        return v to idPoids
    }

    private val DORT = setOf(
        SleepSessionRecord.STAGE_TYPE_SLEEPING,
        SleepSessionRecord.STAGE_TYPE_LIGHT,
        SleepSessionRecord.STAGE_TYPE_DEEP,
        SleepSessionRecord.STAGE_TYPE_REM
    )

    private fun poste(url: String, corps: JSONObject) {
        val h = URL(url).openConnection() as HttpURLConnection
        try {
            h.requestMethod = "POST"
            h.connectTimeout = 20_000
            h.readTimeout = 20_000
            h.doOutput = true
            h.setRequestProperty("Content-Type", "application/json")
            h.outputStream.use { it.write(corps.toString().toByteArray()) }
            if (h.responseCode != 200) {
                val m = h.errorStream?.bufferedReader()?.readText()
                    ?.let { runCatching { JSONObject(it).optString("erreur") }.getOrNull() }
                throw IllegalStateException(m?.ifEmpty { null } ?: "L'envoi n'est pas passé.")
            }
        } finally {
            h.disconnect()
        }
    }
}
