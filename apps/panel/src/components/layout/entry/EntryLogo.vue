<template>
  <img class="entry-logo" src="/logo.svg" alt="" />
</template>

<style scoped>
.entry-logo {
  flex: none;
  width: var(--logo-size, 40px);
  height: var(--logo-size, 40px);
}

/* The logo file is a single dark grey, which disappears on the dark surface. */
:global(:root[data-theme="dark"] .entry-logo) {
  filter: brightness(0) invert(0.85);
}
</style>
