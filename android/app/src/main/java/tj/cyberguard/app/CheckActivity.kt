package tj.cyberguard.app

import android.app.Activity
import android.content.ClipboardManager
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.util.Base64
import android.view.inputmethod.InputMethodManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.google.mlkit.vision.common.InputImage
import java.io.ByteArrayOutputStream

/**
 * The 4:3 check window over the home screen. It shows the site's widget page (widget.html),
 * so the verdict is exactly the same as on the site.
 * Modes: paste (clipboard), type, photo (gallery; QR is read on the phone), qr (camera), share.
 */
class CheckActivity : Activity() {

    companion object {
        const val EXTRA_MODE = "mode"
        const val PASTE = "paste"
        const val TYPE = "type"
        const val PHOTO = "photo"
        const val QR = "qr"
        private const val PICK_IMAGE = 10
        private const val PICK_FILE = 11
    }

    private lateinit var web: WebView
    private var waitingForPaste = false
    private var afterLoad: (() -> Unit)? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        web = WebView(this)
        val card = FrameLayout(this).apply {
            background = getDrawable(R.drawable.bg_popup)
            clipToOutline = true
            addView(web)
        }
        setContentView(card)
        fitAs4by3()
        setUpWebView()
        handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handle(intent)
    }

    private fun fitAs4by3() {
        val m = resources.displayMetrics
        val w = (minOf(m.widthPixels, m.heightPixels) * 0.94f).toInt().coerceAtMost((520 * m.density).toInt())
        window.setLayout(w, w * 3 / 4)
    }

    private fun setUpWebView() {
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.addJavascriptInterface(Bridge(), "CyberguardAndroid")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                if (req.url.path?.endsWith("/widget.html") == true) return false
                // «Details» / «Open the site»: continue in the full app
                startActivity(Intent(this@CheckActivity, MainActivity::class.java).setData(req.url))
                finish()
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                afterLoad?.invoke()
                afterLoad = null
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = cb
                startActivityForResult(pickImage(), PICK_FILE)
                return true
            }
        }
    }

    private fun load(url: String, then: (() -> Unit)? = null) {
        afterLoad = then
        web.loadUrl(url)
    }

    private fun handle(i: Intent) {
        when {
            i.action == Intent.ACTION_SEND && i.type?.startsWith("image/") == true ->
                sharedImage(i)?.let { photo(it) } ?: load(Site.widget())
            i.action == Intent.ACTION_SEND ->
                load(Site.widget(text = i.getStringExtra(Intent.EXTRA_TEXT)))
            else -> when (i.getStringExtra(EXTRA_MODE)) {
                PASTE -> { waitingForPaste = true; if (hasWindowFocus()) paste() }
                PHOTO -> { load(Site.widget()); startActivityForResult(pickImage(), PICK_IMAGE) }
                QR -> { load(Site.widget()); scanQr() }
                else -> typeText()
            }
        }
    }

    // Android lets an app read the clipboard only once its window has focus.
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && waitingForPaste) paste()
    }

    private fun paste() {
        waitingForPaste = false
        val clip = getSystemService(ClipboardManager::class.java).primaryClip
        val text = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString()?.trim()
        if (text.isNullOrEmpty()) {
            Toast.makeText(this, R.string.clipboard_empty, Toast.LENGTH_SHORT).show()
            typeText()
        } else {
            load(Site.widget(text = text))
        }
    }

    private fun typeText() = load(Site.widget(focus = true)) {
        web.requestFocus()
        web.postDelayed({ getSystemService(InputMethodManager::class.java).showSoftInput(web, 0) }, 250)
    }

    private fun scanQr() {
        val options = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        GmsBarcodeScanning.getClient(this, options).startScan()
            .addOnSuccessListener { code -> code.rawValue?.let { load(Site.widget(text = it)) } }
            .addOnFailureListener {
                // No Google Play services: pick a photo of the QR code instead
                Toast.makeText(this, R.string.qr_unavailable, Toast.LENGTH_LONG).show()
                startActivityForResult(pickImage(), PICK_IMAGE)
            }
    }

    private fun pickImage(): Intent =
        if (Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES)
        else Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE)

    @Deprecated("Plain Activity result API keeps the app free of extra libraries")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        val uri = if (resultCode == RESULT_OK) data?.data else null
        when (requestCode) {
            PICK_FILE -> { fileCallback?.onReceiveValue(uri?.let { arrayOf(it) }); fileCallback = null }
            PICK_IMAGE -> uri?.let { photo(it) }
        }
    }

    private fun sharedImage(i: Intent): Uri? =
        if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM)

    /** A photo: a QR code in it is read right here; otherwise the server reads the text on the screenshot. */
    private fun photo(uri: Uri) {
        val bmp = readBitmap(uri)
        if (bmp == null) {
            Toast.makeText(this, R.string.photo_failed, Toast.LENGTH_SHORT).show()
            load(Site.widget())
            return
        }
        val qr = BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build())
        qr.process(InputImage.fromBitmap(bmp, 0))
            .addOnSuccessListener { codes ->
                val raw = codes.firstOrNull()?.rawValue
                if (raw != null) load(Site.widget(text = raw)) else sendPhoto(bmp)
            }
            .addOnFailureListener { sendPhoto(bmp) }
    }

    private fun sendPhoto(bmp: Bitmap) {
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 85, out)
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        load(Site.widget()) { web.evaluateJavascript("window.cyberguard && window.cyberguard.photo('$b64','image/jpeg')", null) }
    }

    /** Decode a picture no larger than 1600 px on its long side (enough to read the text). */
    private fun readBitmap(uri: Uri): Bitmap? = try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 1600) sample *= 2
        val bmp = contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        }
        bmp?.let {
            val scale = 1600f / maxOf(it.width, it.height)
            if (scale < 1f) Bitmap.createScaledBitmap(it, (it.width * scale).toInt(), (it.height * scale).toInt(), true) else it
        }
    } catch (e: Exception) {
        null
    }

    /** Called from widget.html. */
    inner class Bridge {
        @JavascriptInterface
        fun onVerdict(verdict: String, score: Int) {
            LastCheck.save(this@CheckActivity, verdict, score)
            CheckWidget.refresh(this@CheckActivity)
        }

        @JavascriptInterface
        fun close() = runOnUiThread { finish() }
    }
}
