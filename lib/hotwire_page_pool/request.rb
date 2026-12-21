# frozen_string_literal: true

module HotwirePagePool
  # What the page pool knows about one request: whether it came from an app with the pool, and whether it was
  # loaded out of sight. Controllers and views reach it as `page_pool`.
  class Request
    def initialize(controller)
      @controller = controller
    end

    def contract
      @contract ||= begin
        from_request = contract_from_request
        from_request.zero? ? session[CONTRACT_SESSION_KEY].to_i : from_request
      end
    end

    def contract_from_request
      AppContract.from(user_agent: request.user_agent, header: request.headers[CONTRACT_HEADER])
    end

    def app?
      contract >= CONTRACT && config.app.call(@controller) == true
    end

    def enabled?
      app? && config.enabled.call(@controller) == true
    end

    def session_owner
      return config.session_owner.call(@controller).to_s if config.session_owner

      session_fingerprint
    end

    def preload_paths
      return [] unless enabled?

      Array(config.preload_paths.call(@controller)).map(&:to_s).reject(&:empty?)
    end

    def loaded_ahead?
      request.headers[HEADER] == LOADED_AHEAD
    end

    def spare?
      @controller.is_a?(HotwirePagePool::SpareController)
    end

    def stand_in?
      @controller.respond_to?(:page_pool_stand_in?, true) && @controller.send(:page_pool_stand_in?) == true
    end

    def quiet?
      app? && stand_in?
    end

    def out_of_sight?
      loaded_ahead? || spare? || quiet?
    end

    private

    def session_fingerprint
      id = session.id.to_s
      return "" if id.empty?

      OpenSSL::HMAC.hexdigest("SHA256", Rails.application.secret_key_base, id)[0, 32]
    end

    def request = @controller.request

    def session = @controller.session

    def config = HotwirePagePool.config
  end
end
