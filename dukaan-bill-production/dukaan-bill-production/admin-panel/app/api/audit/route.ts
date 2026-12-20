import { sql } from "@/lib/db";
import { cleanInt, cleanText, isAdmin, jsonError } from "@/lib/auth";

export async function GET(req: Request) {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  try {
    const url = new URL(req.url);
    const action = cleanText(url.searchParams.get("action"), 40);
    const page = Math.max(1, cleanInt(url.searchParams.get("page"), 1, 10000));
    const limit = 100;
    const rows = await sql`
      SELECT a.id, a.action, a.detail, a.actor, a.ip, a.created_at, s.name AS shop_name
      FROM admin_actions a LEFT JOIN shops s ON s.id = a.shop_id
      WHERE (${action} = '' OR a.action = ${action})
      ORDER BY a.created_at DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`;
    return Response.json({ logs: rows, page });
  } catch (e) {
    console.error(e);
    return jsonError("Audit log load nahi ho saka.", 500);
  }
}
