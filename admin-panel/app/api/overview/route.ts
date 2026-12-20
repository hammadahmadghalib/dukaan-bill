import { sql } from "@/lib/db";
import { isAdmin, jsonError } from "@/lib/auth";

export async function GET() {
  if (!(await isAdmin())) return jsonError("Unauthorized", 401);
  try {
    const [shops] = await sql`
      SELECT
        count(*)::int AS total_shops,
        count(*) FILTER (WHERE plan='trial' AND status='active'
          AND trial_ends_at > now())::int AS trials,
        count(*) FILTER (WHERE plan='paid' AND status='active'
          AND (plan_expires_at IS NULL OR plan_expires_at > now()))::int AS paid,
        count(*) FILTER (WHERE status='active' AND (
          (plan='trial' AND trial_ends_at <= now()) OR
          (plan='paid' AND plan_expires_at IS NOT NULL AND plan_expires_at <= now()) OR
          plan='expired'))::int AS expired,
        count(*) FILTER (WHERE status='blocked')::int AS blocked,
        count(*) FILTER (WHERE created_at::date = CURRENT_DATE)::int AS signups_today,
        count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS signups_week,
        count(*) FILTER (WHERE last_login_at > now() - interval '7 days')::int AS active_week
      FROM shops`;
    const [bills] = await sql`
      SELECT count(*)::int AS bills_total,
        count(*) FILTER (WHERE created_at::date = CURRENT_DATE)::int AS bills_today,
        COALESCE(sum(total - paid),0)::bigint AS total_udhaar,
        COALESCE(sum(total),0)::bigint AS total_sale
      FROM bills`;
    const [subs] = await sql`
      SELECT COALESCE(sum(amount) FILTER (WHERE created_at > now() - interval '30 days'),0)::bigint AS revenue_30d,
             COALESCE(sum(amount),0)::bigint AS revenue_total,
             count(*)::int AS payments_count
      FROM subscription_payments`;
    const expiring = await sql`
      SELECT id, name, owner_phone, shop_type, plan, trial_ends_at, plan_expires_at
      FROM shops WHERE status='active' AND (
        (plan='trial' AND trial_ends_at BETWEEN now() AND now() + interval '2 days') OR
        (plan='paid' AND plan_expires_at BETWEEN now() AND now() + interval '5 days'))
      ORDER BY COALESCE(plan_expires_at, trial_ends_at) LIMIT 20`;
    return Response.json({
      ...shops, ...bills, ...subs,
      revenue_monthly: Number(shops.paid || 0) * 1500,
      expiring,
    });
  } catch (e) {
    console.error(e);
    return jsonError("Data load nahi ho saka.", 500);
  }
}
