# frozen_string_literal: true

require "rails/engine"
require "hotwire_page_pool/request"
require "hotwire_page_pool/controller"
require "hotwire_page_pool/helper"
require "hotwire_page_pool/routes"

module HotwirePagePool
  # Hooks the page pool into a Rails app.
  class Engine < ::Rails::Engine
    initializer "hotwire_page_pool.routes" do
      ActionDispatch::Routing::Mapper.include(HotwirePagePool::Routes)
    end

    initializer "hotwire_page_pool.helper" do
      ActiveSupport.on_load(:action_view) { include HotwirePagePool::Helper }
    end

    initializer "hotwire_page_pool.assets" do |app|
      app.config.assets.paths << root.join("app/javascript") if app.config.respond_to?(:assets)
    end

    initializer "hotwire_page_pool.importmap", before: "importmap" do |app|
      app.config.importmap.paths << root.join("config/importmap.rb") if app.config.respond_to?(:importmap)
    end
  end
end
