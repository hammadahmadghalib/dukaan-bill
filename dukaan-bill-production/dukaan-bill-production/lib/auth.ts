import crypto from "crypto";
import { cookies } from "next/headers";

const SECRET = process.env.SESSION_SECRET || "dev-only-change-me";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = (stored || "").split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function normalizePhone(phone: string): string {
  return (phone || "").replace(/[^\d]/g, "").replace(/^92/, "0");
}

type Session = { shopId?: string; exp: number };

function sign(payload: string): string {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
}

export async function setSession(session: Omit<Session, "exp">) {
  const data: Session = { ...session, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 };
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  const token = `${payload}.${sign(payload)}`;
  const store = await cookies();
  store.set("db_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

export async function clearSession() {
  const store = await cookies();
  store.delete("db_session");
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get("db_session")?.value;
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature || sign(payload) !== signature) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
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
