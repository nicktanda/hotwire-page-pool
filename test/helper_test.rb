# frozen_string_literal: true

require "test_helper"

class HelperTest < ActionDispatch::IntegrationTest
  include PagePoolTestHelpers

  teardown { HotwirePagePool.reset_config! }

  test "the config tag carries the settings the app needs" do
    HotwirePagePool.configure do |config|
      config.scope = "app"
      config.sign_in_paths = ["/login/token/"]
      config.ignored_query_params = ["locale"]
      config.refresh_in_place_after = 20
    end

    get "/app/tab", headers: app_headers
    settings = JSON.parse(CGI.unescapeHTML(meta("page-pool-config")))

    assert_equal 2, settings["contract"]
    assert_equal "/app/", settings["scope"]
    assert_equal "/app/page_pool/spare", settings["sparePath"], "found inside a named scope"
    assert_equal ["/login/token/"], settings["signInPaths"]
    assert_equal ["locale"], settings["ignoredQueryParams"]
    assert_equal 20_000, settings["refreshInPlaceAfterMs"]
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
end
