@file:Suppress("DEPRECATION") // AudioFocusRequest faqat Android 8 dan bor, ilova esa 7 da ham ishlaydi

package uz.afin.speech

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Process
import kotlin.concurrent.thread
import kotlin.math.max

/** 16 kHz mono ovozni bo'lak-bo'lak beradi. Yaratilishi bilan eshitadi, `stop` dan keyin qayta ishlatilmaydi. */
@SuppressLint("MissingPermission") // Ruxsat `requestPermission` da so'raladi, berilmagan bo'lsa AudioRecord ochilmaydi
internal class Microphone(context: Context, onSamples: (FloatArray) -> Unit, onInterrupted: () -> Unit) {
  private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  // Qo'ng'iroq keldi yoki boshqa ilova ovozni oldi. Bildirishnoma tovushi (CAN_DUCK) gapni to'xtatmaydi
  private val focus = AudioManager.OnAudioFocusChangeListener { change ->
    if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) onInterrupted()
  }
  @Volatile private var running = true
  private val reader: Thread

  init {
    val smallest = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val record = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, max(smallest, RATE * 2))
    try {
      check(record.state == AudioRecord.STATE_INITIALIZED) { "Mikrofon topilmadi" }
      check(audio.requestAudioFocus(focus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { "Mikrofon band" }
      record.startRecording()
      check(record.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "Mikrofon band" }
    } catch (error: Exception) {
      audio.abandonAudioFocus(focus)
      record.release()
      throw error
    }
    reader = thread(name = "afin-mikrofon") {
      Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
      val buffer = ShortArray(RATE / 10)
      while (running) {
        val count = record.read(buffer, 0, buffer.size)
        if (count < 0) {
          if (running) onInterrupted()
          break
        }
        if (count > 0) onSamples(FloatArray(count) { buffer[it] / 32768f })
      }
      record.release()
    }
  }

  /** Qaytganda oxirgi bo'lak ham berib bo'lingan. */
  fun stop() {
    running = false
    reader.join(1000)
    audio.abandonAudioFocus(focus)
  }

  private companion object {
    const val RATE = 16000
  }
}
