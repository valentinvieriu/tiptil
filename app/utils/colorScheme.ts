import { createColorScheme, createLocalStorage } from '@ui-sdk/core'

// Follows the system until the visitor chooses. app.vue puts the choice on
// <html data-color-scheme>, before the first paint.
export const colorScheme = createColorScheme({ global: true, storage: createLocalStorage('tiptil:theme') })
