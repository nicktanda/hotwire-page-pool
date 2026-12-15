# frozen_string_literal: true

require "test_helper"

class ControllerTest < ActionDispatch::IntegrationTest
  include PagePoolTestHelpers

  teardown { HotwirePagePool.reset_config! }

  test "an app that says page-pool: 2 gets the pool's tags" do
    get "/app/tab", headers: app_headers

    assert_equal "true", meta("page-pool-enabled")
    assert_not_nil meta("session-owner")
    assert_not_nil meta("page-pool-config")
  end

  test "a browser gets none of the pool's tags" do
    get "/app/tab"

    assert_nil meta("page-pool-enabled")
    assert_nil meta("session-owner")
  end

  test "an app below the minimum contract gets none of the pool's tags" do
    HotwirePagePool.configure { |config| config.minimum_contract = 3 }

    get "/app/tab", headers: app_headers

    assert_nil meta("session-owner")
  end

  test "the contract header counts when the user agent doesn't carry the token" do
    get "/app/tab", headers: { "X-Page-Pool-Contract" => "2" }

    assert_equal "true", meta("page-pool-enabled")
  end

  test "a request without the user agent or header is still the app once the session remembers it" do
    get "/app/tab", headers: app_headers
    get "/app/tab"

    assert_equal "true", meta("page-pool-enabled")
  end

  test "switched off for the request, the app gets its markers but not page-pool-enabled" do
    HotwirePagePool.configure { |config| config.enabled = ->(_controller) { false } }

    get "/app/tab", headers: app_headers

    assert_nil meta("page-pool-enabled")
    assert_not_nil meta("session-owner")
  end

  test "a page loaded ahead leaves a waiting notice for the page on screen" do
    post "/app/tab", headers: app_headers

    get "/app/tab", headers: loaded_ahead_headers
    get "/app/tab", headers: app_headers
    assert_includes response.body, "Saved"
  end

  test "a form sent from a page loaded ahead still saves the session, so its notice reaches the next page" do
    post "/app/tab", headers: loaded_ahead_headers
    follow_redirect!(headers: app_headers)

    assert_includes response.body, "Saved"
  end

  test "pages are kept apart from the same page loaded ahead by any cache" do
    get "/app/tab", headers: app_headers

    assert_includes response.headers["Vary"].to_s.split(", "), "X-Page-Pool"
  end

  test "the Vary header can be switched off" do
    HotwirePagePool.configure { |config| config.vary_header = false }

    get "/app/tab", headers: app_headers

    assert_not_includes response.headers["Vary"].to_s, "X-Page-Pool"
  end

  test "another app that also says page-pool is left to the host, when the config narrows the app" do
    HotwirePagePool.configure { |config| config.app = ->(controller) { !controller.request.user_agent.to_s.include?("OtherApp") } }

    get "/app/tab", headers: { "User-Agent" => "OtherApp; page-pool: 2" }

    assert_nil meta("session-owner")
    assert_nil meta("page-pool-config")
  end

  test "a page that stands in for others says nothing to the pool" do
    TabsController.class_eval { private def page_pool_stand_in? = true }

    get "/app/tab", headers: app_headers

    assert_response :success
    assert_includes response.body, '<meta name="page-pool-quiet"'
    assert_nil meta("session-owner")
  ensure
    TabsController.class_eval { remove_method :page_pool_stand_in? }
  end
end
