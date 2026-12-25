import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { addPluginTemplate } from 'nuxt/kit'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  devtools: { enabled: true },

  // The page is written to .output/public at build time and served as a plain
  // file (see wrangler.toml), so no server code of ours sees a search.
  nitro: {
    preset: 'static',
    // The fallback for single-page apps. Served at /200, it would answer an
    // unknown path with a success status.
    prerender: { ignore: ['/200.html'] },
  },
  experimental: {
    // Write the "not found" page as real HTML, not as an empty app shell.
    prerenderErrorPages: true,
    // Keep the page's data in the HTML; by default a prerendered page waits
    // for a second request before it becomes interactive.
    payloadExtraction: 'client',
  },

  hooks: {
    // By default the browser fetches every file that the page might import later.
    // Here that is the AI code and the agent bridge, which most visitors never use.
    'build:manifest': manifest => {
      Object.values(manifest).forEach(file => (file.prefetch = false))
    },
    // Let browsers keep the hashed files for a year. One rule per file, because
    // Cloudflare applies a /_nuxt/* rule to its 404s as well: a browser that asks
    // for a new file while a deploy is still spreading would keep that 404 for a
    // year. Everything without a rule (HTML, llms.txt, icons) is revalidated.
    'nitro:build:public-assets': nitro => {
      const { publicDir } = nitro.options.output
      const rules = readdirSync(join(publicDir, '_nuxt'), { withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(({ name }) => `/_nuxt/${name}\n  Cache-Control: public, max-age=31536000, immutable\n`)
      writeFileSync(join(publicDir, '_headers'), rules.join(''))
    },
  },

  modules: [
    '@nuxtjs/tailwindcss',
    // Imports the UI SDK's parts (Button, Combobox, …) into templates by name.
    '@ui-sdk/vue',
    // On a page marked as prerendered, Nuxt sets the address to a bare / until the
    // page has mounted, and index.vue reads the search from the address on mount:
    // no #name= or ?name= link would start (nuxt/nuxt#36916). The mark is only
    // needed by pages that render from their query, so leave it out.
    (_options, nuxt) => {
      addPluginTemplate({
        filename: 'keep-address.server.mjs',
        getContents: () => `import { defineNuxtPlugin } from '#app'
export default defineNuxtPlugin(nuxtApp => {
  nuxtApp.hook('app:rendered', ({ ssrContext }) => {
    delete ssrContext.payload.prerenderedAt
  })
})
`,
      })
      // This leans on Nuxt internals, so stop the build when an update changes them.
      nuxt.hook('nitro:build:public-assets', nitro => {
        const router = new URL('pages/runtime/plugins/router.js', import.meta.resolve('nuxt'))
        const page = readFileSync(join(nitro.options.output.publicDir, 'index.html'), 'utf8')
        const markDecides = readFileSync(fileURLToPath(router), 'utf8').includes(
          'const hasDeferredRoute = import.meta.client && nuxtApp.isHydrating && nuxtApp.payload.prerenderedAt && ',
        )
        if (!markDecides || !page.includes('__NUXT_DATA__') || page.includes('prerenderedAt')) {
          throw new Error(
            'Nuxt changed how a prerendered page starts, so #name= and ?name= links may no longer run. ' +
              'Check both in a browser on the built page, then update the keep-address plugin in nuxt.config.ts.',
          )
        }
      })
    },
  ],

  // Nuxt's generated tsconfig covers app/ only; the tests import from it.
  typescript: { tsConfig: { include: ['../tests/**/*.ts'] } },

  // Fonts are bundled, never fetched from a font CDN, so a page view reveals
  // nothing to third parties.
  css: [
    // First, because it sets the order of the cascade layers.
    '@ui-sdk/core/layer.css',
    // Archivo's width axis gives the catalog both voices from one family:
    // condensed black caps for halls and codes, normal width for reading.
    '@fontsource-variable/archivo/wdth.css',
    '@fontsource-variable/red-hat-mono/wght.css',
    '~/assets/tokens.css',
    '~/assets/shared.css',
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
            'See which endings of a name are still free. Your browser asks DNS directly: no account, no tracking, and no domain shop’s search box.',
        },
        // The surface in tokens.css. A <meta> cannot read a CSS variable.
        { name: 'theme-color', content: '#e5e1d7', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#1a1917', media: '(prefers-color-scheme: dark)' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/tiptil-icon.svg' },
      ],
      script: [
        // Before there was a choice for "system", a dark theme was saved as "night".
        // The script of <Preferences> in app.vue reads the value right after this.
        {
          innerHTML:
            "try{if(localStorage.getItem('tiptil:theme')==='night')localStorage.setItem('tiptil:theme','dark')}catch(e){}",
        },
      ],
    },
  },
})
