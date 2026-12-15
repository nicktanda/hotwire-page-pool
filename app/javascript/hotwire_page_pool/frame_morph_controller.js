import { Controller } from "@hotwired/stimulus"
import { FrameElement } from "@hotwired/turbo"

export default class extends Controller {
  connect() {
    this.loadingSinceMorphStarted = new WeakSet()
    this.listeners = {
      "turbo:before-render": this.startMorph.bind(this),
      "turbo:before-fetch-request": this.noteFrameLoading.bind(this),
      "turbo:before-morph-element": this.keepLoadedFrames.bind(this),
      "turbo:morph": this.loadStrandedFrames.bind(this),
    }
    Object.entries(this.listeners).forEach(([name, listener]) => addEventListener(name, listener))
  }

  disconnect() {
    Object.entries(this.listeners).forEach(([name, listener]) => removeEventListener(name, listener))
  }

  startMorph() {
    this.loadingSinceMorphStarted = new WeakSet()
  }

  noteFrameLoading(event) {
    if (event.target instanceof FrameElement) this.loadingSinceMorphStarted.add(event.target)
  }

  keepLoadedFrames(event) {
    const frame = event.target
    const next = event.detail.newElement
    if (!(frame instanceof FrameElement) || !frame.hasAttribute("complete")) return
    if (!(next instanceof Element) || next.nodeName !== "TURBO-FRAME" || next.id !== frame.id) return

    const src = frame.getAttribute("src")
    const nextSrc = next.getAttribute("src")
    if (!src || !nextSrc) return
    const sameSrc = new URL(src, document.baseURI).href === new URL(nextSrc, document.baseURI).href
    if (sameSrc ? frame.getAttribute("refresh") === "morph" : !frame.hasAttribute("data-frame-morph-keep-src")) return

    event.preventDefault()
    this.loadingSinceMorphStarted.add(frame)
    frame.dataset.refreshing = ""
    frame.reload()
  }

  loadStrandedFrames(event) {
    const root = event.detail?.currentElement || document
    for (const frame of root.querySelectorAll("turbo-frame[src]:not([complete]):not([busy]):not([disabled])")) {
      if (
        frame instanceof FrameElement &&
        frame.getAttribute("loading") !== "lazy" &&
        !this.loadingSinceMorphStarted.has(frame)
      ) {
        frame.reload()
      }
    }
    this.loadingSinceMorphStarted = new WeakSet()
  }
}
