import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In dev, /api calls go to the FastAPI server, so no CORS setup is needed locally.
    proxy: { "/api": "http://localhost:8000" },
  },
});
