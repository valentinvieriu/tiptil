<template>
  <header class="masthead">
    <!-- Starts over. -->
    <a href="/" class="brand" aria-label="tiptil, home">
      <TiptilMark class="brand-mark" />
    </a>
    <nav class="topnav" aria-label="Page">
      <Button
        v-for="link in LINKS"
        :key="link.name"
        class="topnav-link"
        :aria-expanded="isPanelOpen(link)"
        @click="togglePanel(link)"
      >
        {{ link.label }}
      </Button>
    </nav>
  </header>
</template>

<script setup lang="ts">
import { isPanelOpen, togglePanel } from '~/utils/panel'

const LINKS = [
  { name: 'how', label: 'How it works' },
  { name: 'settings', label: 'Settings' },
] as const
</script>

<style scoped>
/* Masthead: the catalog's cover strip, closed by the printer's red rule. */
.masthead {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  align-items: center;
  justify-content: space-between;
  padding: 20px 0 8px;
  border-bottom: 2px solid var(--tt-red);
}

.brand {
  display: block;
  color: var(--tt-ink);
  text-decoration: none;
}

.brand-mark {
  font-size: 3.1rem;
}

.topnav {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  align-items: center;
}

.topnav-link {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  min-height: 36px;
  padding: 0;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font-family: var(--tt-display);
  font-size: 0.86rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-decoration: none;
  text-transform: uppercase;
  cursor: pointer;
}

.topnav-link:is(:hover, [aria-expanded='true']) {
  text-decoration: underline;
  text-decoration-thickness: 1.5px;
  text-underline-offset: 4px;
}

@media (max-width: 640px) {
  .masthead {
    padding-top: 16px;
  }

  .brand-mark {
    font-size: 2.9rem;
  }

  .topnav {
    gap: 0 16px;
  }

  .topnav-link {
    min-height: 44px;
  }
}
</style>
