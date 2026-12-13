# The page pool protocol

Contract version: **2**

This is how the three parts of hotwire-page-pool talk to each other:

- the **site**: the Rails gem and its page JavaScript, in this repository
- the **page scripts**: `native-scripts/page-pool.js` and `page-pool-navigation.js`, written here and bundled by both native packages, which inject them into every page before the page's own scripts
- the **app**: `hotwire-page-pool-android` or `hotwire-page-pool-ios`

Each package states which contract version it speaks. A change that an older part would misread raises the version. The site only switches the pool on for an app whose version it supports (`minimum_contract` in the Rails config).

The pool only ever makes things faster. Anything one part doesn't understand, or can't do, falls back to an ordinary Hotwire Native load, so the worst case is the app without the pool.

## 1. The app tells the site it has the pool

The app adds a token to the user agent Hotwire Native sends:

```
page-pool: 2
```

The app only adds it when it can run scripts before the page's own (Android: `WebViewFeature.DOCUMENT_START_SCRIPT`). An app that can't never says it, and never gets the pool.

The page scripts also send the version on every request to the page's own origin, since a user agent doesn't always reach the site (for example a service worker's navigation):

| Header | Value | When |
|---|---|---|
| `X-Page-Pool-Contract` | the version | every same-origin request from a page with the scripts |
| `X-Page-Pool` | `ahead` | while the page is loading out of sight (`window.__pagePoolLoadingAhead === true`) |

Requests to any other origin are left alone.

## 2. The site switches the pool on and sets it up

The site renders these in the `<head>` of every page in the app's scope. All but `page-pool-enabled` are rendered for every app that says `page-pool: N`, whether or not the pool is on for this person, so pages behave the same either way.

| Meta | Content | Meaning |
|---|---|---|
| `page-pool-enabled` | `true` | Switch the pool on. Left out to switch it off. |
| `session-owner` | opaque string | Whose session the page shows. Pages from another owner are let go. |
| `page-pool-config` | JSON, below | Settings for the app. |
| `page-pool-preload` | space-separated paths | Pages the app may load ahead while quiet. Each must be safe to load unseen. Left out or empty: load nothing ahead. |

`page-pool-config`:

```json
{
  "contract": 2,
  "scope": "/mobile_app/",
  "sparePath": "/mobile_app/page_pool/spare",
  "signInPaths": ["/login/token/"],
  "ignoredQueryParams": ["locale"],
  "refreshInPlaceAfterMs": 15000,
  "reloadAfterMs": 30000,
  "restLiveUpdatesAfterMs": 30000
}
```

| Key | Meaning |
|---|---|
| `scope` | Pages under this path belong to the app. A page under it that Turbo loaded without `session-owner` came from a site without the pool (as after a rollback), and switches the pool off. |
| `sparePath` | An empty page the app keeps a web view started on, so a new page is a visit in a running web view. |
| `signInPaths` | Paths that sign a person in. The app lets every page go before following one, and never logs one in full. |
| `ignoredQueryParams` | Query parameters that don't make two addresses different pages. |
| `refreshInPlaceAfterMs` | How long a page marked `page-pool-refresh=morph` may be away before it refreshes in place when shown. |
| `reloadAfterMs` | How long any other page may be away before it reloads when shown. |
| `restLiveUpdatesAfterMs` | How long a hidden page keeps its live connection. Read by the site's own page JS, not the app. |

Unknown keys are ignored. A missing key takes the app's default.

The app reads the settings from the first page that switches the pool on, before the pool does anything. The pool is off until a page says `page-pool-enabled`, so the settings are always in hand by the time they're needed.

Only the app's own origin is trusted: the origin of the app's start URL, scheme, host and port. The app never injects the page scripts into, or takes calls from, any other origin or a frame. An http start URL is only for development against a local server.

## 3. Markers a page sets about itself

| Meta | Content | Meaning |
|---|---|---|
| `page-pool` | `skip` | Don't keep this page once the person leaves it. For forms and one-off steps. |
| `page-pool-refresh` | `morph` | Safe to refresh in place (a Turbo morph), keeping what's on screen and typed. |
| `page-pool-scope` | a path | Visits under this path stay inside this page, as for in-page tabs or filters. |
| `page-pool-quiet` | (present) | The page says nothing to the pool: it neither changes the session nor switches the pool off. For stand-in pages such as a service worker's offline page. |

`turbo-cache-control=no-cache` keeps its usual Turbo meaning.

## 4. What the site does for a page loaded out of sight

A request is **out of sight** when it carries `X-Page-Pool: ahead`, is for the spare page, or is for a quiet page. For such a request the site:

- leaves the session as it was on GET and HEAD, except to store a CSRF token the first time
- leaves any flash for the page the person is looking at
- adds `Vary: X-Page-Pool` to HTML responses, so caches keep the two apart
- runs no side effects that mean "the person looked at this" (marking things read, recording app use, analytics). The gem gives controllers `page_pool_out_of_sight?` for this.

Scripts that should only start once a person sees the page go inside `<template data-page-pool-start-when-shown>`, which the page JS runs on `page-pool:shown`.

## 5. Events and markers in the page

| Name | Kind | Sent by | Meaning |
|---|---|---|---|
| `page-pool:shown` | DOM event on `document` | page scripts | The page has come on screen for the first time after loading out of sight. |
| `page-pool:changed` | DOM event on `document` | the site's own JS | Something changed that other kept pages show. They refresh when next shown. |
| `page-pool:look-changed` | DOM event on `document` | the site's own JS | How every page looks changed (dark mode, language). The app lets hidden pages go. Only send it when the setting actually changed. |
| `data-live-updates-missed` | attribute on `<html>` | the site's page JS | The page closed its live connection while hidden. It counts as out of date when shown. |
| `page-pool-changed-at` | `localStorage` key | page scripts | When the last `page-pool:changed` happened, shared between pages. |

Hidden pages see `document.hidden === true` and get `visibilitychange`, as a background browser tab would. The site's page JS closes Action Cable after `rest_live_updates_after` hidden (straight away for a page loaded ahead), and reconnects when shown.

## 6. Page globals

Set by the page scripts:

| Global | Meaning |
|---|---|
| `__pagePoolInitialized` | `true` once `page-pool.js` runs in the page |
| `__pagePoolNavigationInitialized` | `true` once `page-pool-navigation.js` runs |
| `__pagePoolCanGoBack()` | `true` if back has somewhere to go, `false` if the pool decides back and there's nothing behind, `null` if the page's own history decides |
| `__pagePoolVisit(url, options)` | the pool's visit inside this page |
| `__pagePoolVisitFailed()` | the visit the page was making failed |
| `__pagePoolInvalidated` | the page asked for a full reload (stands in for Hotwire's `turboNative.pageInvalidated`) |

Called or set by the app:

| Global | Meaning |
|---|---|
| `__pagePoolLoadingAhead` | `true` while the page loads out of sight |
| `__pagePoolShown(firstShow)` | the page came on screen |
| `__pagePoolLeaving(bool)` | the page is being left for one loading behind it |
| `__pagePoolReloadTurnedDown()` | the app turned down the page's reload |
| `__pagePoolHistoryBack()` | step back in the page's own history |
| `__pagePoolSkipViewTransitions()` | skip view transitions until the next load |
| `__resetInPageSteps()` | forget in-page history steps |

## 7. Calls from the page to the app

The page scripts reach the app through `window.PagePool`, which each native package defines before the page's own scripts:

`scope` (the app's scope from `page-pool-config`, once known), `configure(json)` (hands the app the page's `page-pool-config`, before `pageLoaded`), `navigate`, `back`, `canGoBack`, `pageLoaded(owner, keep, enabled)`, `preload(paths)`, `pageSettled`, `typing`, `dataChanged`, `lookChanged`, `visitFailed`, `reloadPage`, `abandonLoad`, `cancelLoad`, `refreshingInPlace`, `refreshEnded`, `pageInvalidated`.

- Android carries them over a `@JavascriptInterface`. Each call carries a token that differs per web view and that only the package's own script holds. A call without it is ignored.
- iOS carries them over `webkit.messageHandlers.pagePool`. The app checks each message came from the top frame on the app's own origin over https, and not from a pop-up web view.

These are internal to the packages and can change within a contract version, as long as both native packages and the page scripts change together.

## 8. What it relies on in Turbo and Hotwire Native

These aren't promised upstream. Each package has a test that fails when the version it pins changes, until someone has checked these still hold:

- Turbo: `Turbo.session.view.snapshotCache.evict`, `Turbo.navigator.currentVisit.state`, `data-turbo-preview`, `turbo:before-fetch-request` handing over `fetchOptions.headers`, `turbo:before-fetch-response` and `turbo:fetch-request-error` firing on frames, and Turbo calling `turboNative.pageInvalidated`.
- Hotwire Native: `turboNative.visitLocationWithOptionsAndRestorationIdentifier`, and `turboNative.pageInvalidated` being replaceable.
