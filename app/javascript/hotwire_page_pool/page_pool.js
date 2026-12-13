export const PAGE_POOL_HEADER = "X-Page-Pool"
export const LOADED_AHEAD = "ahead"

export const PAGE_POOL_CHANGED = "page-pool:changed"
export const PAGE_POOL_LOOK_CHANGED = "page-pool:look-changed"
export const PAGE_POOL_SHOWN = "page-pool:shown"

const LIVE_UPDATES_MISSED = "data-live-updates-missed"

export function pagePoolConfig() {
  const content = document.querySelector('meta[name="page-pool-config"]')?.content
  if (!content) return {}
  try {
    return JSON.parse(content)
  } catch {
    return {}
  }
}

export function markLiveUpdatesMissed() {
  document.documentElement.setAttribute(LIVE_UPDATES_MISSED, "")
}

export function liveUpdatesMissed() {
  return document.documentElement.hasAttribute(LIVE_UPDATES_MISSED)
}

export function clearLiveUpdatesMissed() {
  document.documentElement.removeAttribute(LIVE_UPDATES_MISSED)
}

export function pagePoolOn() {
  return (
    Boolean(window.__pagePoolInitialized) &&
    document.querySelector('meta[name="page-pool-enabled"]')?.content === "true"
  )
}

export function loadingAhead() {
  return window.__pagePoolLoadingAhead === true
}

export function isOutOfSight() {
  return document.hidden
}

export function onShownAgain(callback) {
  const shown = () => {
    if (!isOutOfSight()) callback()
  }
  document.addEventListener("visibilitychange", shown)
  return () => document.removeEventListener("visibilitychange", shown)
}

export function pagePoolCanGoBack() {
  const answer = window.__pagePoolCanGoBack?.()
  return typeof answer === "boolean" ? answer : null
}

export function pagePoolChanged() {
  document.dispatchEvent(new CustomEvent(PAGE_POOL_CHANGED))
}

export function pagePoolLookChanged() {
  document.dispatchEvent(new CustomEvent(PAGE_POOL_LOOK_CHANGED))
}
