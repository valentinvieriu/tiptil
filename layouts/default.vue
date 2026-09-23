<template>
  <div class="app-shell">
    <NuxtPage />
  </div>
</template>

<style>
/*
 * tiptil by night.
 * One rule carries the design: warm light means "you can have this".
 * Chrome stays monochrome night-slate; lamplight is spent only on free
 * names, the Register action and the two dots in the wordmark.
 */
:root {
  color-scheme: dark;
  --tt-ground: #111720;
  --tt-wall: #161d27;
  --tt-raised: #1b2330;
  --tt-recess: #0d1219;
  --tt-line: #232d3a;
  --tt-line-soft: #1c2530;
  --tt-ink: #e4e8ee;
  --tt-mute: #8b97a6;
  --tt-faint: #5c687a;

  --tt-lamp: #f5c07e;
  --tt-lamp-text: #f3c58c;
  --tt-lamp-halo: rgb(245 184 110 / 0.34);
  --tt-lit-top: #f9d7a6;
  --tt-lit-bottom: #eeb271;
  --tt-lit-ink: #3a230c;
  --tt-halo: 1;

  --tt-moon: #dde3ea;
  --tt-moon-ink: #111720;

  --tt-unsure: #d6b07e;
  --tt-unsure-bg: rgb(214 176 126 / 0.08);
  --tt-premium: #c7b2ee;
  --tt-premium-bg: rgb(199 178 238 / 0.12);
  --tt-parked: #d49a62;
  --tt-danger: #f0968c;

  --tt-radius: 14px;
  --tt-radius-sm: 10px;

  --tt-display: "Fanwood Text", "Iowan Old Style", Georgia, serif;
  --tt-text: "Commissioner Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --tt-mono: "Red Hat Mono Variable", ui-monospace, "SF Mono", Menlo, monospace;
}

/* First light: the same rule at dawn, sunlight on a pale wall. */
:root.light {
  color-scheme: light;
  --tt-ground: #eef1f4;
  --tt-wall: #f6f8fa;
  --tt-raised: #ffffff;
  --tt-recess: #e3e8ed;
  --tt-line: #d9dfe6;
  --tt-line-soft: #e6ebf0;
  --tt-ink: #1b2430;
  --tt-mute: #5d6977;
  --tt-faint: #8e99a6;

  --tt-lamp: #e0923a;
  --tt-lamp-text: #a85b14;
  --tt-lamp-halo: rgb(232 150 62 / 0.28);
  --tt-lit-top: #ffe9c8;
  --tt-lit-bottom: #fbd39c;
  --tt-lit-ink: #5e3509;
  --tt-halo: 0;

  --tt-moon: #1b2430;
  --tt-moon-ink: #f6f8fa;

  --tt-unsure: #8f630e;
  --tt-unsure-bg: rgb(149 103 15 / 0.07);
  --tt-premium: #6b54a3;
  --tt-premium-bg: rgb(107 84 163 / 0.09);
  --tt-parked: #b0692a;
  --tt-danger: #b3261e;
}

html,
body,
#__nuxt {
  min-height: 100%;
  margin: 0;
}

body {
  color: var(--tt-ink);
  background: var(--tt-ground);
  font-family: var(--tt-text);
  font-size: 15px;
  font-weight: 300;
  line-height: 1.55;
  /* Commissioner's flair axis gives the strokes softly flared ends. */
  font-variation-settings: "FLAR" 70;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  transition: background-color 300ms ease, color 300ms ease;
}

* {
  box-sizing: border-box;
}

::selection {
  color: var(--tt-lit-ink);
  background: var(--tt-lit-top);
}

:focus-visible {
  outline: 1.5px solid var(--tt-lamp);
  outline-offset: 3px;
}

strong,
b {
  font-weight: 500;
}

.app-shell {
  min-height: 100vh;
}

.mono {
  font-family: var(--tt-mono);
}

/* The whisper: italic display for state words and titles. */
.tt-say {
  font-family: var(--tt-display);
  font-style: italic;
  font-weight: 400;
}

.visually-hidden {
  position: absolute !important;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

/* Buttons */
.tt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--tt-radius-sm);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 450;
  line-height: 1;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  transition: filter 160ms ease, box-shadow 160ms ease, color 160ms ease, background-color 160ms ease;
}

.tt-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.tt-btn svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Lit: only for acting on a name you can have. */
.tt-btn-lit {
  color: var(--tt-lit-ink);
  background: linear-gradient(180deg, var(--tt-lit-top), var(--tt-lit-bottom));
  font-weight: 500;
  box-shadow: 0 0 22px var(--tt-lamp-halo);
}

.tt-btn-lit:hover:not(:disabled) {
  filter: brightness(1.05);
  box-shadow: 0 0 30px var(--tt-lamp-halo);
}

/* Moon: the neutral bright, for starting a check. */
.tt-btn-moon {
  color: var(--tt-moon-ink);
  background: var(--tt-moon);
}

.tt-btn-moon:hover:not(:disabled) {
  filter: brightness(1.06);
}

.tt-btn-outline {
  color: var(--tt-ink);
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.tt-btn-outline:hover:not(:disabled) {
  box-shadow: inset 0 0 0 1px var(--tt-mute);
}

/* Quiet: an underlined word, for everything secondary. */
.tt-quiet {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 2px;
  border: 0;
  color: var(--tt-mute);
  background: none;
  font: inherit;
  font-size: 0.84rem;
  text-decoration: underline;
  text-decoration-color: var(--tt-faint);
  text-decoration-thickness: 1px;
  text-underline-offset: 4px;
  white-space: nowrap;
  cursor: pointer;
  transition: color 160ms ease, text-decoration-color 160ms ease;
}

.tt-quiet:hover:not(:disabled),
.tt-quiet[aria-expanded="true"] {
  color: var(--tt-ink);
  text-decoration-color: var(--tt-mute);
}

.tt-quiet:disabled {
  cursor: default;
  opacity: 0.6;
}

.tt-btn-sm {
  min-height: 34px;
  padding: 0 14px;
  font-size: 0.8125rem;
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
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
</style>
