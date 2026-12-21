# frozen_string_literal: true

require "test_helper"

class HelperTest < ActionDispatch::IntegrationTest
  include PagePoolTestHelpers

  teardown { HotwirePagePool.reset_config! }

  test "the config tag carries the settings the app needs" do
    HotwirePagePool.configure do |config|
      config.scope = "app"
      config.sign_in_paths = ["/login/token/"]
    end

    get "/app/tab", headers: app_headers
    settings = JSON.parse(CGI.unescapeHTML(meta("page-pool-config")))

    assert_equal 2, settings["contract"]
    assert_equal "/app/", settings["scope"]
    assert_equal "/app/page_pool/spare", settings["sparePath"], "found inside a named scope"
    assert_equal ["/login/token/"], settings["signInPaths"]
    assert_equal 15_000, settings["refreshInPlaceAfterMs"]
    assert_equal 30_000, settings["reloadAfterMs"]
  end

  test "the session owner comes from the config" do
    HotwirePagePool.configure { |config| config.session_owner = ->(_controller) { "42" } }

    get "/app/tab", headers: app_headers

    assert_equal "42", meta("session-owner")
  end

  test "pages to load ahead are listed only while the pool is on" do
    HotwirePagePool.configure { |config| config.preload_paths = ->(_controller) { ["/app/a", "/app/b"] } }

    get "/app/tab", headers: app_headers
    assert_equal "/app/a /app/b", meta("page-pool-preload")

    HotwirePagePool.configure { |config| config.enabled = ->(_controller) { false } }
    get "/app/tab", headers: app_headers
    assert_nil meta("page-pool-preload")
  end

  test "with nothing to load ahead, no list is drawn" do
    get "/app/tab", headers: app_headers

    assert_nil meta("page-pool-preload")
  end


  test "without a session owner set, each session gets its own owner, which signing in or out changes" do
    post "/app/sign_in", params: { user_id: 1 }
    get "/app/tab", headers: app_headers
    first = meta("session-owner")
    get "/app/tab", headers: app_headers
    assert_equal first, meta("session-owner"), "the same session keeps its owner"

    post "/app/sign_in", params: { user_id: 2 }
    get "/app/tab", headers: app_headers
    assert_not_equal first, meta("session-owner"), "signing in as someone else"

    second = meta("session-owner")
    post "/app/sign_out"
    get "/app/tab", headers: app_headers
    assert_not_equal second, meta("session-owner"), "signing out"
  end

  test "the session owner never shows the session's id" do
    post "/app/sign_in", params: { user_id: 1 }
    get "/app/tab", headers: app_headers

    assert_not_includes meta("session-owner"), session.id.to_s
    assert_match(/\A\h{32}\z/, meta("session-owner"))
  end
end
