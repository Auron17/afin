cmake_minimum_required(VERSION 3.13)
project(afin-speech C)

set(ENGINE "${CMAKE_SOURCE_DIR}/tinyasr")
if(NOT EXISTS "${ENGINE}/${ANDROID_ABI}/libtinyasr.a")
  message(FATAL_ERROR "TinyASR topilmadi (${ANDROID_ABI}). Avval build-tinyasr.sh ni ishga tushiring")
endif()

add_library(afinspeech SHARED src/main/c/speech.c)
target_include_directories(afinspeech PRIVATE "${ENGINE}/include")
target_compile_options(afinspeech PRIVATE -Wall -Wextra -Werror)
target_link_options(afinspeech PRIVATE "-Wl,--exclude-libs,ALL" "-Wl,--gc-sections")
target_link_libraries(afinspeech "${ENGINE}/${ANDROID_ABI}/libtinyasr.a" android log dl m)
