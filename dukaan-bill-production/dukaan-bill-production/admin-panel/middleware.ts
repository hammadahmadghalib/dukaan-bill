import { NextRequest, NextResponse } from "next/server";

// Admin panel guard: login rate limit + noindex on everything.
// Lockout after failed logins is DB-backed (lib/auth).
const buckets = new Map<string, { count: number; resetAt: number }>();

export function middleware(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() || "unknown";

  if (req.nextUrl.pathname === "/api/login" && req.method === "POST") {
    const now = Date.now();
    const bucket = buckets.get(ip);
    if (!bucket || bucket.resetAt < now) {
      buckets.set(ip, { count: 1, resetAt: now + 60_000 });
    } else {
      bucket.count += 1;
      if (bucket.count > 5) {
        return NextResponse.json(
          { error: "Bohat zyada login koshishein. Ek minute baad try karein." },
          { status: 429, headers: { "Retry-After": "60" } }
        );
      }
    }
    if (buckets.size > 10_000) buckets.clear();
  }

  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
