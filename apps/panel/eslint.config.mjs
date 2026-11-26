import base from "@abinest/eslint-config";
import prettierRecommended from "eslint-plugin-prettier/recommended";
import pluginVue from "eslint-plugin-vue";
import tseslint from "typescript-eslint";
import vueParser from "vue-eslint-parser";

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
    name: "panel/vue",
    files: ["**/*.vue"],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        projectService: true,
        extraFileExtensions: [".vue"],
        tsconfigRootDir: process.cwd(),
      },
    },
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
