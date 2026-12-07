import "dotenv/config";
import { createDatabaseConnection } from "./client.js";
import { seedDatabase } from "./seed.js";

async function main() {
  const conn = await createDatabaseConnection();
  try {
    await conn.migrate();
    const seeded = await seedDatabase(conn.db);
    console.log(seeded ? "Seed completed." : "Database already seeded; skipping.");
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
