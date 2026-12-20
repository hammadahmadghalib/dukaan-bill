import { neon } from "@neondatabase/serverless";

// Same Neon database as the main shop website. Use the *pooled* DATABASE_URL.
if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL is not set. Add it in Vercel > Settings > Environment Variables.");
}
export const sql = neon(process.env.DATABASE_URL || "postgresql://invalid/invalid");
export type Row = Record<string, unknown>;
