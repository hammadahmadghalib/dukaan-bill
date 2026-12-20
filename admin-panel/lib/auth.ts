import crypto from "crypto";
import { cookies } from "next/headers";
import { sql } from "./db";

// ===== Admin-only auth. Nobody except Hamad: phone + scrypt password hash
// + lockout + audit log. =====

const SECRET = process.env.ADMIN_SESSION_SECRET || "dev-only-change-me";
const COOKIE = "db_admin_session";
const SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours

export function normalizePhone(phone: string): string {
  return (phone || "").replace(/[^\d]/g, "").replace(/^92/, "0");
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = (stored || "").split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return (h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip")?.trim() || "unknown");
}

// ---- Session cookie (httpOnly, signed, 12h) ----
function sign(payload: string): string {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
}

export async function setAdminSession() {
  const payload = Buffer.from(JSON.stringify({ admin: true, exp: Date.now() + SESSION_MS }))
    .toString("base64url");
  const store = await cookies();
  store.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
}

export async function clearAdminSession() {
  const store = await cookies();
  store.delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload);
  if (signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.admin === true && data.exp > Date.now();
  } catch { return false; }
}

// ---- Audit log + lockout (stored in DB, works across serverless instances) ----
export async function audit(action: string, detail = "", ip = "", shopId: string | null = null) {
  try {
    await sql`INSERT INTO admin_actions (action, shop_id, detail, actor, ip)
              VALUES (${action}, ${shopId}, ${detail.slice(0, 500)}, 'admin', ${ip})`;
  } catch (e) { console.error("audit failed", e); }
}

export async function recentFailedLogins(ip: string): Promise<number> {
  try {
    const rows = await sql`
      SELECT count(*)::int AS n FROM admin_actions
      WHERE action = 'login_failed' AND ip = ${ip}
        AND created_at > now() - interval '15 minutes'`;
    return Number(rows[0]?.n || 0);
  } catch { return 0; }
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
export function cleanText(value: unknown, max = 200): string {
  return String(value ?? "").trim().slice(0, max);
}
export function cleanInt(value: unknown, min = 0, max = 100_000_000): number {
  const n = Math.round(Number(value) || 0);
  return Math.min(max, Math.max(min, n));
}
