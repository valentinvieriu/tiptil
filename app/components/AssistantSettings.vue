<template>
  <!-- The visitor decides where the AI model runs, so agents do not see these controls. -->
  <section aria-labelledby="setting-ai" class="ai" data-agent-hidden>
    <h3 id="setting-ai" class="tt-caps">Your own AI model</h3>
    <Field class="switch-row">
      <Switch class="switch" :checked="assistant.enabled" @checked-change="enabled => setAssistant({ enabled })">
        <SwitchThumb class="switch-thumb" />
      </Switch>
      <FieldLabel class="switch-label">Suggest names with my AI model</FieldLabel>
      <FieldDescription class="switch-note">
        Run <a href="https://ollama.com" target="_blank" rel="noopener noreferrer">Ollama</a> on this device with a
        local model that supports tools. Your description goes to the Ollama address you connect to. Your browser checks
        candidate domains through public DNS.
      </FieldDescription>
    </Field>

    <template v-if="assistant.enabled">
      <div ref="setup" class="fix">
        <p>Allow this site in Ollama’s CORS settings. If your browser asks, allow access to this device.</p>
        <PageNotice v-if="problem === 'refused'" tone="danger" role="alert">
          <strong>{{ PROBLEMS.refused.title }}</strong> {{ PROBLEMS.refused.body }}
        </PageNotice>
        <Collapsible v-model:open="showSetup">
          <CollapsibleTrigger class="tt-link">How to allow this site</CollapsibleTrigger>
          <CollapsiblePanel>
            <p>If you run Ollama in a terminal, stop it first. Then start it with this command.</p>
            <CopyLine label="Copy terminal command" :text="`OLLAMA_ORIGINS=&quot;${origin}&quot; ollama serve`" />
            <p>For the Mac app, run this in Terminal, then fully quit and reopen Ollama.</p>
            <CopyLine label="Copy Mac app command" :text="`launchctl setenv OLLAMA_ORIGINS &quot;${origin}&quot;`" />
            <p>
              On Windows or Linux,
              <a href="https://docs.ollama.com/faq" target="_blank" rel="noopener noreferrer">set OLLAMA_ORIGINS</a>
              to <code>{{ origin }}</code> and restart Ollama.
            </p>
            <p>Press Connect, then choose a model.</p>
          </CollapsiblePanel>
        </Collapsible>
      </div>
      <form class="connect" @submit.prevent="connect()">
        <Field class="address" :invalid="problem === 'bad-address' || undefined">
          <FieldLabel class="field-label tt-caps">Ollama address</FieldLabel>
          <Input
            v-model="address"
            class="tt-input mono"
            type="text"
            inputmode="url"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            :placeholder="DEFAULT_OLLAMA_URL"
          />
        </Field>
        <Button type="submit" class="tt-btn" :disabled="isConnecting" @click.prevent="connect()">
          <span v-if="isConnecting" class="tt-spinner" aria-hidden="true"></span>
          {{ isConnecting ? 'connecting' : 'connect' }}
        </Button>
      </form>

      <p v-if="!isElsewhere" class="small">On a phone, localhost means the phone itself.</p>
      <PageNotice v-else tone="warn">
        <strong>This address is on another device.</strong> If you connect, your descriptions will go there.
      </PageNotice>

      <div ref="outcome" class="outcome">
        <div role="status">
          <PageNotice v-if="isConnecting && isSlow">
            Your browser may ask if this page can reach apps on your device. Allow access to reach Ollama.
          </PageNotice>
          <PageNotice v-else-if="problem && problem !== 'refused'" tone="danger">
            <strong>{{ PROBLEMS[problem].title }}</strong> {{ PROBLEMS[problem].body }}
          </PageNotice>
          <PageNotice v-else-if="connection?.ok && !options.length" tone="warn">
            <strong>No compatible local models found.</strong> Install a model that supports tools and connect again.
          </PageNotice>
          <p v-else-if="options.length" class="note">
            {{ options.length }} compatible {{ options.length === 1 ? 'model' : 'models' }} found. Try a description in
            the search field to test suggestions.
          </p>
          <p v-else-if="edited && !isConnecting && !problem" class="note">Connect to test this address.</p>
        </div>

        <p v-if="isAssistantReady" class="note">
          {{ edited ? 'Still using' : 'Suggestions use' }} <strong class="mono">{{ assistant.model }}</strong> at
          <span class="mono">{{ assistant.url }}</span>.
          <Button v-if="edited" class="tt-link" @click="revert">Revert address</Button>
        </p>

        <template v-if="options.length">
          <Select :items="options" :value="assistant.model || null" placeholder="Choose a model" @value-change="choose">
            <div class="model">
              <SelectLabel class="field-label tt-caps">Model</SelectLabel>
              <SelectTrigger class="tt-input model-trigger mono">
                <SelectValue />
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
              </SelectTrigger>
            </div>
            <SelectContent class="page-popup model-list" :side-offset="8">
              <SelectItem v-for="option in options" :key="option.value" :value="option.value" class="model-item">
                <SelectItemText class="mono">{{ option.label }}</SelectItemText>
                <span class="model-note">{{ option.note }}</span>
              </SelectItem>
            </SelectContent>
          </Select>
          <p v-if="leftOut" class="small">{{ leftOut }}</p>
        </template>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useSettings } from '~/composables/useSettings'
