# frozen_string_literal: true

require "hotwire_page_pool/version"
require "hotwire_page_pool/configuration"
require "hotwire_page_pool/app_contract"
require "hotwire_page_pool/engine" if defined?(Rails::Engine)

module HotwirePagePool
  HEADER = "X-Page-Pool"
  CONTRACT_HEADER = "X-Page-Pool-Contract"
  LOADED_AHEAD = "ahead"
  CONTRACT_SESSION_KEY = :hotwire_page_pool_contract

  class << self
    attr_accessor :spare_path

    def config
      @config ||= Configuration.new
    end

    def configure
      yield config
    end

    def reset_config!
      @config = Configuration.new
    end
  end
end
