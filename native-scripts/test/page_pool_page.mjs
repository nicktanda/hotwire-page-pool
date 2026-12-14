// A page for page-pool.js to run in: a bare JS context with the WebView's
// globals stubbed, so the script can be tested without a browser. Shared by
// the tests in this folder and each platform's own page-script tests.

import vm from "node:vm"

export const INBOX = "https://app.example.com/app/inbox"
export const MORPH = { "session-owner": "owner-a", "page-pool-refresh": "morph" }

export const recorder = () => {
  const calls = []
  const fn = (...args) => calls.push(JSON.parse(JSON.stringify(args)))
  fn.calls = calls
  return fn
}

export function control({ type = "text", tag = "input", permanent = false, value = "" } = {}) {
  return {
    type,
    value,
    closest: () => (permanent ? {} : null),
    matches: (selector) => selector === "input, textarea, select" || selector === tag,
  }
}

export const USER_AGENT = "Demo/1.0 | page-pool: 2 | Hotwire Native Android"

// Components that draw a dialog in their shadow root, found by "*".
const matching = (components, selector) => (selector === "*" ? components : [])

// The site's components that hold a dialog in a shadow root: "open", a
// wf-modal showing its dialog; "nested", a wf-my-reports-modal holding one;
// "closed", a wf-modal with its dialog shut; "unnamed", a component other
// than wf-modal showing its dialog; "hidden", a component keeping its
// dialog open but not shown; or none.
function componentsWithDialogs(kind) {
  const inside = (open, held = []) => ({
    querySelectorAll: (selector) =>
      selector === "dialog[open]" ? (open ? [{ checkVisibility: () => open !== "hidden" }] : []) : matching(held, selector),
  })
  const component = (shadowRoot, tag = "wf-modal") => ({ tag, shadowRoot })
  if (kind === "nested") return [component(inside(false, [component(inside(true), "wf-my-reports-modal")]))]
  if (kind === "open" || kind === true) return [component(inside(true))]
  if (kind === "closed") return [component(inside(false))]
  if (kind === "unnamed") return [component(inside(true), "wf-help-panel")]
  if (kind === "hidden") return [component(inside("hidden"), "wf-help-panel")]
  return []
}

export function page({ script, scope = "/app/", metas = { "session-owner": "owner-a" }, online = true, turbo = true, found = {}, shadowDialog = false, roleDialogs = [], adapter = null, userAgent = USER_AGENT } = {}) {
  const listeners = {}
  const storage = new Map()
  const clock = { now: 1000 }
  const timers = []
  const controls = []

  const attributes = new Set()
  const document = {
    hidden: false,
    documentElement: {
      hasAttribute: (name) => attributes.has(name),
      setAttribute: (name) => attributes.add(name),
      removeAttribute: (name) => attributes.delete(name),
    },
    activeElement: null,
    body: { querySelectorAll: () => controls },
    addEventListener: (type, listener) => (listeners[type] = listeners[type] || []).push(listener),
    querySelector: (selector) => {
      const meta = selector.match(/^meta\[name="(.+)"\]$/)
      if (meta) return meta[1] in metas ? { content: metas[meta[1]] } : null
      return Object.keys(found).some((key) => found[key] && selector.includes(key)) ? {} : null
    },
    querySelectorAll: (selector) => {
      if (selector.includes('[role="dialog"]')) return roleDialogs
      return matching(componentsWithDialogs(shadowDialog), selector)
    },
    dispatchEvent: (event) => (listeners[event.type] || []).forEach((listener) => listener(event)),
  }

  const window = {
    document,
    URL,
    // The window's own events, such as "online", go with the document's.
    addEventListener: (type, listener) => (listeners[type] = listeners[type] || []).push(listener),
    history: { back: () => {} },
    navigator: { onLine: online, userAgent },
    location: new URL(INBOX),
    Date: { now: () => clock.now },
    setTimeout: (callback, ms) => {
      timers.push({ callback, at: clock.now + (ms || 0) })
      return timers.length
    },
    clearTimeout: (id) => {
      if (timers[id - 1]) timers[id - 1].cancelled = true
    },
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
    },
    WeakSet,
    PagePool: {
      ...(scope === null ? {} : { scope }),
      pageLoaded: recorder(),
      reloadPage: recorder(),
      refreshingInPlace: recorder(),
      refreshEnded: recorder(),
      dataChanged: recorder(),
      lookChanged: recorder(),
      typing: recorder(),
      preload: recorder(),
      pageInvalidated: Object.assign((...args) => {
        window.PagePool.pageInvalidated.calls.push(args)
        return true
      }, { calls: [] }),
      pageSettled: recorder(),
    },
  }
  window.window = window
  window.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init && init.detail } }
  if (adapter) window.turboNative = adapter
  if (turbo) window.Turbo = { visit: recorder(), session: { view: { snapshotCache: { evict: recorder() } } } }

  vm.createContext(window)
  vm.runInContext(script, window)

  const fire = (type, event) => (listeners[type] || []).map((listener) => listener(event))

  return {
    window,
    document,
    storage,
    clock,
    controls,
    script: () => vm.runInContext(script, window),
    shown: (firstShow) => window.__pagePoolShown(firstShow),
    found,
    later: (ms = 60000) => (clock.now += ms),
    // Runs whatever the page asked to run by now, as the browser would.
    wait: (ms) => {
      clock.now += ms
      timers.forEach((timer) => {
        if (!timer.done && !timer.cancelled && timer.at <= clock.now) {
          timer.done = true
          timer.callback()
        }
      })
    },
    fire,
    load: () => fire("turbo:load", {}),
    announce: () => fire("page-pool:changed", {}),
    stream: (action) => fire("turbo:before-stream-render", { target: { getAttribute: (name) => (name === "action" ? action : null) } }),
    submit: (detail, form = { elements: [] }) => fire("turbo:submit-end", { detail, target: form }),
    edit: (target, trusted = true) => fire("input", { target, isTrusted: trusted }),
    visit: (url) => fire("turbo:visit", { detail: { url, action: "advance" } }),
    request: (url) => {
      const headers = {}
      fire("turbo:before-fetch-request", { detail: { fetchOptions: { headers }, url } })
      return headers
    },
    typingReports: () => window.PagePool.typing.calls.map(([typing]) => typing),
    morph: (currentElement) => {
      const event = { detail: { currentElement, newElement: {} }, defaultPrevented: false, preventDefault() { this.defaultPrevented = true } }
      fire("turbo:before-morph-element", event)
      return event.defaultPrevented
    },
    refreshedInPlace: () => (window.Turbo ? window.Turbo.visit.calls : []),
    reloaded: () => window.PagePool.reloadPage.calls.length,
    refreshed: () => (window.Turbo ? window.Turbo.visit.calls.length : 0) + window.PagePool.reloadPage.calls.length,
  }
}
