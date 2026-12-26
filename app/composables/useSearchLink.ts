import { onMounted, onUnmounted, watch, type Ref } from 'vue'
import {
  URL_PARAM_KEYS,
  buildUrlHash,
  isStateHash,
  parseUrlRequest,
  readUrlParams,
  type UrlRequest,
  type UrlView,
} from '~/utils/urlState'

export interface LinkState extends UrlView {
  // Changes with each search, and only then.
  search: number
}

/**
 * Keeps the last search and the address bar in step. A search can be opened from
 * a link such as #name=lumen&groups=popular, and the address follows the search,
 * so any search can be shared. Each search is a step in the browser's history,
 * so Back returns to the one before. Format: utils/urlState.ts and public/llms.txt.
 */
export const useSearchLink = (
  state: Ref<LinkState | null>,
  open: (request: UrlRequest) => void,
  invalid: Ref<boolean>,
) => {
  let isReady = false
  let lastWritten = ''
  // The search that the current history entry holds.
  let entry: number | undefined
  let writeTimer: ReturnType<typeof setTimeout> | undefined

  const write = (hash: string, search: number | undefined) => {
    // Keep an invalid link intact. Dropping its unsupported endings would
    // silently start a different search with the default endings on reload.
    if (invalid.value) return
    // The page without a search is no place to go back to, so the first one replaces it.
    const isNewEntry = isStateHash(location.hash) && search !== entry
    entry = search
    lastWritten = hash
    if (location.hash === hash) return
    const url = `${location.pathname}${location.search}${hash}`
    try {
      // Keeps the router's history state.
      if (isNewEntry) history.pushState(history.state, '', url)
      else history.replaceState(history.state, '', url)
    } catch {
      // Safari limits how often the URL can change; the next write catches up.
    }
  }

  watch(
    () => ({ hash: state.value ? buildUrlHash(state.value) : '', search: state.value?.search }),
    ({ hash, search }, before) => {
      if (!isReady || (hash === before.hash && search === before.search)) return
      clearTimeout(writeTimer)
      // A visitor who ticks off endings changes the address only once.
      writeTimer = setTimeout(() => write(hash, search), 250)
    },
  )

  const read = () => {
    // Plain anchors such as #why-trust are navigation, not a new search.
    if (!isStateHash(location.hash) || location.hash === lastWritten) return
    clearTimeout(writeTimer)
    lastWritten = location.hash
    open(parseUrlRequest(readUrlParams(location.hash, '')))
    // The address stands for this search already, whatever way it is written.
    entry = state.value?.search
  }

  // A ?query reached the server before this ran; move it into the fragment so
  // the name is not sent again on reload or when the link is shared.
  const moveQueryToHash = () => {
    const search = new URLSearchParams(location.search)
    const keys = URL_PARAM_KEYS.filter(key => search.has(key))
    if (keys.length === 0 || isStateHash(location.hash)) return

    const moved = new URLSearchParams()
    keys.forEach(key => search.getAll(key).forEach(value => moved.append(key, value)))
    keys.forEach(key => search.delete(key))
    const rest = search.toString()
    try {
      history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}#${moved.toString()}`)
    } catch {
      // Keep going with the parameters as they are.
    }
  }

  onMounted(() => {
    moveQueryToHash()
    read()
    isReady = true
    window.addEventListener('hashchange', read)
  })

  onUnmounted(() => {
    clearTimeout(writeTimer)
    window.removeEventListener('hashchange', read)
  })
}
