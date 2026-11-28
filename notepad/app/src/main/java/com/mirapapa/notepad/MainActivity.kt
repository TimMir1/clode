package com.mirapapa.notepad

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import java.io.File
import java.io.FileOutputStream

class MainActivity : Activity() {
    private lateinit var web: WebView
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private val handler = Handler(Looper.getMainLooper())
    private var lastSeen = 0L
    private var pageReady = false

    // следим за новыми скринами, пока окно открыто
    private val poll = object : Runnable {
        override fun run() { checkNewShot(); handler.postDelayed(this, 1500) }
    }

    private fun newestStamp(): Long {
        if (!hasPerm()) return 0L
        latestFile()?.let { return it.lastModified() }
        return try {
            contentResolver.query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                arrayOf(MediaStore.Images.Media.DATE_ADDED), null, null,
                MediaStore.Images.Media.DATE_ADDED + " DESC")?.use { c -> if (c.moveToFirst()) c.getLong(0) * 1000 else 0L } ?: 0L
        } catch (e: Exception) { 0L }
    }

    private fun checkNewShot() {
        if (!pageReady) return
        val t = newestStamp()
        if (t > lastSeen) {
            val fresh = System.currentTimeMillis() - t < 10 * 60 * 1000
            lastSeen = t
            getPreferences(MODE_PRIVATE).edit().putLong("lastSeen", t).apply()
            if (fresh) web.evaluateJavascript("window.onNewShot && window.onNewShot()", null)
        }
    }

    override fun onResume() { super.onResume(); handler.post(poll) }
    override fun onPause() { super.onPause(); handler.removeCallbacks(poll) }
    override fun onWindowFocusChanged(f: Boolean) { super.onWindowFocusChanged(f); if (f) checkNewShot() }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = true
        web.addJavascriptInterface(Bridge(), "Android")
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView?, cb: ValueCallback<Array<Uri>>?, p: FileChooserParams?): Boolean {
                fileCb?.onReceiveValue(null); fileCb = cb
                val i = Intent(Intent.ACTION_GET_CONTENT).apply { type = "image/*"; addCategory(Intent.CATEGORY_OPENABLE) }
                return try { startActivityForResult(Intent.createChooser(i, "Картинка"), 7); true }
                catch (e: Exception) { fileCb = null; false }
            }
        }
        lastSeen = getPreferences(MODE_PRIVATE).getLong("lastSeen", 0L)
        web.webViewClient = object : android.webkit.WebViewClient() {
            override fun onPageFinished(v: WebView?, url: String?) { pageReady = true; checkNewShot() }
        }
        setContentView(web)
        web.loadUrl("file:///android_asset/index.html")
        askPerm()
    }

    private val readPerm get() =
        if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_IMAGES else Manifest.permission.READ_EXTERNAL_STORAGE

    private fun hasPerm() = Build.VERSION.SDK_INT < 23 || checkSelfPermission(readPerm) == PackageManager.PERMISSION_GRANTED

    private fun askPerm() {
        if (!hasPerm() && Build.VERSION.SDK_INT >= 23) {
            val list = mutableListOf(readPerm)
            if (Build.VERSION.SDK_INT <= 28) list.add(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            requestPermissions(list.toTypedArray(), 1)
        }
    }

    @Deprecated("old api")
    override fun onActivityResult(rc: Int, res: Int, data: Intent?) {
        super.onActivityResult(rc, res, data)
        if (rc == 7) {
            val u = if (res == RESULT_OK) data?.data else null
            fileCb?.onReceiveValue(if (u != null) arrayOf(u) else null); fileCb = null
        }
    }

    private fun mimeOf(name: String) = if (name.lowercase().endsWith(".png")) "image/png" else "image/jpeg"

    private fun latestFile(): File? {
        val dirs = listOf("Oculus/Screenshots", "Pictures/Screenshots", "DCIM/Screenshots")
        val root = Environment.getExternalStorageDirectory()
        return dirs.flatMap { d ->
            File(root, d).listFiles()?.filter { it.isFile && it.name.lowercase().let { n -> n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".png") } } ?: emptyList()
        }.maxByOrNull { it.lastModified() }
    }

    private fun latestFromStore(): Pair<Uri, String>? {
        val uri = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val proj = arrayOf(MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME)
        val order = MediaStore.Images.Media.DATE_ADDED + " DESC"
        fun q(sel: String?): Pair<Uri, String>? {
            contentResolver.query(uri, proj, sel, null, order)?.use { c ->
                if (c.moveToFirst()) {
                    val id = c.getLong(0); val name = c.getString(1) ?: "x.jpg"
                    return Pair(Uri.withAppendedPath(uri, id.toString()), name)
                }
            }
            return null
        }
        val sel = if (Build.VERSION.SDK_INT >= 29) MediaStore.Images.Media.RELATIVE_PATH + " LIKE '%Screenshot%'"
                  else MediaStore.Images.Media.DATA + " LIKE '%Screenshot%'"
        return try { q(sel) ?: q(null) } catch (e: Exception) { null }
    }

    private fun decode(dataUrl: String): ByteArray = Base64.decode(dataUrl.substringAfter(","), Base64.DEFAULT)

    private fun save(dataUrl: String, name: String): Uri {
        val bytes = decode(dataUrl)
        if (Build.VERSION.SDK_INT >= 29) {
            val v = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, name)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Risovalka")
            }
            val u = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v) ?: throw Exception("no uri")
            contentResolver.openOutputStream(u)!!.use { it.write(bytes) }
            return u
        } else {
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "Risovalka").apply { mkdirs() }
            val f = File(dir, name); FileOutputStream(f).use { it.write(bytes) }
            val v = ContentValues().apply {
                put(MediaStore.Images.Media.DATA, f.absolutePath)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            }
            return contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v) ?: Uri.fromFile(f)
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun latestScreenshot(): String {
            if (!hasPerm()) { runOnUiThread { askPerm() }; return "NOPERM" }
            return try {
                val f = latestFile()
                val bytes: ByteArray; val mime: String
                if (f != null) { bytes = f.readBytes(); mime = mimeOf(f.name) }
                else {
                    val (u, name) = latestFromStore() ?: return ""
                    bytes = contentResolver.openInputStream(u)!!.use { it.readBytes() }; mime = mimeOf(name)
                }
                "data:$mime;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
            } catch (e: Exception) { "" }
        }

        @JavascriptInterface
        fun saveImage(dataUrl: String, name: String): String =
            try { save(dataUrl, name).toString() } catch (e: Exception) { "ERR " + e.message }

        @JavascriptInterface
        fun share(dataUrl: String, name: String): String = try {
            val u = save(dataUrl, name)
            runOnUiThread {
                val i = Intent(Intent.ACTION_SEND).setType("image/png")
                    .putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                startActivity(Intent.createChooser(i, "Отправить"))
            }
            "OK"
        } catch (e: Exception) { "ERR " + e.message }
    }

    override fun onBackPressed() { if (web.canGoBack()) web.goBack() else super.onBackPressed() }
}
