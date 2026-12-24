<template>
  <section id="how-it-works" class="how tt-panel" aria-labelledby="how-title">
    <h2 id="how-title" class="how-title tt-caps">How it works</h2>
    <ol>
      <li>
        <span class="how-n" aria-hidden="true">1</span>
        <div>
          <strong>Your browser asks DNS directly.</strong>
          DNS is the address book of the internet. Your browser asks {{ firstProvider }} if each domain is in it. Your
          search does not go through tiptil.
        </div>
      </li>
      <li>
        <span class="how-n" aria-hidden="true">2</span>
        <div>
          <strong>No record usually means free.</strong>
          If {{ firstProvider }} has no record of a domain, or no clear answer, your browser asks
          {{ secondProvider }} too. If both have no record, tiptil says “likely free”. DNS cannot prove it: some
          registered domains are not in DNS.
        </div>
      </li>
      <li>
        <span class="how-n" aria-hidden="true">3</span>
        <div>
          <strong>You decide when to ask the registry.</strong>
          A registry is the company that runs an ending, such as .com. Its lookup (RDAP) gives a more certain answer.
          But your browser then sends the domain to the registry, so tiptil asks you first.
        </div>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { DNS_SERVICES } from '~/config/appConfig'

const [firstProvider, secondProvider] = DNS_SERVICES
</script>

<style scoped>
/* How it works: numbered boxes, as in a catalog's visitor notes. */
.how {
  padding: 14px 16px 16px;
}

.how-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
}

.how ol {
  display: grid;
  gap: 14px;
  margin: 12px 0 0;
  padding: 0;
  color: var(--tt-ink-2);
  font-size: 0.84rem;
  line-height: 1.5;
  list-style: none;
}

.how li {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  gap: 12px;
}

.how-n {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 3px;
  color: var(--tt-ink);
  font-family: var(--tt-display);
  font-size: 0.85rem;
  font-stretch: 70%;
  font-weight: 850;
}

.how strong {
  display: block;
  color: var(--tt-ink);
  font-weight: 650;
}
</style>
