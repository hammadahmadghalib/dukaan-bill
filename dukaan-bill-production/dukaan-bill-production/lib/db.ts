import { neon } from "@neondatabase/serverless";

// Use the Neon *pooled* DATABASE_URL (host contains "-pooler") for heavy traffic.
if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL is not set. Add it in Vercel > Settings > Environment Variables.");
}
export const sql = neon(process.env.DATABASE_URL || "postgresql://invalid");
export type Row = Record<string, unknown>;
