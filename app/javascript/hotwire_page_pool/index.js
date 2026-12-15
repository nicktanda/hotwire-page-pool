import { startHeldScriptsWhenShown } from "./start_when_shown.js"
import { restLiveUpdatesWhileHidden } from "./rest_live_updates_while_hidden.js"
import { markFramesRefreshingAfterMorphs } from "./quiet_frame_refreshes.js"

export * from "./page_pool.js"
export { startHeldScriptsWhenShown, restLiveUpdatesWhileHidden, markFramesRefreshingAfterMorphs }
export { default as FrameMorphController } from "./frame_morph_controller.js"

export function startPagePool(options = {}) {
  startHeldScriptsWhenShown()
  restLiveUpdatesWhileHidden(options)
  markFramesRefreshingAfterMorphs()
}
