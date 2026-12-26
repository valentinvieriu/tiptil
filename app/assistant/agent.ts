import { ToolLoopAgent, isStepCount, pruneMessages } from 'ai'
import { createOllama } from 'ai-sdk-ollama/browser'
import type { NamingTask } from '~/composables/useNaming'
import type { SearchSession } from '~/composables/useSearchSession'
import { ASSISTANT_CONTEXT_TOKENS, MAX_ASSISTANT_STEPS } from '~/config/appConfig'
import { requestedNames } from '~/utils/domainInput'
import { createAssistantTools } from './tools'

const instructions = (
  limit?: number,
) => `You find names for the visitor of tiptil, a page that checks which domain names are still free. The visitor typed something in the search field. This is one search, not a conversation: never ask a question. If something is unclear, choose the most likely meaning.

How you work:
- Think of ${limit ? `exactly ${limit}` : '8 to 10'} names that fit, in different styles, and do not build more than two of them on the same word. Good names are short, easy to say, and easy to spell after hearing them once.
- The visitor reads your thoughts while waiting. Keep them short: one or two sentences about what matters, then the names. Do not count letters or words.
- Call compare_names with all of them in one call, each with a reason of a few words. The page shows every name with a free ending.
- Real words and obvious compounds are almost always taken with .com. Prefer invented words, unusual blends and rare words.
- ${limit ? `The visitor wants ${limit} suggestions. Try replacements only once, and only for names without a free or unsure ending. Stop when you have ${limit} choices, or after two rounds even if there are fewer.` : 'If fewer than 4 names have a free ending, try once or twice more with new names in another style.'}
- Speak only about the names from this request. Leave earlier suggestions out of your answer.
- Then answer in one or two short sentences: which name is your favourite, and why. The page shows the names already, so do not list them.

What you must not get wrong:
- You do not know which domains are free. Only a tool result tells you. Never call a domain free without one.
- "free" from DNS means likely free. No tool knows prices.
- Use the endings below. Give other endings only when the visitor asks for them.
- When the visitor asks about one certain name, use check_domains. It shows that name in full.
- Use verify_with_registry only when the visitor asks to be sure, and save_domains only when the visitor asks to save. The visitor may have to agree on the page first. If they say no, accept it.

Answer in the language of the visitor, as plain text.`

/** What is on the page now, so the model does not suggest a name twice. */
const describePage = (session: SearchSession): string => {
  const shown = session.sheet.labels.value
  return [
    `Endings to compare with: ${session.sheet.firstEndings().join(', ')}.`,
    shown.length ? `On the page already, do not suggest again: ${shown.slice(0, 80).join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

const count = (value: unknown, one: string): string => {
  const length = Array.isArray(value) ? value.length : 0
  return `${length} ${length === 1 ? one : `${one}s`}`
}

/** What a tool call does, in the words of the page. */
export const describeStep = (tool: string, input: unknown): string => {
  const { names, name, domains } = (input ?? {}) as Record<string, unknown>
  switch (tool) {
    case 'compare_names':
      return `Checking ${count(names, 'name')}.`
    case 'check_domains':
      return typeof name === 'string' ? `Checking ${name}.` : 'Checking a name.'
    case 'verify_with_registry':
      return `Asking the registries about ${count(domains, 'domain')}.`
    case 'save_domains':
      return `Saving ${count(domains, 'domain')}.`
    default:
      return 'Reading the results.'
  }
}

/**
 * Runs the model in the visitor's own Ollama for one search. It works through
 * the page's tools, in this tab. Throws when the model cannot be reached.
 */
export const suggestNames = async (
  session: SearchSession,
  { block, group, task, signal }: NamingTask,
): Promise<void> => {
  const { run } = block
  if (!run) return
  const { url, model, thinks } = session.settings.assistant.value
  const ollama = createOllama({ baseURL: url })
  const limit = block.like ? undefined : requestedNames(block.text)
  const agent = new ToolLoopAgent({
    // A model that cannot think rejects the option, so it is left out then.
    model: ollama(model, { ...(thinks ? { think: true } : {}), options: { num_ctx: ASSISTANT_CONTEXT_TOKENS } }),
    instructions: `${instructions(limit)}\n\nOn the page now:\n${describePage(session)}`,
    tools: createAssistantTools(session, { block, group }, limit),
    stopWhen: isStepCount(MAX_ASSISTANT_STEPS),
    // Leave room for an answer even if the model keeps trying to replace taken names.
    prepareStep: ({ messages, stepNumber, steps }) => {
      const rounds = steps.filter(step => step.toolCalls.some(call => call.toolName === 'compare_names')).length
      const finish = stepNumber === MAX_ASSISTANT_STEPS - 1 || (limit && rounds >= 2)
      return {
        messages: pruneMessages({ messages, reasoning: 'before-last-message' }),
        ...(finish ? { activeTools: [] } : {}),
      }
    },
  })

  const { stream } = await agent.stream({ prompt: task, abortSignal: signal })
  for await (const part of stream) {
    if (signal.aborted) return
    switch (part.type) {
      case 'start-step':
        // Only what it says after its last tool call is the answer.
        run.answer = ''
        run.phase = 'thinking'
        break
      case 'reasoning-start':
        if (run.thoughts) run.thoughts += '\n\n'
        break
      case 'reasoning-delta':
        run.thoughts += part.text
        break
      case 'text-delta':
        run.answer += part.text
        break
      case 'tool-call':
        run.phase = 'checking'
        run.step = describeStep(part.toolName, part.input)
        break
      case 'tool-result':
        // Reading the answers can take a large model longer than the check did.
        run.phase = 'thinking'
        break
      case 'error':
        throw part.error
    }
  }
}
