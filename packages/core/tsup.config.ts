import { defineConfig } from "tsup";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/adapters/solana.ts",
    "src/adapters/tron.ts",
    "src/adapters/bitcoin.ts",
    "src/adapters/lightning.ts",
  ],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: true,
  target: "es2020",
});
