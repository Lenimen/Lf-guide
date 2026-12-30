package com.thelfmethod.sante

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** « Politique de confidentialité » depuis Santé Connect : ouvre la même page que celle déclarée dans la Play Console. */
class ConfidentialiteActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://app.thelfmethod.com/confidentialite.html"))) }
        finish()
    }
}
