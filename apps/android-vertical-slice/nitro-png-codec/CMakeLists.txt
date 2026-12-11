cmake_minimum_required(VERSION 3.9.0)
project(ShinuanPngCodec)

set(CMAKE_VERBOSE_MAKEFILE ON)
set(CMAKE_CXX_STANDARD 20)

add_library(ShinuanPngCodec SHARED src/main/cpp/cpp-adapter.cpp)

# nitrogen 產碼的 autolinking（target_sources、include 路徑、find_package 都在裡面）
include(${CMAKE_SOURCE_DIR}/../nitrogen/generated/android/ShinuanPngCodec+autolinking.cmake)
