import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/ui/tailwind-preset.ts"],
  publicDir: "src/ui/public",
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: true,
  target: "es2020",
  external: ["react", "react-dom", "@erenpay/core", "lucide-react", "qrcode.react"],
});
