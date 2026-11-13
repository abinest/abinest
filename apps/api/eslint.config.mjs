import base from "@abinest/eslint-config";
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
  {
    // The worker graph is loaded once per plugin: keep Nest, Prisma and host code out of it.
    name: "api/plugin-worker-imports",
    files: ["src/plugins/worker/**/*.ts"],
    ignores: ["**/*.spec.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@nestjs/*", "@prisma/*", "../**", "**/generated/**"],
              message: "Plugin worker code must not import Nest, Prisma, or host modules.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.spec.ts", "**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-empty-function": "off",
    },
  },
];
