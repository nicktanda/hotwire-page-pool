# hotwire-page-pool

Instant navigation for Hotwire Native apps.

A Hotwire Native app normally shows every page in one web view, so each tap throws away the page you just left and loads the next one from scratch. The page pool keeps several pages alive, each in its own web view. On a tap it shows a page it already has, or visits the new one in a web view that's already running. It also loads the pages you're likely to want next while the app is quiet, and keeps the pages it holds up to date when they come back on screen. Anything it can't help with falls back to an ordinary Hotwire Native load.

There are three packages, released together:

| Package | For | Repository |
|---|---|---|
| `hotwire-page-pool` (gem and npm) | your Rails app | this one |
| `hotwire-page-pool-android` | your Hotwire Native Android app | [nicktanda/hotwire-page-pool-android](https://github.com/nicktanda/hotwire-page-pool-android) |
| `hotwire-page-pool-ios` | your Hotwire Native iOS app | [nicktanda/hotwire-page-pool-ios](https://github.com/nicktanda/hotwire-page-pool-ios) |

All settings live in one file in your Rails app. The native apps have nothing to configure: they read their settings from your pages.

## Rails

```ruby
# Gemfile
gem "hotwire-page-pool"
```

```sh
bin/rails generate hotwire_page_pool:install --scope=/app
```

The generator:

- writes `config/initializers/hotwire_page_pool.rb`, with every option in one place
- includes `HotwirePagePool::Controller` in `ApplicationController`
- adds `hotwire_page_pool` to your routes, which serves the spare page
- adds `<%= page_pool_tags %>` to your layout's `<head>`

### Configuration

The generated `config/initializers/hotwire_page_pool.rb` has the two settings most apps need:

| Setting | What it is |
|---|---|
| `scope` | The path your app's pages live under. |
| `enabled` | Whether the pool is on for a request, for a feature flag or a gradual rollout. |

Add any of these when you need them:

| Setting | What it is |
|---|---|
| `session_owner` | Whose session a page shows. By default a fingerprint of the Rails session, so signing in or out, which starts a new session, lets go of the old session's pages. Set it when someone can change who they are without a new session, such as by impersonating another user. |
| `preload_paths` | Pages the app loads ahead while it's quiet, such as your tabs. Each must be safe to load unseen. |
| `spare_parent_controller` | The controller the spare page inherits from, for its layout and sign-in. Defaults to `ApplicationController`. |
| `sign_in_paths` | Paths that sign a person in. The app lets every page go before following one, and never logs one. |
| `app` | Which requests come from your app, when another app also sends `page-pool` to your site. |

Everything else is built in: kept pages refresh in place after 15 seconds away (reload after 30), hidden pages rest their live updates after 30 seconds, and pages loaded out of sight leave the session alone.

Then start the page JavaScript, and register the `frame-morph` controller on your `<body>`:

```js
import { startPagePool, FrameMorphController } from "hotwire-page-pool"

startPagePool()
Stimulus.register("frame-morph", FrameMorphController)
```

### Marking pages

| Helper | Use it on |
|---|---|
| `page_pool_skip_tag` | Forms and one-off steps that must start fresh. The app doesn't keep them once left. |
| `page_pool_refresh_in_place_tag` | Pages without a form that are safe to update in place. They refresh with a Turbo morph instead of a reload. |
| `page_pool_scope_tag(path)` | A page that owns the addresses under it, such as in-page tabs or filters. |

Put them in the page's `<head>`, for example with `content_for :head`.

### The `page_pool` object

Controllers and views get `page_pool`, which answers for the current request: `page_pool.app?` (an app with the pool), `page_pool.enabled?`, `page_pool.loaded_ahead?`, `page_pool.spare?`, `page_pool.out_of_sight?`, `page_pool.session_owner` and `page_pool.preload_paths`. A page that stands in for others, such as a service worker's offline page, defines `page_pool_stand_in?` in its controller to return true.

If another app also sends `page-pool` to your site, narrow the gem to yours with `config.app`.

### Pages loaded out of sight

The app loads the spare page and pages ahead without anyone looking. These requests carry `X-Page-Pool: ahead`. For them, the gem leaves the session and any waiting notice alone, and adds `Vary: X-Page-Pool`. Your own code should skip anything that means "someone looked at this":

```ruby
before_action :mark_notifications_read, unless: -> { page_pool.out_of_sight? }
```

Wrap scripts that should only start once the page is seen:

```erb
<%= page_pool_start_when_shown do %>
  <script>startChatWidget()</script>
<% end %>
```

When your layout has `<%= csp_meta_tag %>`, only held scripts carrying the page's nonce run, so injected markup can't use the template to start a script. Give held scripts `nonce: true`.

In JavaScript, check `pagePoolOn()`, `isOutOfSight()` and `loadingAhead()` before acting on `connect`, and wait with `onShownAgain(callback)`. A plain `fetch` made by a page loading ahead must add the `X-Page-Pool: ahead` header itself.

### Frames reloading behind a refresh

When a kept page refreshes itself in place, Turbo morphs the fresh page in and then reloads each frame marked `refresh="morph"`, and `frame-morph` reloads the frames it kept. Those frames are marked `data-refreshing` until they have drawn, so they keep showing what they had. Leave them out of any busy or loading style, or the page flickers to its skeletons each time it refreshes:

```css
turbo-frame[busy]:not([data-refreshing]) { opacity: 0.6; }
```

```erb
<%= turbo_frame_tag "messages", src: messages_path, refresh: "morph",
      class: "[&[aria-busy=true]:not([data-refreshing])_.skeleton]:block" do %>
```

### Telling other pages something changed

Kept pages refresh when they come back on screen if they've been away a while. To refresh them sooner after a change they show, call `pagePoolChanged()`. After a change to how every page looks, such as dark mode, call `pagePoolLookChanged()`, but only when the setting actually changed.

## Android and iOS

See the `hotwire-page-pool-android` and `hotwire-page-pool-ios` repositories. Each needs only Hotwire Native and one line of setup.

## How the parts talk

[PROTOCOL.md](PROTOCOL.md) is the contract between the site, the page scripts and the apps: the user agent token, headers, meta tags, events and page globals.

## Development

```sh
bundle install
bundle exec rake test        # the gem
node --test native-scripts/test/*.test.mjs   # the page scripts the apps inject
```

The page scripts in `native-scripts/` are the single source both native packages bundle. Each native package copies a released version and checks in CI that its copy matches.

## Licence

MIT
