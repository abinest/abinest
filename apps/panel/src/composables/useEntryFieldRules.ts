import { type FormItemRule } from "naive-ui";
import { ref, type Ref } from "vue";
import { type ZodType } from "zod";

import { useZodFieldRule, type ValidationField } from "@/composables/useZodForm";

/** Validates on blur, but leaves an untouched empty field alone until the first submit. */
export function useEntryFieldRules(): {
  submitted: Ref<boolean>;
  rule: (schema: ZodType, field: ValidationField) => FormItemRule;
} {
  const submitted = ref(false);
  return {
    submitted,
    rule(schema, field) {
      const base = useZodFieldRule(schema, field);
      return {
        trigger: "blur",
        validator(rule, value, callback, source, options) {
          if (value === "" && !submitted.value) {
            return true;
          }
          return base.validator!(rule, value, callback, source, options);
        },
      };
    },
  };
}
