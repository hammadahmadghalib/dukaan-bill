import { sql } from "@/lib/db";
import { cleanInt, cleanText, getSession, jsonError } from "@/lib/auth";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.shopId) return jsonError("Login karein.", 401);
  const shopId = session.shopId;
  const body = await req.json();

  const shopRows = await sql`SELECT status, tax_percent FROM shops WHERE id = ${shopId}`;
  const shop = shopRows[0] as Record<string, unknown> | undefined;
  if (!shop) return jsonError("Shop nahi mili.", 404);
  if (shop.status === "blocked") return jsonError("Account blocked hai.", 403);

  const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  const cleanItems = items
    .map((i: Record<string, unknown>) => ({
      name: cleanText(i.name, 120),
      qty: cleanInt(i.qty, 1, 1000),
      rate: cleanInt(i.rate),
    }))
    .filter((i: { name: string }) => i.name);
  if (!cleanItems.length) return jsonError("Kam az kam ek item add karein.");

  const subtotal = cleanItems.reduce((s: number, i: { qty: number; rate: number }) => s + i.qty * i.rate, 0);
  const discount = Math.min(subtotal, cleanInt(body.discount));
  const taxPercent = Number(shop.tax_percent) || 0;
  const taxAmount = Math.round(((subtotal - discount) * taxPercent) / 100);
  const total = subtotal - discount + taxAmount;
  const paid = Math.min(total, cleanInt(body.paid));
  const status = ["Received", "In Repair", "Ready", "Delivered"].includes(body.status)
    ? body.status
    : "Received";

  const rows = await sql`
    INSERT INTO bills (shop_id, customer_name, customer_phone, model, imei, problem,
                       warranty_days, status, subtotal, discount, tax_amount, total, paid)
    VALUES (${shopId}, ${cleanText(body.customerName, 120)}, ${cleanText(body.customerPhone, 20)},
            ${cleanText(body.model, 120)}, ${cleanText(body.imei, 40)}, ${cleanText(body.problem, 300)},
            ${cleanInt(body.warrantyDays, 0, 3650)}, ${status}, ${subtotal}, ${discount},
            ${taxAmount}, ${total}, ${paid})
    RETURNING *`;
  const bill = rows[0] as Record<string, unknown>;
  for (const item of cleanItems) {
    await sql`INSERT INTO bill_items (bill_id, shop_id, name, qty, rate)
              VALUES (${bill.id as string}, ${shopId}, ${item.name}, ${item.qty}, ${item.rate})`;
  }
  return Response.json({ bill: { ...bill, items: cleanItems } });
}
