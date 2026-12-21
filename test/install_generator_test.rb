# frozen_string_literal: true

require "test_helper"
require "rails/generators/test_case"
require "generators/hotwire_page_pool/install/install_generator"

class InstallGeneratorTest < Rails::Generators::TestCase
  tests HotwirePagePool::Generators::InstallGenerator
  destination File.expand_path("../tmp/generator", __dir__)

  setup do
    prepare_destination
    mkdir_p File.join(destination_root, "app/controllers/pool")
    mkdir_p File.join(destination_root, "app/views/layouts")
    mkdir_p File.join(destination_root, "config")
    File.write(File.join(destination_root, "app/controllers/application_controller.rb"), "class ApplicationController < ActionController::Base\nend\n")
    File.write(File.join(destination_root, "app/controllers/pool/base_controller.rb"), "module Pool\n  class BaseController < ActionController::Base\n  end\nend\n")
    File.write(File.join(destination_root, "app/controllers/pool/compact_controller.rb"), "class Pool::CompactController < ActionController::Base\nend\n")
    File.write(File.join(destination_root, "app/views/layouts/application.html.erb"), "<html>\n  <head>\n  </head>\n</html>\n")
    File.write(File.join(destination_root, "config/routes.rb"), "Rails.application.routes.draw do\nend\n")
  end

  test "sets an app up with the pool in ApplicationController" do
    run_generator ["--scope=/app"]

    assert_file "config/initializers/hotwire_page_pool.rb", /config.scope = "\/app"/
    assert_file "config/initializers/hotwire_page_pool.rb" do |content|
      assert_no_match(/spare_parent_controller/, content)
    end
    assert_file "app/controllers/application_controller.rb", /include HotwirePagePool::Controller/
    assert_file "app/views/layouts/application.html.erb", /<%= page_pool_tags %>\n  <\/head>/
    assert_file "config/routes.rb", /hotwire_page_pool/
  end

  test "puts the pool in the controller and layout it's given" do
    run_generator ["--controller=Pool::BaseController", "--layout=app/views/layouts/missing.html.erb"]

    assert_file "app/controllers/pool/base_controller.rb", /class BaseController < ActionController::Base\n    include HotwirePagePool::Controller/
    assert_file "config/initializers/hotwire_page_pool.rb", /spare_parent_controller = "Pool::BaseController"/
    assert_file "app/controllers/application_controller.rb" do |content|
      assert_no_match(/HotwirePagePool/, content)
    end
  end

  test "finds a controller declared with its namespace on one line" do
    run_generator ["--controller=Pool::CompactController"]

    assert_file "app/controllers/pool/compact_controller.rb", /class Pool::CompactController < ActionController::Base\n  include HotwirePagePool::Controller/
  end
end
