import { PAGE_POOL_SHOWN } from "./page_pool.js"

function pageNonce() {
  return document.querySelector('meta[name="csp-nonce"]')?.content || null
}

function heldNonce(script) {
  return script.nonce || script.getAttribute("nonce") || ""
}

export function startHeldScriptsWhenShown() {
  document.addEventListener(PAGE_POOL_SHOWN, () => {
    const nonce = pageNonce()
    document.querySelectorAll("template[data-page-pool-start-when-shown]").forEach((template) => {
      template.remove()
      template.content.querySelectorAll("script").forEach((held) => {
        if (nonce && heldNonce(held) !== nonce) return
        const script = document.createElement("script")
        if (nonce) script.nonce = nonce
        script.textContent = held.textContent
        document.body.appendChild(script)
      })
    })
  })
}