import { DEFAULT_OLLAMA_URL } from '~/config/appConfig'
import {
  connectToOllama,
  isThisComputer,
  readOllamaUrl,
  suggestModel,
  type OllamaConnection,
  type OllamaProblem,
} from '~/utils/ollama'

const PROBLEMS: Record<OllamaProblem, { title: string; body: string }> = {
  refused: {
    title: 'This site could not read the response.',
    body: 'Allow this site in Ollama, then connect again.',
  },
  blocked: {
    title: 'Your browser blocks this page from reaching your device.',
    body: 'Click the icon next to the address of this page, allow access to your device or local network, and connect again.',
  },
  'not-running': { title: 'Nothing answers at this address.', body: 'Start Ollama, and connect again.' },
  'not-ollama': { title: 'Something answers, but it is not Ollama.', body: 'Check the address and the port.' },
  'bad-address': { title: 'This is not an address.', body: `It looks like ${DEFAULT_OLLAMA_URL}.` },
}
// After this long, the browser is probably waiting for the visitor.
const SLOW_MS = 1500

const { assistant, isAssistantReady, setAssistant } = useSettings()

const address = ref(DEFAULT_OLLAMA_URL)
const isConnecting = ref(false)
const isSlow = ref(false)
const connection = shallowRef<OllamaConnection>()
const origin = ref('')
const showSetup = ref(false)
const setup = useTemplateRef<HTMLElement>('setup')
const outcome = useTemplateRef<HTMLElement>('outcome')
const edited = computed(() => address.value !== assistant.value.url)

const problem = computed(() => (connection.value && !connection.value.ok ? connection.value.problem : undefined))
const isElsewhere = computed(() => {
  const url = readOllamaUrl(address.value)
  return Boolean(url) && !isThisComputer(url)
})

const formatSize = (bytes: number) => (bytes >= 1e9 ? `${Math.round(bytes / 1e9)} GB` : `${Math.round(bytes / 1e6)} MB`)

const options = computed(() => {
  if (connection.value?.ok) {
    return connection.value.models.map(({ name, size, thinks }) => ({
      value: name,
      label: name,
      note: [formatSize(size), thinks ? 'can think' : ''].filter(Boolean).join(' · '),
    }))
  }
  return []
})

const leftOut = computed(() => {
  if (!connection.value?.ok) return ''
  const { inCloud, withoutTools } = connection.value
  return [
    inCloud ? `${inCloud} not listed, because Ollama runs ${inCloud === 1 ? 'it' : 'them'} on ollama.com.` : '',
    withoutTools ? `${withoutTools} not listed, because ${withoutTools === 1 ? 'it' : 'they'} cannot use tools.` : '',
  ]
    .filter(Boolean)
    .join(' ')
})

