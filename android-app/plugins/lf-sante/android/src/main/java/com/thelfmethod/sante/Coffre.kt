package com.thelfmethod.sante

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Le code perso de l'élève, chiffré par une clé qui ne sort pas du téléphone. Jamais sauvegardé ailleurs (allowBackup=false). */
object Coffre {
    private const val CLE = "lf.sante.cle"
    private const val CHAMP = "jeton"
    private fun reglages(c: Context) = c.getSharedPreferences("lf.sante", Context.MODE_PRIVATE)

    private fun cle(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(CLE, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(
                KeyGenParameterSpec.Builder(CLE, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build()
            )
        }.generateKey()
    }

    fun garde(c: Context, valeur: String) {
        val chiffre = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, cle()) }
        val tout = chiffre.iv + chiffre.doFinal(valeur.toByteArray())
        reglages(c).edit().putString(CHAMP, Base64.encodeToString(tout, Base64.NO_WRAP)).apply()
    }

    fun lit(c: Context): String? = try {
        reglages(c).getString(CHAMP, null)?.let {
            val tout = Base64.decode(it, Base64.NO_WRAP)
            val dechiffre = Cipher.getInstance("AES/GCM/NoPadding")
            dechiffre.init(Cipher.DECRYPT_MODE, cle(), GCMParameterSpec(128, tout, 0, 12))
            String(dechiffre.doFinal(tout, 12, tout.size - 12))
        }
    } catch (e: Exception) {
        null // clé perdue (réinitialisation) : on se reconnecte
    }
}
