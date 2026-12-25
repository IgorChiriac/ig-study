import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // "prompt", not "autoUpdate": the latter reloads the page by itself,
      // which mid-lecture means mid-sentence in a note.
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["apple-touch-icon.png"],
      manifest: {
        name: "ig-study",
        short_name: "ig-study",
        description: "Watch a lecture, write what you understood, get quizzed on it later.",
        start_url: "/",
        display: "standalone",
        background_color: "#1a1b1e",
        theme_color: "#1a1b1e",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Only the app shell is cached. There is deliberately no runtime rule
        // for the API: a service worker that touches the video route has to
        // reproduce its 206 semantics exactly, or WebKit plays nothing.
        globPatterns: ["**/*.{js,css,html,png}"],
        navigateFallback: "/index.html",
        // Firebase's sign-in handler lives under /__/ on this same origin.
        // Answering it with the app shell breaks signing in.
        navigateFallbackDenylist: [/^\/__\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { outDir: "dist", sourcemap: false },
});
