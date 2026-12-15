# frozen_string_literal: true

module HotwirePagePool
  # Renders the meta tags that switch the page pool on, set it up, and mark a page.
  module Helper
    def page_pool_tags
      return "".html_safe unless page_pool.app?
      return tag.meta(name: "page-pool-quiet", content: "") if page_pool.stand_in?

      tags = [
        tag.meta(name: "session-owner", content: page_pool.session_owner),
        tag.meta(name: "page-pool-config", content: page_pool_config.to_json),
      ]
      tags << tag.meta(name: "page-pool-enabled", content: "true") if page_pool.enabled?
      tags << tag.meta(name: "page-pool-preload", content: page_pool.preload_paths.join(" ")) if page_pool.preload_paths.any?
      tags << page_pool_skip_tag if page_pool.spare?
      safe_join(tags, "\n")
    end

    def page_pool_skip_tag
      tag.meta(name: "page-pool", content: "skip")
    end

    def page_pool_refresh_in_place_tag
      tag.meta(name: "page-pool-refresh", content: "morph")
    end

    def page_pool_scope_tag(path)
      tag.meta(name: "page-pool-scope", content: path)
    end

    def page_pool_start_when_shown(&block)
      return capture(&block) unless page_pool.loaded_ahead?

      tag.template(capture(&block), data: { page_pool_start_when_shown: "" })
    end

    private

    def page_pool_config
      HotwirePagePool.config.for_app(spare_path: HotwirePagePool.spare_path)
    end
  end
end
