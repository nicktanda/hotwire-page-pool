// Runs page-pool.js in a bare JS context, with the WebView's globals stubbed,
// so it can be tested without a browser.
// Run with: node --test shared/js-tests/*.test.mjs

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { INBOX, MORPH, control, page as pageRunning } from "./page_pool_page.mjs"

const script = readFileSync(new URL("../page-pool.js", import.meta.url), "utf8")
const page = (options = {}) => pageRunning({ script, ...options })

// ------------------------------------------------------------ what the page tells the app

test("the page tells the app whose session it shows, and that it may be kept", () => {
  assert.deepEqual(page().window.PagePool.pageLoaded.calls, [["owner-a", true, false]])
})

test("a page tells the app whether the site has the pool switched on", () => {
  const app = page({ metas: { "session-owner": "owner-a", "page-pool-enabled": "true" } })

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [["owner-a", true, true]])
})

test("a page lists the pages the app may load while it is quiet", () => {
  const app = page({ metas: { "session-owner": "owner-a", "page-pool-preload": "/app/overview /app/inbox" } })

  assert.deepEqual(app.window.PagePool.preload.calls, [["/app/overview /app/inbox"]])
})

test("a page shown lists those pages again, as the app only takes the list from the page on screen", () => {
  const app = page({ metas: { "session-owner": "owner-a", "page-pool-preload": "/app/overview /app/inbox" } })
  app.window.PagePool.preload.calls.length = 0

  app.shown()

  assert.deepEqual(app.window.PagePool.preload.calls, [["/app/overview /app/inbox"]])
})

test("a page without the list clears it, as when loading ahead is switched off", () => {
  const app = page()

  assert.deepEqual(app.window.PagePool.preload.calls, [[""]])
})

test("a page tells an app that loads nothing while quiet only what it always has", () => {
  const app = page({ metas: { "session-owner": "owner-a", "page-pool-preload": "/app/overview" } })
  delete app.window.PagePool.preload

  app.load()

  assert.equal(app.window.PagePool.pageLoaded.calls.length, 2)
})

test("a page marked not to be kept says so", () => {
  const app = page({ metas: { "session-owner": "owner-a", "page-pool": "skip" } })

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [["owner-a", false, false]])
})

test("a page that marks no session tells the app nothing, and is never refreshed", () => {
  const app = page({ metas: {} })
  app.later()

  app.shown()

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [])
  assert.equal(app.refreshed(), 0)
})

test("a page Turbo loaded that doesn't say whose session it shows tells the app the pool is off, as after the site rolls the pool back", () => {
  const app = page({ metas: {} })

  app.load()

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [["", true, false]])
})

test("before the app knows its scope, a page without the markers tells it nothing", () => {
  const app = page({ metas: {}, scope: null })

  app.load()

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [])
})

test("a page of the site outside the app's own, such as a desktop page a link opened, tells the app nothing", () => {
  const app = page({ metas: {} })
  app.window.location = new URL("https://app.example.com/hours")

  app.load()

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [])
})

test("the sign-in page, which says it shows nobody's session, still says whether the pool is on", () => {
  const app = page({ metas: { "session-owner": "", "page-pool-enabled": "true" } })

  app.load()

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [["", true, true], ["", true, true]])
})

test("run as the page starts, before its <meta> tags have been read, the page reports once Turbo has loaded it", () => {
  const metas = {}
  const app = page({ metas })
  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [], "nothing to say yet, and not that the pool is off")
  assert.deepEqual(app.window.PagePool.preload.calls, [])

  Object.assign(metas, { "session-owner": "owner-a", "page-pool-enabled": "true", "page-pool-preload": "/app/inbox" })
  app.load()

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [["owner-a", true, true]])
  assert.deepEqual(app.window.PagePool.preload.calls, [["/app/inbox"]])
})

test("each load in the page is told to the app again, with what the page now says", () => {
  const app = page()

  app.load()

  assert.deepEqual(app.window.PagePool.pageLoaded.calls, [["owner-a", true, false], ["owner-a", true, false]])
})

test("the script added again to the same page does nothing more", () => {
  const app = page()

  app.script()

  assert.equal(app.window.PagePool.pageLoaded.calls.length, 1)
})

// ----------------------------------------------------------------- staying fresh

const settledReports = (app) => app.window.PagePool.pageSettled.calls.map(([settled]) => settled)

test("a page shown again that stays as it is says again that it has finished", () => {
  const app = page()
  app.wait(100)
  const before = settledReports(app).length
  app.later(5000)

  app.shown()
  app.wait(100)

  assert.deepEqual(settledReports(app).slice(before), [true])
})

test("a page shown again that reloads leaves its new document to say when it has finished", () => {
  const app = page()
  app.wait(100)
  const before = settledReports(app).length
  app.later()

  app.shown()
  app.wait(100)

  assert.equal(app.reloaded(), 1)
  assert.deepEqual(settledReports(app).slice(before), [])
})

test("a page refreshing in place says it has finished only once the refresh has loaded", () => {
  const app = page({ metas: MORPH })
  app.wait(100)
  const before = settledReports(app).length
  app.later(15000)

  app.shown()
  app.wait(100)
  app.fire("turbo:frame-load", {})
  app.wait(100)
  assert.deepEqual(settledReports(app).slice(before), [false], "a frame landing before Turbo starts the visit doesn't count as finished")
  app.visit(INBOX)
  app.wait(100)
  assert.deepEqual(settledReports(app).slice(before), [false], "not while the refresh is under way")

  app.load()
  app.wait(100)
  assert.deepEqual(settledReports(app).slice(before), [false, true])
})