const choose = (name: string | null) => {
  if (!connection.value?.ok) return
  const model = connection.value.models.find(item => item.name === name)
  if (model) setAssistant({ model: model.name, thinks: model.thinks })
}

// A response belongs to the address that was tested, even if the visitor
// edits the field, switches off suggestions or closes the panel meanwhile.
let attempt = 0
const reset = () => {
  attempt++
  connection.value = undefined
  isSlow.value = false
  isConnecting.value = false
}
watch([address, () => assistant.value.enabled], reset, { flush: 'sync' })
onUnmounted(reset)

const connect = async (reveal = true) => {
  if (isConnecting.value) return
  reset()
  const id = attempt
  const draft = address.value
  isConnecting.value = true
  const timer = setTimeout(() => {
    if (attempt === id) isSlow.value = true
  }, SLOW_MS)
  const found = await connectToOllama(draft).catch((): OllamaConnection => ({ ok: false, problem: 'not-ollama' }))
  clearTimeout(timer)
  if (attempt !== id) return
  isSlow.value = false
  isConnecting.value = false

  if (found.ok && found.models.length) {
    const url = readOllamaUrl(draft)
    const model = found.models.find(({ name }) => name === assistant.value.model) ?? suggestModel(found.models)
    address.value = url
    setAssistant({ url, model: model?.name ?? '', thinks: model?.thinks ?? false })
  }
  connection.value = found
  const refused = !found.ok && found.problem === 'refused'
  if (refused) showSetup.value = true
  if (reveal) {
    await nextTick()
    const target = refused ? setup.value : outcome.value
    target?.scrollIntoView({ block: refused ? 'start' : 'nearest' })
  }
}

const revert = () => {
  address.value = assistant.value.url
  return connect()
}

onMounted(() => {
  origin.value = location.origin
  address.value = assistant.value.url
  // The visitor connected before, so this asks for nothing new.
  if (isAssistantReady.value) void connect(false)
})
</script>

<style scoped>
.ai,
.outcome {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow-wrap: anywhere;
  gap: var(--ds-gap-group);
}

.ai > h3 {
  margin-bottom: 0;
}

.ai .note {
  margin: 0;
}

.connect {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px 10px;
  align-items: end;
}

.field-label {
  display: block;
  margin-bottom: 6px;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-xs);
}

.address[data-invalid] .tt-input {
  border-color: var(--ds-danger);
}

.outcome > div:empty,
.outcome:has(> div:only-child:empty) {
  display: none;
}

.ai :deep(.notice) {
  margin-bottom: 0;
}

.fix {
  scroll-margin-top: var(--ds-gap-group);
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.fix p {
  margin: 0 0 6px;
}

.fix a {
  color: var(--ds-ink-1);
  text-decoration: underline;
}

.model-trigger {
  display: flex;
  min-height: 44px;
  height: auto;
  padding-block: 8px;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  cursor: pointer;
}

.model-trigger svg {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}

@media (max-width: 640px) {
  .connect {
    grid-template-columns: minmax(0, 1fr);
  }
}

.small {
  margin: -8px 0 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-xs);
}
</style>

<style>
/* The list opens over the page, outside this component. */
.model-list {
  z-index: 20;
  width: var(--anchor-width);
  max-height: min(340px, var(--available-height, 340px));
  padding: 6px;
  overflow-y: auto;
}

.model-list[data-presentation='sheet'] {
  width: 100%;
}

.model-item {
  overflow-wrap: anywhere;
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  align-items: baseline;
  justify-content: space-between;
  padding: 9px 10px;
  border-radius: var(--ds-radius-chip);
  font-size: var(--ds-text-sm);
  cursor: pointer;
}

.model-item[data-highlighted] {
  background: var(--ds-surface-soft);
}

.model-item[data-selected] {
  color: var(--ds-action-text);
  background: var(--ds-action-bg);
}

.model-note {
  font-size: var(--ds-text-xs);
  opacity: 0.8;
}
</style>
