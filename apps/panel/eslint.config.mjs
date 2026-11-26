import base from "@abinest/eslint-config";
import prettierRecommended from "eslint-plugin-prettier/recommended";
import pluginVue from "eslint-plugin-vue";
import tseslint from "typescript-eslint";

/** Panel (Vue 3 SPA) ESLint config — shared base + Vue SFC rules. */
export default tseslint.config(
  { ignores: ["dist/**", "eslint.config.mjs"] },
  {
    files: ["public/**/*.js"],
    languageOptions: {
      globals: { window: "readonly" },
    },
  },
  ...base,
  ...pluginVue.configs["flat/recommended"],

  {
    // .ts and .vue files must share identical project-service options. A mismatch makes
    // typescript-eslint reload the whole TS program on every .ts/.vue switch (minutes per run).
    name: "panel/project-service",
    files: ["**/*.ts", "**/*.vue"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: [".vue"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  {
    name: "panel/vue",
    files: ["**/*.vue"],
    // flat/recommended already sets vue-eslint-parser; this routes <script lang="ts"> to typescript-eslint.
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: {
      // vue-tsc already reports undefined names, with the DOM types ESLint does not know.
      "no-undef": "off",
      "vue/multi-word-component-names": "off",
      "vue/component-name-in-template-casing": ["error", "PascalCase"],
      "vue/component-api-style": ["error", ["script-setup"]],
      "vue/define-macros-order": [
        "error",
        { order: ["defineOptions", "defineProps", "defineEmits", "defineSlots"] },
      ],
      "vue/block-order": ["error", { order: ["script", "template", "style"] }],
    },
  },

  // Prettier LAST again to override Vue's stylistic rules.
  prettierRecommended,
);
