package com.thelfmethod.sante

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

class EnvoiWorker(c: Context, p: WorkerParameters) : CoroutineWorker(c, p) {
    override suspend fun doWork(): Result {
        if (!Moteur.connecte(applicationContext)) return Result.success()
        /* un échec (pas d'autorisation en arrière-plan, pas de réseau) attend simplement le passage suivant */
        runCatching { Moteur.synchroniser(applicationContext) }
        return Result.success()
    }
}
