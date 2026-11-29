package tj.cyberguard.app

import android.content.Context
import android.net.Uri
import java.util.Locale

/** Addresses of the site and the last check result shown on the widget. */
object Site {
    val home: String get() = BuildConfig.SITE_URL

    fun lang(): String = when (Locale.getDefault().language) {
        "tg" -> "tg"
        "en" -> "en"
        else -> "ru"
    }

    /** The 4:3 checker page; text is checked right away, focus opens the keyboard. */
    fun widget(text: String? = null, focus: Boolean = false): String {
        val b = Uri.parse(home).buildUpon().path("/widget.html")
            .appendQueryParameter("app", "1")
            .appendQueryParameter("lang", lang())
        if (!text.isNullOrBlank()) b.appendQueryParameter("text", text.take(4000))
        if (focus) b.appendQueryParameter("focus", "1")
        return b.build().toString()
    }

    fun isOurs(uri: Uri): Boolean = uri.host == Uri.parse(home).host
}

data class LastCheck(val verdict: String, val score: Int) {
    companion object {
        private const val PREFS = "last_check"

        fun save(ctx: Context, verdict: String, score: Int) =
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("verdict", verdict).putInt("score", score).apply()

        fun read(ctx: Context): LastCheck? {
            val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val v = p.getString("verdict", null) ?: return null
            return LastCheck(v, p.getInt("score", 0))
        }
    }
}
