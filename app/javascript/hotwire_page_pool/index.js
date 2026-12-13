import { startHeldScriptsWhenShown } from "./start_when_shown.js"
import { restLiveUpdatesWhileHidden } from "./rest_live_updates_while_hidden.js"

export * from "./page_pool.js"
export { startHeldScriptsWhenShown, restLiveUpdatesWhileHidden }
export { default as FrameMorphController } from "./frame_morph_controller.js"

export function startPagePool(options = {}) {
  startHeldScriptsWhenShown()
  restLiveUpdatesWhileHidden(options)
}