test("a page shown again soon after it loaded is left as it is", () => {
  const app = page({ metas: MORPH })
  app.later(5000)

  app.shown()

  assert.equal(app.refreshed(), 0)
})

test("a page safe to refresh in place does so with Turbo once it is a little old, telling the app first", () => {
  const app = page({ metas: MORPH })
  app.later(15000)

  app.shown()

  assert.deepEqual(app.refreshedInPlace(), [[INBOX, { action: "replace" }]])
  assert.equal(app.window.PagePool.refreshingInPlace.calls.length, 1)
})

test("a refresh in place goes without Turbo's saved copy of the page, so the iOS app shows no screenshot over it", () => {
  const app = page({ metas: MORPH })
  app.later(15000)

  app.shown()

  assert.deepEqual(app.window.Turbo.session.view.snapshotCache.evict.calls, [[INBOX]])
})

test("any other page is loaded again by the app, and only once it is older", () => {
  const app = page()
  app.later(20000)
  app.shown()
  assert.equal(app.reloaded(), 0)

  app.later(10000)
  app.shown()

  assert.equal(app.reloaded(), 1)
  assert.deepEqual(app.refreshedInPlace(), [])
})

test("a page marked safe to refresh in place is loaded again by the app where Turbo is missing", () => {
  const app = page({ metas: MORPH, turbo: false })
  app.later(30000)

  app.shown()

  assert.equal(app.reloaded(), 1)
})

test("a page that missed live updates while out of sight refreshes when shown, however recently it loaded", () => {
  const app = page({ metas: MORPH })
  app.later(5000)
  app.document.documentElement.setAttribute("data-live-updates-missed", "")

  app.shown()

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a refresh on screen catches up on missed live updates, so the page is left as it is next time", () => {
  const app = page({ metas: MORPH })
  app.document.documentElement.setAttribute("data-live-updates-missed", "")
  app.load()
  app.later(5000)

  app.shown()

  assert.equal(app.refreshed(), 0)
  assert.equal(app.document.documentElement.hasAttribute("data-live-updates-missed"), false)
})

test("a load while still out of sight hasn't caught up on missed live updates", () => {
  const app = page({ metas: MORPH })
  app.document.documentElement.setAttribute("data-live-updates-missed", "")
  app.document.hidden = true
  app.load()

  assert.equal(app.document.documentElement.hasAttribute("data-live-updates-missed"), true)
})

// ------------------------------------------- missed live updates, seen again

// The page left out of sight, having stopped its live updates, then seen again.
function seenAgainAfterMissingUpdates(options = { metas: MORPH }) {
  const app = page(options)
  app.later(5000)
  app.document.documentElement.setAttribute("data-live-updates-missed", "")
  app.document.hidden = true
  app.fire("visibilitychange", {})
  app.document.hidden = false
  return app
}

const MISSED_CHECK_MS = 1500

test("a page that missed live updates, seen again without the app saying so, refreshes itself after a moment", () => {
  const app = seenAgainAfterMissingUpdates()

  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS - 1)
  assert.equal(app.refreshed(), 0, "the app has a moment to say it's shown")
  app.wait(1)

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page that missed live updates, which the app sends to another page as it's seen again, leaves that visit alone", () => {
  // The app reuses this web view for another page: its visit starts, then the web view is made visible to load behind.
  const app = seenAgainAfterMissingUpdates()
  app.visit("https://app.example.com/app/settings")

  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS * 2)

  assert.equal(app.refreshed(), 0)
})

test("a page that missed live updates, sent to another page just after it's seen again, leaves that visit alone", () => {
  const app = seenAgainAfterMissingUpdates()
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS / 2)

  app.visit("https://app.example.com/app/settings")
  app.wait(MISSED_CHECK_MS * 2)

  assert.equal(app.refreshed(), 0)
})

test("a page that missed live updates, seen again, which the app says is shown in that moment, refreshes once", () => {
  const app = seenAgainAfterMissingUpdates()
  app.fire("visibilitychange", {})

  app.shown()
  app.wait(MISSED_CHECK_MS)

  assert.equal(app.refreshed(), 1)
})

test("the app saying a page is shown just before it can be seen counts too, so it refreshes once", () => {
  const app = seenAgainAfterMissingUpdates()

  app.shown()
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS)

  assert.equal(app.refreshed(), 1)
})

test("the app saying a page is shown just after it caught up by itself doesn't refresh it again", () => {
  const app = seenAgainAfterMissingUpdates({ metas: { "session-owner": "owner-a" } })
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS)
  assert.equal(app.reloaded(), 1, "precondition: it asked the app to load it again")

  app.shown()

  assert.equal(app.reloaded(), 1)
})

test("a page that caught up by itself, then loaded, refreshes as usual when next shown out of date", () => {
  const app = seenAgainAfterMissingUpdates()
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS)
  app.load()
  app.later(15000)

  app.shown()

  assert.equal(app.refreshedInPlace().length, 2)
})

test("a page that missed live updates and is hidden again within the moment isn't refreshed", () => {
  const app = seenAgainAfterMissingUpdates()
  app.fire("visibilitychange", {})

  app.document.hidden = true
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS)

  assert.equal(app.refreshed(), 0)
})

