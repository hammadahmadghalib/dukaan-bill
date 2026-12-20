import { sql } from "@/lib/db";
import { cleanInt, cleanText, getSession, jsonError } from "@/lib/auth";

// "Payment mili" — record udhaar payment against a bill of this shop only.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.shopId) return jsonError("Login karein.", 401);
  const shopId = session.shopId;
  const body = await req.json();
  const billId = cleanText(body.billId, 60);
  const amount = cleanInt(body.amount, 1);
  if (!billId || amount < 1) return jsonError("Sahi amount likhein.");

  const rows = await sql`
    UPDATE bills SET paid = LEAST(total, paid + ${amount})
    WHERE id = ${billId} AND shop_id = ${shopId}
    RETURNING id, total, paid`;
  if (!rows.length) return jsonError("Bill nahi mila.", 404);
  await sql`INSERT INTO payments (shop_id, bill_id, amount) VALUES (${shopId}, ${billId}, ${amount})`;
  return Response.json({ bill: rows[0] });
}
