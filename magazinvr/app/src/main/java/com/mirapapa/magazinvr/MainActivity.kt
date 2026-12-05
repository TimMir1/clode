package com.mirapapa.magazinvr

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class MainActivity : Activity() {
    private val url = "https://raw.githack.com/TimMir1/clode/24d7025470651a74eda47fe8d9f2a24ef4d59f4f/magazin-vr/index.html"

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val pad = (28 * resources.displayMetrics.density).toInt()
        val info = TextView(this).apply {
            text = "Народный магазин 140 м² — прогулка в VR.\n\nОткроется браузер. Нажми большую кнопку «Войти в VR».\n\nЛевый стик — идти, правый — поворот, курок по полу — телепорт, курок по отдельному товару — табличка с цепочкой цены и кнопка корзины, курок по пульту у входа — менять поток, месяц и НДС. Цены сети: московский каталог 1–7 декабря 2026. Народный: все расходы + 5% наценки. Закупка плановая, суммы поставщика можно изменить."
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
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url + "?v=" + System.currentTimeMillis())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            android.widget.Toast.makeText(this, url, android.widget.Toast.LENGTH_LONG).show()
        }
    }
}
