import base from "@abinest/eslint-config";

/** API baseline tool ESLint config — delegates to shared base config. */
export default [
  { ignores: ["eslint.config.mjs", "bin/**", "dist/**", "dist-test/**"] },
  ...base,
  {
    files: ["test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-floating-promises": "off",
    },
  },
];
