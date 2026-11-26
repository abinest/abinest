<script setup lang="ts">
import { NCard, NDivider, NText } from "naive-ui";

defineProps<{
  title: string;
  description: string;
  /** Draws the rule above a section that follows another one. */
  divided?: boolean;
}>();

const slots = defineSlots<{
  default(): unknown;
  footer?(): unknown;
}>();
</script>

<template>
  <section class="settings-section">
    <NDivider v-if="divided" class="settings-section-divider" />
    <div class="settings-section-layout">
      <div class="settings-section-intro">
        <h2 class="settings-section-title">{{ title }}</h2>
        <NText class="settings-section-description" depth="3" tag="p">{{ description }}</NText>
      </div>
      <NCard
        class="settings-section-card"
        size="small"
        :segmented="slots.footer ? { footer: 'soft' } : false"
      >
        <slot />
        <template v-if="slots.footer" #footer>
          <slot name="footer" />
        </template>
      </NCard>
    </div>
  </section>
</template>

<style scoped>
/* The container is the section, so a wide or resized directory sider is accounted for. */
.settings-section {
  container-type: inline-size;
  padding-top: 8px;
}

.settings-section-divider {
  margin: 12px 0 28px;
}

.settings-section-layout {
  display: grid;
  grid-template-columns: minmax(200px, 280px) minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}

.settings-section-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 500;
  line-height: 1.4;
  text-wrap: balance;
}

.settings-section-description {
  margin: 4px 0 0;
  max-width: 65ch;
}

@container (max-width: 720px) {
  .settings-section-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
}
</style>
