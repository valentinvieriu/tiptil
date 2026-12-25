import { globSync, readFileSync } from 'node:fs'
import { expect, test } from 'vite-plus/test'
import { designTokens } from '../scripts/design-tokens'

const root = new URL('../', import.meta.url)
const read = (file: string) => readFileSync(new URL(file, root), 'utf8')
const references = (text: string) => text.match(/(?<=var\(\s*)--(?:tt|ds)-[\w-]+/g) ?? []

const TOKENS = 'app/assets/tokens.css'
const tokens = designTokens()
const base = new Map(tokens.filter(({ scope }) => scope === ':root').map(({ name, value }) => [name, value]))
const styles = globSync('app/**/*.{css,vue}', { cwd: root })
  .map(file => file.replaceAll('\\', '/'))
  .map(file => ({ file, text: read(file) }))

test('every token resolves, and none is declared for nothing', () => {
  const resolve = (name: string, path: string[]) => {
    const value = base.get(name)
    if (value === undefined || path.includes(name)) throw new Error([...path, name].join(' → '))
    references(value).forEach(target => resolve(target, [...path, name]))
  }
  tokens.forEach(({ name }) => resolve(name, []))

  const used = new Set(styles.flatMap(({ text }) => references(text)))
  expect([...base.keys()].filter(name => !used.has(name))).toEqual([])
})

test('components use declared roles, never the palette or a colour of their own', () => {
  const wrong = styles
    .filter(({ file }) => file !== TOKENS)
    .flatMap(({ file, text }) => {
      const css = file.endsWith('.vue') ? (text.match(/<style[^>]*>[\s\S]*?<\/style>/g) ?? []).join('\n') : text
      return [
        ...references(text).filter(name => name.startsWith('--tt-') || !base.has(name)),
        ...(css.match(/#[\da-f]{3,8}\b(?=[^{}]*;)|\b(?:rgb|hsl|oklch|light-dark)\(/gi) ?? []),
      ].map(name => `${file}: ${name}`)
    })
  expect(wrong).toEqual([])
})

test('the browser bar has the colour of the page', () => {
  const config = read('nuxt.config.ts')
  for (const name of ['--tt-newsprint', '--tt-night-newsprint']) {
    expect(config).toContain(`name: 'theme-color', content: '${base.get(name)}'`)
  }
})

test('DESIGN.md names real tokens and shared classes', () => {
  const brief = read('DESIGN.md')
  const classes = new Set(read('app/assets/shared.css').match(/\.[a-z][\w-]*/g))
  const names = [...brief.matchAll(/`(--(?:tt|ds)-[\w-]+)`/g)].map(([, name]) => name!)
  const shared = [...brief.matchAll(/`(\.[a-z][\w-]*)`/g)].map(([, name]) => name!)

  expect(names.length).toBeGreaterThan(0)
  expect(names.filter(name => !base.has(name))).toEqual([])
  expect(shared.filter(name => !classes.has(name))).toEqual([])
})
