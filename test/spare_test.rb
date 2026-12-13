# frozen_string_literal: true

require "test_helper"

class SpareTest < ActionDispatch::IntegrationTest
  include PagePoolTestHelpers

  test "the spare page is served at the route and marked not to keep" do
    get "/app/page_pool/spare", headers: app_headers

    assert_response :success
    assert_equal "skip", meta("page-pool")
  end

  test "the spare page leaves a waiting notice for the page on screen" do
    post "/app/tab", headers: app_headers
    get "/app/page_pool/spare", headers: app_headers
    get "/app/tab", headers: app_headers

    assert_includes response.body, "Saved"
  end
end
