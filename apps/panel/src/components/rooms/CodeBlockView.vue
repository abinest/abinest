<script setup lang="ts">
import { NodeViewContent, NodeViewWrapper, nodeViewProps } from "@tiptap/vue-3";
import { NSelect } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { messageLowlight } from "@/components/rooms/codeHighlight";

const props = defineProps(nodeViewProps);

const { t } = useI18n();

const language = computed(() => {
  const value: unknown = props.node.attrs.language;
  return typeof value === "string" ? value : "";
});

const languageClass = computed(() =>
  /^[\w+-]+$/.test(language.value) ? `language-${language.value}` : undefined,
);

const languageOptions = computed(() => {
  const names = messageLowlight
    .listLanguages()
    .slice()
    .sort((left, right) => left.localeCompare(right));
  const current = language.value;
  const values = current.length > 0 && !names.includes(current) ? [current, ...names] : names;
  return values.map((name) => ({ label: name, value: name }));
});

function onLanguageChange(value: string | null): void {
  props.updateAttributes({
    language: value && value.length > 0 ? value : null,
  });
}
</script>

<template>
  <NodeViewWrapper class="code-block-view">
    <div class="code-block-header" contenteditable="false">
      <NSelect
        class="code-block-language"
        size="tiny"
        filterable
        clearable
        :value="language.length > 0 ? language : null"
        :options="languageOptions"
        :placeholder="t('rooms.codeLanguageAuto')"
        :disabled="!editor.isEditable"
        :aria-label="t('rooms.codeLanguage')"
        @update:value="onLanguageChange"
        @mousedown.stop
        @keydown.stop
      />
    </div>
    <pre><code :class="languageClass"><NodeViewContent /></code></pre>
  </NodeViewWrapper>
</template>

<style scoped>
.code-block-language {
  width: 8.5rem;
}
</style>
