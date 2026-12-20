import { sql } from "@/lib/db";
import { cleanText, jsonError, normalizePhone, setSession, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const phone = normalizePhone(cleanText(body.phone, 20));
    const password = String(body.password || "");
    const rows = await sql`SELECT * FROM shops WHERE owner_phone = ${phone}`;
    const shop = rows[0] as Record<string, unknown> | undefined;
    if (!shop || !verifyPassword(password, String(shop.password_hash))) {
      return jsonError("Phone number ya password ghalat hai.", 401);
    }
    if (shop.status === "blocked") return jsonError("Account blocked hai. WhatsApp par rabta karein.", 403);
    await sql`UPDATE shops SET last_login_at = now() WHERE id = ${shop.id as string}`;
    await setSession({ shopId: shop.id as string });
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return jsonError("Login nahi ho saka.", 500);
  }
}
