# frozen_string_literal: true

module HotwirePagePool
  # Adds the spare page route with `hotwire_page_pool` in config/routes.rb.
  module Routes
    def hotwire_page_pool(path: "page_pool/spare")
      get path, to: "hotwire_page_pool/spare#show", as: :page_pool_spare
    end
  end
end
