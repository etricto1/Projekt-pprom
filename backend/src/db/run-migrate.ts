import "dotenv/config";
import { createDatabaseConnection } from "./client.js";

async function main() {
  const conn = await createDatabaseConnection();
  try {
    await conn.migrate();
    console.log(`Migrations applied successfully (${conn.driver}).`);
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
