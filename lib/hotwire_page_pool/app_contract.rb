# frozen_string_literal: true

module HotwirePagePool
  # The page pool contract an app says it speaks, from its user agent or the header its page scripts send.
  module AppContract
    USER_AGENT_PATTERN = /page-pool: (\d+)/

    def self.from(user_agent:, header:)
      from_user_agent = user_agent.to_s[USER_AGENT_PATTERN, 1].to_i
      return from_user_agent if from_user_agent.positive?

      header.to_s[/\A\d+\z/].to_i
    end
  end
end
