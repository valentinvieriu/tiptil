<template>
  <section class="progress-map tt-panel" aria-labelledby="progress-title">
    <header class="map-head">
      <h2 id="progress-title" class="map-title tt-caps">Progress</h2>
      <span v-if="checking && walk.group" class="map-current tt-caps"> Now checking: {{ walk.group.label }} </span>
    </header>

    <!--
      A floor plan of the check: one small table per ending, grouped by
      letter, with aisles between the rows. Footprints walk the aisles as
      answers arrive; the red dot is where the walk has got to.
    -->
    <svg
      v-if="layout.tables.length"
      class="map-svg"
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      aria-hidden="true"
      focusable="false"
    >
      <polyline class="route" :points="routePoints" />

      <g v-for="group in layout.groups" :key="group.letter">
        <rect class="group-block" x="0" :y="group.y - 3" width="20" height="20" rx="2.5" />
        <text class="group-block-letter" x="10" :y="group.y + 11.5" text-anchor="middle">{{ group.letter }}</text>
      </g>

      <g v-for="table in layout.tables" :key="table.domain" class="table" :class="table.tone">
        <rect class="table-box" :x="table.x" :y="table.y" :width="TABLE" :height="TABLE" rx="2" />
        <circle
          v-if="table.tone === 'free' || table.tone === 'confirmed'"
          class="table-ring"
          :cx="table.x + TABLE / 2"
          :cy="table.y + TABLE / 2"
          r="8.6"
        />
        <circle
          v-if="table.tone === 'confirmed'"
          class="table-ring"
          :cx="table.x + TABLE / 2"
          :cy="table.y + TABLE / 2"
          r="4.2"
        />
        <template v-else-if="CROSSED.has(table.tone)">
          <path
            class="table-strike"
            :d="`M ${table.x + 2.5} ${table.y + TABLE - 2} Q ${table.x + 6} ${table.y + 6.5} ${table.x + TABLE - 2} ${table.y + 2.5}`"
          />
          <circle v-if="table.tone === 'parked'" class="table-tag" :cx="table.x + TABLE + 1" :cy="table.y - 1" r="2" />
          <path
            v-else-if="table.tone === 'forsale'"
            class="table-tag"
            :d="`M ${table.x + TABLE + 1} ${table.y - 4.4} l 3.4 3.4 l -3.4 3.4 l -3.4 -3.4 z`"
          />
          <circle
            v-else-if="table.tone === 'expiring'"
            class="table-clock"
            :cx="table.x + TABLE + 1"
            :cy="table.y - 1"
            r="2.8"
          />
          <path
            v-else-if="table.tone === 'reserved'"
            class="table-strike"
            :d="`M ${table.x + 2.5} ${table.y + 2.5} L ${table.x + TABLE - 2} ${table.y + TABLE - 2.5}`"
          />
        </template>
      </g>

      <g class="prints">
        <g
          v-for="print in walk.prints"
          :key="print.index"
          class="print"
          :class="{ latest: print.latest }"
          :transform="`translate(${print.x.toFixed(1)} ${print.y.toFixed(1)}) rotate(${print.angle.toFixed(1)}) scale(0.72)`"
        >
          <path
            d="M 0 -5.4 C 1.9 -5.4 2.5 -3 2.3 -1.2 C 2.1 0.6 1.3 1.4 0 1.4 C -1.3 1.4 -2.1 0.6 -2.3 -1.2 C -2.5 -3 -1.9 -5.4 0 -5.4 Z"
          />
          <ellipse cx="0" cy="3.9" rx="1.6" ry="1.8" />
        </g>
      </g>

      <circle v-if="walk.stop" class="stop" :cx="walk.stop.x" :cy="walk.stop.y" r="3.4" />
    </svg>

    <ul v-if="layout.groups.length" class="group-legend tt-caps" aria-label="Ending groups">
      <li v-for="group in layout.groups" :key="group.letter">
        <b>{{ group.letter }}</b> {{ group.label }} <span>{{ group.count }}</span>
      </li>
    </ul>

    <Progress
      v-if="!idle"
      class="map-foot"
      aria-label="Endings checked"
      :value="done"
      :max="Math.max(total, 1)"
      :get-value-label="() => `${done} of ${total} endings`"
    >
      {{ checking ? `Checking ${done} of ${total}` : `${done} of ${total} checked` }}
    </Progress>
    <p v-else class="map-foot">
      Each square is one ending. During a check, footprints walk past the squares as the answers come in.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TLD_GROUPS, getGroupLetter, type BoardEntry, type BoardTone } from '~/utils/resultPresentation'

