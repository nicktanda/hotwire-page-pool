// Runs page-pool.js in a bare JS context to check that the page tells the app
// when it has finished loading, frames and all.
// Run with: node --test shared/js-tests/*.test.mjs

import assert from "node:assert/strict"
import vm from "node:vm"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const SCRIPT = readFileSync(new URL("../page-pool.js", import.meta.url), "utf8")
const ORIGIN = "https://app.example.com"
const ROSTER = `${ORIGIN}/app/schedules/team/2026-10-27`

// A page at [at] with [framesAnswered] frames not yet marked complete, each
// [busy] as Turbo marks a frame whose request is under way.
function app({ at = ROSTER, framesAnswered = 0, readyState = "complete", disabled = false, busy = false } = {}) {
  const listeners = {}
  const clock = { now: 1000 }
  const timers = []
  const settledReports = []
  const metas = { "session-owner": "owner-a" }
  const frames = Array.from({ length: framesAnswered }, (_, index) => ({
    tagName: "TURBO-FRAME", hasAttribute: (name) => name === "busy" && busy, getAttribute: () => `/answered/${index}`, disabled,
  }))

  const document = {
    readyState,
    baseURI: at,
    documentElement: { hasAttribute: () => false, removeAttribute: () => {} },
    addEventListener: (type, listener) => (listeners[type] = listeners[type] || []).push(listener),
    querySelector: (selector) => {
      const meta = selector.match(/^meta\[name="(.+)"\]$/)
      return meta && meta[1] in metas ? { content: metas[meta[1]] } : null
    },
    querySelectorAll: (selector) => {
      if (!selector.includes(":not([complete])")) return []
      return frames.filter((frame) => !(frame.disabled && selector.includes(":not([disabled])")))
    },
  }

  const window = {
    document,
    URL,
    addEventListener: () => {},
    location: new URL(at),
    Date: { now: () => clock.now },
    setTimeout: (callback, ms) => timers.push({ callback, at: clock.now + ms }),
    clearTimeout: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    WeakSet,
    PagePool: { pageLoaded: () => {}, preload: () => {}, typing: () => {}, pageSettled: (settled) => settledReports.push(settled) },
  }
  window.window = window

  vm.createContext(window)
  vm.runInContext(SCRIPT, window)

  return {
    window, frames, settledReports,
    fire: (type, event) => (listeners[type] || []).forEach((listener) => listener(event)),
    // Runs whatever the page asked to run by now, as the browser would.
    wait: (ms) => {
      clock.now += ms
      timers.splice(0).forEach((timer) => (timer.at <= clock.now ? timer.callback() : timers.push(timer)))
    },
  }
}

// ------------------------------------------------------------ added as the page starts

test("added before the page has been read in, as on iOS, the page doesn't say it has finished until it has", () => {
  const page = app({ readyState: "loading" })
  page.wait(100)
  assert.deepEqual(page.settledReports, [], "nothing to check yet")

  page.fire("DOMContentLoaded", {})
  page.wait(100)

  assert.deepEqual(page.settledReports, [true])
})

// ------------------------------------------------------------ frames answered

test("a frame answered with nothing to show, as Timesheets' e-signing buttons often are, doesn't stop the page counting as finished", () => {
  const page = app({ framesAnswered: 1 })
  page.fire("turbo:before-fetch-response", { target: page.frames[0] })
  page.wait(100)

  assert.deepEqual(page.settledReports, [true])
})

test("a frame Turbo still marks busy holds the page up, even once a request of its own was answered", () => {
  const page = app({ framesAnswered: 1, busy: true })
  page.fire("turbo:before-fetch-response", { target: page.frames[0] })

  page.wait(100)

  assert.deepEqual(page.settledReports, [false])
})

// ------------------------------------------------------------ telling the app it has finished

test("a page with nothing left to load tells the app it has finished", () => {
  const page = app()

  page.wait(50)

  assert.deepEqual(page.settledReports, [true])
})

test("a page still loading a frame hasn't finished, and says so once the frame is answered", () => {
  const page = app({ framesAnswered: 1 })
  page.wait(50)
  assert.deepEqual(page.settledReports, [false])

  page.fire("turbo:before-fetch-response", { target: page.frames[0] })
  page.wait(50)

  assert.deepEqual(page.settledReports, [false, true])
})

test("a visit starting tells the app the page is loading again, and its load that it has finished", () => {
  const page = app()
  page.wait(50)

  page.fire("turbo:visit", { detail: { url: `${ORIGIN}/app/leave` } })
  page.fire("turbo:load", {})
  page.wait(50)

  assert.deepEqual(page.settledReports, [true, false, true])
})

test("a visit that fails has stopped loading too", () => {
  const page = app()
  page.wait(50)
  page.fire("turbo:visit", { detail: { url: `${ORIGIN}/app/leave` } })

  page.window.__pagePoolVisitFailed()
  page.wait(50)

  assert.deepEqual(page.settledReports, [true, false, true])
})

test("a frame whose request failed, as offline, has stopped loading too", () => {
  const page = app({ framesAnswered: 1 })
  page.wait(50)

  page.fire("turbo:fetch-request-error", { target: page.frames[0] })
  page.wait(50)

  assert.deepEqual(page.settledReports, [false, true])
})

// ------------------------------------------------------------ frames that don't load

test("a disabled frame doesn't load, so it doesn't stop the page counting as finished", () => {
  const page = app({ framesAnswered: 1, disabled: true })

  page.wait(50)

  assert.deepEqual(page.settledReports, [true])
})

// ------------------------------------------------------------ shown again

test("a page shown again says again that it has finished, as the app counts it as loading until then", () => {
  const page = app()
  page.wait(100)
  assert.deepEqual(page.settledReports, [true], "precondition: it said so once")
  page.window.navigator = { onLine: false }

  page.window.__pagePoolShown()
  page.wait(100)

  assert.deepEqual(page.settledReports, [true, true])
})
