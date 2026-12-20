import { sql } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session?.shopId) return Response.json({ shop: null });
  const rows = await sql`
    SELECT id, name, owner_phone, shop_type, address, plan, trial_ends_at,
           plan_expires_at, status, tax_percent, paper_size, footer
    FROM shops WHERE id = ${session.shopId}`;
  return Response.json({ shop: rows[0] ?? null });
}
