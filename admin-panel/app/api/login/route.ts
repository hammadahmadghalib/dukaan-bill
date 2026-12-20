import {
  audit, cleanText, clientIp, jsonError, normalizePhone,
  recentFailedLogins, setAdminSession, verifyPassword,
} from "@/lib/auth";

export async function POST(req: Request) {
  const ip = clientIp(req);
  try {
    const adminPhone = normalizePhone(process.env.ADMIN_PHONE || "");
    const hash = process.env.ADMIN_PASSWORD_HASH || "";
    if (!adminPhone || !hash.includes(":")) {
      return jsonError("Admin login configure nahi hai. ADMIN_PHONE aur ADMIN_PASSWORD_HASH set karein.", 500);
    }
    if ((await recentFailedLogins(ip)) >= 5) {
      await audit("login_lockout", "5 failed attempts in 15 minutes", ip);
      return jsonError("Bohat zyada ghalat koshishein. 15 minute baad dobara try karein.", 429);
    }
    const body = await req.json();
    const phone = normalizePhone(cleanText(body.phone, 20));
    const password = String(body.password || "");

    if (phone !== adminPhone || !verifyPassword(password, hash)) {
      await audit("login_failed", "wrong phone/password", ip);
      return jsonError("Phone number ya password ghalat hai.", 401);
    }
    await setAdminSession();
    await audit("login_success", "phone + password", ip);
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return jsonError("Login nahi ho saka.", 500);
  }
}
