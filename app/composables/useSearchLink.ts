import { onMounted, onUnmounted, watch, type Ref } from 'vue'
import {
  URL_PARAM_KEYS,
  buildUrlHash,
  isStateHash,
  parseUrlRequest,
  readUrlParams,
  type UrlRequest,
} from '~/utils/urlState'

type LinkState = Parameters<typeof buildUrlHash>[0]

/**
 * Keeps the search and the address bar in step. A search can be opened from a
 * link such as #name=lumen&groups=popular, and the address follows the search,
 * so any search can be shared. Format: utils/urlState.ts and public/llms.txt.
 */
export const useSearchLink = (state: Ref<LinkState | null>, open: (request: UrlRequest) => void) => {
  let isReady = false
  let lastWritten = ''
  let writeTimer: ReturnType<typeof setTimeout> | undefined

  const write = (hash: string) => {
    lastWritten = hash
    if (location.hash === hash) return
    try {
      // Keep the router's history state; replace, so typing in the result
      // filter does not pile up history entries.
      history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`)
    } catch {
      // Safari limits how often the URL can change; the next write catches up.
    }
  }

  watch(
    () => state.value && buildUrlHash(state.value),
    hash => {
      if (!hash || !isReady) return
      clearTimeout(writeTimer)
      writeTimer = setTimeout(() => write(hash), 250)
    },
  )

  const read = () => {
    // Plain anchors such as #saved are navigation, not a new search.
    if (!isStateHash(location.hash) || location.hash === lastWritten) return
    lastWritten = location.hash
    open(parseUrlRequest(readUrlParams(location.hash, '')))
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
