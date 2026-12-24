<template>
  <!-- Pinned at every width once a search exists. During a check it counts up;
       afterwards the tally jumps to each list. -->
  <div class="progress-strip">
    <template v-if="isChecking">
      <span class="strip-steps" aria-hidden="true">
        <i v-for="step in steps" :key="step.index" :class="{ on: step.on, latest: step.latest }"></i>
      </span>
      <span class="strip-text">
        Checking {{ done }} of {{ total }}<template v-if="counts.free"> · {{ counts.free }} free so far</template>
      </span>
    </template>
    <template v-else>
      <span v-if="isFiltered">filtered</span>
      <template v-for="item in tally" :key="item.key">
        <Button v-if="item.count > 0" class="tally jump" :class="item.key" @click="jumpTo(`group-${item.key}`)">
          <b>{{ item.count }}</b> {{ item.label }}
        </Button>
        <span v-else class="tally" :class="item.key"><b>{{ item.count }}</b> {{ item.label }}</span>
      </template>
      <Button v-if="isFiltered" class="tt-link strip-clear" @click="clearFilters">clear filter</Button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SearchSession } from '~/composables/useSearchSession'
import { jumpTo } from '~/utils/jumpTo'

const props = defineProps<{ session: SearchSession }>()

const { isChecking, done, total } = props.session
const { counts, tally, isFiltered, clearFilters } = props.session.view

// Long scans share one step between several endings, so the strip stays a
// walk, not a wall.
const MAX_STEPS = 24

const steps = computed(() => {
  const count = Math.min(total.value, MAX_STEPS)
  const walked = total.value ? Math.floor((done.value / total.value) * count) : 0
  return Array.from({ length: count }, (_, index) => ({
    index,
    on: index < walked,
    latest: index === walked - 1,
  }))
})
</script>

<style scoped>
.progress-strip {
  position: sticky;
  top: env(safe-area-inset-top, 0px);
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  align-items: center;
  min-height: 24px;
  margin: -8px 0 18px;
  padding: 10px 0;
  border-bottom: 1.5px solid var(--tt-ink);
  color: var(--tt-ink-2);
  background-color: var(--tt-paper);
  background-image: var(--tt-grain);
  font-family: var(--tt-display);
  font-size: 0.86rem;
  font-stretch: 75%;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.strip-text {
  color: var(--tt-ink);
}

.tally {
  padding: 0;
  border: 0;
  color: inherit;
  background: none;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
}

.tally.jump {
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: var(--tt-hair);
  text-underline-offset: 4px;
}

.tally.jump:hover {
  text-decoration-color: currentColor;
}

.tally b {
  color: var(--tt-ink);
  font-size: 1.05rem;
  font-weight: 850;
}

.tally.free,
.tally.free b {
  color: var(--tt-biro);
}

.strip-clear {
  margin-left: auto;
  text-transform: none;
}

.strip-steps {
  display: none;
  gap: 4px;
  align-items: center;
}

.strip-steps i {
  width: 4px;
  height: 7px;
  border-radius: 50%;
  background: var(--tt-hair);
  transition: background-color 300ms ease;
}

.strip-steps i:nth-child(odd) {
  transform: translateY(-2px) rotate(-12deg);
}

.strip-steps i:nth-child(even) {
  transform: translateY(2px) rotate(12deg);
}

.strip-steps i.on {
  background: var(--tt-ink-2);
}

.strip-steps i.latest {
  background: var(--tt-red);
}

@media (max-width: 1180px) {
  .strip-steps {
    display: flex;
  }
}
</style>