test("a page that missed live updates isn't refreshed under a person busy on it", () => {
  const app = seenAgainAfterMissingUpdates({ metas: MORPH, roleDialogs: [{ checkVisibility: () => true }] })
  app.fire("visibilitychange", {})

  app.wait(MISSED_CHECK_MS)

  assert.equal(app.refreshed(), 0)
})

test("a page that didn't miss live updates, seen again, is left for the app to check", () => {
  const app = page({ metas: MORPH })
  app.later(60000)
  app.document.hidden = true
  app.fire("visibilitychange", {})
  app.document.hidden = false
  app.fire("visibilitychange", {})

  app.wait(MISSED_CHECK_MS)

  assert.equal(app.refreshed(), 0)
})

// ------------------------------------------- left for a page loading behind

test("a page loaded ahead that the person leaves for a page loading behind doesn't make its first-show refresh on the way out", () => {
  const app = page({ metas: MORPH })
  app.wait(2000)
  app.shown(true)

  app.window.__pagePoolLeaving(true)
  app.wait(300)
  app.wait(10000)

  assert.equal(app.refreshed(), 0)
})

test("a page loaded ahead that stays, as the load behind it is called off, makes the first-show refresh it still owes", () => {
  const app = page({ metas: MORPH })
  app.wait(2000)
  app.shown(true)
  app.window.__pagePoolLeaving(true)
  app.wait(10000)

  app.window.__pagePoolLeaving(false)
  app.wait(300)
  app.wait(100)

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page that missed live updates, left for a page loading behind as it is seen again, doesn't check for itself", () => {
  const app = seenAgainAfterMissingUpdates()
  app.fire("visibilitychange", {})

  app.window.__pagePoolLeaving(true)
  app.wait(MISSED_CHECK_MS * 2)

  assert.equal(app.refreshed(), 0)
})

test("a page that missed live updates and stays, as the load behind it is called off, checks for itself again", () => {
  const app = seenAgainAfterMissingUpdates()
  app.fire("visibilitychange", {})
  app.window.__pagePoolLeaving(true)
  app.wait(MISSED_CHECK_MS * 2)

  app.window.__pagePoolLeaving(false)
  app.wait(MISSED_CHECK_MS)

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page being left that the app shows again refreshes as any page shown would", () => {
  const app = page({ metas: MORPH })
  app.later(60000)
  app.window.__pagePoolLeaving(true)

  app.shown()

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page that missed live updates, left for a page loading behind while the app is away, makes no refresh as it comes back", () => {
  const app = seenAgainAfterMissingUpdates()
  app.window.__pagePoolLeaving(true)
  app.document.hidden = true
  app.fire("visibilitychange", {})

  app.document.hidden = false
  app.window.__pagePoolLeaving(true)
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS * 2)

  assert.equal(app.refreshed(), 0)
})

test("a page that missed live updates, seen again before the app says again it is being left, makes no refresh", () => {
  const app = seenAgainAfterMissingUpdates()
  app.window.__pagePoolLeaving(true)
  app.document.hidden = true
  app.fire("visibilitychange", {})

  app.document.hidden = false
  app.fire("visibilitychange", {})
  app.window.__pagePoolLeaving(true)
  app.wait(MISSED_CHECK_MS * 2)

  assert.equal(app.refreshed(), 0)
})

test("a page loaded ahead, left for a page loading behind while the app is away, still owes its first-show refresh as it comes back", () => {
  const app = page({ metas: MORPH })
  app.shown(true)
  app.window.__pagePoolLeaving(true)
  app.document.hidden = true
  app.fire("visibilitychange", {})

  app.document.hidden = false
  app.window.__pagePoolLeaving(true)
  app.fire("visibilitychange", {})
  app.wait(10000)
  assert.equal(app.refreshed(), 0, "not on its way out")

  app.window.__pagePoolLeaving(false)
  app.wait(300)
  app.wait(100)

  assert.equal(app.refreshedInPlace().length, 1)
})

// The app turns a reload down while a page loads behind this one.
function reloadsTurnedDown(app) {
  const reloadPage = Object.assign((...args) => {
    reloadPage.calls.push(args)
    return reloadPage.answer
  }, { calls: [], answer: false })
  app.window.PagePool.reloadPage = reloadPage
  return reloadPage
}

test("a page that missed live updates whose reload the app turns down hasn't caught up, so it asks again once it stays", () => {
  const app = seenAgainAfterMissingUpdates({ metas: { "session-owner": "owner-a" } })
  const reloadPage = reloadsTurnedDown(app)
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS)
  assert.equal(app.reloaded(), 1, "precondition: it asked")

  reloadPage.answer = true
  app.window.__pagePoolLeaving(false)
  app.wait(MISSED_CHECK_MS)

  assert.equal(app.reloaded(), 2)
})

test("a page that missed live updates whose agreed reload a tap overtook hasn't caught up, so it asks again once it stays", () => {
  const app = seenAgainAfterMissingUpdates({ metas: { "session-owner": "owner-a" } })
  app.fire("visibilitychange", {})
  app.wait(MISSED_CHECK_MS)
  assert.equal(app.reloaded(), 1, "precondition: it asked, and the app said yes")

  app.window.__pagePoolLeaving(true)
  app.window.__pagePoolLeaving(false)
  app.wait(MISSED_CHECK_MS)

  assert.equal(app.reloaded(), 2)
})

