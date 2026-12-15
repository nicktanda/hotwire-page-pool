const markRefreshing = () => {
  document.querySelectorAll('turbo-frame[refresh="morph"]').forEach((frame) => {
    frame.dataset.refreshing = ""
  })
}

const clearRefreshing = ({ target }) => {
  if (target.localName === "turbo-frame") delete target.dataset.refreshing
}

export function markFramesRefreshingAfterMorphs() {
  document.addEventListener("turbo:morph", markRefreshing)
  document.addEventListener("turbo:frame-render", clearRefreshing)
  document.addEventListener("turbo:frame-load", clearRefreshing)
  document.addEventListener("turbo:fetch-request-error", clearRefreshing)
}
