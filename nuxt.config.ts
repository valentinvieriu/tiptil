// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  devtools: { enabled: true },

  nitro: {
    preset: "./cloudflare-preset"
  },

  modules: ["nitro-cloudflare-dev", '@nuxtjs/tailwindcss'],

  // Fonts are bundled, never fetched from a font CDN, so a page view reveals
  // nothing to third parties.
  css: [
    '@fontsource/fanwood-text/400-italic.css',
    '@fontsource-variable/commissioner/flar.css',
    '@fontsource-variable/red-hat-mono/wght.css',
  ],

  app: {
    head: {
      title: 'Tiptil - Check domain names without tipping anyone off',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { charset: 'utf-8' },
        { name: 'description', content: 'See which endings of a name are still free. Checks run in your browser, so registrars never hear what you are considering.' },
        { name: 'theme-color', content: '#111720' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/tiptil-icon.svg' },
      ],
      script: [
        // Apply a saved "first light" choice before first paint, so the page
        // doesn't flash night first.
        { innerHTML: "try{if(localStorage.getItem('tiptil:theme')==='light')document.documentElement.classList.add('light')}catch(e){}" },
      ],
    },
  },
})
