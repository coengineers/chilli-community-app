import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react()],
  server: {
    port: 21925,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:21924" },
  },
  build: { outDir: "../../dist/web", emptyOutDir: true },
});
