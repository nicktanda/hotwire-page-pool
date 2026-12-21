# frozen_string_literal: true

ENV["RAILS_ENV"] = "test"

require "rails"
require "action_controller/railtie"
require "action_view/railtie"
require "hotwire_page_pool"
require "minitest/autorun"

class DummyApp < Rails::Application
  config.root = File.expand_path("dummy", __dir__)
  config.eager_load = false
  config.hosts.clear
  config.secret_key_base = "test" * 16
  config.logger = Logger.new(nil)
  config.session_store :cookie_store, key: "_dummy_session"
  config.action_controller.allow_forgery_protection = false
end

DummyApp.initialize!

DummyApp.routes.draw do
  scope "app", as: :pages do
    hotwire_page_pool
    get "tab", to: "tabs#show"
    post "sign_in", to: "tabs#sign_in"
    post "sign_out", to: "tabs#sign_out"
    post "tab", to: "tabs#create"
  end
end

class ApplicationController < ActionController::Base
  include HotwirePagePool::Controller

  layout -> { "pages" }
  prepend_view_path File.expand_path("dummy/views", __dir__)
end

class TabsController < ApplicationController
  def show
    render html: helpers.safe_join([helpers.page_pool_tags, flash[:notice].to_s]), layout: false
  end

  def create
    redirect_to "/app/tab", notice: "Saved"
  end

  def sign_in
    reset_session
    session[:user_id] = params[:user_id]
    head :ok
  end

  def sign_out
    reset_session
    head :ok
  end
end

APP_USER_AGENT = "Mozilla/5.0 Hotwire Native Android; page-pool: 2"

module PagePoolTestHelpers
  def app_headers(extra = {})
    { "User-Agent" => APP_USER_AGENT }.merge(extra)
  end

  def loaded_ahead_headers
    app_headers("X-Page-Pool" => "ahead")
  end

  def meta(name)
    response.body[/<meta name="#{name}" content="([^"]*)"/, 1]
  end
end
