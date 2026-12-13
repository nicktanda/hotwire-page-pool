# frozen_string_literal: true

module HotwirePagePool
  # Tells a controller whether the request came from an app with the page pool, and whether it was loaded out of sight.
  module Controller
    extend ActiveSupport::Concern

    included do
      before_action :remember_page_pool_contract
      before_action :leave_session_as_it_was_out_of_sight
      after_action :vary_by_page_pool_header

      helper_method :page_pool_app?,
        :page_pool_contract,
        :page_pool_enabled?,
        :page_pool_loaded_ahead?,
        :page_pool_spare?,
        :page_pool_out_of_sight?,
        :page_pool_quiet?,
        :page_pool_stand_in?,
        :page_pool_session_owner,
        :page_pool_preload_paths
    end

    private

    def page_pool_contract
      @page_pool_contract ||= begin
        contract = AppContract.from(user_agent: request.user_agent, header: request.headers[CONTRACT_HEADER])
        contract = session[CONTRACT_SESSION_KEY].to_i if contract.zero? && HotwirePagePool.config.remember_contract_in_session
        contract
      end
    end

    def page_pool_app?
      page_pool_contract >= HotwirePagePool.config.minimum_contract
    end

    def page_pool_enabled?
      page_pool_app? && HotwirePagePool.config.enabled.call(self) == true
    end

    def page_pool_session_owner
      HotwirePagePool.config.session_owner.call(self).to_s
    end

    def page_pool_preload_paths
      return [] unless page_pool_enabled?

      Array(HotwirePagePool.config.preload_paths.call(self)).map(&:to_s).compact_blank
    end

    def page_pool_loaded_ahead?
      request.headers[HEADER] == LOADED_AHEAD
    end

    def page_pool_spare?
      false
    end

    def page_pool_stand_in?
      false
    end

    def page_pool_quiet?
      page_pool_app? && page_pool_stand_in?
    end

    def page_pool_out_of_sight?
      page_pool_loaded_ahead? || page_pool_spare? || page_pool_quiet?
    end

    def remember_page_pool_contract
      return unless HotwirePagePool.config.remember_contract_in_session

      from_request = AppContract.from(user_agent: request.user_agent, header: request.headers[CONTRACT_HEADER])
      return if from_request.zero? || session[CONTRACT_SESSION_KEY] == from_request
      return if page_pool_out_of_sight?

      session[CONTRACT_SESSION_KEY] = from_request
    end

    def leave_session_as_it_was_out_of_sight
      return unless HotwirePagePool.config.leave_session_untouched_out_of_sight && page_pool_out_of_sight?
      return unless request.get? || request.head?

      if protect_against_forgery? && session[:_csrf_token].blank?
        flash.keep
        return
      end

      request.session_options[:skip] = true
    end

    def vary_by_page_pool_header
      return unless HotwirePagePool.config.vary_header && request.format.html?

      vary = response.headers["Vary"].to_s.split(",").map(&:strip).compact_blank
      response.headers["Vary"] = (vary | [HEADER]).join(", ")
    end
  end
end
