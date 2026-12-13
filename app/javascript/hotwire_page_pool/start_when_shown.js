import { PAGE_POOL_SHOWN } from "./page_pool.js"

export function startHeldScriptsWhenShown() {
  document.addEventListener(PAGE_POOL_SHOWN, () => {
    document.querySelectorAll("template[data-page-pool-start-when-shown]").forEach((template) => {
      template.remove()
      template.content.querySelectorAll("script").forEach((held) => {
        const script = document.createElement("script")
        if (held.nonce) script.nonce = held.nonce
        script.textContent = held.textContent
        document.body.appendChild(script)
      })
    })
  })
}
