import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const srcDir = decodeURIComponent(new URL("./src", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1");

// Headless component-test configuration (jsdom). This is separate from Tauri's vite.config.ts and only injects
// build-time constants and enables the jsdom environment.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": srcDir,
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify("test"),
    __BUILD_TIME__: JSON.stringify(""),
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.{ts,tsx}"],
    // Work around Node 22+'s experimental global localStorage masking jsdom's implementation; see that file.
    setupFiles: ["./vitest.setup.ts"],
  },
});
