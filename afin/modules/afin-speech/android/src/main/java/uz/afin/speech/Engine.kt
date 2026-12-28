package uz.afin.speech

import android.content.res.AssetManager

/** TinyASR (src/main/c/speech.c). Raqamlar C xotirasidagi manzillar: har biri bir marta yopiladi. */
internal object Engine {
  init {
    System.loadLibrary("afinspeech")
  }

  external fun load(assets: AssetManager): Long
  external fun free(models: Long)
  external fun open(models: Long): Long
  external fun close(session: Long)
  external fun push(session: Long, samples: FloatArray): ByteArray
  external fun finish(session: Long): ByteArray
}
