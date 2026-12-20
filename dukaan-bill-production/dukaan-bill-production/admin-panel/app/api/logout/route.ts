import { audit, clearAdminSession, clientIp, isAdmin } from "@/lib/auth";

export async function POST(req: Request) {
  if (await isAdmin()) await audit("logout", "", clientIp(req));
  await clearAdminSession();
  return Response.json({ ok: true });
}
