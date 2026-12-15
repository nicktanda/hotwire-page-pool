# frozen_string_literal: true

module HotwirePagePool
  class Configuration
    attr_accessor :app,
      :enabled,
      :session_owner,
      :preload_paths,
      :scope,
      :spare_parent_controller,
      :sign_in_paths,
      :ignored_query_params,
      :refresh_in_place_after,
      :reload_after,
      :rest_live_updates_after,
      :leave_session_untouched_out_of_sight,
      :vary_header,
      :minimum_contract,
      :remember_contract_in_session

    def initialize
      @app = ->(_controller) { true }
      @enabled = ->(_controller) { true }
      @session_owner = ->(_controller) { "" }
      @preload_paths = ->(_controller) { [] }
      @scope = "/"
      @spare_parent_controller = "ApplicationController"
      @sign_in_paths = []
      @ignored_query_params = []
      @refresh_in_place_after = 15
      @reload_after = 30
      @rest_live_updates_after = 30
      @leave_session_untouched_out_of_sight = true
      @vary_header = true
      @minimum_contract = CONTRACT
      @remember_contract_in_session = true
    end

    def for_app(spare_path:)
      {
        contract: CONTRACT,
        scope: normalised_scope,
        sparePath: spare_path,
        signInPaths: Array(sign_in_paths),
        ignoredQueryParams: Array(ignored_query_params),
        refreshInPlaceAfterMs: milliseconds(refresh_in_place_after),
        reloadAfterMs: milliseconds(reload_after),
        restLiveUpdatesAfterMs: milliseconds(rest_live_updates_after),
      }
    end

    def normalised_scope
      path = "/#{scope.to_s.delete_prefix("/")}"
      path.end_with?("/") ? path : "#{path}/"
    end

    private

    def milliseconds(duration)
      (duration.to_f * 1000).round
    end
  end
end
