import { nextTick } from 'vue'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Scrolls to an element and moves focus there. Used in place of #links, because
 * the address's fragment holds the search.
 */
export const jumpTo = async (id: string, block: ScrollLogicalPosition = 'start'): Promise<boolean> => {
  await nextTick()
  const element = document.getElementById(id)
  if (!element) return false
  if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1')
  element.scrollIntoView({ block, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  element.focus({ preventScroll: true })
  return true
}
