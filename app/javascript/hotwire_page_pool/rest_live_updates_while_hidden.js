import { cable } from "@hotwired/turbo-rails"

import { isOutOfSight, loadingAhead, markLiveUpdatesMissed, onShownAgain, pagePoolConfig, pagePoolOn } from "./page_pool.js"

const DEFAULT_STOP_AFTER_MS = 30000
const STILL_OPENING_RETRY_MS = 1000

function stopAfterMs() {
  const configured = Number(pagePoolConfig().restLiveUpdatesAfterMs)
  return Number.isFinite(configured) && configured >= 0 ? configured : DEFAULT_STOP_AFTER_MS
}

function startAgain(consumer) {
  if (consumer.connection.isActive()) {
    consumer.connection.monitor.start()
  } else {
    consumer.connect()
  }
}

export function restLiveUpdatesWhileHidden({ getConsumer = () => cable.getConsumer() } = {}) {
  let stopping = null
  let stopped = null

  const stop = async () => {
    stopping = null
    if (!isOutOfSight() || !pagePoolOn()) return
    if (!document.querySelector("turbo-cable-stream-source")) return
    const consumer = await getConsumer()
    if (!isOutOfSight()) return
    const { connection } = consumer
    if (connection.isActive() && !connection.isOpen()) {
      stopping ||= setTimeout(stop, STILL_OPENING_RETRY_MS)
      return
    }
    if (!connection.isOpen() && !connection.monitor.isRunning()) return
    consumer.disconnect()
    stopped = consumer
    markLiveUpdatesMissed()
  }

  const restSoonIfHidden = () => {
    if (!pagePoolOn() || !isOutOfSight()) return
    if (loadingAhead()) {
      clearTimeout(stopping)
      stopping = setTimeout(stop, 0)
      return
    }
    stopping ||= setTimeout(stop, stopAfterMs())
  }

  document.addEventListener("visibilitychange", restSoonIfHidden)
  onShownAgain(() => {
    clearTimeout(stopping)
    stopping = null
    if (stopped) startAgain(stopped)
    stopped = null
  })
  document.addEventListener("turbo:load", restSoonIfHidden)
  document.addEventListener("turbo:frame-load", restSoonIfHidden)
  document.addEventListener("turbo:before-stream-render", restSoonIfHidden)
  restSoonIfHidden()
}
