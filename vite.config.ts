import { defineConfig } from "vite";

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    // Windows 11 WebView2 is evergreen Chromium.
    target: "chrome110",
    // SPEC-001: the preview window has its own page, so markdown-it stays out of the main bundle.
    rollupOptions: { input: { main: "index.html", preview: "preview.html" } },
  },
});
