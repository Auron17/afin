package uz.afin.speech

import kotlin.math.abs
import kotlin.math.max
import org.json.JSONArray

/** Bitta gap: ovoz bo'laklari kiradi, shu paytgacha aytilgan butun matn chiqadi. Qoidalari iOS'dagi Live bilan bir xil. */
internal class Live(models: Long) {
  private class Word(val text: String, val join: Boolean)

  private val session = Engine.open(models)
  private val committed = mutableListOf<Word>()
  private var partial = listOf<Word>()
  private var loud = 0f
  var heard = 0
    private set

  fun push(samples: FloatArray): String {
    if (samples.isEmpty()) return text()
    heard += samples.size
    // Past ovoz kuchaytiriladi. 99-foizlik: "chiq" etgan tovush o'lchovni buzmasin.
    val levels = FloatArray(samples.size) { abs(samples[it]) }.apply { sort() }
    loud = maxOf(levels[samples.size * 99 / 100], loud * 0.99f, 3e-4f)
    val gain = max(1f, 0.1f / loud)
    return apply(Engine.push(session, FloatArray(samples.size) { (samples[it] * gain).coerceIn(-1f, 1f) }))
  }

  fun finish(): String = apply(Engine.finish(session))

  fun close() = Engine.close(session)

  private fun apply(json: ByteArray): String {
    val events = JSONArray(String(json, Charsets.UTF_8))
    for (i in 0 until events.length()) {
      val event = events.getJSONObject(i)
      when (event.getString("type")) {
        "commit" -> {
          committed += words(event.optJSONArray("words"))
          partial = emptyList()
        }
        "partial" -> partial = words(event.optJSONArray("open")) + words(event.optJSONArray("tail"))
      }
    }
    return text()
  }

  private fun words(list: JSONArray?): List<Word> =
    if (list == null) emptyList()
    else List(list.length()) { list.getJSONObject(it).let { word -> Word(word.getString("text"), word.optBoolean("join")) } }

  private fun text(): String = buildString {
    for (word in committed + partial) {
      if (isNotEmpty() && !word.join) append(' ')
      // Pauzada model "davomi bor" deb "..." qo'yadi.
      append(word.text.removeSuffix("..."))
    }
  }
}