test("while the app loads a page ahead its requests say so, and stop once the page is shown", () => {
  const app = page()
  app.window.__pagePoolLoadingAhead = true

  assert.deepEqual(app.request(), { "X-Page-Pool": "ahead", "X-Page-Pool-Contract": "2" })

  app.shown()

  assert.deepEqual(app.request(), { "X-Page-Pool-Contract": "2" })
})

test("a page the app isn't loading ahead doesn't mark its requests as loaded ahead", () => {
  assert.equal(page().request()["X-Page-Pool"], undefined)
})

test("each time the app shows the page, the page says so, for what the site held back while it was out of sight", () => {
  const app = page()
  const heard = []
  app.document.addEventListener("page-pool:shown", (event) => heard.push(event.type))

  app.shown(true)
  app.shown()

  assert.equal(heard.length, 2)
})

test("the site's peek panel, open, counts as the user being busy, so the page isn't refreshed under it", () => {
  const app = page({ metas: MORPH, roleDialogs: [{ checkVisibility: () => true }] })
  app.later(60000)

  app.shown()

  assert.equal(app.refreshed(), 0)
})

test("the peek panel, closed, doesn't stop a refresh", () => {
  const app = page({ metas: MORPH, roleDialogs: [{ checkVisibility: () => false }] })
  app.later(60000)

  app.shown()

  assert.equal(app.refreshed(), 1)
})

test("Turbo asking for a full reload, as after a deploy, is handed to the app with the page Turbo meant", () => {
  const hotwire = []
  const app = page({ adapter: { pageInvalidated: () => hotwire.push("reload") } })

  app.window.turboNative.pageInvalidated({ reason: "tracked_element_mismatch" })

  assert.deepEqual(app.window.PagePool.pageInvalidated.calls, [[INBOX]])
  assert.deepEqual(hotwire, [], "Hotwire doesn't load its own idea of the page")
})

test("Hotwire's adapter arriving after this script still gets the hand-off before the first visit can ask", () => {
  const hotwire = []
  const app = page()
  app.window.turboNative = { pageInvalidated: () => hotwire.push("reload") }

  app.visit("https://app.example.com/app/calendar")
  app.window.turboNative.pageInvalidated({ reason: "tracked_element_mismatch" })

  assert.deepEqual(app.window.PagePool.pageInvalidated.calls.length, 1)
  assert.deepEqual(hotwire, [])
})

test("once the app is loading the page again from scratch, the old page Turbo finishes with says nothing", () => {
  const app = page({ adapter: { pageInvalidated: () => {} } })
  app.window.turboNative.pageInvalidated({ reason: "tracked_element_mismatch" })
  const before = app.window.PagePool.pageLoaded.calls.length

  app.load()

  assert.equal(app.window.PagePool.pageLoaded.calls.length, before)
})

test("every request says which page pool version the app's user agent gives", () => {
  assert.deepEqual(page({ userAgent: "Demo/1.0 | page-pool: 3 | Hotwire Native Android" }).request(), { "X-Page-Pool-Contract": "3" })
})

test("an app whose user agent gives no page pool version sends none, so the site leaves the pool off", () => {
  assert.deepEqual(page({ userAgent: "Demo/1.0 | Hotwire Native Android" }).request(), {})
})

test("a request to the page's own site is marked, as Turbo gives its address", () => {
  const app = page()
  app.window.__pagePoolLoadingAhead = true

  assert.deepEqual(app.request(new URL("https://app.example.com/app/frames/notices")), { "X-Page-Pool": "ahead", "X-Page-Pool-Contract": "2" })
  assert.deepEqual(app.request("/app/frames/notices"), { "X-Page-Pool": "ahead", "X-Page-Pool-Contract": "2" })
})

test("a request to another site isn't marked, so that site isn't asked first whether it takes the marks", () => {
  const app = page()
  app.window.__pagePoolLoadingAhead = true

  assert.deepEqual(app.request(new URL("https://cdn.example.com/widget")), {})
  assert.deepEqual(app.request("https://other.example.com/app/inbox"), {})
})

test("a reload the app doesn't take is left to Hotwire", () => {
  const hotwire = []
  const app = page({ adapter: { pageInvalidated: () => hotwire.push("reload") } })
  app.window.PagePool.pageInvalidated = () => false

  app.window.turboNative.pageInvalidated({ reason: "tracked_element_mismatch" })

  assert.deepEqual(hotwire, ["reload"])
})

test("a page loaded ahead, seen for the first time, always fetches itself again once it has settled, and morphs it in when marked", () => {
  const app = page({ metas: MORPH })
  app.wait(2000)

  app.shown(true)
  app.wait(100)
  assert.equal(app.refreshed(), 0, "not before its frames have had a chance to start")
  // The wait for lazy frames starts the settle check, which runs on the next pass.
  app.wait(200)
  app.wait(100)

  assert.equal(app.refreshedInPlace().length, 1)
  assert.equal(app.reloaded(), 0)
  app.wait(10000)
  assert.equal(app.refreshed(), 1, "only the once")
})

test("a page loaded ahead without the mark to refresh in place is loaded again by the app when first seen, as it isn't safe to morph", () => {
  const app = page()
  app.wait(2000)

  app.shown(true)
  app.wait(300)
  app.wait(100)

  assert.equal(app.refreshedInPlace().length, 0)
  assert.equal(app.reloaded(), 1)
})

