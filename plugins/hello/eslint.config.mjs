import base from "@abinest/eslint-config";

/** Hello plugin ESLint config — delegates to shared base config. */
export default [
  {
    ignores: [
      "eslint.config.mjs",
      "dist/**",
      "src/generated/**",
      "src/**/*.spec.ts",
      "prisma.config.ts",
    ],
  },
  ...base,
];
