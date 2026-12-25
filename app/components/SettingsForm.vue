<template>
  <section aria-labelledby="setting-theme">
    <h3 id="setting-theme" class="tt-caps">Theme</h3>
    <SegmentedControl
      :value="scheme.value"
      class="tt-segments themes"
      aria-label="Theme"
      @value-change="value => colorScheme.set(value as (typeof colorScheme.values)[number])"
    >
      <SegmentedControlItem v-for="value in colorScheme.values" :key="value" :value="value">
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
  border-top: var(--ds-border-rule);
}

.panel-scroll section > h3 {
  margin: 0 0 12px;
  font-size: var(--ds-text-lg);
}

.panel-scroll .note {
  margin: 12px 0 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.panel-scroll .note a {
  color: var(--ds-ink-1);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.panel-scroll .stays {
  margin-top: 30px;
  padding-top: 14px;
  border-top: var(--ds-border-rule);
}

.themes {
  display: flex;
}

.switch-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 4px 14px;
  align-items: center;
}

.switch-label {
  font-weight: var(--ds-weight-semibold);
  cursor: pointer;
}

.switch-note {
  grid-column: 2;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.switch {
  display: inline-flex;
  width: 44px;
  height: 24px;
  padding: 3px;
  border: var(--ds-border-panel);
  border-radius: var(--ds-radius-control);
  background: transparent;
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) ease;
}

.switch-thumb {
  width: 14px;
  height: 14px;
  border-radius: var(--ds-radius-stamp);
  background: var(--ds-action-bg);
  transition: translate var(--ds-duration-fast) ease;
}

.switch[data-checked] {
  background: var(--ds-action-bg);
}

.switch[data-checked] .switch-thumb {
  background: var(--ds-surface);
  translate: 20px;
}
</style>
