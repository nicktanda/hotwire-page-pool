# frozen_string_literal: true

require "test_helper"

class AppContractTest < ActiveSupport::TestCase
  test "reads the version from the user agent" do
    assert_equal 2, HotwirePagePool::AppContract.from(user_agent: "Hotwire Native iOS; page-pool: 2", header: nil)
  end

  test "falls back to the header" do
    assert_equal 2, HotwirePagePool::AppContract.from(user_agent: "Mozilla/5.0", header: "2")
  end

  test "is zero for a browser" do
    assert_equal 0, HotwirePagePool::AppContract.from(user_agent: "Mozilla/5.0", header: nil)
  end

  test "ignores a header that isn't a number" do
    assert_equal 0, HotwirePagePool::AppContract.from(user_agent: nil, header: "2; drop")
  end
end
