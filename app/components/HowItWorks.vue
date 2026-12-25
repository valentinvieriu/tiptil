<template>
  <ol class="steps">
    <li v-for="(step, index) in STEPS" :key="step.title">
      <span class="step-number" aria-hidden="true">{{ index + 1 }}</span>
      <div><strong>{{ step.title }}</strong> {{ step.text }}</div>
    </li>
  </ol>
  <h3 class="marks-title tt-caps">What the marks mean</h3>
  <MarkGuide />
</template>

<script setup lang="ts">
import { DNS_SERVICES } from '~/config/appConfig'

const [first, second] = DNS_SERVICES

const STEPS = [
  {
    title: `First, ask ${first}.`,
    text: `Who runs this name? If ${first} finds nameservers, somebody has it, and one question was enough. Most taken names end here.`,
  },
  {
    title: `Then ask ${second} something else.`,
    text: 'A name can be sold and still have broken nameservers. Then it looks free, but it is not. So tiptil asks a second company a different question, one that the registry’s own records answer.',
  },
  {
    title: 'Try a nonsense name.',
    text: 'Some endings, such as .ph, say yes to every name. So before tiptil believes a yes, it asks about a name that nobody has. If that one “exists” too, a yes means nothing, and the name needs better proof.',
  },
  {
    title: 'Look for a sign in the window.',
    text: 'Taken is not always the end. Some owners write in DNS that the name is for sale. Others park it on a page made for selling. tiptil marks both.',
  },
  {
    title: 'Only now, draw a circle.',
    text: 'Two companies, two questions, and both say that the name does not exist. Then it is “likely free”. If one of them stays silent, tiptil writes a question mark. It does not guess.',
  },
  {
    title: 'Want to be sure? You decide.',
    text: 'Only the registry, the company that runs an ending, can confirm it. It then sees the name and your IP address, so tiptil asks you first. tiptil can ask once, or after each search. The list of registries comes from IANA, the office that keeps all endings, and only after your yes. A second circle means that the registry has no record of the name either.',
  },
]
</script>

<style scoped>
.steps {
  display: grid;
  gap: var(--ds-gap-group);
  margin: 0;
  padding: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-base);
  list-style: none;
}

.steps li {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  gap: var(--ds-gap-group);
}

.steps strong {
  display: block;
  color: var(--ds-ink-1);
}

.step-number {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  color: var(--ds-ink-1);
  font-family: var(--ds-font-display);
  font-size: var(--ds-text-sm);
  font-stretch: var(--ds-width-label);
  font-weight: var(--ds-weight-extrabold);
}

.marks-title {
  margin: 30px 0 0;
  padding-top: 18px;
  border-top: var(--ds-border-rule);
  font-size: var(--ds-text-base);
}
</style>
