import { createDatabase } from "./db/client";
import { ensureSchema } from "./db/schema";
import { seedDatabase } from "./db/seed";
import { createApp } from "./app";
import { assertProductionSecurityConfig } from "./lib/auth";

assertProductionSecurityConfig();

const port = Number(process.env.PORT ?? 3001);

const db = createDatabase();
ensureSchema(db);
const isProd = process.env.NODE_ENV === "production";
const shouldSeedDemo = isProd
  ? process.env.SEED_DEMO_DATA === "true"
  : process.env.SEED_DEMO_DATA !== "false";
if (shouldSeedDemo) {
  await seedDatabase(db);
}

const app = createApp(db);

console.log(`Server NeoSchola API berjalan di http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
