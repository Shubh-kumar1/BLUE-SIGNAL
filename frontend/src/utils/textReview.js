import patterns from './text_rules.json' with {type:'json'}

const rules = Object.fromEntries(Object.entries(patterns).map(([key, value]) => [key, new RegExp(value)]))

export function review(raw, probabilities) {
  const text = raw.normalize('NFC').toLowerCase().trim().replace(/^flood report\.\s*/, '')
  const last = text.split(rules.contrast).map(s => s?.trim()).filter(Boolean).at(-1) || text
  const cue = rules.active.test(last) && !rules.uncertain.test(last) ? 'positive' : ['unrelated', 'uncertain', 'positive', 'weather'].find(name => rules[name].test(last))
  if (!cue && last.split(/\s+/).length < 4 && /^[\x00-\x7F]*$/.test(last)) return probabilities
  const target = ({unrelated:2, uncertain:1, positive:0, weather:1})[cue] ?? 2
  const weight = cue ? 0.60 : 0.35
  return probabilities.map((p, i) => (1 - weight) * p + (target === i ? weight : 0))
}
