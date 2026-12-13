# frozen_string_literal: true

pin "hotwire-page-pool", to: "hotwire_page_pool/index.js"
pin_all_from File.expand_path("../app/javascript/hotwire_page_pool", __dir__), under: "hotwire_page_pool", to: "hotwire_page_pool"
