# AGENTS.md

Instructions for coding agents. Most of this file is for an agent adding the page pool to someone else's app. The last section is for an agent working on this repository.

The page pool has three parts, released together:

| Part | Repository | Agent instructions |
|---|---|---|
| Rails gem and page JavaScript | [nicktanda/hotwire-page-pool](https://github.com/nicktanda/hotwire-page-pool) | this file |
| Android library | [nicktanda/hotwire-page-pool-android](https://github.com/nicktanda/hotwire-page-pool-android) | its [AGENTS.md](https://github.com/nicktanda/hotwire-page-pool-android/blob/main/AGENTS.md) |
| iOS package | [nicktanda/hotwire-page-pool-ios](https://github.com/nicktanda/hotwire-page-pool-ios) | its [AGENTS.md](https://github.com/nicktanda/hotwire-page-pool-ios/blob/main/AGENTS.md) |

Set up the Rails app first. The apps read every setting from the pages the Rails app serves, so they do nothing until the site is set up.

## Adding the page pool to a Rails app

### Before you start

Check these, and stop and ask the person if any is false:

- The app uses Turbo (`turbo-rails`) and serves the pages its Hotwire Native app shows.
- You know the path those pages live under, such as `/app` or `/mobile`. This is the scope.
- You know which controller those pages inherit from, and which layout they use.

### 1. Install

Add the gem and its page JavaScript:

```ruby
# Gemfile
gem "hotwire-page-pool", github: "nicktanda/hotwire-page-pool"
```

```sh
bundle install
yarn add hotwire-page-pool@github:nicktanda/hotwire-page-pool   # or npm install
```

The page JavaScript is several ES modules, so the app needs a JavaScript bundler (esbuild, webpack, Vite and so on). Importmap isn't supported yet: stop and tell the person if the app only uses importmap.

### 2. Run the generator

```sh
bin/rails generate hotwire_page_pool:install --scope=/app --controller=AppController --layout=app/views/layouts/app.html.erb
```

Leave out `--controller` when the pages inherit from `ApplicationController`, and `--layout` when they use `application.html.erb`. The generator:

- writes `config/initializers/hotwire_page_pool.rb` with `scope` and `enabled`
- adds `include HotwirePagePool::Controller` to the controller
- adds `hotwire_page_pool` to `config/routes.rb`, which draws the spare page's route
- adds `<%= page_pool_tags %>` to the layout's `<head>`

Then check what it did:

- The `hotwire_page_pool` route must sit inside the same scope as the app's pages, for example inside `scope "app" do … end`. Move it there if it landed at the top of `routes.rb`.
- If the controller calls `clear_helpers`, the include must come after it, or the `page_pool` helper is cleared.
- If the generator said it skipped the layout, add `<%= page_pool_tags %>` to the `<head>` by hand. A HAML layout needs `= page_pool_tags`.

### 3. Fill in the config

Open `config/initializers/hotwire_page_pool.rb`. `scope` and `enabled` are all most apps need. Add others only for the reasons below:

| Setting | Add it when |
|---|---|
| `enabled` | The pool should be behind a feature flag. The lambda gets the controller. |
| `preload_paths` | The app has tabs that are safe to load before anyone sees them: no side effects, nothing marked read. Return their paths. |
| `spare_parent_controller` | The pages' controller isn't `ApplicationController`. The generator sets it when you pass `--controller`. |
| `sign_in_paths` | Some paths sign a person in from a link, such as a magic link or a token. List their path prefixes. |
| `session_owner` | Someone can become another user without a new Rails session, such as by impersonating or switching account. Return a string that changes when they do. Without it, the gem uses a fingerprint of the Rails session. |
| `app` | Another app also sends `page-pool` to this site, and only some requests are this app's. Return true for this app's requests. |

The lambdas get the controller. If a lambda needs the signed-in user and a controller might make `current_user` private, call `controller.view_context.current_user` instead.

Changes to this file need a server restart.

### 4. Start the page JavaScript

In the JavaScript entry the app's pages load:

```js
import { startPagePool, FrameMorphController } from "hotwire-page-pool"

startPagePool()
application.register("frame-morph", FrameMorphController)   // your Stimulus application
```

Then put `data-controller="frame-morph"` on the layout's `<body>`, alongside any controllers already there. If the app already has a Stimulus controller called `frame-morph`, replace its file's contents with `export { FrameMorphController as default } from "hotwire-page-pool"`.

The layout's `<head>` also needs `turbo_refresh_method_tag :morph` and `turbo_refresh_scroll_tag :preserve`.

### 5. Keep refreshing frames from flickering

Search the app's CSS and views for styles that react to a busy frame: `[busy]`, `[aria-busy]`, `aria-busy=true` in Tailwind classes. Add `:not([data-refreshing])` to each, so a frame reloading behind a refresh keeps showing its content:

```css
turbo-frame[busy]:not([data-refreshing]) { opacity: 0.6; }
```

```erb
class: "[&[aria-busy=true]:not([data-refreshing])_.skeleton]:block"
```

### 6. Mark the pages

Go through the app's pages and add one marker to each page's `<head>` where it applies, for example with `content_for :head`:

| Marker | Pages |
|---|---|
| `page_pool_skip_tag` | Forms, multi-step flows, confirmation steps: anything that must start fresh each time. |
| `page_pool_refresh_in_place_tag` | Pages without a form whose content can be refreshed in place: lists, dashboards, inboxes. |
| `page_pool_scope_tag(path)` | A page whose in-page tabs, filters or date steps change its address. Pass the address they all share. |

A page with no marker is kept and reloaded when it's been away 30 seconds. That's safe, but slower than refreshing in place.

### 7. Keep pages loaded out of sight from acting as if seen

The app loads the spare page and preloaded tabs without anyone looking. Find code that records that someone looked at something, and skip it for those requests:

- controller callbacks that mark things read, record activity or send analytics: add `unless: -> { page_pool.out_of_sight? }`
- scripts that start on load and do the same: wrap them in `<%= page_pool_start_when_shown do %> … <% end %>`, with `nonce: true` on the script
- Stimulus controllers that do it on `connect`: check `isOutOfSight()` and `loadingAhead()` from `hotwire-page-pool`, and wait with `onShownAgain(callback)`
- a plain `fetch` made from a page: add the `X-Page-Pool: ahead` header when `loadingAhead()` is true

Flash messages need nothing: the gem leaves the session alone for pages loaded out of sight.

### 8. Check it

1. Request a page with an app's user agent and look at the tags:

   ```sh
   curl -s -A "Hotwire Native Android; page-pool: 2" -b "<a signed-in session cookie>" https://<host>/app | grep -E 'page-pool|session-owner'
   ```

   Expect `session-owner`, `page-pool-config` and, when `enabled` is true, `page-pool-enabled`.
2. Request the same page with a browser's user agent. Expect none of those tags.
3. Request the spare page, `/<scope>/page_pool/spare`, signed in with the app's user agent. Expect a blank page in the app's layout with `<meta name="page-pool" content="skip">`.
4. Write tests for the same three things in the app's own test style.

Then set up the apps with the Android and iOS instructions.

### When something doesn't work

| What you see | Why, and the fix |
|---|---|
| No `page-pool-config` tag for the app | The request didn't carry `page-pool: 2`, or `config.app` returned false, or the layout isn't the one with `page_pool_tags`. |
| Some pages get the tags and others don't | Those pages use another layout or controller. Add the tags and the include there too. |
| A page errors with `private method 'current_user'` | A config lambda calls `controller.current_user`. Use `controller.view_context.current_user`. |
| Requests through the app's service worker lose the app | Android strips the user agent from service worker requests. The gem remembers the app's contract in the session, but a custom `config.app` that reads the user agent has to remember its answer in the session too. |
| Frames flash their skeletons when a kept page comes back | A busy style is missing `:not([data-refreshing])`, or the `frame-morph` controller isn't on `<body>`. |
| The page JavaScript fails to load | The package must include every file under `app/javascript/hotwire_page_pool/`. Reinstall it, and check the bundler resolves `hotwire-page-pool` to that folder's `index.js`. |

## Working on this repository

- Tests: `bundle exec rake test` for the gem, and `node --test native-scripts/test/*.test.mjs` for the page scripts.
- `native-scripts/page-pool.js` and `page-pool-navigation.js` are the one copy both native packages bundle. After changing them, the native repositories copy a release with `bin/sync-page-scripts <version>`.
- `PROTOCOL.md` is the contract between the site, the page scripts and the apps. A change an older part would misread raises `CONTRACT` in `lib/hotwire_page_pool/version.rb` and needs releases of all three parts.
- Keep settings out of the config unless an app genuinely differs: built-in behaviour beats a setting.
