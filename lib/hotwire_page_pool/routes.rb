# frozen_string_literal: true

module HotwirePagePool
  # Adds the spare page route with `hotwire_page_pool` in config/routes.rb, inside whatever scope it's drawn in.
  module Routes
    def hotwire_page_pool(path: "page_pool/spare")
      get path, to: "hotwire_page_pool/spare#show", as: :page_pool_spare
      HotwirePagePool.spare_path = "/#{[@scope[:path], path].compact.join("/")}".squeeze("/")
    end
  end
end
