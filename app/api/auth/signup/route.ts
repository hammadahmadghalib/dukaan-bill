import { sql } from "@/lib/db";
import { cleanText, hashPassword, jsonError, normalizePhone, setSession } from "@/lib/auth";
import { normalizeShopType, seedDefaultServices } from "@/lib/default-services";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = cleanText(body.name, 120);
    const phone = normalizePhone(cleanText(body.phone, 20));
    const password = String(body.password || "");
    const shopType = normalizeShopType(body.shopType);
    if (name.length < 2) return jsonError("Dukaan ka naam likhein.");
    if (phone.length < 10) return jsonError("Sahi phone number likhein.");
    if (password.length < 6) return jsonError("Password kam az kam 6 characters ka ho.");

    const existing = await sql`SELECT id FROM shops WHERE owner_phone = ${phone}`;
    if (existing.length) return jsonError("Is phone number par account pehle se hai. Login karein.", 409);

    const rows = await sql`
      INSERT INTO shops (name, owner_phone, password_hash, shop_type)
      VALUES (${name}, ${phone}, ${hashPassword(password)}, ${shopType})
      RETURNING id, name, owner_phone, shop_type, plan, trial_ends_at`;
    const shop = rows[0] as Record<string, unknown>;

    // Seed the catalog for the SELECTED shop type (Restaurant items for a
    // restaurant, Pharmacy items for a pharmacy, repair items otherwise).
    await seedDefaultServices(shop.id as string, shopType);
    await setSession({ shopId: shop.id as string });
    return Response.json({ shop });
  } catch (e) {
    console.error(e);
    return jsonError("Account nahi ban saka. Dobara try karein.", 500);
  }
}
