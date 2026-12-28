import { authConfig } from "./auth/config";
import { getAuthDb } from "./auth/db";
import { seedDemoAdminIfEnabled } from "./auth/service";
import { app } from "./app";

const PORT = Number(process.env.PORT ?? 3000);

const bootstrap = async () => {
  getAuthDb();
  await seedDemoAdminIfEnabled();

  const server = app.listen(PORT, () => {
    console.log(`API server listening on http://localhost:${PORT}`);
    if (authConfig.enableDocs) {
      console.log(`Interactive API docs: http://localhost:${PORT}/docs`);
    }
    if (authConfig.seedDemoAdmin) {
      console.log(
        `[auth] Dev admin ready: ${authConfig.demoAdminEmail} / ${authConfig.demoAdminPassword} (never seeded in production)`,
      );
    }
    if (authConfig.isProduction) {
      console.log("[security] Running in production mode (Secure cookies and strict origin checks active).");
    }
  });

  server.headersTimeout = 30_000;
  server.requestTimeout = 60_000;
  server.keepAliveTimeout = 65_000;

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
};

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
