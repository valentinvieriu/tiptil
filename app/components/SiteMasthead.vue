<template>
  <header class="masthead">
    <a href="/" class="brand" aria-label="tiptil, home">
      <TiptilMark class="brand-mark" />
    </a>
    <p class="masthead-title tt-display">Domain checker</p>
    <p class="masthead-tag tt-caps">Free, with no account<br />and no tracking.</p>
    <nav class="topnav" aria-label="Page">
      <!-- Buttons, not #links: the address's fragment holds the search. -->
      <Button class="topnav-link how-link" @click="jumpTo('how-it-works')">How it works</Button>
      <Toggle class="topnav-link" :pressed="isNight" @pressed-change="setNight">
        <ToggleIcon class="theme-glyph" />
        Dark theme
      </Toggle>
      <Button class="topnav-link" @click="jumpTo('saved')">
        Saved<span v-if="savedCount" class="topnav-count">{{ savedCount }}</span>
      </Button>
    </nav>
  </header>
</template>

<script setup lang="ts">
import { useTheme } from '~/composables/useTheme'
import { jumpTo } from '~/utils/jumpTo'

defineProps<{ savedCount: number }>()

const { isNight, setNight } = useTheme()
</script>

<style scoped>
/* Masthead: the catalog's cover strip, closed by the printer's red rule. */
.masthead {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  gap: 0 22px;
  align-items: end;
  padding: 26px 0 14px;
  border-bottom: 2px solid var(--tt-red);
}

.brand {
  display: block;
  color: var(--tt-ink);
  text-decoration: none;
}

.brand-mark {
  font-size: 3.6rem;
}

.masthead-title {
  margin: 0;
  padding: 4px 0 1px 22px;
  border-left: 2px solid var(--tt-ink);
  font-size: 2.6rem;
  line-height: 0.82;
}

.masthead-tag {
  margin: 0;
  padding-bottom: 2px;
  color: var(--tt-ink-2);
  font-size: 0.8rem;
  line-height: 1.25;
}

.topnav {
  display: flex;
  gap: 22px;
  align-items: center;
  align-self: start;
  padding-top: 6px;
}

.topnav-link {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  padding: 4px 0;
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

.topnav-link:hover {
  text-decoration: underline;
  text-decoration-thickness: 1.5px;
  text-underline-offset: 4px;
}

.topnav-count {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 18px;
  margin-left: 6px;
  padding: 0 4px;
  border-radius: 3px;
  color: var(--tt-paper);
  background: var(--tt-biro);
  font-size: 0.74rem;
  font-variant-numeric: tabular-nums;
}

/* Half-inked circle: day and night editions of the same sheet. */
.theme-glyph {
  width: 11px;
  height: 11px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 50%;
  background: linear-gradient(90deg, var(--tt-ink) 50%, transparent 50%);
}

.topnav-link[data-pressed] .theme-glyph {
  background: var(--tt-ink);
}

@media (max-width: 1180px) {
  .masthead-tag {
    display: none;
  }

  .topnav {
    grid-column: -2;
  }
}

@media (max-width: 820px) {
  .masthead {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px 16px;
    padding-top: 18px;
  }

  .masthead-title {
    font-size: 1.9rem;
  }

  .topnav {
    grid-column: 1 / -1;
    padding-top: 0;
  }
}

@media (max-width: 640px) {
  .brand-mark {
    font-size: 2.9rem;
  }

  .masthead-title {
    padding-left: 14px;
    font-size: 1.55rem;
  }

  .topnav {
    gap: 16px;
  }

  .how-link {
    display: none;
  }
}
</style>
