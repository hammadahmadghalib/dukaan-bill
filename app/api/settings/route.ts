import { sql } from "@/lib/db";
import { cleanText, getSession, jsonError } from "@/lib/auth";
import {
  hasWrongTypeDefaults,
  normalizeShopType,
  replaceDefaultServices,
} from "@/lib/default-services";

export async function PUT(req: Request) {
  const session = await getSession();
  if (!session?.shopId) return jsonError("Login karein.", 401);
  const body = await req.json();
  const paperSize = ["Thermal 58mm", "Thermal 80mm", "A5", "A4"].includes(body.paperSize)
    ? body.paperSize
    : "Thermal 80mm";
  const shopType = normalizeShopType(body.shopType);
  const tax = Math.min(100, Math.max(0, Number(body.taxPercent) || 0));
  const current = await sql`SELECT shop_type FROM shops WHERE id = ${session.shopId}`;
  if (!current.length) return jsonError("Account nahi mila.", 404);
  const rows = await sql`
    UPDATE shops SET name = ${cleanText(body.name, 120)}, address = ${cleanText(body.address, 200)},
      shop_type = ${shopType}, tax_percent = ${tax}, paper_size = ${paperSize},
      footer = ${cleanText(body.footer, 200)}, updated_at = now()
    WHERE id = ${session.shopId}
    RETURNING id, name, owner_phone, shop_type, address, plan, trial_ends_at,
              plan_expires_at, status, tax_percent, paper_size, footer`;
  // Shop type changed -> swap default catalog to the new type (custom
  // services kept). Same type re-saved but old wrong-type defaults still
  // present (accounts created before this fix) -> repair the catalog too.
  const typeChanged = current[0].shop_type !== shopType;
  if (typeChanged || (await hasWrongTypeDefaults(session.shopId, shopType))) {
    await replaceDefaultServices(session.shopId, shopType);
  }
  return Response.json({ shop: rows[0], servicesReseeded: typeChanged });
}
