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
        The model runs in <a href="https://ollama.com" target="_blank" rel="noopener noreferrer">Ollama</a>, a free
        program on your own computer. What you write goes there and to nobody else. tiptil checks each suggested name
        through DNS, like any other.
      </FieldDescription>
    </Field>

    <template v-if="assistant.enabled">
      <form class="connect" @submit.prevent="connect">
        <Field class="address" :invalid="problem === 'bad-address' || undefined">
          <FieldLabel class="field-label tt-caps">Ollama address</FieldLabel>
          <Input
            v-model="address"
            class="setting-input mono"
            type="text"
            inputmode="url"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            :placeholder="DEFAULT_OLLAMA_URL"
          />
        </Field>
        <Button type="submit" class="tt-btn" :disabled="isConnecting" @click.prevent="connect">
          <span v-if="isConnecting" class="tt-spinner" aria-hidden="true"></span>
          {{ isConnecting ? 'connecting' : 'connect' }}
        </Button>
      </form>

      <PageNotice v-if="isElsewhere" tone="warn">
        <strong>This address is not on this computer.</strong> What you write goes there.
      </PageNotice>

      <div role="status" class="outcome">
        <PageNotice v-if="isConnecting && isSlow">
          Your browser may ask if this page can reach apps on your device. tiptil needs that to reach Ollama.
        </PageNotice>

        <PageNotice v-else-if="problem" tone="danger">
          <strong>{{ PROBLEMS[problem].title }}</strong> {{ PROBLEMS[problem].body }}
        </PageNotice>

        <PageNotice v-else-if="connection?.ok && !connection.models.length" tone="warn">
          <strong>Ollama has no model that can do this.</strong> tiptil needs a model that can use tools. Install one
          with Ollama, and connect again.
        </PageNotice>
      </div>

      <div v-if="problem === 'refused'" class="fix">
        <p>On a Mac with the Ollama app, run this in Terminal. Then quit Ollama and open it again:</p>
        <CopyLine :text="`launchctl setenv OLLAMA_ORIGINS &quot;${origin}&quot;`" />
        <p>If you start Ollama in a terminal yourself:</p>
        <CopyLine :text="`OLLAMA_ORIGINS=&quot;${origin}&quot; ollama serve`" />
        <p>
          On Windows and Linux, set the same variable
          <a href="https://docs.ollama.com/faq" target="_blank" rel="noopener noreferrer">as Ollama describes</a>.
        </p>
      </div>

      <template v-if="options.length">
        <Select :items="options" :value="assistant.model || null" placeholder="Choose a model" @value-change="choose">
          <div class="model">
            <SelectLabel class="field-label tt-caps">Model</SelectLabel>
            <SelectTrigger class="setting-input model-trigger mono">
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

      <p v-if="isAssistantReady && !problem" class="note">
        Your model is ready. Write what you want to name in the search field.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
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
    title: 'Ollama is running, but it does not accept this page.',
    body: 'You have to allow the address of this page once.',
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

const problem = computed(() => (connection.value && !connection.value.ok ? connection.value.problem : undefined))
const isElsewhere = computed(() => {
  const url = readOllamaUrl(address.value)
  return Boolean(url) && !isThisComputer(url)
})

const formatSize = (bytes: number) => (bytes >= 1e9 ? `${Math.round(bytes / 1e9)} GB` : `${Math.round(bytes / 1e6)} MB`)

// Before the list is loaded, the chosen model is the only one known.
const options = computed(() => {
  if (connection.value?.ok) {
    return connection.value.models.map(({ name, size, thinks }) => ({
      value: name,
      label: name,
      note: [formatSize(size), thinks ? 'can think' : ''].filter(Boolean).join(' · '),
    }))
  }
  const { model } = assistant.value
  return model ? [{ value: model, label: model, note: '' }] : []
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

const connect = async () => {
  if (isConnecting.value) return
  isConnecting.value = true
  const timer = setTimeout(() => (isSlow.value = true), SLOW_MS)
  try {
    const found = await connectToOllama(address.value)
    connection.value = found
    if (!found.ok) return

    const url = readOllamaUrl(address.value)
    address.value = url
    const model = found.models.find(({ name }) => name === assistant.value.model) ?? suggestModel(found.models)
    setAssistant({ url, model: model?.name ?? '', thinks: model?.thinks ?? false })
  } finally {
    clearTimeout(timer)
    isSlow.value = false
    isConnecting.value = false
  }
}

onMounted(() => {
  origin.value = location.origin
  address.value = assistant.value.url
  // The visitor connected before, so this asks for nothing new.
  if (isAssistantReady.value) void connect()
})
</script>

<style scoped>
.ai {
  display: grid;
  gap: 16px;
}

.ai > h3 {
  margin-bottom: 0;
}

.ai > .note {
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
  color: var(--tt-ink-2);
  font-size: 0.8rem;
}

.setting-input {
  width: 100%;
  height: 44px;
  padding: 0 12px;
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: 0.95rem;
}

.address[data-invalid] .setting-input {
  border-color: var(--tt-red-ink);
}

.outcome:empty {
  display: none;
}

.ai :deep(.notice) {
  margin-bottom: 0;
}

.fix {
  color: var(--tt-ink-2);
  font-size: 0.88rem;
}

.fix p {
  margin: 0 0 6px;
}

.fix a {
  color: var(--tt-ink);
  text-decoration: underline;
}

.model-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  cursor: pointer;
}

.model-trigger svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}

.small {
  margin: -8px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.82rem;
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
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  align-items: baseline;
  justify-content: space-between;
  padding: 9px 10px;
  border-radius: 4px;
  font-size: 0.9rem;
  cursor: pointer;
}

.model-item[data-highlighted] {
  background: var(--tt-paper-lo);
}

.model-item[data-selected] {
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.model-note {
  font-size: 0.78rem;
  opacity: 0.8;
}
</style>