test("a page loaded ahead waits for the lazy frames it starts loading now it can be seen", () => {
  const app = page({ metas: MORPH, found: { "turbo-frame[busy]": true } })

  app.shown(true)
  app.wait(400)
  assert.equal(app.refreshed(), 0, "a lazy frame is still loading")

  app.found["turbo-frame[busy]"] = false
  app.fire("turbo:frame-load", {})
  app.wait(100)

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page loaded ahead whose frames never finish refreshes after the wait runs out", () => {
  const app = page({ metas: MORPH, found: { "turbo-frame[busy]": true } })

  app.shown(true)
  app.wait(10000)

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page loaded ahead that the person starts typing in before it refreshes is left as it is", () => {
  const app = page({ metas: MORPH, found: { "turbo-frame[busy]": true } })
  app.shown(true)
  const field = control()
  app.controls.push(field)
  app.edit(field)

  app.wait(10000)

  assert.equal(app.refreshed(), 0)
})

test("a page loaded ahead that the person moves on within before it refreshes doesn't refresh", () => {
  const movedOn = page({ metas: MORPH, found: { "turbo-frame[busy]": true } })
  movedOn.shown(true)
  movedOn.visit("https://app.example.com/app/schedules/me/2026-11-03")
  movedOn.wait(10000)
  movedOn.document.hidden = true
  movedOn.fire("visibilitychange", {})
  movedOn.document.hidden = false
  movedOn.fire("visibilitychange", {})
  movedOn.wait(10000)

  assert.equal(movedOn.refreshed(), 0)
})

test("a page loaded ahead that the person leaves before it refreshes refreshes once they are back, not while away", () => {
  const app = page({ metas: MORPH, found: { "turbo-frame[busy]": true } })
  app.shown(true)
  app.document.hidden = true
  app.fire("visibilitychange", {})
  app.wait(60000)
  assert.equal(app.refreshed(), 0, "not while away")

  app.document.hidden = false
  app.fire("visibilitychange", {})
  app.wait(400)
  assert.equal(app.refreshed(), 0, "its frames get their chance again")
  app.found["turbo-frame[busy]"] = false
  app.wait(10000)

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page loaded ahead whose refresh was still owed when the app showed it again refreshes then", () => {
  const app = page({ metas: MORPH })
  app.shown(true)
  app.document.hidden = true
  app.fire("visibilitychange", {})
  app.wait(1000)
  app.document.hidden = false

  app.shown(false)
  app.wait(400)

  assert.equal(app.refreshedInPlace().length, 1)
  app.shown(false)
  app.wait(10000)
  assert.equal(app.refreshedInPlace().length, 1, "only the once")
})

test("a page loaded ahead seen while offline still owes its refresh, and makes it when it is next shown", () => {
  const app = page({ metas: MORPH, online: false })
  app.shown(true)
  app.wait(10000)
  assert.equal(app.refreshed(), 0)

  app.window.navigator.onLine = true
  app.wait(10000)
  assert.equal(app.refreshed(), 0, "not just because the connection is back")

  app.shown(false)
  app.wait(300)
  app.wait(100)

  assert.equal(app.refreshedInPlace().length, 1)
})

test("a page loaded ahead seen while offline says it has finished as it is, so the app doesn't wait on it", () => {
  const app = page({ metas: MORPH, online: false })
  app.wait(100)
  const before = app.window.PagePool.pageSettled.calls.length

  app.shown(true)
  app.wait(300)
  app.wait(100)
  app.wait(100)

  assert.deepEqual(app.window.PagePool.pageSettled.calls.slice(before), [[true]])
})

test("a page loaded ahead whose reload the app turns down says it has finished as it is, and still owes the refresh", () => {
  const app = page()
  const reloadPage = reloadsTurnedDown(app)
  app.wait(100)
  const before = app.window.PagePool.pageSettled.calls.length

  app.shown(true)
  app.wait(300)
  app.wait(100)
  app.wait(100)
  assert.equal(app.reloaded(), 1, "precondition: it asked")
  assert.deepEqual(app.window.PagePool.pageSettled.calls.slice(before), [[true]])

  reloadPage.answer = true
  app.shown(false)
  app.wait(300)
  app.wait(100)

  assert.equal(app.reloaded(), 2)
})

test("a page loaded ahead told the app turned down the reload it agreed to says it has finished as it is, and still owes the refresh", () => {
  const app = page()
  app.wait(100)
  app.shown(true)
  app.wait(300)
  app.wait(100)
  assert.equal(app.reloaded(), 1, "precondition: it asked, and the app said yes")
  const before = app.window.PagePool.pageSettled.calls.length

  app.window.__pagePoolReloadTurnedDown()
  app.wait(100)
  assert.deepEqual(app.window.PagePool.pageSettled.calls.slice(before), [[true]])

  app.shown(false)
  app.wait(300)
  app.wait(100)

  assert.equal(app.reloaded(), 2)
})

test("each refresh in place tells the app, whether a page loaded ahead's first or a later one", () => {
  const app = page({ metas: { ...MORPH } })
  app.shown(true)
  app.wait(400)
  app.later(20000)
  app.load()
  app.later(20000)
  app.shown()

  assert.deepEqual(app.window.PagePool.refreshingInPlace.calls, [[], []])
})

test("a refresh counts the page as fresh again", () => {
  const app = page({ metas: MORPH })
  app.later(20000)
  app.load()
  app.later(5000)

  app.shown()

  assert.equal(app.refreshed(), 0)
})

