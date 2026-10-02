import base from "@app/eslint-config";
import globals from "globals";

/** API (NestJS) ESLint config — shared base + Node/Jest globals. */
export default [
  { ignores: ["eslint.config.mjs", "dist/**"] },
  ...base,
  {
    name: "api/nest",
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
    },
  },
];
