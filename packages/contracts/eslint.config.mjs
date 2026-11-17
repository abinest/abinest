import base from "@abinest/eslint-config";

/** Contracts (library) ESLint config — delegates to shared base config. */
export default [{ ignores: ["eslint.config.mjs", "dist/**", "dist-test/**"] }, ...base];