test("a change made on another page since this one loaded refreshes it straight away", () => {
  const app = page({ metas: MORPH })
  app.storage.set("page-pool-changed-at", "2000")
  app.later(1000)

  app.shown()

  assert.equal(app.refreshed(), 1)
})

test("a page that loaded since a change is up to date", () => {
  const app = page({ metas: MORPH })
  app.later(2000)
  app.storage.set("page-pool-changed-at", "2000")
  app.later(1000)
  app.load()

  app.shown()

  assert.equal(app.refreshed(), 0)
})

test("a successful change is remembered for the other pages; a search or a failure is not", () => {
  const app = page()

  app.submit({ success: true, formSubmission: { isSafe: true } })
  app.submit({ success: false, formSubmission: { isSafe: false } })
  assert.equal(app.storage.has("page-pool-changed-at"), false)

  app.submit({ success: true, formSubmission: { isSafe: false } })
  assert.equal(app.storage.get("page-pool-changed-at"), "1000")
})

test("the server sending the page on counts as a change, so the page it sends the user to is fetched fresh", () => {
  const app = page()

  app.stream("replace")
  assert.equal(app.window.PagePool.dataChanged.calls.length, 0)
  assert.equal(app.storage.has("page-pool-changed-at"), false)

  app.stream("redirectTop")
  assert.equal(app.window.PagePool.dataChanged.calls.length, 1)
  assert.equal(app.storage.get("page-pool-changed-at"), "1000", "other kept pages refresh as they come back on screen")
})

test("a change to every page's look announced by the page is passed to the app", () => {
  const app = page()

  app.fire("page-pool:look-changed", {})

  assert.equal(app.window.PagePool.lookChanged.calls.length, 1)
})

test("an app that can't let pages go for a new look ignores the announcement", () => {
  const app = page()
  delete app.window.PagePool.lookChanged

  assert.doesNotThrow(() => app.fire("page-pool:look-changed", {}))
})

test("a change announced by the page counts as a change", () => {
  const app = page()

  app.announce()

  assert.equal(app.window.PagePool.dataChanged.calls.length, 1)
  assert.equal(app.storage.get("page-pool-changed-at"), "1000")
})

test("a successful change tells the app, so the next page visited is fetched fresh; a search or a failure does not", () => {
  const app = page()

  app.submit({ success: true, formSubmission: { isSafe: true } })
  app.submit({ success: false, formSubmission: { isSafe: false } })
  assert.equal(app.window.PagePool.dataChanged.calls.length, 0)

  app.submit({ success: true, formSubmission: { isSafe: false } })
  assert.equal(app.window.PagePool.dataChanged.calls.length, 1)
})

test("with no connection the page is left as it is rather than swapped for an error", () => {
  const app = page({ online: false })
  app.later()

  app.shown()

  assert.equal(app.refreshed(), 0)
})

// -------------------------------------------------------- what the user is doing

const busyWith = (setUp) => {
  const app = page({ metas: MORPH, ...setUp.options })
  setUp.act?.(app)
  app.later()
  app.shown()
  return app.refreshed()
}

test("a page the user has typed into is never refreshed", () => {
  const typed = control()
  assert.equal(busyWith({ act: (app) => { app.controls.push(typed); app.edit(typed) } }), 0)
})

test("a page with the user in a field is never refreshed", () => {
  const field = control()
  assert.equal(busyWith({ act: (app) => { app.controls.push(field); app.document.activeElement = field } }), 0)
})

test("a page with the user writing in a rich text editor is never refreshed", () => {
  assert.equal(busyWith({ act: (app) => { app.document.activeElement = { isContentEditable: true } } }), 0)
})

test("a page with a dialog open is never refreshed", () => {
  assert.equal(busyWith({ options: { found: { "dialog[open]": true } } }), 0)
})

test("a page with a modal marked as such is never refreshed", () => {
  assert.equal(busyWith({ options: { roleDialogs: [{ checkVisibility: () => true }] } }), 0)
})

test("a dialog hidden by its style, as many of the site's are until opened, doesn't stop a refresh", () => {
  assert.equal(busyWith({ options: { roleDialogs: [{ checkVisibility: () => false }] } }), 1)
})

test("in a web view too old to ask whether it's visible, a dialog laid out counts as open, and one not laid out doesn't", () => {
  assert.equal(busyWith({ options: { roleDialogs: [{ getClientRects: () => [{}] }] } }), 0)
  assert.equal(busyWith({ options: { roleDialogs: [{ getClientRects: () => [] }] } }), 1)
})

test("a page with a dialog open inside a component is never refreshed", () => {
  assert.equal(busyWith({ options: { shadowDialog: "open" } }), 0)
})

test("a page with a dialog open inside a component within another is never refreshed, as Reports' save dialog", () => {
  assert.equal(busyWith({ options: { shadowDialog: "nested" } }), 0)
})

test("a page with a dialog open inside any component's shadow root is never refreshed", () => {
  assert.equal(busyWith({ options: { shadowDialog: "unnamed" } }), 0)
})

test("a component whose dialog is shut doesn't keep the page from refreshing", () => {
  assert.equal(busyWith({ options: { shadowDialog: "closed" } }), 1)
})

test("a component keeping its dialog open but not shown doesn't keep the page from refreshing", () => {
  assert.equal(busyWith({ options: { shadowDialog: "hidden" } }), 1)
})

