import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**"],
      // data tables and the browser-only PDF writer (covered by the e2e export test)
      exclude: ["src/lib/**/__tests__/**", "src/lib/catalog/cc0Symbols.ts", "src/lib/catalog/symbolLibraries.ts", "src/lib/export/pdf.ts"],
      // a floor, not a target: CI fails if coverage of the logic layer drops below it
      thresholds: { lines: 90, functions: 85, statements: 88, branches: 74 },
    },
  },
});
