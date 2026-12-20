import { sql } from "@/lib/db";

export const SHOP_TYPES = ["Mobile Repair", "Restaurant", "Pharmacy"] as const;
export type ShopType = (typeof SHOP_TYPES)[number];

export const SERVICE_CATEGORIES = [
  "Repair",
  "Accessories",
  "Food",
  "Drinks",
  "Medicine",
  "General",
] as const;

// Default catalog seeded per shop type. Prices are starting rates (Rs.) the
// shop owner can edit in the Services tab.
export const DEFAULT_SERVICES: Record<ShopType, [string, string, number][]> = {
  "Mobile Repair": [
    ["Screen Replacement", "Repair", 3500],
    ["Battery Replacement", "Repair", 1800],
    ["Charging Port", "Repair", 800],
    ["Software / Flash", "Repair", 500],
    ["Back Glass", "Repair", 1500],
    ["Speaker / Mic", "Repair", 700],
    ["Cover", "Accessories", 300],
    ["Protector", "Accessories", 200],
  ],
  Restaurant: [
    ["Chicken Biryani", "Food", 350],
    ["Chicken Karahi (Half)", "Food", 1200],
    ["Zinger Burger", "Food", 450],
    ["Pizza (Medium)", "Food", 1100],
    ["Daal Fry", "Food", 250],
    ["Mix Sabzi", "Food", 250],
    ["Roti / Naan", "Food", 30],
    ["Chai", "Drinks", 100],
    ["Cold Drink", "Drinks", 120],
    ["Delivery Charges", "General", 150],
  ],
  Pharmacy: [
    ["Panadol", "Medicine", 60],
    ["Disprin", "Medicine", 50],
    ["ORS", "Medicine", 80],
    ["Syrup", "Medicine", 250],
    ["Tablet Strip", "Medicine", 150],
    ["Capsule", "Medicine", 200],
    ["Vitamin", "Medicine", 500],
    ["Bandage", "General", 100],
    ["Cotton", "General", 150],
    ["Sanitizer", "General", 200],
  ],
};

export function normalizeShopType(value: unknown): ShopType {
  return (SHOP_TYPES as readonly string[]).includes(value as string)
    ? (value as ShopType)
    : "Mobile Repair";
}

// Self-migration so deploying new code before running db/schema.sql in Neon
// cannot break signup/settings: adds is_default and widens the category
// CHECK to allow Food/Drinks/Medicine. Runs once per server process.
let ensured: Promise<void> | null = null;
export function ensureServicesSchema(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await sql`ALTER TABLE services ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false`;
      const rows = await sql`
        SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = 'services_category_check'`;
      const def = String(rows[0]?.def || "");
      if (!def.includes("'Food'")) {
        await sql`ALTER TABLE services DROP CONSTRAINT IF EXISTS services_category_check`;
        await sql`
          ALTER TABLE services ADD CONSTRAINT services_category_check
          CHECK (category IN ('Repair', 'Accessories', 'Food', 'Drinks', 'Medicine', 'General'))`;
      }
    })().catch((e) => {
      ensured = null; // allow retry on next request
      throw e;
    });
  }
  return ensured;
}

export async function seedDefaultServices(shopId: string, shopType: ShopType) {
  await ensureServicesSchema();
  const existing = await sql`SELECT name FROM services WHERE shop_id = ${shopId}`;
  const have = new Set(existing.map((r) => String(r.name).toLowerCase()));
  for (const [name, category, rate] of DEFAULT_SERVICES[shopType]) {
    if (have.has(name.toLowerCase())) continue; // keep owner's own item/rate
    await sql`
      INSERT INTO services (shop_id, name, category, rate, is_default)
      VALUES (${shopId}, ${name}, ${category}, ${rate}, true)`;
  }
}

// Swap the default catalog to the new shop type. Custom services the owner
// added (is_default = false) are kept. Legacy defaults seeded before the
// is_default flag existed are matched by name against the other types'
// catalogs, which also fixes existing shops stuck with Mobile Repair items.
export async function replaceDefaultServices(shopId: string, shopType: ShopType) {
  await ensureServicesSchema();
  await sql`DELETE FROM services WHERE shop_id = ${shopId} AND is_default = true`;
  for (const type of SHOP_TYPES) {
    if (type === shopType) continue;
    for (const [name] of DEFAULT_SERVICES[type]) {
      await sql`DELETE FROM services WHERE shop_id = ${shopId} AND name = ${name}`;
    }
  }
  await seedDefaultServices(shopId, shopType);
}

// True when the shop still carries default items from a different shop type
// (e.g. a Restaurant account seeded with Mobile Repair services).
export async function hasWrongTypeDefaults(shopId: string, shopType: ShopType) {
  const rows = await sql`SELECT name FROM services WHERE shop_id = ${shopId}`;
  const names = new Set(rows.map((r) => String(r.name)));
  return SHOP_TYPES.filter((t) => t !== shopType).some((t) =>
    DEFAULT_SERVICES[t].some(([name]) => names.has(name))
  );
}
