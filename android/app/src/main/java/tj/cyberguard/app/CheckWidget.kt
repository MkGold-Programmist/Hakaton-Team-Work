package tj.cyberguard.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/** Виджет 4×3 на главном экране: вставить / написать / фото / QR + последний результат. */
class CheckWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { manager.updateAppWidget(it, views(ctx)) }
    }

    companion object {
        /** Перерисовать виджеты после проверки. */
        fun refresh(ctx: Context) {
            val m = AppWidgetManager.getInstance(ctx)
            m.getAppWidgetIds(ComponentName(ctx, CheckWidget::class.java)).forEach { m.updateAppWidget(it, views(ctx)) }
        }

        private fun open(ctx: Context, mode: String, code: Int): PendingIntent =
            PendingIntent.getActivity(
                ctx, code,
                Intent(ctx, CheckActivity::class.java).putExtra(CheckActivity.EXTRA_MODE, mode),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        private fun views(ctx: Context) = RemoteViews(ctx.packageName, R.layout.widget_check).apply {
            setOnClickPendingIntent(R.id.w_paste, open(ctx, CheckActivity.PASTE, 1))
            setOnClickPendingIntent(R.id.w_type, open(ctx, CheckActivity.TYPE, 2))
            setOnClickPendingIntent(R.id.w_photo, open(ctx, CheckActivity.PHOTO, 3))
            setOnClickPendingIntent(R.id.w_qr, open(ctx, CheckActivity.QR, 4))
            setOnClickPendingIntent(
                R.id.w_head,
                PendingIntent.getActivity(ctx, 5, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE),
            )

            val last = LastCheck.read(ctx)
            if (last == null) {
                setTextViewText(R.id.w_last, ctx.getString(R.string.w_last_none))
                setImageViewResource(R.id.w_last_icon, R.drawable.ic_info)
            } else {
                val (label, icon) = when (last.verdict) {
                    "dangerous" -> R.string.v_dangerous to R.drawable.ic_v_dangerous
                    "suspicious" -> R.string.v_suspicious to R.drawable.ic_v_suspicious
                    else -> R.string.v_safe to R.drawable.ic_v_safe
                }
                setTextViewText(R.id.w_last, ctx.getString(R.string.w_last, ctx.getString(label), last.score))
                setImageViewResource(R.id.w_last_icon, icon)
            }
        }
    }
}
