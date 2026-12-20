import { sql } from "@/lib/db";
import { cleanText, hashPassword, jsonError, normalizePhone, setSession } from "@/lib/auth";

const DEFAULT_SERVICES: [string, string, number][] = [
  ["Screen Replacement", "Repair", 3500],
  ["Battery Replacement", "Repair", 1800],
  ["Charging Port", "Repair", 800],
  ["Software / Flash", "Repair", 500],
  ["Back Glass", "Repair", 1500],
  ["Speaker / Mic", "Repair", 700],
  ["Cover", "Accessories", 300],
  ["Protector", "Accessories", 200],
];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = cleanText(body.name, 120);
    const phone = normalizePhone(cleanText(body.phone, 20));
    const password = String(body.password || "");
    const shopType = ["Mobile Repair", "Restaurant", "Pharmacy"].includes(body.shopType)
      ? body.shopType
      : "Mobile Repair";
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

    for (const [svcName, category, rate] of DEFAULT_SERVICES) {
      await sql`INSERT INTO services (shop_id, name, category, rate)
                VALUES (${shop.id as string}, ${svcName}, ${category}, ${rate})`;
    }
    await setSession({ shopId: shop.id as string });
    return Response.json({ shop });
  } catch (e) {
    console.error(e);
    return jsonError("Account nahi ban saka. Dobara try karein.", 500);
  }
}
