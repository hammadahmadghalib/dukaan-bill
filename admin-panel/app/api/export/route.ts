import { sql } from "@/lib/db";
import { audit, clientIp, isAdmin, jsonError } from "@/lib/auth";

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: Request) {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  try {
    const rows = await sql`
      SELECT s.name, s.owner_phone, s.shop_type, s.address, s.plan, s.status,
             s.trial_ends_at, s.plan_expires_at, s.created_at, s.last_login_at,
             count(DISTINCT b.id)::int AS bills_count,
             COALESCE(sum(b.total),0)::bigint AS sale_total,
             COALESCE(sum(b.total - b.paid),0)::bigint AS udhaar
      FROM shops s LEFT JOIN bills b ON b.shop_id = s.id
      GROUP BY s.id ORDER BY s.created_at DESC LIMIT 10000`;
    const header = ["Shop Name","Owner Phone","Shop Type","Address","Plan","Status",
      "Trial Ends","Plan Expires","Created","Last Login","Bills","Sale Total","Udhaar"];
    const lines = [header.join(",")];
    for (const r of rows as Record<string, unknown>[]) {
      lines.push([r.name, r.owner_phone, r.shop_type, r.address, r.plan, r.status,
        r.trial_ends_at, r.plan_expires_at, r.created_at, r.last_login_at,
        r.bills_count, r.sale_total, r.udhaar].map(csvCell).join(","));
    }
    await audit("export_csv", `${rows.length} shops exported`, clientIp(req));
    return new Response(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="dukaan-bill-shops.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error(e);
    return jsonError("Export nahi ho saka.", 500);
  }
}
