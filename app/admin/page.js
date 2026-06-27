"use client";
import { useEffect, useState } from "react";

function authedFetch(url, token, opts = {}) {
  return fetch(url, {
    ...opts,
    headers: { "Content-Type": "application/json", "x-admin-token": token, ...opts.headers },
  });
}

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [authed, setAuthed] = useState(false);
  const [monitors, setMonitors] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const [form, setForm] = useState({ name: "", url: "", expectedStatus: "200", webhookUrl: "" });
  const [mForm, setMForm] = useState({ title: "", description: "", startTime: "", endTime: "", monitorIds: [] });

  useEffect(() => {
    const saved = typeof window !== "undefined" && localStorage.getItem("admin_token");
    if (saved) {
      setToken(saved);
      login(saved);
    }
  }, []);

  async function login(t) {
    const res = await authedFetch("/api/monitors", t);
    if (res.ok) {
      setAuthed(true);
      localStorage.setItem("admin_token", t);
      refresh(t);
    } else {
      setError("Invalid admin token");
    }
  }

  async function refresh(t = token) {
    const [mr, xr] = await Promise.all([
      authedFetch("/api/monitors", t),
      authedFetch("/api/maintenance", t),
    ]);
    if (mr.ok) setMonitors((await mr.json()).monitors);
    if (xr.ok) setMaintenance((await xr.json()).maintenance);
  }

  async function addMonitor(e) {
    e.preventDefault();
    await authedFetch("/api/monitors", token, { method: "POST", body: JSON.stringify(form) });
    setForm({ name: "", url: "", expectedStatus: "200", webhookUrl: "" });
    refresh();
  }

  async function deleteMonitor(id) {
    await authedFetch("/api/monitors", token, { method: "DELETE", body: JSON.stringify({ id }) });
    refresh();
  }

  async function addMaintenance(e) {
    e.preventDefault();
    await authedFetch("/api/maintenance", token, { method: "POST", body: JSON.stringify(mForm) });
    setMForm({ title: "", description: "", startTime: "", endTime: "", monitorIds: [] });
    refresh();
  }

  async function checkNow() {
    setChecking(true);
    await authedFetch("/api/check", token, { method: "POST" });
    await refresh();
    setChecking(false);
  }

  async function deleteMaintenance(id) {
    await authedFetch("/api/maintenance", token, { method: "DELETE", body: JSON.stringify({ id }) });
    refresh();
  }

  if (!authed) {
    return (
      <main className="login-box">
        <p className="eyebrow">Admin</p>
        <h1 className="title" style={{ fontSize: 22 }}>Sign in</h1>
        <input
          type="password"
          placeholder="Admin token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <button className="btn btn-primary" onClick={() => login(token)}>Sign in</button>
        {error && <p className="error-text">{error}</p>}
      </main>
    );
  }

  return (
    <main className="wrap">
      <p className="eyebrow">Admin</p>
      <h1 className="title">Manage status page</h1>
      <p className="subtitle">Add monitors and schedule maintenance windows.</p>

      <div className="card">
        <h3>Add monitor</h3>
        <form onSubmit={addMonitor}>
          <label className="field-label">Name</label>
          <input placeholder="API" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <label className="field-label">URL</label>
          <input placeholder="https://example.com" required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <label className="field-label">Expected status code(s)</label>
          <input
            placeholder="200 or 200,301"
            value={form.expectedStatus}
            onChange={(e) => setForm({ ...form, expectedStatus: e.target.value })}
          />
          <label className="field-label">Discord webhook (optional)</label>
          <input
            placeholder="overrides the default webhook for this monitor"
            value={form.webhookUrl}
            onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
          />
          <button type="submit" className="btn btn-primary">Add monitor</button>
        </form>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Monitors</h3>
          <button className="btn" onClick={checkNow} disabled={checking}>
            {checking ? "Checking…" : "Check now"}
          </button>
        </div>
        <p style={{ color: "var(--text-muted)", fontSize: 12, marginTop: -8, marginBottom: 14 }}>
          Monitors are checked automatically (GET request only) whenever the status page is visited
          and the data is more than a minute old. Use "Check now" to force an immediate recheck.
        </p>
        {monitors.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>None yet.</p>}
        {monitors.map((m) => (
          <div key={m.id} className="list-item">
            <div>
              <strong>{m.name}</strong> — {m.url}
              <div className="list-item-meta">
                expect {m.expectedStatus} · status {m.status} · last code {m.lastStatusCode || "-"}
              </div>
            </div>
            <button className="btn-danger" onClick={() => deleteMonitor(m.id)}>Delete</button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Schedule maintenance</h3>
        <form onSubmit={addMaintenance}>
          <label className="field-label">Title</label>
          <input placeholder="Database migration" required value={mForm.title} onChange={(e) => setMForm({ ...mForm, title: e.target.value })} />
          <label className="field-label">Description</label>
          <input placeholder="What's happening" value={mForm.description} onChange={(e) => setMForm({ ...mForm, description: e.target.value })} />
          <label className="field-label">Start</label>
          <input type="datetime-local" required value={mForm.startTime} onChange={(e) => setMForm({ ...mForm, startTime: e.target.value })} />
          <label className="field-label">End</label>
          <input type="datetime-local" required value={mForm.endTime} onChange={(e) => setMForm({ ...mForm, endTime: e.target.value })} />
          <label className="field-label">Affected monitors (none selected = all)</label>
          <select
            multiple
            value={mForm.monitorIds}
            onChange={(e) => setMForm({ ...mForm, monitorIds: Array.from(e.target.selectedOptions, (o) => o.value) })}
          >
            {monitors.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary">Add maintenance window</button>
        </form>
      </div>

      <div className="card">
        <h3>Maintenance windows</h3>
        {maintenance.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>None scheduled.</p>}
        {maintenance.map((m) => (
          <div key={m.id} className="list-item">
            <div>
              <strong>{m.title}</strong>
              <div className="list-item-meta">
                {new Date(m.startTime).toLocaleString()} → {new Date(m.endTime).toLocaleString()}
              </div>
            </div>
            <button className="btn-danger" onClick={() => deleteMaintenance(m.id)}>Delete</button>
          </div>
        ))}
      </div>

      <div className="footer-link">
        <a href="/">← back to status page</a>
      </div>
    </main>
  );
}
