import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'

// Vite+ only: tests (`vp test`), linting, formatting and type checks
// (`vp check`). Nuxt runs its own Vite for dev and build and ignores this
// file, so app build settings belong under `vite` in nuxt.config.ts.
const app = fileURLToPath(new URL('./app', import.meta.url))

export default defineConfig({
  resolve: { alias: { '~': app } },
  test: {
    include: ['tests/**/*.test.ts'],
  },
  fmt: {
    semi: false,
    singleQuote: true,
    arrowParens: 'avoid',
    printWidth: 120,
    sortPackageJson: false,
    ignorePatterns: [
      '.agents/**',
      '.claude/**',
      '.codex/**',
      '.impeccable/**',
      'dist/**',
      'public/**',
      '**/*.md',
      'skills-lock.json',
      'worker-configuration.d.ts',
    ],
  },
  lint: {
    ignorePatterns: ['.agents/**', '.claude/**', '.codex/**', 'dist/**', 'worker-configuration.d.ts'],
    rules: {
      'vite-plus/prefer-vite-plus-imports': 'error',
      'vite-plus/vitest-matcher-types': 'error',
    },
    jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
    options: { typeAware: true, typeCheck: true },
  },
})
