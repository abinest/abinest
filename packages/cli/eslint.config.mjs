import base from "@abinest/eslint-config";

/** Plugin bundler ESLint config — delegates to shared base config. */
export default [
  { ignores: ["eslint.config.mjs", "dist/**"] },
  ...base,
  {
    files: ["src/**/*.spec.ts"],
    rules: {
      "@typescript-eslint/no-empty-function": "off",
      "@typescript-eslint/no-floating-promises": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
    },
  },
];