const props = defineProps<{
  entries: BoardEntry[]
  done: number
  total: number
  checking: boolean
  idle?: boolean
}>()

// Plan geometry, in SVG units: up to twelve tables to a row, an aisle below
// each. Short scans get fewer, larger tables so the walk stays legible.
const TABLE = 14
const GAP_X = 8
const PITCH_X = TABLE + GAP_X
const AISLE = 20
const PITCH_Y = TABLE + AISLE
const GUTTER = 34
const TURN = 8
const GROUP_GAP = 12
// Half a table pitch per step, so each foot lands once per table, alternating
// left and right of the aisle's centre line.
const STRIDE = 11
const FOOT_OFFSET = 2.8

// Names that are not free: each table gets the pencil strike.
const CROSSED = new Set<BoardTone>(['taken', 'parked', 'forsale', 'expiring', 'reserved'])

interface Table {
  domain: string
  tone: BoardTone
  x: number
  y: number
}
interface Aisle {
  y: number
  from: number
  to: number
  letter: string
}

const layout = computed(() => {
  const cols = props.entries.length <= 24 ? 6 : props.entries.length <= 60 ? 9 : 12
  const byLetter = new Map<string, { letter: string; label: string; entries: BoardEntry[] }>()
  props.entries.forEach(entry => {
    const letter = getGroupLetter(entry.group)
    if (!byLetter.has(letter)) {
      const label = TLD_GROUPS.find(group => group.key === entry.group)?.label ?? 'Other'
      byLetter.set(letter, { letter, label, entries: [] })
    }
    byLetter.get(letter)!.entries.push(entry)
  })

  const tables: Table[] = []
  const aisles: Aisle[] = []
  const groups: Array<{ letter: string; label: string; count: number; y: number }> = []
  let y = 5

  Array.from(byLetter.values())
    .sort((a, b) => a.letter.localeCompare(b.letter))
    .forEach(group => {
      groups.push({ letter: group.letter, label: group.label, count: group.entries.length, y })

      group.entries.forEach((entry, index) => {
        tables.push({
          domain: entry.domain,
          tone: entry.tone,
          x: GUTTER + (index % cols) * PITCH_X,
          y: y + Math.floor(index / cols) * PITCH_Y,
        })
      })

      const rows = Math.ceil(group.entries.length / cols)
      for (let row = 0; row < rows; row++) {
        const inRow = Math.min(cols, group.entries.length - row * cols)
        aisles.push({
          y: y + row * PITCH_Y + TABLE + AISLE / 2,
          from: GUTTER - TURN,
          to: GUTTER + (inRow - 1) * PITCH_X + TABLE + TURN,
          letter: group.letter,
        })
      }

      y += rows * PITCH_Y + GROUP_GAP
    })

  return {
    tables,
    aisles,
    groups,
    width: GUTTER + cols * PITCH_X - GAP_X + TURN + 4,
    height: Math.max(y - GROUP_GAP + 4, 40),
  }
})

// The route snakes through the aisles: left to right, then back.
const route = computed(() => {
  const points: Array<[number, number]> = []
  layout.value.aisles.forEach((aisle, index) => {
    const ends: Array<[number, number]> = [
      [aisle.from, aisle.y],
      [aisle.to, aisle.y],
    ]
    points.push(...(index % 2 === 0 ? ends : ends.reverse()))
  })
  return points
})

const routePoints = computed(() => route.value.map(([x, y]) => `${x},${y}`).join(' '))

