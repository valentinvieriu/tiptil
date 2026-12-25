export interface AnswerPart {
  text: string
  isName: boolean
}

/** Splits what the AI model wrote, so that the names on the page stand out, with their endings. Markdown marks go. */
export const splitAnswer = (answer: string, names: string[]): AnswerPart[] => {
  const text = answer.replace(/[*`_#]+/g, '').trim()
  if (!text || names.length === 0) return text ? [{ text, isName: false }] : []

  // The longest first, so that "lumenhq" is not found as "lumen".
  const wanted = [...names].sort((a, b) => b.length - a.length).join('|')
  return text
    .split(new RegExp(`(?<![a-z0-9-])((?:${wanted})(?:\\.[a-z]{2,}){0,2})(?![a-z0-9-])`, 'gi'))
    .map((part, index) => ({ text: part, isName: index % 2 === 1 }))
    .filter(part => part.text)
}
