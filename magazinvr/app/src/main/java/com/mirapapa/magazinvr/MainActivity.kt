package com.mirapapa.magazinvr

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class MainActivity : Activity() {
    private val url = "https://raw.githack.com/TimMir1/clode/main/magazin-vr/index.html"

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val pad = (28 * resources.displayMetrics.density).toInt()
        val info = TextView(this).apply {
            text = "Народный магазин 80 м² — прогулка в VR.\n\nОткроется браузер. Нажми большую кнопку «Войти в VR».\n\nЛевый стик — идти, правый — поворот, курок по полу — телепорт, курок по полке — честный ценник, курок по пульту у входа — менять поток, месяц и НДС. Боковая кнопка — закрыть карточку."
            textSize = 20f
        }
        val open = Button(this).apply { text = "🛒 Открыть магазин"; textSize = 22f; setOnClickListener { launch() } }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad); addView(info); addView(open)
        })
        launch()
    }

    private fun launch() {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            android.widget.Toast.makeText(this, url, android.widget.Toast.LENGTH_LONG).show()
        }
    }
}
