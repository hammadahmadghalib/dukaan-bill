"use client";
import { useCallback, useEffect, useMemo, useState } from "react";

type Shop = Record<string, any>;
type Service = { id: string; name: string; category: string; rate: number };
type Bill = Record<string, any> & { items?: { name: string; qty: number; rate: number }[] };
const rs = (n: number) => "Rs. " + Number(n || 0).toLocaleString("en-PK");

async function api(path: string, options?: RequestInit) {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Kuch ghalat ho gaya.");
  return data;
}

export default function Home() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("Dashboard");
  const [services, setServices] = useState<Service[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [totals, setTotals] = useState<any>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [printBill, setPrintBill] = useState<Bill | null>(null);

  const load = useCallback(async (q = "") => {
    const data = await api(`/api/data${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    setShop(data.shop); setServices(data.services); setBills(data.bills); setTotals(data.totals);
  }, []);

  useEffect(() => {
    api("/api/auth/me")
      .then(async (d) => { if (d.shop) await load(); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [load]);

  if (loading) return <main className="wrap"><p>Load ho raha hai…</p></main>;
  if (!shop) return <Auth onDone={async () => { await load(); }} />;

  const planText = shop.plan === "paid"
    ? `Paid plan — expiry ${new Date(shop.plan_expires_at).toLocaleDateString("en-PK")}`
    : `2 din FREE trial — khatam ${new Date(shop.trial_ends_at).toLocaleDateString("en-PK")}`;

  return (
    <main className="wrap">
      <header className="hero">
        <div className="row spread">
          <div>
            <h1>Dukaan <span className="yellow">Bill</span></h1>
            <p style={{ margin: 0 }}>{shop.name} · {shop.shop_type} · {planText}</p>
          </div>
          <button className="btn secondary" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); setShop(null); }}>Logout</button>
        </div>
      </header>

      {error && <div className="error" style={{ marginTop: 14 }}>{error}</div>}
      {notice && <div className="ok" style={{ marginTop: 14 }}>{notice}</div>}

      <nav className="tabs">
        {["Dashboard", "Bill", "Services", "Bills", "Udhaar", "Settings"].map((t) => (
          <button key={t} className={`tab ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>

      {tab === "Dashboard" && (
        <section className="grid stats">
          <div className="card stat"><span>Aaj ki Sale</span><b>{rs(totals.today_sale)}</b></div>
          <div className="card stat"><span>Aaj ke Bills</span><b>{totals.today_bills ?? 0}</b></div>
          <div className="card stat"><span>Aaj Cash Mila</span><b>{rs(totals.today_cash)}</b></div>
          <div className="card stat"><span>Total Udhaar</span><b>{rs(totals.total_udhaar)}</b></div>
          <div className="card">
            <h3>Subscription</h3>
            <p>2 din FREE, phir <b>Rs. 1,500/month</b>. Renewal ke liye WhatsApp karein:</p>
            <p><a href="https://wa.me/923359635567" target="_blank" rel="noreferrer">0335-9635567</a> · <a href="https://wa.me/923199608782" target="_blank" rel="noreferrer">0319-9608782</a></p>
          </div>
        </section>
      )}

      {tab === "Bill" && (
        <BillForm services={services} onSaved={async (bill: Bill) => { setPrintBill(bill); setNotice("Bill save ho gaya."); await load(); }} setError={setError} />
      )}

      {tab === "Services" && (
        <Services services={services} reload={load} setError={setError} setNotice={setNotice} />
      )}

      {(tab === "Bills" || tab === "Udhaar") && (
        <section className="card">
          <div className="row spread">
            <h2>{tab === "Bills" ? "Bills" : "Udhaar"}</h2>
            <input placeholder="Customer / phone / model search" value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") load(search).catch((err) => setError(err.message)); }}
              style={{ padding: 10, borderRadius: 10, border: "1px solid #c9ddcf" }} />
          </div>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Bill</th><th>Customer</th><th>Model / Masla</th><th>Total</th><th>Paid</th><th>Baqaya</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {bills.filter((b) => tab === "Bills" || b.total - b.paid > 0).map((b) => (
                  <tr key={b.id}>
                    <td>#{b.bill_no}<br /><span className="muted">{new Date(b.created_at).toLocaleDateString("en-PK")}</span></td>
                    <td>{b.customer_name}<br /><span className="muted">{b.customer_phone}</span></td>
                    <td>{b.model}<br /><span className="muted">{b.problem}</span></td>
                    <td>{rs(b.total)}</td><td>{rs(b.paid)}</td><td><b>{rs(b.total - b.paid)}</b></td>
                    <td>{b.status}</td>
                    <td>
                      <div className="row">
                        <button className="btn small secondary" onClick={() => setPrintBill(b)}>Print</button>
                        {b.total - b.paid > 0 && (
                          <>
                            <button className="btn small" onClick={async () => {
                              const amt = prompt(`Payment mili — amount (baqaya ${rs(b.total - b.paid)})`);
                              if (!amt) return;
                              try { await api("/api/payments", { method: "POST", body: JSON.stringify({ billId: b.id, amount: Number(amt) }) }); setNotice("Payment save ho gayi."); await load(); }
                              catch (err: any) { setError(err.message); }
                            }}>Payment Mili</button>
                            {b.customer_phone && (
                              <a className="btn small secondary" target="_blank" rel="noreferrer"
                                href={`https://wa.me/${String(b.customer_phone).replace(/^0/, "92").replace(/[^\d]/g, "")}?text=${encodeURIComponent(`Assalamualaikum ${b.customer_name}, aap ka baqaya udhaar ${rs(b.total - b.paid)} hai (${shop.name}). Meharbani karke ada kar dein. Shukriya!`)}`}>
                                WhatsApp Yaad-dahani
                              </a>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!bills.length && <p className="muted">Abhi koi bill nahi. Bill tab se pehla bill banayein.</p>}
        </section>
      )}

      {tab === "Settings" && (
        <Settings shop={shop} reload={load} setError={setError} setNotice={setNotice} />
      )}

      {printBill && (
        <section className="card" style={{ marginTop: 16 }}>
          <div className="row spread"><h2>Print Preview — {shop.paper_size}</h2>
            <div className="row">
              <button className="btn small" onClick={() => window.print()}>Save &amp; Print</button>
              <button className="btn small secondary" onClick={() => setPrintBill(null)}>Band Karein</button>
            </div>
          </div>
          <div className="receipt" style={{ maxWidth: shop.paper_size === "Thermal 58mm" ? 300 : shop.paper_size === "Thermal 80mm" ? 380 : 700, margin: "0 auto" }}>
            <div style={{ textAlign: "center" }}><b>{shop.name}</b><br />{shop.address}<br />{shop.owner_phone}</div>
            <hr />
            Bill #{printBill.bill_no} · {new Date(printBill.created_at).toLocaleString("en-PK")}<br />
            Customer: {printBill.customer_name} {printBill.customer_phone}<br />
            Model: {printBill.model} {printBill.imei ? `· IMEI ${printBill.imei}` : ""}<br />
            Masla: {printBill.problem}<br />
            Warranty: {printBill.warranty_days} din · Status: {printBill.status}
            <hr />
            {(printBill.items || []).map((i: any, idx: number) => (
              <div key={idx} className="row spread"><span>{i.name} × {i.qty}</span><span>{rs(i.qty * i.rate)}</span></div>
            ))}
            <hr />
            <div className="row spread"><span>Subtotal</span><span>{rs(printBill.subtotal)}</span></div>
            <div className="row spread"><span>Discount</span><span>-{rs(printBill.discount)}</span></div>
            <div className="row spread"><span>Tax</span><span>{rs(printBill.tax_amount)}</span></div>
            <div className="row spread"><b>Total</b><b>{rs(printBill.total)}</b></div>
            <div className="row spread"><span>Advance / Paid</span><span>{rs(printBill.paid)}</span></div>
            <div className="row spread"><b>Baqaya Udhaar</b><b>{rs(printBill.total - printBill.paid)}</b></div>
            <hr />
            <div style={{ textAlign: "center" }}>{shop.footer}</div>
          </div>
        </section>
      )}
    </main>
  );
}

function Auth({ onDone }: { onDone: () => Promise<void> }) {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [form, setForm] = useState({ name: "", phone: "", password: "", shopType: "Mobile Repair" });
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    try {
      await api(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", { method: "POST", body: JSON.stringify(form) });
      await onDone();
    } catch (err: any) { setError(err.message); }
  };
  return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <section className="hero">
        <h1>Dukaan <span className="yellow">Bill</span></h1>
        <p>Pakistan ke dukaan-daron ke liye Roman Urdu billing software. Mobile Repair, Restaurant, Pharmacy — bill, print, udhaar aur WhatsApp yaad-dahani.</p>
        <p><b>2 din FREE</b>, phir Rs. 1,500/month</p>
      </section>
      <form className="card" style={{ marginTop: 16 }} onSubmit={submit}>
        <div className="tabs">
          <button type="button" className={`tab ${mode === "signup" ? "active" : ""}`} onClick={() => setMode("signup")}>Account Banayein</button>
          <button type="button" className={`tab ${mode === "login" ? "active" : ""}`} onClick={() => setMode("login")}>Login</button>
        </div>
        {error && <div className="error">{error}</div>}
        {mode === "signup" && (
          <>
            <div className="field"><label>Dukaan ka naam</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ahmed Mobile Repair" /></div>
            <div className="field"><label>Shop type</label>
              <select value={form.shopType} onChange={(e) => setForm({ ...form, shopType: e.target.value })}>
                <option>Mobile Repair</option><option>Restaurant</option><option>Pharmacy</option>
              </select></div>
          </>
        )}
        <div className="field"><label>Phone number (yehi login hoga)</label>
          <input required inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="03xx-xxxxxxx" /></div>
        <div className="field"><label>Password</label>
          <input required type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <button className="btn" style={{ width: "100%" }}>{mode === "signup" ? "Account Banayein (2 din free)" : "Login Karein"}</button>
        <p className="muted">Madad ke liye WhatsApp: 0335-9635567 · 0319-9608782</p>
      </form>
    </main>
  );
}

function BillForm({ services, onSaved, setError }: any) {
  const [form, setForm] = useState({ customerName: "", customerPhone: "", model: "", imei: "", problem: "", warrantyDays: 0, status: "Received", discount: 0, paid: 0 });
  const [items, setItems] = useState<{ name: string; qty: number; rate: number }[]>([]);
  const [custom, setCustom] = useState({ name: "", rate: 0 });
  const [cat, setCat] = useState("Sab");
  const subtotal = useMemo(() => items.reduce((s, i) => s + i.qty * i.rate, 0), [items]);
  const total = Math.max(0, subtotal - Number(form.discount || 0));
  const set = (k: string, v: any) => setForm({ ...form, [k]: v });
  return (
    <section className="card">
      <h2>Naya Bill Banayein</h2>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}>
        <div className="field"><label>Customer naam</label><input value={form.customerName} onChange={(e) => set("customerName", e.target.value)} /></div>
        <div className="field"><label>Customer phone</label><input value={form.customerPhone} onChange={(e) => set("customerPhone", e.target.value)} /></div>
        <div className="field"><label>Mobile model</label><input value={form.model} onChange={(e) => set("model", e.target.value)} /></div>
        <div className="field"><label>IMEI</label><input value={form.imei} onChange={(e) => set("imei", e.target.value)} /></div>
        <div className="field"><label>Masla / Problem</label><input value={form.problem} onChange={(e) => set("problem", e.target.value)} /></div>
        <div className="field"><label>Warranty (din)</label><input type="number" value={form.warrantyDays} onChange={(e) => set("warrantyDays", Number(e.target.value))} /></div>
        <div className="field"><label>Status</label>
          <select value={form.status} onChange={(e) => set("status", e.target.value)}>
            <option>Received</option><option>In Repair</option><option>Ready</option><option>Delivered</option>
          </select></div>
      </div>
      <div className="tabs">
        {["Sab", ...Array.from(new Set<string>(services.map((s: Service) => s.category)))].map((c) => (
          <button key={c} className={`tab ${cat === c ? "active" : ""}`} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))" }}>
        {services.filter((s: Service) => cat === "Sab" || s.category === cat).map((s: Service) => (
          <button key={s.id} className="chip" onClick={() => setItems([...items, { name: s.name, qty: 1, rate: s.rate }])}>
            <b>{s.name}</b>{rs(s.rate)}
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <input placeholder="Custom item" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} style={{ padding: 10, borderRadius: 10, border: "1px solid #c9ddcf", flex: 1 }} />
        <input placeholder="Rate" type="number" value={custom.rate || ""} onChange={(e) => setCustom({ ...custom, rate: Number(e.target.value) })} style={{ padding: 10, borderRadius: 10, border: "1px solid #c9ddcf", width: 120 }} />
        <button className="btn secondary" onClick={() => { if (custom.name) { setItems([...items, { ...custom, qty: 1 }]); setCustom({ name: "", rate: 0 }); } }}>Add Item</button>
      </div>
      {items.map((i, idx) => (
        <div key={idx} className="row spread" style={{ padding: "8px 0", borderBottom: "1px solid #e3efe6" }}>
          <span>{i.name} × {i.qty}</span><span>{rs(i.qty * i.rate)}</span>
          <button className="btn small danger" onClick={() => setItems(items.filter((_, x) => x !== idx))}>Delete</button>
        </div>
      ))}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", marginTop: 12 }}>
        <div className="field"><label>Discount (Rs.)</label><input type="number" value={form.discount} onChange={(e) => set("discount", Number(e.target.value))} /></div>
        <div className="field"><label>Advance / Paid (Rs.)</label><input type="number" value={form.paid} onChange={(e) => set("paid", Number(e.target.value))} /></div>
      </div>
      <p>Subtotal <b>{rs(subtotal)}</b> · Total <b>{rs(total)}</b> · Baqaya Udhaar <b>{rs(Math.max(0, total - Number(form.paid || 0)))}</b></p>
      <button className="btn" onClick={async () => {
        try {
          const data = await api("/api/bills", { method: "POST", body: JSON.stringify({ ...form, items }) });
          setItems([]); await onSaved(data.bill);
        } catch (err: any) { setError(err.message); }
      }}>Save &amp; Print</button>
    </section>
  );
}

function Services({ services, reload, setError, setNotice }: any) {
  const [form, setForm] = useState({ name: "", category: "General", rate: 0 });
  return (
    <section className="card">
      <h2>Services / Items</h2>
      <div className="row">
        <input placeholder="Service naam" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ padding: 10, borderRadius: 10, border: "1px solid #c9ddcf", flex: 1 }} />
        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={{ padding: 10, borderRadius: 10 }}>
          <option>Repair</option><option>Accessories</option><option>Food</option><option>Drinks</option><option>Medicine</option><option>General</option>
        </select>
        <input placeholder="Rate" type="number" value={form.rate || ""} onChange={(e) => setForm({ ...form, rate: Number(e.target.value) })} style={{ padding: 10, borderRadius: 10, border: "1px solid #c9ddcf", width: 120 }} />
        <button className="btn" onClick={async () => {
          try { await api("/api/services", { method: "POST", body: JSON.stringify(form) }); setForm({ name: "", category: "General", rate: 0 }); setNotice("Service add ho gayi."); await reload(); }
          catch (err: any) { setError(err.message); }
        }}>Add</button>
      </div>
      <table style={{ marginTop: 14 }}>
        <thead><tr><th>Naam</th><th>Category</th><th>Rate</th><th></th></tr></thead>
        <tbody>{services.map((s: Service) => (
          <tr key={s.id}><td>{s.name}</td><td>{s.category}</td><td>{rs(s.rate)}</td>
            <td><div className="row">
              <button className="btn small secondary" onClick={async () => {
                const rate = prompt(`${s.name} ka naya rate`, String(s.rate)); if (rate === null) return;
                await api("/api/services", { method: "PUT", body: JSON.stringify({ id: s.id, name: s.name, rate: Number(rate) }) }); await reload();
              }}>Edit Rate</button>
              <button className="btn small danger" onClick={async () => { await api(`/api/services?id=${s.id}`, { method: "DELETE" }); await reload(); }}>Delete</button>
            </div></td></tr>
        ))}</tbody>
      </table>
    </section>
  );
}

function Settings({ shop, reload, setError, setNotice }: any) {
  const [form, setForm] = useState({
    name: shop.name, address: shop.address || "", shopType: shop.shop_type,
    taxPercent: Number(shop.tax_percent) || 0, paperSize: shop.paper_size, footer: shop.footer || "",
  });
  const set = (k: string, v: any) => setForm({ ...form, [k]: v });
  return (
    <section className="card">
      <h2>Settings</h2>
      <div className="field"><label>Dukaan ka naam</label><input value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
      <div className="field"><label>Address</label><input value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
      <div className="field"><label>Shop type</label>
        <select value={form.shopType} onChange={(e) => set("shopType", e.target.value)}>
          <option>Mobile Repair</option><option>Restaurant</option><option>Pharmacy</option>
        </select></div>
      <div className="field"><label>Tax %</label><input type="number" value={form.taxPercent} onChange={(e) => set("taxPercent", Number(e.target.value))} /></div>
      <div className="field"><label>Paper size</label>
        <select value={form.paperSize} onChange={(e) => set("paperSize", e.target.value)}>
          <option>Thermal 58mm</option><option>Thermal 80mm</option><option>A5</option><option>A4</option>
        </select></div>
      <div className="field"><label>Bill footer</label><input value={form.footer} onChange={(e) => set("footer", e.target.value)} /></div>
      <button className="btn" onClick={async () => {
        try { await api("/api/settings", { method: "PUT", body: JSON.stringify(form) }); setNotice("Settings save ho gayi."); await reload(); }
        catch (err: any) { setError(err.message); }
      }}>Save Settings</button>
      <p className="muted">Shop type change karne par default items naye type ke ho jayenge; aap ke apne add kiye hue items reh jayenge.</p>
      <p className="muted">Backup: Neon database ka automatic backup hota hai. Subscription: 2 din FREE, phir Rs. 1,500/month — WhatsApp 0335-9635567 · 0319-9608782</p>
    </section>
  );
}
