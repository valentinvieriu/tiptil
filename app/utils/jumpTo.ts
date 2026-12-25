import { nextTick } from 'vue'

const getBehavior = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

/**
 * Scrolls to an element and moves focus there. Used in place of #links, because
 * the address's fragment holds the search.
 */
export const jumpTo = async (id: string, block: ScrollLogicalPosition = 'start'): Promise<boolean> => {
  await nextTick()
  const element = document.getElementById(id)
  if (!element) return false
  if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1')
  element.scrollIntoView({ block, behavior: getBehavior() })
  element.focus({ preventScroll: true })
  return true
}

/** Scrolls just far enough to show an element. The focus stays where it is. */
export const reveal = async (id: string) => {
  await nextTick()
  document.getElementById(id)?.scrollIntoView({ block: 'nearest', behavior: getBehavior() })
}
