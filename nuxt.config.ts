// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  devtools: { enabled: true },

  nitro: {
    preset: './cloudflare-preset',
  },

  modules: ['nitro-cloudflare-dev', '@nuxtjs/tailwindcss'],

  // Nuxt's generated tsconfig covers app/ only; the tests import from it.
  typescript: { tsConfig: { include: ['../tests/**/*.ts'] } },

  // Fonts are bundled, never fetched from a font CDN, so a page view reveals
  // nothing to third parties.
  css: [
    // Archivo's width axis gives the catalog both voices from one family:
    // condensed black caps for halls and codes, normal width for reading.
    '@fontsource-variable/archivo/wdth.css',
    '@fontsource-variable/red-hat-mono/wght.css',
  ],

  app: {
    head: {
      title: 'Tiptil - Check which domain names are free, in private',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { charset: 'utf-8' },
        {
          name: 'description',
          content:
            'See which endings of a name are still free. The checks run in your browser, so no registrar sees your search.',
        },
        { name: 'theme-color', content: '#e5e1d7', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#1a1917', media: '(prefers-color-scheme: dark)' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/tiptil-icon.svg' },
      ],
      script: [
        // Pick the edition before first paint: a saved choice wins, otherwise
        // follow the system, so the page never flashes the wrong paper.
        {
          innerHTML:
            "try{var t=localStorage.getItem('tiptil:theme');if(t==='night'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('night')}catch(e){}",
        },
      ],
    },
  },
})
