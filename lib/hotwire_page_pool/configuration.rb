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
      :ignored_query_params

    def initialize
      @app = ->(_controller) { true }
      @enabled = ->(_controller) { true }
      @session_owner = ->(_controller) { "" }
      @preload_paths = ->(_controller) { [] }
      @scope = "/"
      @spare_parent_controller = "ApplicationController"
      @sign_in_paths = []
      @ignored_query_params = []
    end

    def for_app(spare_path:)
      {
        contract: CONTRACT,
        scope: normalised_scope,
        sparePath: spare_path,
        signInPaths: Array(sign_in_paths),
        ignoredQueryParams: Array(ignored_query_params),
        refreshInPlaceAfterMs: REFRESH_IN_PLACE_AFTER_MS,
        reloadAfterMs: RELOAD_AFTER_MS,
        restLiveUpdatesAfterMs: REST_LIVE_UPDATES_AFTER_MS,
      }
    end

    def normalised_scope
      path = "/#{scope.to_s.delete_prefix("/")}"
      path.end_with?("/") ? path : "#{path}/"
    end
  end
end
