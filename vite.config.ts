import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  build: {
    rollupOptions: {
      input: { rank2: 'rank2.html', prices2: 'prices2.html', games2: 'games2.html', planner2: 'planner2.html' },
    },
  },
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    proxy: {
      "/fpl-api": {
        target: "https://fantasy.premierleague.com",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/fpl-api/, "/api"),
      },
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
