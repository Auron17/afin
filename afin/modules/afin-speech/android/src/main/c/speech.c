// Kotlin bilan TinyASR orasidagi yupqa qatlam. Hamma funksiya bitta oqimdan chaqiriladi (AfinSpeechModule.worker).
#define _GNU_SOURCE
#include <android/asset_manager_jni.h>
#include <jni.h>
#include <sched.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "tinyasr.h"

#define NATIVE(result, name) JNIEXPORT result JNICALL Java_uz_afin_speech_Engine_##name

static void fail(JNIEnv *env, const char *text) {
  jclass type = (*env)->FindClass(env, "java/lang/IllegalStateException");
  if (type != NULL) (*env)->ThrowNew(env, type, text);
}

// Tezkor yadrolarga bog'lanadi, sekinlari bilan aralashsa umumiy tezlik tushadi (tinyasr.h). 0: aniqlab bo'lmadi
static int pin_to_big_cores(void) {
  int cap[CPU_SETSIZE], n = 0, max = 0, big = 0;
  for (; n < CPU_SETSIZE; n++) {
    char path[64];
    snprintf(path, sizeof path, "/sys/devices/system/cpu/cpu%d/cpu_capacity", n);
    FILE *f = fopen(path, "r");
    if (f == NULL) break;
    if (fscanf(f, "%d", &cap[n]) != 1) cap[n] = 0;
    fclose(f);
    if (cap[n] > max) max = cap[n];
  }
  cpu_set_t set;
  CPU_ZERO(&set);
  for (int i = 0; i < n; i++) {
    if (max > 0 && cap[i] * 10 >= max * 9) {
      CPU_SET(i, &set);
      big++;
    }
  }
  if (big > 0 && sched_setaffinity(0, sizeof set, &set) != 0) return 0;
  return big;
}

NATIVE(jlong, load)(JNIEnv *env, jobject self, jobject assets) {
  (void)self;
  AAssetManager *manager = AAssetManager_fromJava(env, assets);
  AAsset *asr = AAssetManager_open(manager, "uz.tzf", AASSET_MODE_BUFFER);
  AAsset *vad = AAssetManager_open(manager, "silero_vad.onnx", AASSET_MODE_BUFFER);
  const void *asr_data = asr ? AAsset_getBuffer(asr) : NULL;
  const void *vad_data = vad ? AAsset_getBuffer(vad) : NULL;
  char error[512] = "Model fayli topilmadi";
  tinyasr_models *models = NULL;
  if (asr_data != NULL && vad_data != NULL) {
    models = tinyasr_load(asr_data, (size_t)AAsset_getLength64(asr), vad_data, (size_t)AAsset_getLength64(vad), error, sizeof error);
  }
  if (asr != NULL) AAsset_close(asr);
  if (vad != NULL) AAsset_close(vad);
  if (models == NULL) {
    fail(env, error);
    return 0;
  }
  int big = pin_to_big_cores();
  tinyasr_set_threads(models, big > 0 ? (uint32_t)big : 1);
  return (jlong)(intptr_t)models;
}

NATIVE(void, free)(JNIEnv *env, jobject self, jlong models) {
  (void)env, (void)self;
  tinyasr_free((tinyasr_models *)(intptr_t)models);
}

NATIVE(jlong, open)(JNIEnv *env, jobject self, jlong models) {
  (void)self;
  char error[512] = "Seans ochilmadi";
  tinyasr_session *session = tinyasr_session_new((tinyasr_models *)(intptr_t)models, "uz-Latn", NULL, 0, 0, error, sizeof error);
  if (session == NULL) fail(env, error);
  return (jlong)(intptr_t)session;
}

NATIVE(void, close)(JNIEnv *env, jobject self, jlong session) {
  (void)env, (void)self;
  tinyasr_session_free((tinyasr_session *)(intptr_t)session);
}

// UTF-8 baytlar: NewStringUTF boshqacha kodlashni kutadi va ayrim belgilarda ilovani yiqitadi
static jbyteArray reply(JNIEnv *env, const char *json) {
  if (json == NULL) {
    fail(env, "Model javob bermadi");
    return NULL;
  }
  jsize length = (jsize)strlen(json);
  jbyteArray bytes = (*env)->NewByteArray(env, length);
  if (bytes != NULL) (*env)->SetByteArrayRegion(env, bytes, 0, length, (const jbyte *)json);
  return bytes;
}

NATIVE(jbyteArray, push)(JNIEnv *env, jobject self, jlong session, jfloatArray samples) {
  (void)self;
  jfloat *data = (*env)->GetFloatArrayElements(env, samples, NULL);
  if (data == NULL) return NULL;
  const char *json = tinyasr_session_push((tinyasr_session *)(intptr_t)session, data, (size_t)(*env)->GetArrayLength(env, samples));
  (*env)->ReleaseFloatArrayElements(env, samples, data, JNI_ABORT);
  return reply(env, json);
}

NATIVE(jbyteArray, finish)(JNIEnv *env, jobject self, jlong session) {
  (void)self;
  return reply(env, tinyasr_session_finish((tinyasr_session *)(intptr_t)session));
}
