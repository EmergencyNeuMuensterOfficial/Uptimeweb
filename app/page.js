import { getPublicData } from "../lib/monitor";

export const revalidate = 30;

function HistoryBar({ history }) {
  const slots = Array.from({ length: 50 }, (_, i) => history[history.length - 50 + i]);
  return (
    <div className="hist">
      {slots.map((h, i) => (
        <span
          key={i}
          title={h ? new Date(h.timestamp).toLocaleString() : "no data"}
          style={{ background: !h ? undefined : h.ok ? "var(--up)" : "var(--down)" }}
        />
      ))}
    </div>
  );
}

function Banner({ overall, activeMaintenance }) {
  const text =
    overall === "down"
      ? "Some systems are experiencing issues"
      : overall === "maintenance"
      ? "Scheduled maintenance in progress"
      : "All systems operational";

  return (
    <div className={`banner ${overall === "operational" ? "up" : overall}`}>
      <div className="banner-head">
        <span className={`dot ${overall === "operational" ? "up" : overall} ${overall !== "down" ? "pulse" : ""}`} />
        {text}
      </div>
      {activeMaintenance.map((m) => (
        <div key={m.id} className="maint-note">
          <strong>{m.title}</strong> — {m.description || "in progress"} · until{" "}
          {new Date(m.endTime).toLocaleString()}
        </div>
      ))}
    </div>
  );
}

export default async function StatusPage() {
  const { monitors, activeMaintenance, upcomingMaintenance, overall } = await getPublicData();

  return (
    <main className="wrap">
      <p className="eyebrow">Live status</p>
      <h1 className="title">Service Status</h1>
      <p className="subtitle">Real-time uptime and incident history for our services.</p>

      <Banner overall={overall} activeMaintenance={activeMaintenance} />

      <div className="list">
        {monitors.length === 0 && <div className="empty">No monitors configured yet.</div>}
        {monitors.map((m) => (
          <div key={m.id} className="row">
            <div className="row-head">
              <span className="row-name">
                <span className={`dot ${m.status} ${m.status === "up" ? "pulse" : ""}`} />
                {m.name}
              </span>
              <span className="row-uptime">{m.uptimePct}% uptime</span>
            </div>
            <HistoryBar history={m.history} />
            <div className="row-meta">
              {m.lastChecked
                ? `checked ${new Date(m.lastChecked).toLocaleTimeString()} · ${m.lastResponseTime}ms`
                : "not checked yet"}
            </div>
          </div>
        ))}
      </div>

      {upcomingMaintenance.length > 0 && (
        <>
          <p className="section-label">Upcoming maintenance</p>
          {upcomingMaintenance.map((m) => (
            <div key={m.id} className="maint-card">
              <strong>{m.title}</strong>
              <div className="when">
                {new Date(m.startTime).toLocaleString()} → {new Date(m.endTime).toLocaleString()}
              </div>
              {m.description && <div style={{ color: "var(--text-muted)", marginTop: 6 }}>{m.description}</div>}
            </div>
          ))}
        </>
      )}

      <div className="footer-link">
        <a href="/admin">admin</a>
      </div>
    </main>
  );
}
