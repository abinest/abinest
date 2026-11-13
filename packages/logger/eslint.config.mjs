import base from "@abinest/eslint-config";

/** Logger (library) ESLint config — delegates to shared base config. */
export default [{ ignores: ["eslint.config.mjs", "dist/**"] }, ...base];
