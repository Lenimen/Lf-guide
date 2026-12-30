package com.thelfmethod.sante

import android.content.Intent
import android.net.Uri
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** Pont entre la page (natif/natif.js) et Moteur. Mêmes noms et mêmes réponses que le plugin iPhone. */
@CapacitorPlugin(name = "LfSante")
class LfSantePlugin : Plugin() {
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val contrat = PermissionController.createRequestPermissionResultContract()

    override fun load() {
        if (Moteur.connecte(context)) Moteur.demarrer(context)
    }

    @PluginMethod
    fun etat(call: PluginCall) {
        val statut = Moteur.statut(context)
        val r = JSObject()
        r.put("disponible", statut == HealthConnectClient.SDK_AVAILABLE)
        r.put("aInstaller", statut == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
        r.put("connecte", Moteur.connecte(context))
        Moteur.dernierEnvoi(context)?.let { r.put("dernier", it) }
        call.resolve(r)
    }

    @PluginMethod
    fun installer(call: PluginCall) {
        val boutique = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata"))
        runCatching { activity.startActivity(boutique) }
            .onSuccess { call.resolve() }
            .onFailure { call.reject("Play Store introuvable") }
    }

    @PluginMethod
    fun connecter(call: PluginCall) {
        val url = call.getString("url")
        val jeton = call.getString("jeton")
        if (url == null || jeton == null || jeton.length < 16) return call.reject("Paramètres manquants")
        if (Moteur.statut(context) != HealthConnectClient.SDK_AVAILABLE) return call.reject("Santé Connect n'est pas disponible.")
        startActivityForResult(call, contrat.createIntent(context, Moteur.DEMANDES), "autorisations")
    }

    @ActivityCallback
    private fun autorisations(call: PluginCall?, resultat: ActivityResult) {
        if (call == null) return
        portee.launch {
            runCatching {
                val accordees = HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions()
                check(accordees.any { it in Moteur.LECTURES }) { "Aucune autorisation accordée." }
                Moteur.connecter(context, call.getString("url")!!, call.getString("jeton")!!)
            }.onSuccess { call.resolve() }.onFailure { call.reject(it.message ?: "Connexion impossible") }
        }
    }

    @PluginMethod
    fun synchroniser(call: PluginCall) {
        portee.launch {
            runCatching { Moteur.synchroniser(context) }
                .onSuccess { call.resolve(JSObject().put("jours", it)) }
                .onFailure { call.reject(it.message ?: "L'envoi n'est pas passé.") }
        }
    }

    @PluginMethod
    fun deconnecter(call: PluginCall) {
        Moteur.deconnecter(context)
        call.resolve()
    }
}
