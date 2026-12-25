<template>
  <div class="app-shell">
    <NuxtPage />

    <Tooltip :controller="hint">
      <TooltipContent v-slot="{ state }" class="page-hint">{{ state.payload }}</TooltipContent>
    </Tooltip>

    <ToastRegion class="toasts">
      <Toast class="toast">
        <ToastTitle class="toast-title" />
        <ToastAction class="tt-link" />
        <ToastClose class="toast-close" aria-label="Close">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </ToastClose>
      </Toast>
    </ToastRegion>
  </div>
</template>

<script setup lang="ts">
import { hint } from '~/utils/hint'
</script>

<style>
/*
 * tiptil: every ending of a name, printed like a catalog.
 * Grey newsprint and soft ink. Red is the printer's spot colour and marks
 * only the halls; ballpoint blue is the hand that circles what is free.
 * Taken names are struck through in graphite, so they recede.
 * In the dark theme, the same catalog is printed on ink-soaked charcoal stock.
 */
:root {
  color-scheme: light dark;
  --tt-paper: light-dark(#e5e1d7, #1a1917);
  --tt-paper-hi: light-dark(#eeebe4, #22211e);
  --tt-paper-lo: light-dark(#d8d3c7, #131210);
  --tt-ink: light-dark(#1b1a18, #e4dfd3);
  --tt-ink-2: light-dark(#4c4843, #bdb7ab);
  --tt-ink-3: light-dark(#635e56, #948e83);
  --tt-hair: light-dark(#b9b4a9, #4a463f);
  --tt-dot: light-dark(rgb(27 26 24 / 0.17), rgb(228 223 211 / 0.13));
  --tt-red: light-dark(#c02f2a, #e0584d);
  --tt-red-ink: light-dark(#a82824, #ea7a70);
  --tt-on-red: light-dark(#f3efe6, #1a1917);
  --tt-biro: light-dark(#2b3f9e, #9aabff);
  --tt-biro-wash: light-dark(rgb(43 63 158 / 0.08), rgb(154 171 255 / 0.1));
  --tt-graphite: light-dark(#7b766d, #8a847a);
  --tt-grain-light: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .1 0 0 0 0 .09 0 0 0 0 .08 .42 0 0 0 -.15'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  --tt-grain-dark: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .9 0 0 0 0 .88 0 0 0 0 .83 .3 0 0 0 -.11'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  --tt-grain: var(--tt-grain-light);

  --tt-radius-panel: 10px;
  --tt-radius: 6px;
  --tt-radius-stamp: 3px;

  --tt-display: 'Archivo Variable', 'Arial Narrow', 'Roboto Condensed', sans-serif;
  --tt-text: 'Archivo Variable', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  --tt-mono: 'Red Hat Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
}

/* The visitor's choice in the settings wins over the system. */
:root[data-color-scheme='light'] {
  color-scheme: light;
}

:root[data-color-scheme='dark'] {
  color-scheme: dark;
  --tt-grain: var(--tt-grain-dark);
}

/* light-dark() is for colours only. */
@media (prefers-color-scheme: dark) {
  :root:not([data-color-scheme='light']) {
    --tt-grain: var(--tt-grain-dark);
  }
}

html,
body,
#__nuxt {
  min-height: 100%;
  margin: 0;
}

body {
  color: var(--tt-ink);
  background-color: var(--tt-paper);
  background-image: var(--tt-grain);
  font-family: var(--tt-text);
  font-size: 15px;
  font-weight: 400;
  font-stretch: 94%;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  caret-color: var(--tt-biro);
  scrollbar-color: var(--tt-hair) transparent;
}

* {
  box-sizing: border-box;
}

::selection {
  color: var(--tt-paper);
  background: var(--tt-biro);
}

:focus-visible {
  outline: 2px solid var(--tt-biro);
  outline-offset: 3px;
}

::placeholder {
  color: var(--tt-ink-3);
  opacity: 1;
}

strong,
b {
  font-weight: 650;
}

.app-shell {
  min-height: 100vh;
}

.mono {
  font-family: var(--tt-mono);
  font-stretch: normal;
}

/* The catalog's loud voice: condensed black caps, for halls and titles. */
.tt-display {
  font-family: var(--tt-display);
  font-stretch: 62%;
  font-weight: 850;
  line-height: 0.9;
  text-transform: uppercase;
}

/* Codes, captions and small labels: condensed caps, never tracked wide. */
.tt-caps {
  font-family: var(--tt-display);
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.tt-panel {
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius-panel);
}

.visually-hidden {
  position: absolute !important;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

/* Buttons: printed boxes. A second line inside means pressed or hovered. */
.tt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 20px;
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: transparent;
  font-family: var(--tt-display);
  font-size: 0.95rem;
  font-stretch: 72%;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  transition:
    box-shadow 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

.tt-btn:hover:not(:disabled) {
  box-shadow:
    inset 0 0 0 2px var(--tt-paper),
    inset 0 0 0 3.5px var(--tt-ink);
}

.tt-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.tt-btn svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Ink: the one solid button per decision. */
.tt-btn-ink {
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.tt-btn-ink:hover:not(:disabled) {
  box-shadow: inset 0 0 0 2px var(--tt-paper);
}

.tt-btn-sm {
  min-height: 32px;
  padding: 0 12px;
  border-width: 1.5px;
  font-size: 0.8rem;
}

.tt-btn-sm:hover:not(:disabled) {
  box-shadow:
    inset 0 0 0 1.5px var(--tt-paper),
    inset 0 0 0 2.5px var(--tt-ink);
}

.tt-btn-ink.tt-btn-sm:hover:not(:disabled) {
  box-shadow: inset 0 0 0 1.5px var(--tt-paper);
}

/* Link: an underlined caption, for everything secondary. */
.tt-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 1px;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-decoration: underline;
  text-decoration-color: var(--tt-ink-3);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 4px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    text-decoration-color 140ms ease,
    color 140ms ease;
}

/* A button within a sentence. */
.note-link {
  display: inline;
  padding: 0;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font: inherit;
  text-align: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.tt-link:hover:not(:disabled),
.tt-link:is([data-open], [aria-expanded='true']) {
  text-decoration-color: var(--tt-ink);
}

.tt-link:is(:disabled, [data-disabled]) {
  cursor: default;
  opacity: 0.55;
}

/* What opens over the page: the registry question and the list of AI models. */
.page-popup {
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius-panel);
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  transition:
    opacity 140ms ease,
    translate 140ms ease;
}

.page-popup:is([data-starting-style], [data-ending-style]) {
  opacity: 0;
}

.page-popup:not([data-presentation='sheet']):is([data-starting-style], [data-ending-style]) {
  translate: 0 -4px;
}

.page-popup:focus,
.page-popup:focus-visible {
  outline: none;
}

/* On a small touch screen a popup comes up as a sheet. */
.page-popup[data-presentation='sheet'] {
  width: 100%;
  border-width: 2px 0 0;
  border-radius: var(--tt-radius-panel) var(--tt-radius-panel) 0 0;
}

.page-dialog {
  position: fixed;
  inset: 0;
  z-index: 21;
  height: fit-content;
  max-height: calc(100dvh - 32px);
  margin: auto;
  overflow-y: auto;
}

.page-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  background: rgb(19 18 16 / 0.42);
  transition: opacity 140ms ease;
}

.page-backdrop:is([data-starting-style], [data-ending-style]) {
  opacity: 0;
}

.page-hint {
  z-index: 30;
  max-width: 260px;
  padding: 5px 9px;
  border-radius: var(--tt-radius-stamp);
  color: var(--tt-paper);
  background: var(--tt-ink);
  font-size: 0.8rem;
  line-height: 1.4;
  transition: opacity 120ms ease;
}

.page-hint:is([data-starting-style], [data-ending-style]) {
  opacity: 0;
}

.toasts {
  z-index: 40;
  width: min(360px, calc(100vw - 32px));
  height: var(--toast-front-height);
  margin: 16px;
}

.toast {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: calc(100 - var(--toast-index));
  display: flex;
  gap: 14px;
  align-items: center;
  padding: 10px 12px 10px 16px;
  border: 2px solid var(--tt-ink);
  border-radius: 8px;
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: 0.9rem;
  translate: var(--toast-swipe-x, 0px) calc(var(--toast-index) * -10px + var(--toast-swipe-y, 0px));
  scale: calc(1 - var(--toast-index) * 0.04);
  transition:
    translate 220ms ease,
    scale 220ms ease,
    opacity 220ms ease;
  user-select: none;
}

.toast[data-expanded] {
  translate: var(--toast-swipe-x, 0px)
    calc(-1 * (var(--toast-offset) + var(--toast-index) * 10px) + var(--toast-swipe-y, 0px));
  scale: 1;
}

.toast[data-swiping] {
  transition: none;
}

.toast:is([data-starting-style], [data-ending-style]) {
  opacity: 0;
}

.toast-title {
  flex: 1;
}

.toast-close {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  color: var(--tt-ink-2);
  background: none;
  cursor: pointer;
}

.toast-close svg {
  width: 11px;
  height: 11px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.tt-spinner {
  width: 11px;
  height: 11px;
  border: 1.5px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: tt-spin 800ms linear infinite;
}

@keyframes tt-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-delay: 0ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
</style>
