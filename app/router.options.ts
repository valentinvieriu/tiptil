import type { RouterConfig } from '@nuxt/schema'
import { isStateHash } from '~/utils/urlState'

// A search link's fragment (#name=lumen&tlds=com) is not an element id, so it
// must not be handed to the router as a scroll target. Plain anchors such as
// #why-trust still scroll, honouring scroll-margin-top like Nuxt's default.
export default <RouterConfig>{
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (!to.hash || isStateHash(to.hash)) return false
    let top = 0
    try {
      const element = document.querySelector(to.hash)
      if (element) top = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0
    } catch {
      // Not a valid selector; scroll to it as the router can.
    }
    return { el: to.hash, top }
  },
}
