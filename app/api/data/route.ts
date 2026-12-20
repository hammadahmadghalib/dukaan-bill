import { sql } from "@/lib/db";
import { getSession, jsonError } from "@/lib/auth";

// Dashboard + lists for the logged-in shop only (shop_id isolation everywhere).
export async function GET(req: Request) {
  const session = await getSession();
  if (!session?.shopId) return jsonError("Login karein.", 401);
  const shopId = session.shopId;
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const limit = Math.min(100, Math.max(10, Number(url.searchParams.get("limit")) || 50));
  const offset = (page - 1) * limit;
  const search = (url.searchParams.get("q") || "").trim();

  const [shopRows, services, bills, totals] = await Promise.all([
    sql`SELECT id, name, owner_phone, shop_type, address, plan, trial_ends_at,
               plan_expires_at, status, tax_percent, paper_size, footer
        FROM shops WHERE id = ${shopId}`,
    sql`SELECT id, name, category, rate FROM services
        WHERE shop_id = ${shopId} ORDER BY category, name`,
    search
      ? sql`SELECT b.*, COALESCE(json_agg(i) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
            FROM bills b LEFT JOIN bill_items i ON i.bill_id = b.id
            WHERE b.shop_id = ${shopId}
              AND (b.customer_name ILIKE ${"%" + search + "%"}
                   OR b.customer_phone ILIKE ${"%" + search + "%"}
                   OR b.model ILIKE ${"%" + search + "%"})
            GROUP BY b.id ORDER BY b.created_at DESC LIMIT ${limit} OFFSET ${offset}`
      : sql`SELECT b.*, COALESCE(json_agg(i) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
            FROM bills b LEFT JOIN bill_items i ON i.bill_id = b.id
            WHERE b.shop_id = ${shopId}
            GROUP BY b.id ORDER BY b.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
    sql`SELECT
          COALESCE(SUM(total) FILTER (WHERE created_at::date = CURRENT_DATE), 0)::int AS today_sale,
          COUNT(*) FILTER (WHERE created_at::date = CURRENT_DATE)::int AS today_bills,
          COALESCE(SUM(paid) FILTER (WHERE created_at::date = CURRENT_DATE), 0)::int AS today_cash,
          COALESCE(SUM(GREATEST(total - paid, 0)), 0)::int AS total_udhaar
        FROM bills WHERE shop_id = ${shopId}`,
  ]);

  return Response.json({ shop: shopRows[0] ?? null, services, bills, totals: totals[0], page, limit });
}
