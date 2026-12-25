<template>
  <footer class="imprint">
    <TiptilMark class="imprint-mark" />
    <p>
      The checks go from your browser to {{ firstProvider }} and {{ secondProvider }} DNS, not through tiptil. These
      services ask the DNS servers of the registry, so a registry can see the domain, but not who asked. It sees you
      only if you agree to ask it. A registrar sees a domain only when you open its link.
    </p>
  </footer>
</template>

<script setup lang="ts">
import { DNS_SERVICES } from '~/config/appConfig'

const [firstProvider, secondProvider] = DNS_SERVICES
</script>

<style scoped>
/* Imprint: the back page of the catalog. */
.imprint {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 22px;
  align-items: center;
  padding: 16px 0 40px;
  border-top: var(--ds-border-panel);
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.imprint p {
  max-width: 70ch;
  margin: 0;
}

.imprint-mark {
  font-size: var(--ds-text-3xl);
}
</style>