// A messaging page's message box keeps focus after a message is sent.
const missedWith = (act) => busyWith({
  act: (app) => {
    app.document.documentElement.setAttribute("data-live-updates-missed", "")
    act(app)
  },
})

test("a page that missed live updates refreshes with the user's cursor still in an empty field, as a messaging page's message box after sending", () => {
  const composer = control()
  assert.equal(missedWith((app) => { app.controls.push(composer); app.document.activeElement = composer }), 1)
})

test("a page that missed live updates refreshes once a message typed and sent has left the field empty", () => {
  const composer = control()
  assert.equal(missedWith((app) => {
    app.controls.push(composer)
    app.document.activeElement = composer
    app.edit(composer)
    composer.value = ""
  }), 1)
})

test("a page that missed live updates isn't refreshed while a field holds what the user is typing", () => {
  const composer = control({ value: "On my way" })
  assert.equal(missedWith((app) => { app.controls.push(composer); app.document.activeElement = composer; app.edit(composer) }), 0)
})

test("a page that missed live updates isn't refreshed while a box the user ticked would be undone", () => {
  const box = control({ type: "checkbox" })
  assert.equal(missedWith((app) => { app.controls.push(box); app.edit(box) }), 0)
})

test("on a page that missed live updates, a field the user typed in keeps it when the refresh arrives, and an empty one doesn't", () => {
  const app = page({ metas: MORPH })
  app.document.documentElement.setAttribute("data-live-updates-missed", "")
  app.shown()
  assert.equal(app.refreshedInPlace().length, 1, "precondition: refreshing")

  const typed = control({ value: "On my way" })
  app.document.activeElement = typed
  app.edit(typed)
  assert.equal(app.morph(typed), true)

  const empty = control()
  app.document.activeElement = empty
  assert.equal(app.morph(empty), false)
})

test("a value the page's own script set does not count as the user typing", () => {
  const field = control()
  assert.equal(busyWith({ act: (app) => { app.controls.push(field); app.edit(field, false) } }), 1)
})

test("what the user typed stops counting once the page loads again", () => {
  const typed = control()
  assert.equal(busyWith({ act: (app) => { app.controls.push(typed); app.edit(typed); app.load() } }), 1)
})

test("what the user typed into a form stops counting once it is sent", () => {
  const typed = control()
  assert.equal(
    busyWith({
      act: (app) => {
        app.controls.push(typed)
        app.edit(typed)
        app.submit({ success: true, formSubmission: { isSafe: false } }, { elements: [typed] })
      },
    }),
    1
  )
})

test("what the user typed into a search stops counting once its results come back", () => {
  const typed = control()
  assert.equal(
    busyWith({
      act: (app) => {
        app.controls.push(typed)
        app.edit(typed)
        app.submit({ success: true, formSubmission: { isSafe: true } }, { elements: [typed] })
      },
    }),
    1
  )
})

test("hidden fields and choices the page keeps through refreshes, such as filter pills, do not count", () => {
  const hidden = control({ type: "hidden" })
  const pill = control({ type: "radio", permanent: true })
  assert.equal(busyWith({ act: (app) => { app.controls.push(hidden, pill); app.edit(hidden); app.edit(pill) } }), 1)
})

// ---------------------------------------------------- typing while a refresh arrives

test("a field the user is typing in keeps what they typed when the refresh arrives", () => {
  const app = page({ metas: MORPH })
  const field = control()
  app.later()
  app.shown()

  app.document.activeElement = field

  assert.equal(app.morph(field), true)
})

test("fields the user isn't using take the refreshed values", () => {
  const app = page({ metas: MORPH })
  app.later()
  app.shown()

  assert.equal(app.morph(control()), false)
})

test("what the user typed and the refresh kept is still protected on the next refresh", () => {
  const app = page({ metas: MORPH })
  const field = control()
  app.controls.push(field)
  app.later()
  app.shown()
  app.edit(field)
  assert.equal(app.morph(field), true, "not focused, but typed into, so kept")
  app.load()

  app.later()
  app.shown()

  assert.equal(app.refreshed(), 1, "the page still holds the typing, so it is not refreshed again")
})

test("a load that isn't the app's own refresh starts the page's typing again", () => {
  const app = page({ metas: MORPH })
  const field = control()
  app.controls.push(field)
  app.edit(field)

  app.load()
  app.later()
  app.shown()

  assert.equal(app.refreshed(), 1)
})

test("outside the app's own refresh, the page's morphs are left alone", () => {
  const app = page({ metas: MORPH })
  const field = control()
  app.document.activeElement = field

  assert.equal(app.morph(field), false)
})

// ------------------------------------------------------------ telling the app about typing

test("every new page tells the app it holds no typing yet, which clears what an earlier page said", () => {
  assert.deepEqual(page().typingReports(), [false])
})

test("the page tells the app once it holds typing the user hasn't sent, and once it no longer does", () => {
  const app = page()
  const field = control()
  const form = { elements: [field] }

  app.edit(field)
  app.edit(field)
  app.submit({ success: true, formSubmission: { isSafe: false } }, form)

  assert.deepEqual(app.typingReports(), [false, true, false])
})

test("values the page's own scripts set are not typing", () => {
  const app = page()

  app.edit(control(), false)

  assert.deepEqual(app.typingReports(), [false])
})

