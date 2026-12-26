import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // also reachable from a phone on the same Wi-Fi (http://<your-pc-ip>:5173)
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
      "/uploads": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
      // Logos shipped with the project (backend/assets/logos). Like /uploads
      // these are served by the API, so the dev server has to forward them -
      // without this they 404 on port 5173 and every company falls back to a
      // letter badge.
      "/logos": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
      // Real-time chat + notifications (socket.io, incl. the websocket upgrade)
      "/socket.io": {
        target: "http://localhost:5000",
        changeOrigin: true,
        ws: true,
        // A live socket being cut when the backend restarts (nodemon) or the
        // page reloads is normal - the client reconnects on its own, so don't
        // print a scary stack trace for it.
        configure: (proxy) => {
          proxy.on("error", () => {});
        },
      },
    },
  },
});