const walk = computed(() => {
  const points = route.value
  const total = props.total
  if (props.idle || total === 0 || points.length < 2) return { prints: [], stop: null, group: null }

  const segments = points.slice(1).map((point, index) => {
    const [x0, y0] = points[index]!
    return { x0, y0, dx: point[0] - x0, dy: point[1] - y0, length: Math.hypot(point[0] - x0, point[1] - y0) }
  })
  const length = segments.reduce((sum, segment) => sum + segment.length, 0)
  const finished = !props.checking && props.done >= total
  const walked = finished ? length : (props.done / total) * length

  const at = (distance: number) => {
    let rest = distance
    let index = segments.findIndex(candidate => {
      if (rest <= candidate.length) return true
      rest -= candidate.length
      return false
    })
    if (index === -1) index = segments.length - 1
    const segment = segments[index]!
    const ratio = segment.length ? Math.min(rest / segment.length, 1) : 0
    // Even segments run along an aisle; odd ones turn into the next aisle.
    const aisle = Math.ceil(index / 2)
    return {
      x: segment.x0 + segment.dx * ratio,
      y: segment.y0 + segment.dy * ratio,
      heading: Math.atan2(segment.dy, segment.dx),
      aisle,
    }
  }

  const count = Math.floor(walked / STRIDE)
  const prints = Array.from({ length: count }, (_, index) => {
    const point = at((index + 0.5) * STRIDE)
    const side = index % 2 === 0 ? -1 : 1
    return {
      index,
      x: point.x - Math.sin(point.heading) * side * FOOT_OFFSET,
      y: point.y + Math.cos(point.heading) * side * FOOT_OFFSET,
      angle: (point.heading * 180) / Math.PI + 90 + side * 8,
      latest: props.checking && index === count - 1,
    }
  })

  // The label names the group the walk has reached, so the panel never
  // points at two places at once.
  const end = at(Math.max(walked, 0.01))
  const letter = layout.value.aisles[Math.min(end.aisle, layout.value.aisles.length - 1)]?.letter
  return {
    prints,
    stop: walked > 0 ? { x: end.x, y: end.y } : null,
    group: layout.value.groups.find(group => group.letter === letter) ?? null,
  }
})
</script>

<style scoped>
.progress-map {
  padding: 14px 16px 16px;
}

.map-head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 12px;
}

.map-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
}

.map-current {
  color: var(--tt-red-ink);
  font-size: 0.78rem;
}

.map-svg {
  display: block;
  width: 100%;
  max-width: 420px;
  height: auto;
  overflow: visible;
}

/* The planned walk, drawn faint on the floor before anyone takes it. */
.route {
  fill: none;
  stroke: var(--tt-red);
  stroke-width: 1;
  stroke-dasharray: 1.5 3;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.45;
}

.group-block {
  fill: var(--tt-red);
}

.group-block-letter {
  fill: var(--tt-on-red);
  font-family: var(--tt-display);
  font-size: 12.5px;
  font-stretch: 70%;
  font-weight: 850;
}

.table-box {
  fill: var(--tt-paper-hi);
  stroke: var(--tt-ink);
  stroke-width: 1.2;
  transition:
    stroke 300ms ease,
    fill 300ms ease;
}

.pending .table-box {
  stroke: var(--tt-ink-3);
}

.table-ring {
  fill: none;
  stroke: var(--tt-biro);
  stroke-width: 1.6;
}

.unclear .table-box,
.error .table-box {
  stroke: var(--tt-biro);
  stroke-dasharray: 2.5 2;
}

:is(.taken, .parked, .forsale, .expiring, .reserved) .table-box {
  fill: var(--tt-paper-lo);
  stroke: var(--tt-ink-3);
}

.table-strike {
  fill: none;
  stroke: var(--tt-graphite);
  stroke-width: 1.5;
  stroke-linecap: round;
}

.table-tag {
  fill: var(--tt-biro);
}

.table-clock {
  fill: var(--tt-paper);
  stroke: var(--tt-biro);
  stroke-width: 1.4;
}

.skipped .table-box {
  stroke-dasharray: 1 2;
  opacity: 0.45;
}

.print {
  fill: var(--tt-ink);
  opacity: 0.42;
  animation: print-in 240ms ease-out both;
}

.print.latest {
  fill: var(--tt-red);
  opacity: 1;
}

.stop {
  fill: var(--tt-red);
  stroke: var(--tt-paper);
  stroke-width: 1.4;
}

@keyframes print-in {
  from {
    opacity: 0;
  }
}

.group-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 14px 0 0;
  padding: 0;
  color: var(--tt-ink-2);
  font-size: 0.74rem;
  list-style: none;
}

.group-legend b {
  color: var(--tt-red-ink);
  font-weight: 850;
}

.group-legend span {
  color: var(--tt-ink-3);
  font-variant-numeric: tabular-nums;
}

.map-foot {
  margin: 12px 0 0;
  padding-top: 10px;
  border-top: 1.5px solid var(--tt-ink);
  color: var(--tt-ink-2);
  font-size: 0.84rem;
  font-variant-numeric: tabular-nums;
}
</style>
