package com.shinuan.pngcodec.compositor

import java.util.concurrent.CompletableFuture
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadFactory
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/** 合成工作排程器：並發上限 [MAX_CONCURRENCY]；以 groupId 取消（D9）。純 JVM。 */
class CompositorScheduler(concurrency: Int = MAX_CONCURRENCY) : AutoCloseable {
  companion object {
    const val MAX_CONCURRENCY = 2
  }

  private enum class State { QUEUED, RUNNING, DONE, CANCELLED }

  private inner class Job<T>(
    val groupId: String,
    val task: (CancelToken) -> T,
    val future: CompletableFuture<T>,
  ) : Runnable {
    val state = AtomicReference(State.QUEUED)
    val token = CancelToken().also { it.groupId = groupId }

    override fun run() {
      if (!state.compareAndSet(State.QUEUED, State.RUNNING)) return // 已於佇列中被取消
      try {
        if (token.isCancelled) throw CompositorCancelledException(groupId, true)
        future.complete(task(token))
      } catch (e: Throwable) {
        future.completeExceptionally(e)
      } finally {
        state.set(State.DONE)
        remove(this)
      }
    }
  }

  private val threadCounter = AtomicInteger()
  private val executor = ThreadPoolExecutor(
    Math.min(concurrency, MAX_CONCURRENCY).coerceAtLeast(1),
    Math.min(concurrency, MAX_CONCURRENCY).coerceAtLeast(1),
    0L, TimeUnit.MILLISECONDS, LinkedBlockingQueue<Runnable>(),
    ThreadFactory { r -> Thread(r, "shinuan-compositor-${threadCounter.incrementAndGet()}").also { it.isDaemon = true } },
  )
  private val jobs = ArrayList<Job<*>>()
  private val lock = Any()

  /** 目前正在執行之工作數量（供測試／觀測）。 */
  fun runningCount(): Int = synchronized(lock) { jobs.count { it.state.get() == State.RUNNING } }

  private fun remove(job: Job<*>) {
    synchronized(lock) { jobs.remove(job) }
  }

  /** 送出工作；佇列超出並發上限者排隊。回傳之 future 被取消時以 [CompositorCancelledException] 完成。 */
  fun <T> submit(groupId: String, task: (CancelToken) -> T): CompletableFuture<T> {
    val future = CompletableFuture<T>()
    val job = Job(groupId, task, future)
    synchronized(lock) { jobs.add(job) }
    try {
      executor.execute(job)
    } catch (e: Exception) {
      remove(job)
      future.completeExceptionally(CompositorException(CompositorErrorCodes.INTERNAL, "排程器已關閉", e))
    }
    return future
  }

  /**
   * 取消整個 groupId：佇列中者立即以 ERR_COMPOSE_CANCELLED 拒絕；執行中者設定旗標，於母片層間檢查點中止。
   * 回傳 (佇列中被拒絕數, 執行中被通知數)。
   */
  fun cancelGroup(groupId: String): Pair<Int, Int> {
    val snapshot = synchronized(lock) { jobs.filter { it.groupId == groupId } }
    var queued = 0
    var running = 0
    for (job in snapshot) {
      @Suppress("UNCHECKED_CAST")
      val j = job as Job<Any?>
      if (j.state.compareAndSet(State.QUEUED, State.CANCELLED)) {
        executor.remove(j)
        remove(j)
        j.token.cancel()
        j.future.completeExceptionally(CompositorCancelledException(groupId, false))
        queued++
      } else if (j.state.get() == State.RUNNING) {
        j.token.cancel()
        running++
      }
    }
    return Pair(queued, running)
  }

  override fun close() {
    executor.shutdownNow()
  }
}
