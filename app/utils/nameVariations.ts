/** Simple variations of a name, for when it is taken. They need no AI model. */
export const getVariations = (label: string): string[] => {
  // A variation of a variation, such as "getlumenhq", helps nobody.
  const front = /^(get|try)/.test(label) ? [] : ['get', 'try']
  const behind = /(hq|-app|-co)$/.test(label) ? [] : ['hq', '-app', '-co']
  return [...front.map(word => word + label), ...behind.map(word => label + word)].filter(name => name.length <= 63)
}