test("a ticked box or chosen option keeps the page from refreshing, but is not typing that keeps the page", () => {
  const app = page()
  const box = control({ type: "checkbox" })
  const choice = control({ type: "select-one", tag: "select" })
  app.controls.push(box, choice)

  app.edit(box)
  app.edit(choice)
  app.later()
  app.shown()

  assert.deepEqual(app.typingReports(), [false])
  assert.equal(app.refreshed(), 0)
})

// Each on a fresh page: typing is only reported when it changes, so a second field would add nothing.
for (const type of ["date", "time", "datetime-local", "month", "week"]) {
  test(`a ${type} the user picked is typing, as a booking form's dates are`, () => {
    const app = page()

    app.edit(control({ type }))

    assert.deepEqual(app.typingReports(), [false, true])
  })
}

test("text in a textarea is typing", () => {
  const app = page()

  app.edit(control({ type: "textarea", tag: "textarea" }))

  assert.deepEqual(app.typingReports(), [false, true])
})

test("a new page load clears the typing the app was told about", () => {
  const app = page()
  app.edit(control())

  app.load()

  assert.deepEqual(app.typingReports(), [false, true, false])
})

test("a typed field taken off the page, as when a dialog closes, stops holding the page once it is shown again", () => {
  const app = page()
  const field = control()
  app.edit(field)
  field.isConnected = false

  app.shown()

  assert.deepEqual(app.typingReports(), [false, true, false])
})

// ------------------------------------------------------------ a refresh other visits overtake

test("a visit to somewhere else while a refresh is on its way ends the refresh", () => {
  const app = page({ metas: MORPH })
  app.later()
  app.shown()
  app.visit(INBOX)
  assert.equal(app.window.PagePool.refreshEnded.calls.length, 0, "the refresh's own visit")

  app.visit(`${INBOX}?week=2`)

  assert.equal(app.window.PagePool.refreshEnded.calls.length, 1)
  assert.equal(app.morph(control()), false, "and its morphs are the page's own again")
})

test("visits with no refresh on its way say nothing", () => {
  const app = page({ metas: MORPH })

  app.visit(`${INBOX}?week=2`)

  assert.equal(app.window.PagePool.refreshEnded.calls.length, 0)
})

// ------------------------------------------------------------ a refresh that fails

test("a refresh in place that fails ends, so the next load of the page is the user's own", () => {
  const app = page({ metas: MORPH })
  const field = control()
  app.later()
  app.shown()
  app.document.activeElement = field
  assert.equal(app.morph(field), true, "while the refresh is on its way, what the user is typing is kept")

  app.window.__pagePoolVisitFailed()

  assert.equal(app.morph(field), false, "the page's morphs are its own again")
})

test("a page that stands in for others, such as the offline page, tells the app nothing", () => {
  const app = page({ metas: { "page-pool-quiet": "" } })

  app.load()

  assert.equal(app.window.PagePool.pageLoaded.calls.length, 0)
})

// ------------------------------------------------------------ view transitions out of sight

function withViewTransitions() {
  const app = page()
  const own = () => "the browser's own"
  Object.setPrototypeOf(app.document, { startViewTransition: own })
  return { app, own }
}

test("a visit out of sight goes without view transitions until the page loads", () => {
  const { app, own } = withViewTransitions()

  app.window.__pagePoolSkipViewTransitions()
  assert.equal(app.document.startViewTransition, undefined)

  app.load()
  assert.equal(app.document.startViewTransition, own)
  assert.equal(Object.prototype.hasOwnProperty.call(app.document, "startViewTransition"), false)
})

test("view transitions come back after a while should the visit out of sight never load", () => {
  const { app, own } = withViewTransitions()
  app.window.__pagePoolSkipViewTransitions()

  app.wait(9999)
  assert.equal(app.document.startViewTransition, undefined)

  app.wait(1)
  assert.equal(app.document.startViewTransition, own)
})

test("a second visit out of sight before the first loads keeps one wait, and one load brings transitions back", () => {
  const { app, own } = withViewTransitions()
  app.window.__pagePoolSkipViewTransitions()
  app.wait(5000)

  app.window.__pagePoolSkipViewTransitions()
  app.wait(5000)

  assert.equal(app.document.startViewTransition, own, "back on the first visit's time")
  app.window.__pagePoolSkipViewTransitions()
  app.load()
  assert.equal(app.document.startViewTransition, own)
})

test("a browser without view transitions is left as it is", () => {
  const app = page()

  app.window.__pagePoolSkipViewTransitions()
  app.load()

  assert.equal("startViewTransition" in app.document, false)
})

test("a page tells the app the site's settings before saying it loaded", () => {
  const config = JSON.stringify({ scope: "/app/", sparePath: "/app/page_pool/spare" })
  const app = page({ metas: { "session-owner": "owner-a", "page-pool-config": config } })
  const order = []
  app.window.PagePool.configure = (json) => order.push(["configure", json])
  const pageLoaded = app.window.PagePool.pageLoaded
  app.window.PagePool.pageLoaded = (...args) => { order.push(["pageLoaded"]); pageLoaded(...args) }

  app.load()

  assert.deepEqual(order, [["configure", config], ["pageLoaded"]])
})

test("a page goes by the reload time the site set", () => {
  const app = page({ metas: { "session-owner": "owner-a", "page-pool-config": JSON.stringify({ reloadAfterMs: 5000 }) } })
  app.later(4000)
  app.shown()
  assert.equal(app.reloaded(), 0)

  app.later(2000)
  app.shown()

  assert.equal(app.reloaded(), 1)
})
