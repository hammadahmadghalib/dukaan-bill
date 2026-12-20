import { NextRequest, NextResponse } from "next/server";

// In-memory per-IP rate limiting. Good for a single Vercel region/startup scale.
// At heavy scale move this to Cloudflare rate-limit rules or Upstash Redis
// (shared across instances) — see README "Heavy traffic".
const buckets = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const LIMITS: Record<string, number> = {
  "/api/auth/login": 10,
  "/api/auth/signup": 5,
};
const DEFAULT_LIMIT = 120;

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (!path.startsWith("/api/")) return NextResponse.next();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = LIMITS[path] ?? DEFAULT_LIMIT;
  const key = `${ip}:${path}`;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return NextResponse.next();
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return NextResponse.json(
      { error: "Bohat zyada requests. Ek minute baad dobara try karein." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }
  if (buckets.size > 10_000) buckets.clear();
  return NextResponse.next();
}

export const config = { matcher: ["/api/:path*"] };
