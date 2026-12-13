# frozen_string_literal: true

module HotwirePagePool
  # The empty page the app keeps a web view started on, so a new page is a visit in a running web view.
  class SpareController < HotwirePagePool.config.spare_parent_controller.constantize
    include HotwirePagePool::Controller unless include?(HotwirePagePool::Controller)

    def show; end

    private

    def page_pool_spare?
      true
    end
  end
end
