import { sql } from "@/lib/db";
import { cleanInt, cleanText, getSession, jsonError } from "@/lib/auth";
import { ensureServicesSchema, SERVICE_CATEGORIES } from "@/lib/default-services";

async function requireShop() {
  const session = await getSession();
  return session?.shopId ?? null;
}

export async function POST(req: Request) {
  const shopId = await requireShop();
  if (!shopId) return jsonError("Login karein.", 401);
  const body = await req.json();
  const name = cleanText(body.name, 120);
  if (!name) return jsonError("Service ka naam likhein.");
  await ensureServicesSchema();
  const category = (SERVICE_CATEGORIES as readonly string[]).includes(body.category)
    ? body.category
    : "General";
  const rows = await sql`
    INSERT INTO services (shop_id, name, category, rate)
    VALUES (${shopId}, ${name}, ${category}, ${cleanInt(body.rate)})
    RETURNING id, name, category, rate`;
  return Response.json({ service: rows[0] });
}

export async function PUT(req: Request) {
  const shopId = await requireShop();
  if (!shopId) return jsonError("Login karein.", 401);
  const body = await req.json();
  const rows = await sql`
    UPDATE services SET name = ${cleanText(body.name, 120)}, rate = ${cleanInt(body.rate)}
    WHERE id = ${cleanText(body.id, 60)} AND shop_id = ${shopId}
    RETURNING id, name, category, rate`;
  if (!rows.length) return jsonError("Service nahi mili.", 404);
  return Response.json({ service: rows[0] });
}

export async function DELETE(req: Request) {
  const shopId = await requireShop();
  if (!shopId) return jsonError("Login karein.", 401);
  const id = new URL(req.url).searchParams.get("id") || "";
  await sql`DELETE FROM services WHERE id = ${id} AND shop_id = ${shopId}`;
  return Response.json({ ok: true });
}
