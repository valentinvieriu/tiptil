<template>
  <div class="page">
    <SiteMasthead :saved-count="saved.length" />

    <main class="spread">
      <section class="index-col" aria-labelledby="page-title">
        <h1 id="page-title" class="tt-display">Is your name still free?</h1>
        <p class="lede">
          Type a name, and tiptil checks it with each ending that you choose, such as .com or .io. The checks run in
          your browser, so registrars (the companies that sell domains) do not see your search.
        </p>
        <PageNotice v-if="linkIgnored.length" role="status">
          This link asked for {{ joinNames(linkIgnored) }}. tiptil does not check
          {{ linkIgnored.length === 1 ? 'it' : 'them' }}, so
          {{ linkIgnored.length === 1 ? 'it was' : 'they were' }} left out.
        </PageNotice>
        <SearchForm
          :form="session.form"
          :recent="recent"
          :checking="isChecking"
          :done="done"
          :total="total"
          :run="session.run"
          :stop="session.stop"
          @clear-recent="clearRecent"
        />
      </section>

      <section class="catalog-col" aria-labelledby="catalog-title" :data-check="state">
        <header class="catalog-head">
          <h2 id="catalog-title" class="catalog-title">
            <span class="tt-display">Endings</span>
            <span class="catalog-for">for <span class="mono catalog-label">{{ shownLabel }}</span></span>
          </h2>
          <p v-if="!requested" class="summary">
            {{ entries.length }} {{ entries.length === 1 ? 'ending' : 'endings' }} selected
          </p>
        </header>

        <CheckStrip v-if="requested" :session="session" />
        <p class="visually-hidden" role="status">{{ announcement }}</p>
        <CheckNotices v-if="requested" :session="session" />

        <EndingsBoard :entries="entries" :idle="!requested" :selected="highlighted" @select="session.showResult" />

        <div v-if="requested" class="results">
          <ResultsToolbar v-if="entries.length > TOOLBAR_THRESHOLD" :view="session.view" />

          <p v-if="isFiltered && visible.length === 0" class="empty-filter">
            No results match this filter.
            <Button class="tt-link" @click="clearFilters">show all results</Button>
          </p>

          <NothingFree
            v-if="!lists.free.length && !isChecking && !isFiltered && results.length > 0"
            :label="requested.label"
            :run="session.run"
          />
          <ResultLists :session="session" />
        </div>
      </section>

      <!-- The right rail: progress, then the names you starred, kept in view
           together so a new star lands where you can see it. -->
      <div class="map-col">
        <div class="rail">
          <ScrollArea class="rail-scroll">
            <ScrollAreaViewport class="rail-view">
              <ScrollAreaContent class="rail-content">
                <ProgressMap
                  class="rail-progress"
                  :entries="entries"
                  :done="done"
                  :total="total"
                  :checking="isChecking"
                  :idle="!requested"
                />
                <SavedList class="rail-saved" :items="saved" @remove="removeSaved" @clear="clearList" />
              </ScrollAreaContent>
            </ScrollAreaViewport>
            <ScrollAreaScrollbar orientation="vertical" class="rail-bar">
              <ScrollAreaThumb class="rail-thumb" />
            </ScrollAreaScrollbar>
          </ScrollArea>
        </div>
      </div>

      <aside class="side-col">
        <HowItWorks />
      </aside>
    </main>

    <SiteFooter />
    <RegistryConsent :domains="pending" :counts="pendingCounts" @answer="answerConsent" />
  </div>
</template>

<script setup lang="ts">
import { toast } from '@ui-sdk/vue/toast'
import { useSearchSession } from '~/composables/useSearchSession'
import { useWebMcp } from '~/composables/useWebMcp'
import { joinNames } from '~/utils/resultPresentation'

// A short list needs no filter.
const TOOLBAR_THRESHOLD = 24

const session = useSearchSession()
const { requested, isChecking, state, announcement, results, shownLabel, entries, total, done } = session
const { highlighted, linkIgnored } = session
const { lists, visible, isFiltered, clearFilters } = session.view
const { pending, pendingCounts, answerConsent } = session.lookups
const { saved, recent, removeSaved, clearSaved, restoreSaved, clearRecent } = session.shortlist

useWebMcp(session)

const clearList = () => {
  const removed = clearSaved()
  toast(`Removed ${removed.length} saved domains`, {
    duration: 10_000,
    action: { label: 'Undo', onAction: () => restoreSaved(removed) },
  })
}
</script>

