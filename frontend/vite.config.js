import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import http from "node:http";

// Stream /api/* directly to FastAPI on 127.0.0.1:8000 (avoids Vite http-proxy ECONNRESET stalls on large payloads)
function apiProxyPlugin(targetHost = "127.0.0.1", targetPort = 8000) {
  return {
    name: "api-proxy",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/api")) return next();
        const headers = { ...req.headers, host: `${targetHost}:${targetPort}` };
        const proxyReq = http.request(
          { hostname: targetHost, port: targetPort, path: req.url, method: req.method, headers, agent: false },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res);
          }
        );
        proxyReq.on("error", (err) => {
          if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
          res.end(`API proxy error: ${err.message}`);
        });
        req.on("aborted", () => proxyReq.destroy());
        req.pipe(proxyReq);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiProxyPlugin()],
  server: { port: 5173 },
  define: {
    "import.meta.env.API_URL": JSON.stringify(process.env.API_URL || ""),
  },
});
