<template>
  <section id="why-trust" class="why" aria-labelledby="why-title">
    <h2 id="why-title" class="why-title tt-display">Checks twice. <span class="why-turn">On tiptoe.</span></h2>

    <div class="sheet-row reason">
      <h3 class="tt-display">DNS does the work.</h3>
      <p>
        Your browser asks {{ firstProvider }} about each name, over HTTPS. If the name looks free, it asks
        {{ secondProvider }} a different question. You see a circle only when neither knows the name. If DNS cannot
        tell, you see a question mark.
      </p>
      <div class="proof mono" aria-hidden="true">
        <span class="answers">
          <strong>{{ firstProvider }}</strong> no such name <strong>{{ secondProvider }}</strong> no such name
        </span>
        <span class="proof-stamp tt-display">.dev<CatalogMark tone="free" :variant="1" still class="proof-pen" /></span>
      </div>
    </div>

    <div class="sheet-row reason">
      <h3 class="tt-display">We never see it.</h3>
      <p>
        No account, no tracking, and what you type never goes to tiptil. Only the registry can be certain, and your
        browser asks it only if you say yes.
      </p>
      <div class="proof mono" aria-hidden="true"><s>account</s> <s>tracking</s> <s>tiptil server</s></div>
    </div>

    <div class="sheet-row reason">
      <h3 class="tt-display">The AI is your own.</h3>
      <p>
        Want ideas for a name? Connect a model that you run yourself, with Ollama. It is off until you turn it on, and
        no AI company reads what you write.
      </p>
      <div class="proof mono" aria-hidden="true"><s>cloud model</s> <span class="own">your Ollama</span></div>
    </div>

    <p class="more">
      <Button class="tt-link" @click="openPanel({ name: 'how' })">all six steps</Button>
      “Tiptil” is Romanian for “on tiptoe”.
    </p>
  </section>
</template>

<script setup lang="ts">
import { DNS_SERVICES } from '~/config/appConfig'
import { openPanel } from '~/utils/panel'

const [firstProvider, secondProvider] = DNS_SERVICES
</script>

<style scoped>
.why {
  padding: 28px 0 20px;
  border-top: 2px solid var(--tt-red);
}

.why-title {
  margin: 0;
  padding: 34px 0 26px;
  border-bottom: 2px solid var(--tt-ink);
  font-size: clamp(2.9rem, 6.4vw, 6.1rem);
}

.why-turn {
  white-space: nowrap;
}

.reason {
  display: grid;
  grid-template-columns: 300px minmax(0, 1.35fr) minmax(0, 1fr);
  align-items: center;
  padding: 26px 0;
}

.reason:last-of-type {
  border-bottom: 0;
}

.reason h3 {
  margin: 0;
  padding-right: 20px;
  font-size: 2.2rem;
}

.reason p {
  max-width: 60ch;
  margin: 0;
  padding-right: 36px;
  color: var(--tt-ink-2);
  font-size: 1.13rem;
  line-height: 1.55;
}

.proof {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 22px;
  align-items: center;
  color: var(--tt-ink-2);
  font-size: 1.05rem;
}

.proof s {
  color: var(--tt-ink-3);
  text-decoration-color: var(--tt-graphite);
}

.own {
  color: var(--tt-biro);
}

.answers {
  display: grid;
  grid-template-columns: auto auto;
  gap: 3px 16px;
}

.answers strong {
  color: var(--tt-ink);
  font-weight: 600;
}

.proof-stamp {
  position: relative;
  display: grid;
  place-items: center;
  width: 74px;
  height: 46px;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius-stamp);
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: 1.27rem;
  text-transform: none;
}

.proof-pen {
  --pen-width: 2.8;
  top: -20%;
  left: -12%;
  width: 124%;
  height: 140%;
}

.more {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 26px;
  align-items: baseline;
  margin: 0;
  padding: 18px 0 0;
  border-top: 2px solid var(--tt-ink);
  color: var(--tt-ink-2);
}

@media (max-width: 1180px) {
  .reason {
    grid-template-columns: 240px minmax(0, 1fr);
    gap: 12px 0;
  }

  .reason p {
    padding-right: 0;
  }

  .proof {
    grid-column: 2;
  }
}

@media (max-width: 700px) {
  .why-title {
    padding: 26px 0 20px;
  }

  .reason {
    grid-template-columns: minmax(0, 1fr);
    padding: 22px 0;
  }

  .reason h3 {
    font-size: 2rem;
  }

  .proof {
    grid-column: 1;
  }
}
</style>
