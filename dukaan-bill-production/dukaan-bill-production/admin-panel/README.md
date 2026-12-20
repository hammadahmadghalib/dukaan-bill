# Dukaan Bill — Admin Panel (SEPARATE app, sirf Hamad)

Yeh admin panel main website se **bilkul alag** Next.js app hai. Main shop
website mein koi admin link, route ya code nahi hai. Isko alag Vercel project
par deploy karein, masalan `admin.dukaanbill.pk`, aur sirf Hamad login kar sakta hai.
Database wohi Neon hai jo main website use karti hai (same `DATABASE_URL`).

## Security — koi aur access nahi kar sakta
- Login: `ADMIN_PHONE` + password, password sirf **scrypt hash** mein
  (`ADMIN_PASSWORD_HASH`), plain password kahin store nahi hota.
- Alag deployment/subdomain (`admin.dukaanbill.pk`), main website par
  admin ka koi link ya route nahi.
- Login rate limit (5/min/IP) + **lockout**: 5 ghalat koshishein / 15 minute = block.
- Session: httpOnly, signed, SameSite=Strict cookie, 12 ghantay.
- `noindex` headers + robots disallow — Google par nahi aayega.
- **Audit log**: har login attempt (success/fail/IP) aur har action
  (renew, block, delete, export) `admin_actions` table mein record hota hai.

## Features
- Dashboard: total shops, trials, paid, expired, blocked, monthly revenue
  (Rs. 1,500 × paid), revenue 30 din, bills aaj/total, total udhaar,
  signups aaj/7 din, active shops, expiry qareeb shops (renewal reminder).
- Shops list: search + plan/type/status filters, bills/udhaar per shop.
- Shop detail: owner, phone, type, plan, expiry, bills, sale, udhaar,
  services, last login/bill, subscription payments, recent bills.
- Actions: **Package Renew +30 din** (payment record bhi banta hai),
  Trial +7 din, Block/Unblock, Delete shop (double confirm), WhatsApp owner.
- Payments history table, Audit log viewer, Shops CSV export.

## Deploy (alag Vercel project)
1. Pehle Neon mein root `db/schema.sql` run karein (admin tables bhi ban jayengi).
2. Password hash banayein:
   ```bash
   cd admin-panel
   npm install
   npm run hash-password -- "ApnaStrongPassword"
   ```
3. GitHub repo mein yeh folder bhi push karein (root repo ke andar `admin-panel/`).
4. Vercel → **Add New → Project** → wohi repo import karein →
   **Root Directory: `admin-panel`** set karein.
5. Environment Variables (sirf is admin project mein):
   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled connection string (main site wali) |
   | `ADMIN_SESSION_SECRET` | Long random (`openssl rand -hex 32`), main site se alag |
   | `ADMIN_PHONE` | `03359635567` |
   | `ADMIN_PASSWORD_HASH` | Step 2 wala hash |
6. Deploy → Vercel project → Settings → Domains → `admin.dukaanbill.pk` add karein,
   DNS mein woh CNAME record lagayein jo Vercel dikhaye.
7. `admin.dukaanbill.pk` khol kar login test karein.

## Security checklist
- [ ] Strong unique admin password, hash sirf Vercel env mein
- [ ] `ADMIN_SESSION_SECRET` main site ke `SESSION_SECRET` se alag
- [ ] Admin URL kisi ko share na karein, main website par link nahi hai
- [ ] Audit log haftay mein check karein (ghalat login koshishein nazar aayengi)
