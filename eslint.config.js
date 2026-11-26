import base from "@abinest/eslint-config";

/** Root ESLint flat config — shared base applies across the monorepo. */
export default [
  // Agent tooling is vendored third-party code, not part of this project.
  { ignores: [".claude/**", ".cursor/**", ".github/skills/**"] },
  ...base,
  {
    // Command-line release scripts report to stdout on purpose.
    files: ["scripts/**"],
    rules: { "no-console": "off" },
  },
];
