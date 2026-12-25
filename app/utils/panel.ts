import { shallowRef } from 'vue'
import type { NamesBlock } from '~/composables/useNameSheet'

/**
 * What the side panel shows. It is the one place for details and choices that
 * would crowd the page. To add a view: name it here, and give it a title and a
 * component in components/PanelBody.vue.
 */
export type PanelView =
  | { name: 'settings' | 'how' | 'endings' }
  | { name: 'domain'; domain: string }
  | { name: 'thoughts'; block: NamesBlock }

export const panelView = shallowRef<PanelView | null>(null)

export const isPanelOpen = (view: PanelView): boolean => {
  const open = panelView.value
  if (open?.name === 'domain' && view.name === 'domain') return open.domain === view.domain
  if (open?.name === 'thoughts' && view.name === 'thoughts') return open.block.id === view.block.id
  return open?.name === view.name
}

export const openPanel = (view: PanelView) => {
  panelView.value = view
}

export const closePanel = () => {
  panelView.value = null
}

/** For a button that shows something in the panel: a second press closes it. */
export const togglePanel = (view: PanelView) => (isPanelOpen(view) ? closePanel() : openPanel(view))
