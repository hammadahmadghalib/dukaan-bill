# Dukaan Bill — Production Billing Software

Roman Urdu billing software for Pakistani Mobile Repair, Restaurant and Pharmacy shops.
Bill, print (Thermal 58/80mm, A5, A4), udhaar, WhatsApp yaad-dahani, services, settings.
**2 din FREE, phir Rs. 1,500/month.**
Stack: **Next.js (App Router, TypeScript) + Neon serverless Postgres + Vercel**.

## Do alag apps, do alag Vercel projects

| App | Folder | Domain | Kaun use karega |
|---|---|---|---|
| Main shop website | `./` (root) | `dukaanbill.pk` | Shop owners (signup/login, billing) |
| **Admin Panel** | `admin-panel/` | `admin.dukaanbill.pk` | **Sirf Hamad** |

Admin panel main website se **bilkul alag** hai: main website mein koi admin
link, route ya code nahi hai, aur admin credentials sirf admin project ke
env variables mein hote hain. Dono apps ek hi Neon database use karti hain.
Admin details: [`admin-panel/README.md`](admin-panel/README.md).

## Deploy — exact steps

### 1. Database (Neon)
1. Neon dashboard → SQL Editor → run full `db/schema.sql`
   (shops, bills, udhaar, subscription payments, admin audit log + indexes).
2. Neon → Connect → copy **pooled** connection string (`-pooler` host).
   Yeh `DATABASE_URL` dono projects mein lagega.

### 2. GitHub
```bash
cd dukaan-bill-production
git init && git add . && git commit -m "Dukaan Bill + separate admin panel"
git remote add origin https://github.com/YOUR_USERNAME/dukaan-bill.git
git branch -M main && git push -u origin main
```
Never commit `.env` files.

### 3. Vercel Project 1 — Main shop website
1. Add New → Project → import repo. Root Directory: `./`
2. Env: `DATABASE_URL`, `SESSION_SECRET` (openssl rand -hex 32),
   `NEXT_PUBLIC_APP_URL=https://dukaanbill.pk`
   ⚠️ Is project mein **koi ADMIN_* variable nahi** dalna.
3. Deploy → test shop account (2 din free) + bill.

### 4. Vercel Project 2 — Admin Panel (alag, sirf Hamad)
1. Add New → Project → wohi repo dobara import. **Root Directory: `admin-panel`**
   ```bash
   cd admin-panel && npm install
   npm run hash-password -- "ApnaStrongPassword"
   ```
3. Env (sirf admin project): `DATABASE_URL`, `ADMIN_SESSION_SECRET`
   (main site se alag), `ADMIN_PHONE=03359635567`, `ADMIN_PASSWORD_HASH`.
4. Deploy → Domains → `admin.dukaanbill.pk` + DNS CNAME jo Vercel dikhaye.
5. Main domain `dukaanbill.pk` Project 1 mein add karein.

### 5. Local development
```bash
cp .env.example .env.local && npm install && npm run dev                    # :3000
cd admin-panel && cp .env.example .env.local && npm install && npm run dev  # :3001
```

## How it works
- Shop signup: dukaan naam + phone login + password + type → 2 din free.
  Passwords scrypt hashed. Sessions httpOnly signed cookies.
- Data isolation: har shop query `shop_id` se filtered.
- **Admin Panel** (alag app): dashboard, shop list + detail, package renew
  +30 din with payment record, trial extend, block/unblock/delete, payments
  history, audit log, CSV export. Login: phone + hashed password + optional
- Subscription: customer JazzCash/Easypaisa/bank se pay kare, WhatsApp
  0335-9635567 / 0319-9608782 → Hamad admin se **Paid +30 din** click kare.

## Heavy traffic control
Rate limiting (main login 10/min, signup 5/min, APIs 120/min; admin login
5/min + DB lockout), indexed queries, pagination, Neon pooled connection,
security headers, admin par noindex/no-store. Heavy scale par: Cloudflare
(CDN/WAF/rate-limit, admin par Cloudflare Access), Upstash Redis limiter,
Neon autoscaling/read replica, Vercel Pro, daily backups.

## Structure
```
app/page.tsx            Shop app (NO admin link/route/code)
app/api/auth/*          Shop signup/login/logout/me
app/api/data|bills|services|payments|settings
db/schema.sql           Full schema (Neon mein ek dafa run)
admin-panel/            SEPARATE admin app, own Vercel project
  app/page.tsx          Admin dashboard UI
  app/api/*             login, overview, shops, payments, audit, export
```

## Shop-type default items
Signup par selected shop type ke default items seed hote hain
(`lib/default-services.ts`): Mobile Repair (Screen/Battery/Charging Port…),
Restaurant (Biryani/Karahi/Burger/Pizza/Chai/Cold Drink…), Pharmacy
(Panadol/Disprin/ORS/Syrup/Bandage…). Default items `is_default=true` flag
ke saath hote hain. Settings mein shop type change + Save karne par purane
default items naye type ke items se replace ho jate hain; owner ke apne
add kiye hue custom items reh jate hain. Purane accounts jin mein galat
type ke items hain: Settings mein apna shop type dobara select karke Save
karein, items khud theek ho jayenge. Schema change (`is_default` column +
Food/Drinks/Medicine categories) app khud apply kar deta hai; manual
option `db/migration-shop-type-services.sql` hai.
