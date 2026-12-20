import { sql } from "@/lib/db";
import { cleanInt, isAdmin, jsonError } from "@/lib/auth";

export async function GET(req: Request) {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  try {
    const url = new URL(req.url);
    const page = Math.max(1, cleanInt(url.searchParams.get("page"), 1, 10000));
    const limit = 50;
    const rows = await sql`
      SELECT p.id, p.amount, p.method, p.note, p.period_start, p.period_end, p.created_at,
             s.name AS shop_name, s.owner_phone
      FROM subscription_payments p JOIN shops s ON s.id = p.shop_id
      ORDER BY p.created_at DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`;
    const [totals] = await sql`
      SELECT COALESCE(sum(amount),0)::bigint AS total,
             COALESCE(sum(amount) FILTER (WHERE created_at > now() - interval '30 days'),0)::bigint AS last_30d,
             count(*)::int AS n
      FROM subscription_payments`;
    return Response.json({ payments: rows, totals, page });
  } catch (e) {
    console.error(e);
    return jsonError("Payments load nahi ho sakin.", 500);
  }
}
