import { sql } from "@/lib/db";
import { cleanInt, cleanText, isAdmin, jsonError } from "@/lib/auth";

export async function GET(req: Request) {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  try {
    const url = new URL(req.url);
    const q = `%${cleanText(url.searchParams.get("q"), 80)}%`;
    const plan = cleanText(url.searchParams.get("plan"), 20);
    const type = cleanText(url.searchParams.get("type"), 30);
    const status = cleanText(url.searchParams.get("status"), 20);
    const page = Math.max(1, cleanInt(url.searchParams.get("page"), 1, 10000));
    const limit = 50;
    const offset = (page - 1) * limit;
    const rows = await sql`
      SELECT s.id, s.name, s.owner_phone, s.shop_type, s.address, s.plan,
             s.trial_ends_at, s.plan_expires_at, s.status, s.created_at, s.last_login_at,
             count(DISTINCT b.id)::int AS bills_count,
             COALESCE(sum(b.total),0)::bigint AS sale_total,
             COALESCE(sum(b.total - b.paid),0)::bigint AS udhaar
      FROM shops s LEFT JOIN bills b ON b.shop_id = s.id
      WHERE (s.name ILIKE ${q} OR s.owner_phone ILIKE ${q})
        AND (${plan} = '' OR s.plan = ${plan})
        AND (${type} = '' OR s.shop_type = ${type})
        AND (${status} = '' OR s.status = ${status})
      GROUP BY s.id
      ORDER BY s.created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    const [count] = await sql`
      SELECT count(*)::int AS n FROM shops s
      WHERE (s.name ILIKE ${q} OR s.owner_phone ILIKE ${q})
        AND (${plan} = '' OR s.plan = ${plan})
        AND (${type} = '' OR s.shop_type = ${type})
        AND (${status} = '' OR s.status = ${status})`;
    return Response.json({ shops: rows, total: count.n, page });
  } catch (e) {
    console.error(e);
    return jsonError("Shops load nahi ho sakin.", 500);
  }
}
