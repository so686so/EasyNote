import { defineConfig } from "vitest/config";

// SPEC-065: line coverage of the unit tests (npm run test:coverage). Files no test loads
// (the screens: main.ts, the panels, the buttons) count as not covered, so the number is
// about the whole of src and not only about what the tests happen to import.
export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/*.d.ts"],
      reporter: ["text-summary", "json-summary", "html"],
      reportsDirectory: "coverage",
    },
  },
});
