import { onMounted, ref } from 'vue'

const THEME_KEY = 'tiptil:theme'

/**
 * The dark theme follows the system unless a choice is remembered per device.
 * The head script in nuxt.config applies it before paint; this reads what that
 * script did and changes it.
 */
export const useTheme = () => {
  const isNight = ref(false)

  onMounted(() => {
    isNight.value = document.documentElement.classList.contains('night')
  })

  const setNight = (night: boolean) => {
    isNight.value = night
    document.documentElement.classList.toggle('night', night)
    try {
      localStorage.setItem(THEME_KEY, night ? 'night' : 'light')
    } catch {
      // The choice just won't persist.
    }
  }

  return { isNight, setNight }
}
