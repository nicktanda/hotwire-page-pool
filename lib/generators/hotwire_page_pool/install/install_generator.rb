# frozen_string_literal: true

require "rails/generators"

module HotwirePagePool
  module Generators
    # Sets an app up for the page pool: the config file, the controller concern, the spare route and the layout tags.
    class InstallGenerator < Rails::Generators::Base
      source_root File.expand_path("templates", __dir__)

      class_option :scope, type: :string, default: "/", desc: "Path the app's pages live under"
      class_option :layout, type: :string, default: "app/views/layouts/application.html.erb"
      class_option :controller, type: :string, default: "ApplicationController", desc: "The controller the pages inherit from"

      def create_initializer
        template "hotwire_page_pool.rb.tt", "config/initializers/hotwire_page_pool.rb"
      end

      def include_controller_concern
        file = File.join("app/controllers", "#{controller.underscore}.rb")
        unless File.exist?(File.join(destination_root, file))
          say_status :skip, "Add include HotwirePagePool::Controller to #{controller}", :yellow
          return
        end

        class_line = /^(\s*)class (?:\w+::)*#{controller.demodulize}\b.*\n/
        indent = File.read(File.join(destination_root, file))[class_line, 1].to_s
        inject_into_file file, "#{indent}  include HotwirePagePool::Controller\n", after: class_line
      end

      def add_spare_route
        route "hotwire_page_pool"
      end

      def add_layout_tags
        layout = options[:layout]
        unless File.exist?(File.join(destination_root, layout))
          say_status :skip, "Add <%= page_pool_tags %> to your layout's <head>", :yellow
          return
        end

        inject_into_file layout, "    <%= page_pool_tags %>\n", before: %r{^\s*</head>}
      end

      private

      def scope
        options[:scope]
      end

      def controller
        options[:controller]
      end
    end
  end
end
