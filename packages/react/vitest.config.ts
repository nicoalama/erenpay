import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    restoreMocks: true,
    coverage: {
      exclude: ["src/ui/**", "scripts/**", "src/index.ts", "tsup.config.ts", "vitest.config.ts", "dist/**"],
    },
  },
});
