# frozen_string_literal: true

module HotwirePagePool
  # Gives a controller `page_pool`, and leaves the session and caches right for pages loaded out of sight.
  module Controller
    extend ActiveSupport::Concern

    included do
      before_action :remember_hotwire_page_pool_contract
      before_action :leave_session_alone_out_of_sight_for_hotwire_page_pool
      after_action :vary_by_hotwire_page_pool_header

      helper_method :page_pool
    end

    def page_pool
      @page_pool ||= HotwirePagePool::Request.new(self)
    end

    private

    def remember_hotwire_page_pool_contract
      return unless HotwirePagePool.config.remember_contract_in_session

      from_request = page_pool.contract_from_request
      return if from_request.zero? || session[CONTRACT_SESSION_KEY] == from_request
      return if page_pool.out_of_sight?

      session[CONTRACT_SESSION_KEY] = from_request
    end

    def leave_session_alone_out_of_sight_for_hotwire_page_pool
      return unless HotwirePagePool.config.leave_session_untouched_out_of_sight && page_pool.app? && page_pool.out_of_sight?
      return unless request.get? || request.head?

      if protect_against_forgery? && session[:_csrf_token].blank?
        flash.keep
        return
      end

      request.session_options[:skip] = true
    end

    def vary_by_hotwire_page_pool_header
      return unless HotwirePagePool.config.vary_header && request.format.html?

      vary = response.headers["Vary"].to_s.split(",").map(&:strip).reject(&:empty?)
      response.headers["Vary"] = (vary | [HEADER]).join(", ")
    end
  end
end
