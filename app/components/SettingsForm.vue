<template>
  <section aria-labelledby="setting-theme">
    <h3 id="setting-theme" class="tt-caps">Theme</h3>
    <SegmentedControl
      :value="scheme.value"
      class="themes"
      aria-label="Theme"
      @value-change="value => colorScheme.set(value as (typeof colorScheme.values)[number])"
    >
      <SegmentedControlItem v-for="value in colorScheme.values" :key="value" :value="value" class="theme tt-caps">
        {{ value }}
      </SegmentedControlItem>
    </SegmentedControl>
  </section>

  <section aria-labelledby="setting-registry">
    <h3 id="setting-registry" class="tt-caps">Registry lookups</h3>
    <!-- Only the visitor can turn this on: it agrees to what the registries can record. -->
    <Field class="switch-row" :data-agent-confirm="CONFIRM">
      <Switch class="switch" :checked="hasRegistryConsent" @checked-change="setRegistryConsent">
        <SwitchThumb class="switch-thumb" />
      </Switch>
      <FieldLabel class="switch-label">Ask the registry after each search</FieldLabel>
      <FieldDescription class="switch-note">
        DNS can only say that a domain is likely free. The registry, the company that runs an ending such as .com, can
        confirm it. It can then record the domain, your IP address, and the time.
      </FieldDescription>
    </Field>
    <p class="note">
      tiptil asks about the first {{ MAX_AUTO_REGISTRY_LOOKUPS }} domains of a name that look free or unsure, because a
      registry can block you for a day if you ask too often. You can ask about the others yourself.
    </p>
  </section>

  <AssistantSettings />

  <p class="note stays">tiptil keeps these settings on this device.</p>
</template>

<script setup lang="ts">
import { usePreference } from '@ui-sdk/vue/preferences'
import { useSettings } from '~/composables/useSettings'
import { MAX_AUTO_REGISTRY_LOOKUPS } from '~/config/appConfig'
import { colorScheme } from '~/utils/colorScheme'

const { hasRegistryConsent, setRegistryConsent } = useSettings()
const scheme = usePreference(colorScheme)

const CONFIRM = `Sends up to ${MAX_AUTO_REGISTRY_LOOKUPS} domains of each search, the visitor's IP address and the time to the registries`
</script>

<!-- Not scoped: AssistantSettings has the same parts, and the library renders some of them. -->
<style>
.panel-scroll section + section {
  margin-top: 26px;
  padding-top: 20px;
  border-top: 1px solid var(--tt-hair);
}

.panel-scroll section > h3 {
  margin: 0 0 12px;
  font-size: 1.07rem;
}

.panel-scroll .note {
  margin: 12px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.9rem;
}

.panel-scroll .note a {
  color: var(--tt-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.panel-scroll .stays {
  margin-top: 30px;
  padding-top: 14px;
  border-top: 1px solid var(--tt-hair);
}

.themes {
  display: flex;
}

.theme {
  flex: 1;
  min-height: 44px;
  border: 1.5px solid var(--tt-ink);
  color: var(--tt-ink);
  background: none;
  font-size: 0.9rem;
  cursor: pointer;
}

.theme + .theme {
  margin-left: -1.5px;
}

.theme:first-of-type {
  border-radius: var(--tt-radius) 0 0 var(--tt-radius);
}

.theme:last-of-type {
  border-radius: 0 var(--tt-radius) var(--tt-radius) 0;
}

.theme[data-checked] {
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.switch-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 4px 14px;
  align-items: center;
}

.switch-label {
  font-weight: 650;
  cursor: pointer;
}

.switch-note {
  grid-column: 2;
  color: var(--tt-ink-2);
  font-size: 0.9rem;
}

.switch {
  display: inline-flex;
  width: 44px;
  height: 24px;
  padding: 3px;
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  background: transparent;
  cursor: pointer;
  transition: background-color 140ms ease;
}

.switch-thumb {
  width: 14px;
  height: 14px;
  border-radius: var(--tt-radius-stamp);
  background: var(--tt-ink);
  transition: translate 140ms ease;
}

.switch[data-checked] {
  background: var(--tt-ink);
}

.switch[data-checked] .switch-thumb {
  background: var(--tt-paper);
  translate: 20px;
}
</style>
