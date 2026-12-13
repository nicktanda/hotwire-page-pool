# frozen_string_literal: true

require_relative "lib/hotwire_page_pool/version"

Gem::Specification.new do |spec|
  spec.name = "hotwire-page-pool"
  spec.version = HotwirePagePool::VERSION
  spec.summary = "Instant navigation for Hotwire Native apps: the Rails side of the page pool."
  spec.description = "Keeps pages alive in several web views in a Hotwire Native app, loads pages ahead out of sight, and refreshes kept pages when they're shown again. This gem is the site's side: one config file, the controller and view helpers, the spare page and the page JavaScript."
  spec.authors = ["hotwire-page-pool authors"]
  spec.license = "MIT"
  spec.homepage = "https://github.com/hotwire-page-pool/hotwire-page-pool"
  spec.required_ruby_version = ">= 3.2"

  spec.files = Dir["{app,config,lib}/**/*", "LICENSE", "README.md", "PROTOCOL.md", "CHANGELOG.md"]
  spec.require_paths = ["lib"]

  spec.add_dependency "railties", ">= 7.1"
  spec.add_dependency "actionpack", ">= 7.1"
  spec.add_dependency "turbo-rails", ">= 2.0"

  spec.metadata["rubygems_mfa_required"] = "true"
end
