import { createRequire } from "node:module";
import { dirname } from "node:path";
import express from "express";
import type { Express } from "express";
import { openApiSpec } from "../openapi";
import { authConfig } from "../auth/config";

const require = createRequire(import.meta.url);

const renderDocsHtml = (): string => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>FastNextJS API — Interactive Docs</title>
    <link rel="icon" type="image/png" href="/docs-assets/favicon-32x32.png" />
    <link rel="stylesheet" href="/docs-assets/swagger-ui.css" />
    <style>
      body { margin: 0; }
      .fn-topbar {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 24px; background: #111827; color: #f9fafb;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      .fn-topbar strong { font-size: 1.05rem; letter-spacing: -0.01em; }
      .fn-topbar span { color: #a5b4fc; font-size: 0.8rem; margin-left: 8px; font-weight: 600; }
      .fn-topbar a { color: #c7d2fe; text-decoration: none; font-size: 0.88rem; margin-left: 16px; }
      .fn-topbar a:hover { color: #fff; text-decoration: underline; }
      .swagger-ui .topbar { display: none; }
    </style>
  </head>
  <body>
    <div class="fn-topbar">
      <div><strong>FastNextJS</strong><span>Interactive API Documentation</span></div>
      <div>
        <a href="/openapi.json" target="_blank" rel="noreferrer">openapi.json</a>
        <a href="https://github.com/Aderajew-Aysheshim/fast-nextjs" target="_blank" rel="noreferrer">GitHub</a>
      </div>
    </div>
    <div id="swagger-ui"></div>
    <script src="/docs-assets/swagger-ui-bundle.js"></script>
    <script src="/docs-assets/swagger-ui-standalone-preset.js"></script>
    <script>
      window.addEventListener("load", function () {
        window.ui = SwaggerUIBundle({
          url: "/openapi.json",
          dom_id: "#swagger-ui",
          presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
          layout: "StandaloneLayout",
          deepLinking: true,
          tryItOutEnabled: true,
          defaultModelsExpandDepth: 1,
          defaultModelExpandDepth: 1,
          persistAuthorization: true,
          docExpansion: "none"
        });
      });
    </script>
  </body>
</html>`;

export const registerDocs = (app: Express): void => {
  if (!authConfig.enableDocs) return;

  const swaggerDistPath = dirname(require.resolve("swagger-ui-dist/package.json"));

  app.get("/openapi.json", (_req, res) => {
    res.status(200).json(openApiSpec);
  });

  app.get(["/docs", "/docs/"], (_req, res) => {
    res.status(200).type("html").send(renderDocsHtml());
  });

  app.get("/api-docs", (_req, res) => {
    res.redirect(302, "/docs");
  });

  app.use("/docs-assets", express.static(swaggerDistPath, { index: false, maxAge: "1h" }));
};
