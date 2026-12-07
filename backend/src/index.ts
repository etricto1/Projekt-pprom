import "dotenv/config";
import { createApp } from "./api/app.js";
import { createDatabaseConnection } from "./db/client.js";
import { seedDatabase } from "./db/seed.js";
import { createRepositories } from "./repositories/index.js";
import { createServices } from "./services/index.js";

async function bootstrap() {
  const port = Number(process.env.PORT ?? 3000);
  const conn = await createDatabaseConnection({
    pglitePath: process.env.DATABASE_URL ? undefined : "./.pglite"
  });

  await conn.migrate();
  if (process.env.SEED_ON_START !== "false") {
    const seeded = await seedDatabase(conn.db);
    if (seeded) {
      console.log("Initial synthetic data seeded for Dřevěnka s.r.o.");
    }
  }

  const repos = createRepositories(conn.db);
  const services = createServices(repos);
  const app = createApp(services);

  const server = app.listen(port, () => {
    console.log(`Dřevěnka backend listening on http://localhost:${port} (driver: ${conn.driver})`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await conn.close();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("Failed to start backend:", err);
  process.exit(1);
});
