import { fileURLToPath, URL } from "node:url";

import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

const contractsSrc = fileURLToPath(
  new URL("../../packages/contracts/src/index.ts", import.meta.url),
);

// Component tests only: the pure-logic specs under test/lib keep running on `node:test`.
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@abinest/contracts": contractsSrc,
    },
  },
  test: {
    environment: "happy-dom",
    include: ["test/components/**/*.test.ts"],
    setupFiles: ["test/components/setup.ts"],
  },
});
