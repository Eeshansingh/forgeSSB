import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { TanStackRouterVite } from "@tanstack/router-vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [
    TanStackRouterVite({ autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  // Local dev: Vite serves the app, and `npm run dev:api` (vercel dev) serves api/ on
  // port 3000. vercel.json's catch-all rewrite also catches Vite's own files, which is
  // why the page is blank when vercel dev serves the app itself.
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3000" },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
