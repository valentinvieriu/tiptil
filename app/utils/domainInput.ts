/**
 * Accept what people paste: "https://www.Lumen.ai/pricing" becomes the label
 * "lumen" plus the suffix ".ai". Shared by the form and the URL reader, so a
 * link and a typed name are read the same way.
 */
export const parseDomainInput = (raw: string) => {
  let value = raw.trim().toLowerCase()
  const original = value
  value = value
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./, '')
    .replace(/\.+$/, '')

  const dot = value.indexOf('.')
  const label = dot === -1 ? value : value.slice(0, dot)
  const suffix = dot === -1 ? '' : value.slice(dot)

  return { label, suffix, rewritten: label !== original }
}
