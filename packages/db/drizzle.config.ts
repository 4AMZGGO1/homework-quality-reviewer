import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://homework:homework@localhost:5432/homework",
  },
  migrations: {
    prefix: "timestamp",
  },
  strict: true,
  verbose: true,
});
