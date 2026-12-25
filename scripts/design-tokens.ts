import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { compileStyle } from 'vue/compiler-sfc'

export interface Token {
  name: string
  value: string
  scope: string
  media?: string
  file: string
  line?: number
}

const FILE = 'app/assets/tokens.css'

/** Every token as it is written, so aliases and theme overrides stay visible. */
export const designTokens = (): Token[] => {
  const source = readFileSync(new URL(`../${FILE}`, import.meta.url), 'utf8')
  const { rawResult, errors } = compileStyle({ filename: FILE, id: 'tokens', source })
  if (!rawResult || errors.length) throw new Error(`Could not read ${FILE}: ${errors.join('\n')}`)

  const tokens: Token[] = []
  rawResult.root.walkDecls(/^--(?:tt|ds)-/, decl => {
    const rule = decl.parent
    if (rule?.type !== 'rule') return
    const wrapper = rule.parent
    tokens.push({
      name: decl.prop,
      value: decl.value,
      scope: (rule as unknown as { selector: string }).selector,
      ...(wrapper?.type === 'atrule' ? { media: (wrapper as unknown as { params: string }).params } : {}),
      file: FILE,
      line: decl.source?.start?.line,
    })
  })
  return tokens
}

// npm run tokens <word>
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const word = process.argv[2]?.toLowerCase() ?? ''
  const matches = designTokens().filter(({ name, value }) => `${name} ${value}`.toLowerCase().includes(word))
  for (const { name, value, scope, media, file, line } of matches) {
    const short = value.length > 90 ? `${value.slice(0, 90)}…` : value
    const where = [scope === ':root' ? '' : scope, media ? `@media ${media}` : ''].filter(Boolean).join(' ')
    console.log(`${name}: ${short}${where ? `  [${where}]` : ''}  ${file}:${line}`)
  }
  if (matches.length === 0) console.log(`No token matches "${word}".`)
}
