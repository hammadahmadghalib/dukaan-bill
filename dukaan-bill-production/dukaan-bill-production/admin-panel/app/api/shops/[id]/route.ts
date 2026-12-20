import { sql } from "@/lib/db";
import { audit, cleanInt, cleanText, clientIp, isAdmin, jsonError } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  const { id } = await params;
  if (!UUID.test(id)) return jsonError("Invalid shop id", 400);
  try {
    const [shop] = await sql`
      SELECT s.id, s.name, s.owner_phone, s.shop_type, s.address, s.plan,
             s.trial_ends_at, s.plan_expires_at, s.status, s.tax_percent,
             s.paper_size, s.created_at, s.updated_at, s.last_login_at,
             (SELECT count(*)::int FROM bills b WHERE b.shop_id = s.id) AS bills_count,
             (SELECT COALESCE(sum(total),0)::bigint FROM bills b WHERE b.shop_id = s.id) AS sale_total,
             (SELECT COALESCE(sum(total - paid),0)::bigint FROM bills b WHERE b.shop_id = s.id) AS udhaar,
             (SELECT count(*)::int FROM services sv WHERE sv.shop_id = s.id) AS services_count,
             (SELECT max(created_at) FROM bills b WHERE b.shop_id = s.id) AS last_bill_at
      FROM shops s WHERE s.id = ${id}`;
    if (!shop) return jsonError("Shop nahi mili.", 404);
    const payments = await sql`
      SELECT id, amount, method, note, period_start, period_end, created_at
      FROM subscription_payments WHERE shop_id = ${id}
      ORDER BY created_at DESC LIMIT 50`;
    const recentBills = await sql`
      SELECT bill_no, customer_name, total, paid, status, created_at
      FROM bills WHERE shop_id = ${id} ORDER BY created_at DESC LIMIT 10`;
    return Response.json({ shop, payments, recentBills });
  } catch (e) {
    console.error(e);
    return jsonError("Shop load nahi ho saki.", 500);
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  const { id } = await params;
  if (!UUID.test(id)) return jsonError("Invalid shop id", 400);
  const ip = clientIp(req);
  try {
    const body = await req.json();
    const action = cleanText(body.action, 30);
    const [shop] = await sql`SELECT id, name, plan, plan_expires_at, trial_ends_at, status FROM shops WHERE id = ${id}`;
    if (!shop) return jsonError("Shop nahi mili.", 404);

    if (action === "renew_paid") {
      const days = cleanInt(body.days, 1, 365) || 30;
      const amount = cleanInt(body.amount, 0, 1_000_000) || 1500;
      const method = cleanText(body.method, 40) || "manual";
      const [updated] = await sql`
        UPDATE shops SET plan = 'paid', status = 'active',
          plan_expires_at = GREATEST(COALESCE(plan_expires_at, now()), now()) + (${days} || ' days')::interval,
          updated_at = now()
        WHERE id = ${id} RETURNING plan_expires_at`;
      await sql`
        INSERT INTO subscription_payments (shop_id, amount, method, note, period_start, period_end)
        VALUES (${id}, ${amount}, ${method}, ${"Package renew " + days + " din"},
                now(), ${updated.plan_expires_at})`;
      await audit("renew_paid", `${shop.name}: +${days} din, Rs.${amount} (${method})`, ip, id);
      return Response.json({ ok: true, plan_expires_at: updated.plan_expires_at });
    }
    if (action === "extend_trial") {
      const days = cleanInt(body.days, 1, 90) || 7;
      const [updated] = await sql`
        UPDATE shops SET plan = CASE WHEN plan = 'paid' THEN plan ELSE 'trial' END,
          trial_ends_at = GREATEST(trial_ends_at, now()) + (${days} || ' days')::interval,
          updated_at = now()
        WHERE id = ${id} RETURNING trial_ends_at`;
      await audit("extend_trial", `${shop.name}: trial +${days} din`, ip, id);
      return Response.json({ ok: true, trial_ends_at: updated.trial_ends_at });
    }
    if (action === "block" || action === "unblock") {
      const status = action === "block" ? "blocked" : "active";
      await sql`UPDATE shops SET status = ${status}, updated_at = now() WHERE id = ${id}`;
      await audit(action, String(shop.name), ip, id);
      return Response.json({ ok: true, status });
    }
    return jsonError("Unknown action", 400);
  } catch (e) {
    console.error(e);
    return jsonError("Action nahi ho saka.", 500);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  const { id } = await params;
  if (!UUID.test(id)) return jsonError("Invalid shop id", 400);
  const ip = clientIp(req);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.confirm !== true) return jsonError("Delete confirm karein.", 400);
    const [shop] = await sql`SELECT name, owner_phone FROM shops WHERE id = ${id}`;
    if (!shop) return jsonError("Shop nahi mili.", 404);
    await audit("delete_shop", `${shop.name} (${shop.owner_phone})`, ip, null);
    await sql`DELETE FROM shops WHERE id = ${id}`;
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return jsonError("Shop delete nahi ho saki.", 500);
  }
}
