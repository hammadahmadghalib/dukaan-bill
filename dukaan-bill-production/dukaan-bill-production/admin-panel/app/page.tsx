"use client";
import { useCallback, useEffect, useState } from "react";

type Row = Record<string, any>;
const fmt = (n: unknown) => "Rs. " + Number(n || 0).toLocaleString("en-PK");
const date = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString("en-GB") : "—");
const wa = (phone: string) =>
  "https://wa.me/" + String(phone || "").replace(/[^\d]/g, "").replace(/^0/, "92");

async function api(path: string, opts?: RequestInit) {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request fail ho gayi.");
  return data;
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tab, setTab] = useState("dashboard");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [overview, setOverview] = useState<Row | null>(null);
  const [shops, setShops] = useState<Row[]>([]);
  const [filters, setFilters] = useState({ q: "", plan: "", type: "", status: "" });
  const [detail, setDetail] = useState<Row | null>(null);
  const [payments, setPayments] = useState<Row | null>(null);
  const [logs, setLogs] = useState<Row[]>([]);

  useEffect(() => {
    api("/api/me").then((d) => setAuthed(d.admin))
      .catch(() => setAuthed(false));
  }, []);

  const loadShops = useCallback(async () => {
    const p = new URLSearchParams(filters);
    const d = await api("/api/shops?" + p);
    setShops(d.shops);
  }, [filters]);

  const refresh = useCallback(async () => {
    setError("");
    try {
      if (tab === "dashboard") setOverview(await api("/api/overview"));
      if (tab === "shops") await loadShops();
      if (tab === "payments") setPayments(await api("/api/payments"));
      if (tab === "audit") setLogs((await api("/api/audit")).logs);
    } catch (e: any) { setError(e.message); }
  }, [tab, loadShops]);

  useEffect(() => { if (authed) refresh(); }, [authed, refresh]);

  async function act(id: string, action: string, extra: Row = {}) {
    setError(""); setNotice("");
    try {
      await api(`/api/shops/${id}`, { method: "PATCH", body: JSON.stringify({ action, ...extra }) });
      setNotice("Ho gaya: " + action.replace("_", " "));
      await refresh();
      if (detail?.shop?.id === id) setDetail(await api(`/api/shops/${id}`));
    } catch (e: any) { setError(e.message); }
  }

  async function deleteShop(shop: Row) {
    if (!confirm(`"${shop.name}" hamesha ke liye delete karein? Bills/udhaar sab delete ho jayega.`)) return;
    if (!confirm("Pakka delete? Yeh wapas nahi aayega.")) return;
    try {
      await api(`/api/shops/${shop.id}`, { method: "DELETE", body: JSON.stringify({ confirm: true }) });
      setDetail(null); setNotice("Shop delete ho gayi."); await refresh();
    } catch (e: any) { setError(e.message); }
  }

  if (authed === null) return <main className="wrap"><p>Loading…</p></main>;
  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  const stats: [string, unknown][] = overview ? [
    ["Total Shops", overview.total_shops], ["Active Trials", overview.trials],
    ["Paid Shops", overview.paid], ["Expired", overview.expired],
    ["Blocked", overview.blocked], ["Monthly Revenue", fmt(overview.revenue_monthly)],
    ["Revenue (30 din)", fmt(overview.revenue_30d)], ["Bills Aaj", overview.bills_today],
    ["Total Bills", overview.bills_total], ["Total Udhaar", fmt(overview.total_udhaar)],
    ["Signups Aaj", overview.signups_today], ["Signups 7 din", overview.signups_week],
    ["Active Shops (7 din)", overview.active_week],
  ] : [];

  return (
    <main className="wrap">
      <div className="hero">
        <h1>Dukaan Bill <span className="yellow">Admin Panel</span></h1>
        <p>Sirf Hamad ke liye — shops, packages, renewals, records.</p>
      </div>
      <div className="tabs">
        {[["dashboard", "Dashboard"], ["shops", "Shops"], ["payments", "Payments"], ["audit", "Audit Log"]]
          .map(([key, label]) => (
            <button key={key} className={"tab" + (tab === key ? " active" : "")}
              onClick={() => setTab(key)}>{label}</button>
          ))}
        <a className="tab" href="/api/export">⬇ Shops CSV</a>
        <button className="tab" onClick={async () => {
          await api("/api/logout", { method: "POST" }); setAuthed(false);
        }}>Logout</button>
      </div>
      {error && <div className="error">{error}</div>}
      {notice && <div className="ok">{notice}</div>}

      {tab === "dashboard" && overview && (
        <>
          <div className="grid stats">
            {stats.map(([label, value]) => (
              <div className="card stat" key={label}><span className="muted">{label}</span><b>{String(value)}</b></div>
            ))}
          </div>
          <div className="card" style={{ marginTop: 12 }}>
            <h3>Package khatam honay walay (renewal reminder)</h3>
            {overview.expiring?.length ? (
              <table><thead><tr><th>Shop</th><th>Phone</th><th>Plan</th><th>Expiry</th><th></th></tr></thead>
                <tbody>{overview.expiring.map((s: Row) => (
                  <tr key={s.id}><td>{s.name}</td><td>{s.owner_phone}</td><td>{s.plan}</td>
                    <td>{date(s.plan_expires_at || s.trial_ends_at)}</td>
                    <td><a href={wa(s.owner_phone)} target="_blank">WhatsApp</a></td></tr>
                ))}</tbody></table>
            ) : <p className="muted">Koi shop qareeb expire nahi ho rahi.</p>}
          </div>
        </>
      )}

      {tab === "shops" && (
        <>
          <div className="card row">
            <input placeholder="Search shop / phone…" value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
            <select value={filters.plan} onChange={(e) => setFilters({ ...filters, plan: e.target.value })}>
              <option value="">Sab Plans</option><option value="trial">Trial</option>
              <option value="paid">Paid</option><option value="expired">Expired</option>
            </select>
            <select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
              <option value="">Sab Types</option><option>Mobile Repair</option>
              <option>Restaurant</option><option>Pharmacy</option>
            </select>
            <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">Sab Status</option><option value="active">Active</option>
              <option value="blocked">Blocked</option>
            </select>
            <button className="btn small" onClick={loadShops}>Search</button>
          </div>
          <div className="card" style={{ marginTop: 12, overflowX: "auto" }}>
            <table>
              <thead><tr><th>Shop</th><th>Phone</th><th>Type</th><th>Plan</th><th>Expiry</th>
                <th>Bills</th><th>Udhaar</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {shops.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.name}</b><br /><span className="muted">{date(s.created_at)}</span></td>
                    <td>{s.owner_phone}</td><td>{s.shop_type}</td><td>{s.plan}</td>
                    <td>{date(s.plan === "paid" ? s.plan_expires_at : s.trial_ends_at)}</td>
                    <td>{s.bills_count}</td><td>{fmt(s.udhaar)}</td><td>{s.status}</td>
                    <td><div className="row">
                      <button className="btn small" onClick={() => act(s.id, "renew_paid", { days: 30, amount: 1500 })}>Paid +30 din</button>
                      <button className="btn small secondary" onClick={() => act(s.id, "extend_trial", { days: 7 })}>Trial +7</button>
                      {s.status === "blocked"
                        ? <button className="btn small secondary" onClick={() => act(s.id, "unblock")}>Unblock</button>
                        : <button className="btn small danger" onClick={() => act(s.id, "block")}>Block</button>}
                      <button className="btn small secondary"
                        onClick={async () => setDetail(await api(`/api/shops/${s.id}`))}>Detail</button>
                      <a className="btn small secondary" href={wa(s.owner_phone)} target="_blank">WhatsApp</a>
                    </div></td>
                  </tr>
                ))}
                {!shops.length && <tr><td colSpan={9} className="muted">Koi shop nahi mili.</td></tr>}
              </tbody>
            </table>
          </div>
          {detail && (
            <div className="card" style={{ marginTop: 12 }}>
              <div className="row spread"><h3>{detail.shop.name}</h3>
                <button className="btn small secondary" onClick={() => setDetail(null)}>Band Karein</button></div>
              <p>Owner: {detail.shop.owner_phone} · {detail.shop.shop_type} · {detail.shop.address || "—"}<br />
                Plan: {detail.shop.plan} · Status: {detail.shop.status} ·
                Trial ends: {date(detail.shop.trial_ends_at)} · Paid expiry: {date(detail.shop.plan_expires_at)}<br />
                Bills: {detail.shop.bills_count} · Sale: {fmt(detail.shop.sale_total)} ·
                Udhaar: {fmt(detail.shop.udhaar)} · Services: {detail.shop.services_count}<br />
                Created: {date(detail.shop.created_at)} · Last login: {date(detail.shop.last_login_at)} ·
                Last bill: {date(detail.shop.last_bill_at)}</p>
              <div className="row">
                <button className="btn small" onClick={() => act(detail.shop.id, "renew_paid", { days: 30, amount: 1500 })}>Package Renew +30 din (Rs.1,500)</button>
                <button className="btn small secondary" onClick={() => act(detail.shop.id, "extend_trial", { days: 7 })}>Trial +7 din</button>
                <button className="btn small danger" onClick={() => deleteShop(detail.shop)}>Shop Delete</button>
              </div>
              <h4>Subscription Payments</h4>
              {detail.payments.length ? (
                <table><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Period End</th></tr></thead>
                  <tbody>{detail.payments.map((p: Row) => (
                    <tr key={p.id}><td>{date(p.created_at)}</td><td>{fmt(p.amount)}</td>
                      <td>{p.method}</td><td>{date(p.period_end)}</td></tr>))}</tbody></table>
              ) : <p className="muted">Abhi koi payment record nahi.</p>}
              <h4>Recent Bills</h4>
              {detail.recentBills.length ? (
                <table><thead><tr><th>Bill</th><th>Customer</th><th>Total</th><th>Paid</th><th>Status</th><th>Date</th></tr></thead>
                  <tbody>{detail.recentBills.map((b: Row) => (
                    <tr key={b.bill_no}><td>#{b.bill_no}</td><td>{b.customer_name}</td>
                      <td>{fmt(b.total)}</td><td>{fmt(b.paid)}</td><td>{b.status}</td><td>{date(b.created_at)}</td></tr>))}</tbody></table>
              ) : <p className="muted">Abhi koi bill nahi.</p>}
            </div>
          )}
        </>
      )}

      {tab === "payments" && payments && (
        <div className="card" style={{ overflowX: "auto" }}>
          <h3>Subscription Payments — Total {fmt(payments.totals.total)} · 30 din {fmt(payments.totals.last_30d)}</h3>
          <table><thead><tr><th>Date</th><th>Shop</th><th>Phone</th><th>Amount</th><th>Method</th><th>Period End</th></tr></thead>
            <tbody>{payments.payments.map((p: Row) => (
              <tr key={p.id}><td>{date(p.created_at)}</td><td>{p.shop_name}</td><td>{p.owner_phone}</td>
                <td>{fmt(p.amount)}</td><td>{p.method}</td><td>{date(p.period_end)}</td></tr>))}
              {!payments.payments.length && <tr><td colSpan={6} className="muted">Abhi koi payment nahi.</td></tr>}
            </tbody></table>
        </div>
      )}

      {tab === "audit" && (
        <div className="card" style={{ overflowX: "auto" }}>
          <h3>Audit Log — har login aur action record</h3>
          <table><thead><tr><th>Time</th><th>Action</th><th>Detail</th><th>Shop</th><th>IP</th></tr></thead>
            <tbody>{logs.map((l) => (
              <tr key={l.id}><td>{new Date(l.created_at).toLocaleString("en-GB")}</td>
                <td>{l.action}</td><td>{l.detail}</td><td>{l.shop_name || "—"}</td><td>{l.ip}</td></tr>))}
              {!logs.length && <tr><td colSpan={5} className="muted">Abhi koi log nahi.</td></tr>}
            </tbody></table>
        </div>
      )}
    </main>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ phone: "", password: "" });
  const [error, setError] = useState("");
  return (
    <main className="wrap" style={{ maxWidth: 460 }}>
      <div className="hero"><h1>Admin <span className="yellow">Login</span></h1>
        <p>Sirf Hamad ke liye. Koi aur access nahi kar sakta.</p></div>
      <form className="card" style={{ marginTop: 14 }} onSubmit={async (e) => {
        e.preventDefault(); setError("");
        try {
          await api("/api/login", { method: "POST", body: JSON.stringify(form) });
          onDone();
        } catch (err: any) { setError(err.message); }
      }}>
        {error && <div className="error">{error}</div>}
        <div className="field"><label>Admin Phone</label>
          <input required inputMode="tel" value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="03xx-xxxxxxx" /></div>
        <div className="field"><label>Password</label>
          <input required type="password" value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <button className="btn" style={{ width: "100%" }}>Admin Login</button>
      </form>
    </main>
  );
}
