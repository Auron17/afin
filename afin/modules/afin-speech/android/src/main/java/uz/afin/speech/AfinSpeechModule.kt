package uz.afin.speech

import android.Manifest
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit

/** Mikrofondagi o'zbekcha gapni telefonning o'zida matnga aylantiradi. Ovoz saqlanmaydi va hech qayerga yuborilmaydi. */
class AfinSpeechModule : Module() {
  /** Quyidagi hamma holat faqat shu oqimda o'qiladi va o'zgaradi. Dvigatel ham doim shu oqimdan chaqiriladi. */
  private val worker = Executors.newSingleThreadScheduledExecutor()
  private var models = 0L
  private var live: Live? = null
  private var microphone: Microphone? = null

  override fun definition() = ModuleDefinition {
    Name("AfinSpeech")
    Events("onText", "onInterrupted")

    AsyncFunction("requestPermission") { promise: Promise ->
      val permissions = appContext.permissions ?: throw Exceptions.PermissionsModuleNotFound()
      permissions.askForPermissions(
        { answer -> promise.resolve(answer[Manifest.permission.RECORD_AUDIO]?.status == PermissionsStatus.GRANTED) },
        Manifest.permission.RECORD_AUDIO
      )
    }

    AsyncFunction("start") { promise: Promise ->
      post {
        settle(promise) {
          reset()
          val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
          if (models == 0L) models = Engine.load(context.assets)
          val current = Live(models)
          live = current
          try {
            microphone = Microphone(
              context,
              onSamples = { samples -> post { hear(samples, current) } },
              onInterrupted = { post { interrupt(current) } }
            )
          } catch (error: Exception) {
            reset()
            throw error
          }
          null
        }
      }
    }

    // Odam ko'pincha oxirgi bo'g'in tugamasdan tugmani bosadi, shuning uchun yana chorak soniya eshitamiz.
    AsyncFunction("stop") { promise: Promise ->
      worker.schedule({
        silence()
        // Mikrofonning oxirgi bo'laklari navbatda turibdi, xulosa ulardan keyin
        post {
          settle(promise) {
            try {
              live?.finish() ?: ""
            } finally {
              reset()
            }
          }
        }
      }, 250, TimeUnit.MILLISECONDS)
    }

    AsyncFunction("cancel") { promise: Promise ->
      post {
        settle(promise) {
          reset()
          null
        }
      }
    }

    OnActivityEntersBackground {
      post { live?.let(::interrupt) }
    }

    OnDestroy {
      post {
        reset()
        if (models != 0L) Engine.free(models)
        models = 0L
        worker.shutdown()
      }
    }
  }

  private fun post(work: () -> Unit) {
    try {
      worker.execute(work)
    } catch (_: RejectedExecutionException) {
      // Modul yopilgan: kechikkan ovoz bo'lagi endi hech kimga kerak emas
    }
  }

  private fun settle(promise: Promise, work: () -> Any?) {
    val result = try {
      work()
    } catch (error: Throwable) { // UnsatisfiedLinkError ham: ilova yiqilmasin, xato JS'ga borsin
      promise.reject(CodedException("ERR_AFIN_SPEECH", error.message, error))
      return
    }
    promise.resolve(result)
  }

  private fun silence() {
    microphone?.stop()
    microphone = null
  }

  private fun reset() {
    silence()
    live?.close()
    live = null
  }

  private fun hear(samples: FloatArray, current: Live) {
    if (live !== current) return
    try {
      sendEvent("onText", mapOf("text" to current.push(samples)))
      if (current.heard >= LONGEST) interrupt(current)
    } catch (_: Exception) {
      interrupt(current)
    }
  }

  /** Qo'ng'iroq keldi, ilova yopildi yoki vaqt tugadi: mikrofon o'chadi, aytilgan gap `stop` bilan olinadi. */
  private fun interrupt(current: Live) {
    if (live !== current || microphone == null) return
    silence()
    sendEvent("onInterrupted")
  }

  private companion object {
    const val LONGEST = 60 * 16000
  }
}
