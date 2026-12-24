<template>
  <!--
    Pen marks drawn over a stamp. The viewBox is the stamp (12..112 x 12..88)
    plus a margin, so loops can run past its edges like a real biro.
  -->
  <svg
    class="pen"
    :class="{ still }"
    viewBox="0 0 124 100"
    preserveAspectRatio="none"
    aria-hidden="true"
    focusable="false"
  >
    <template v-if="tone === 'free' || tone === 'confirmed'">
      <path class="ink biro" :d="LOOPS[variant % LOOPS.length]" pathLength="1" />
      <path v-if="tone === 'confirmed'" class="ink biro second" :d="SECOND_LOOP" pathLength="1" />
    </template>

    <template v-else-if="tone === 'premium'">
      <path class="ink biro" :d="WAVE" pathLength="1" />
      <path class="ink biro second" :d="DOLLAR_S" pathLength="1" />
      <path class="ink biro third" :d="DOLLAR_BAR" pathLength="1" />
    </template>

    <template v-else-if="tone === 'unclear' || tone === 'error'">
      <path class="ink biro" :d="QUESTION" pathLength="1" />
      <path class="ink biro third" :d="QUESTION_DOT" pathLength="1" />
    </template>

    <template v-else-if="tone === 'taken' || tone === 'parked'">
      <path class="ink graphite" :d="STRIKES[variant % STRIKES.length]" pathLength="1" />
      <path class="ink graphite tail" :d="STRIKE_TAILS[variant % STRIKE_TAILS.length]" pathLength="1" />
      <template v-if="tone === 'parked'">
        <path class="ink biro second" :d="TAG" pathLength="1" />
        <path class="ink biro third" :d="TAG_HOLE" pathLength="1" />
      </template>
    </template>
  </svg>
</template>

<script setup lang="ts">
import type { BoardTone } from '~/utils/resultPresentation'

withDefaults(
  defineProps<{
    tone: BoardTone
    variant?: number
    // Marks in the key and headings are printed, not drawn live.
    still?: boolean
  }>(),
  {
    variant: 0,
    still: false,
  },
)

// Three hand-drawn loops, so a page of circled names doesn't look stamped.
const LOOPS = [
  'M 44 6 C 84 -2 122 12 121 48 C 120 82 86 98 54 96 C 20 94 1 72 4 46 C 7 20 34 5 72 6 C 90 7 102 12 110 20',
  'M 92 5 C 118 14 126 48 112 74 C 98 97 46 101 19 86 C -2 72 1 32 26 15 C 46 2 82 1 101 12 C 107 16 111 21 114 27',
  'M 17 24 C 34 3 96 -1 117 28 C 129 55 105 94 60 96 C 21 98 -1 77 3 50 C 5 29 24 12 52 8',
]
const SECOND_LOOP = 'M 28 15 C 60 1 114 12 115 47 C 116 80 76 92 45 88 C 15 84 7 60 11 41 C 15 24 40 13 66 13'
// Pencil strikes: a slight bow, a different angle per stamp, and a thinner
// tail where the pencil lifts off the paper.
const STRIKES = [
  'M 9 87 C 36 72 70 46 104 18',
  'M 12 83 C 42 68 72 48 106 22',
  'M 8 90 C 40 70 76 40 101 17',
  'M 14 86 C 44 66 78 44 107 20',
]
const STRIKE_TAILS = [
  'M 104 18 C 108 15 112 12 117 10',
  'M 106 22 C 110 19 113 16 118 14',
  'M 101 17 C 105 13 109 10 114 8',
  'M 107 20 C 111 17 114 14 119 12',
]
const WAVE = 'M 14 95 C 22 89 30 101 38 95 C 46 89 54 101 62 95 C 70 89 78 101 86 95 C 94 89 102 101 110 95'
const DOLLAR_S = 'M 121 -4 C 115 -10 104 -7 106 -1 C 108 5 122 5 122 13 C 122 21 108 21 104 15'
const DOLLAR_BAR = 'M 113 -12 L 113 23'
const QUESTION = 'M 104 -2 C 104 -13 122 -13 122 -2 C 122 6 112 8 112 16'
const QUESTION_DOT = 'M 112 23 L 112.4 23.6'
const TAG = 'M 98 -8 L 115 -8 L 121 2 L 115 12 L 98 12 Z'
const TAG_HOLE = 'M 102.4 2 a 1.8 1.8 0 1 0 3.6 0 a 1.8 1.8 0 1 0 -3.6 0'
</script>

<style scoped>
.pen {
  position: absolute;
  overflow: visible;
  pointer-events: none;
}

.ink {
  fill: none;
  stroke-width: var(--pen-width, 2.2);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
  animation: pen-draw var(--pen-dur, 640ms) cubic-bezier(0.3, 0.6, 0.25, 1) both;
}

.biro {
  stroke: var(--tt-biro);
}

.graphite {
  --pen-dur: 260ms;
  stroke: var(--tt-graphite);
}

.tail {
  --pen-dur: 110ms;
  stroke-width: calc(var(--pen-width, 2.2) * 0.55);
  animation-delay: 250ms;
}

.second {
  --pen-dur: 520ms;
  animation-delay: 360ms;
}

.third {
  --pen-dur: 180ms;
  animation-delay: 620ms;
}

.still .ink {
  animation: none;
}

/* The one authored motion: a pen stroke, drawn once. */
@keyframes pen-draw {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
  }
}
</style>
