<script setup lang="ts">
import {
  evaluatePasswordPolicy,
  type PasswordComplexity,
  type PasswordRule,
} from "@abinest/contracts";
import { CircleCheckIcon, CircleIcon } from "@lucide/vue";
import { NIcon, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  id: string;
  password: string;
  rules: PasswordComplexity;
  /** The API refused the password because it was used recently. */
  historyRejected?: boolean;
}>();

const { t } = useI18n();

const items = computed(() => {
  const failed = new Set<PasswordRule>(evaluatePasswordPolicy(props.rules, props.password));
  const shown: PasswordRule[] = ["minLength"];
  if (props.rules.requireUppercase) {
    shown.push("uppercase");
  }
  if (props.rules.requireLowercase) {
    shown.push("lowercase");
  }
  if (props.rules.requireDigit) {
    shown.push("digit");
  }
  if (props.rules.requireSymbol) {
    shown.push("symbol");
  }
  return shown.map((rule) => ({
    rule,
    met: props.password !== "" && !failed.has(rule),
    label: t(`passwordPolicy.rules.${rule}`, { min: props.rules.minLength }),
  }));
});
</script>

<template>
  <div :id="id" class="password-rules">
    <ul class="password-rules-list" :aria-label="t('passwordPolicy.title')">
      <li v-for="item in items" :key="item.rule" class="password-rules-item">
        <NText :type="item.met ? 'success' : undefined" :depth="item.met ? undefined : 3">
          <NIcon class="password-rules-icon" :size="14">
            <CircleCheckIcon v-if="item.met" />
            <CircleIcon v-else />
          </NIcon>
          {{ item.label }}
          <span class="password-rules-status">
            {{ item.met ? t("passwordPolicy.met") : t("passwordPolicy.notMet") }}
          </span>
        </NText>
      </li>
    </ul>
    <NText v-if="historyRejected" class="password-rules-history" type="error" role="alert">
      {{ t("passwordPolicy.historyRejected") }}
    </NText>
  </div>
</template>

<style scoped>
.password-rules {
  position: relative;
}

.password-rules-list {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.75rem;
}

.password-rules-item + .password-rules-item {
  margin-top: 2px;
}

.password-rules-icon {
  vertical-align: -2px;
  margin-right: 4px;
}

.password-rules-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.password-rules-history {
  display: block;
  margin-top: 6px;
  font-size: 0.75rem;
}
</style>