<style scoped>
.page {
  width: min(100% - 48px, 1400px);
  margin: 0 auto;
}

/*
 * The spread: index, catalog and the right rail sit side by side, separated by
 * ink rules like columns on a printed page. How it works runs under the form;
 * the rail (progress, then saved names) stays in view while the catalog
 * scrolls. Saved lives away from Recent so the two name lists never touch.
 */
.spread {
  display: grid;
  grid-template-columns: minmax(290px, 1fr) minmax(0, 1.9fr) minmax(280px, 0.95fr);
  grid-template-areas:
    'index catalog map'
    'side catalog map';
  grid-template-rows: auto 1fr;
  column-gap: 30px;
  padding: 34px 0 64px;
}

.index-col {
  grid-area: index;
  min-width: 0;
}

.catalog-col {
  grid-area: catalog;
  min-width: 0;
  padding-left: 30px;
  border-left: 1.5px solid var(--tt-ink);
}

.map-col {
  grid-area: map;
  min-width: 0;
  padding-left: 30px;
  border-left: 1.5px solid var(--tt-ink);
}

.rail {
  position: sticky;
  top: calc(env(safe-area-inset-top, 0px) + 14px);
  margin: -6px;
}

/* A long saved list scrolls inside the rail; the padding keeps focus rings
   clear of the scroll edge. */
.rail-view {
  max-height: calc(100vh - 28px);
  padding: 6px;
  overscroll-behavior: contain;
}

.rail-content {
  display: grid;
  gap: 22px;
}

.rail-bar {
  width: 8px;
  padding: 2px;
  opacity: 0;
  transition: opacity 160ms ease;
}

.rail-bar[data-visible] {
  opacity: 1;
}

.rail-thumb {
  width: 100%;
  border-radius: 3px;
  background: var(--tt-hair);
}

.side-col {
  grid-area: side;
  display: grid;
  gap: 22px;
  align-content: start;
  min-width: 0;
  padding-top: 40px;
}

.index-col h1 {
  margin: 0;
  font-size: clamp(3.1rem, 5vw, 5.3rem);
  line-height: 0.86;
  letter-spacing: -0.005em;
  text-wrap: balance;
}

.lede {
  max-width: 40ch;
  margin: 18px 0 26px;
  color: var(--tt-ink-2);
  font-size: 1.02rem;
  line-height: 1.55;
}

/* Catalog header */
.catalog-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 22px;
}

.catalog-title {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  margin: 0;
  font-weight: 400;
}

.catalog-title .tt-display {
  font-size: 2.1rem;
}

.catalog-for {
  color: var(--tt-ink-2);
  font-size: 1rem;
}

.catalog-label {
  color: var(--tt-ink);
  font-size: 1.15rem;
  font-weight: 500;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 0;
  color: var(--tt-ink-2);
  font-family: var(--tt-display);
  font-size: 0.86rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.results {
  margin-top: 12px;
}

.empty-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  margin: 24px 0 0;
  color: var(--tt-ink-2);
}

/*
 * Narrower: the progress map joins the index column and scrolls with it, so a
 * pinned strip of footsteps takes over during a check.
 */
@media (max-width: 1180px) {
  .spread {
    grid-template-columns: minmax(280px, 1fr) minmax(0, 1.8fr);
    grid-template-areas:
      'index catalog'
      'progress catalog'
      'saved catalog'
      'side catalog';
    grid-template-rows: auto auto auto 1fr;
  }

  /* The rail dissolves: its panels become cells of the spread. */
  .map-col,
  .rail,
  .rail-scroll,
  .rail-view,
  .rail-content {
    display: contents;
  }

  .rail-bar {
    display: none;
  }

  .rail-progress {
    grid-area: progress;
    margin-top: 30px;
  }

  .rail-saved {
    grid-area: saved;
    margin-top: 22px;
  }

  .side-col {
    padding-top: 22px;
  }
}

@media (max-width: 820px) {
  .spread {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'index'
      'catalog'
      'progress'
      'saved'
      'side';
    grid-template-rows: none;
    padding-top: 24px;
  }

  .catalog-col {
    margin-top: 34px;
    padding: 26px 0 0;
    border-top: 2px solid var(--tt-ink);
    border-left: 0;
  }

  .rail-saved {
    margin-top: 40px;
  }
}

@media (max-width: 640px) {
  .page {
    width: min(100% - 32px, 1400px);
  }

  .index-col h1 {
    font-size: 3.2rem;
  }

  .lede {
    margin-bottom: 22px;
    font-size: 0.98rem;
  }
}
</style>
