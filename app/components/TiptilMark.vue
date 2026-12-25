<template>
  <!-- Dotless i's carry hand-drawn rings for tittles: the name, circled. -->
  <span class="tt-mark" role="img" aria-label="tiptil">
    <span class="tt-mark-word" aria-hidden="true"
      >t<span class="tt-mark-i"
        >ı<svg class="tt-mark-ring" viewBox="0 0 20 20">
          <path
            d="M4 12.4C2.6 7.6 6.2 3.4 11 3.6c4.4.2 6.6 4 5.6 7.6-1 3.8-5.4 5.4-8.8 4-2.6-1-3.8-3.4-3.2-5.8.8-3.2 4.8-5.6 9.6-5.2 2.8.2 5 1 6.8 2.2"
          /></svg></span
      >pt<span class="tt-mark-i"
        >ı<svg class="tt-mark-ring" viewBox="0 0 20 20">
          <path
            d="M16.2 7.2C18.2 11.6 15.4 16.4 10.6 16.6 6 16.8 3 13.6 3.4 9.6c.4-4 4.4-6.6 8.4-5.8 2.6.5 4.2 2.2 4.8 4.2-2.6-2.4-6.4-3.2-10-2.4-2.4.6-4.4 1.8-5.6 3.4"
          /></svg></span
      >l</span
    >
  </span>
</template>

<style scoped>
.tt-mark {
  display: inline-block;
  color: inherit;
  line-height: 1;
}

.tt-mark-word {
  display: inline-block;
  font-family: var(--ds-font-display);
  font-stretch: var(--ds-width-display);
  font-weight: 900;
  letter-spacing: -0.005em;
  line-height: 0.8;
}

.tt-mark-i {
  position: relative;
  display: inline-block;
}

.tt-mark-ring {
  position: absolute;
  top: -0.09em;
  left: 50%;
  width: 0.29em;
  height: 0.29em;
  overflow: visible;
  transform: translateX(-50%);
}

.tt-mark-ring path {
  fill: none;
  stroke: var(--ds-pen);
  stroke-width: 2.7;
  stroke-linejoin: round;
  stroke-linecap: round;
}
</style>
