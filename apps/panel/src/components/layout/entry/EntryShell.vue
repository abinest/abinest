<script setup lang="ts">
import { NFlex, NLayout, NText } from "naive-ui";

import AppName from "@/components/layout/AppName.vue";
import EntryLogo from "@/components/layout/entry/EntryLogo.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";
</script>

<template>
  <NLayout position="absolute" content-class="entry">
    <div class="entry-field" aria-hidden="true">
      <EntryLogo class="entry-field-logo" />
    </div>
    <div class="entry-panel">
      <header class="entry-brand">
        <EntryLogo />
        <NText class="entry-brand-name" strong><AppName /></NText>
      </header>
      <main class="entry-main">
        <div class="entry-view">
          <RouterView />
        </div>
      </main>
      <NFlex class="entry-footer" justify="end">
        <ThemeToggle />
      </NFlex>
    </div>
  </NLayout>
</template>

<style scoped>
:deep(.entry) {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 32.5rem;
  min-height: 100%;
}

.entry-field {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--text-color-base) 3%, var(--body-color));
  --entry-pattern-strength: 15%;
}
/* Dark lines on a light surface read fainter than light lines on a dark one at the same alpha. */
:root[data-theme="dark"] .entry-field {
  --entry-pattern-strength: 9%;
}
.entry-field::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: color-mix(in srgb, var(--text-color-base) var(--entry-pattern-strength), transparent);
  /* Centred on 50vh to follow the sticky logo, not the field's own centre. */
  mask:
    url("@/assets/honeycomb-pattern.svg") 0 0 / 69.28px 120px repeat,
    radial-gradient(circle at 50% 50vh, transparent 10rem, black 26rem);
  mask-composite: intersect;
}

.entry-field-logo {
  --logo-size: clamp(12rem, 22vw, 20rem);

  /* Stays centred in view when the panel grows taller than the window. */
  position: sticky;
  top: calc(50vh - var(--logo-size) / 2);
  align-self: flex-start;
  margin-top: calc(50vh - var(--logo-size) / 2);
}

.entry-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-left: 1px solid var(--divider-color);
}

.entry-panel ::selection {
  background: color-mix(in srgb, var(--primary-color) 30%, transparent);
}

.entry-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 32px 32px 0;
}

.entry-brand-name {
  display: flex;
  min-width: 0;
  font-size: 1.125rem;
}

.entry-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  padding: 48px 32px;
}

.entry-view {
  width: 100%;
  max-width: 22.5rem;
  margin: 0 auto;
}

.entry-footer {
  padding: 0 32px 24px;
}

@media (min-width: 901px) {
  .entry-brand,
  .entry-footer {
    width: 100%;
    max-width: calc(22.5rem + 64px);
    margin: 0 auto;
    box-sizing: border-box;
  }
}

@media (max-width: 900px) {
  :deep(.entry) {
    grid-template-columns: minmax(0, 1fr);
  }

  .entry-field {
    display: none;
  }

  .entry-panel {
    border-left: 0;
  }

  .entry-brand {
    padding: 20px 20px 0;
  }

  .entry-main {
    justify-content: flex-start;
    padding: 40px 20px;
  }

  .entry-footer {
    padding: 0 20px 20px;
  }
}
</style>
