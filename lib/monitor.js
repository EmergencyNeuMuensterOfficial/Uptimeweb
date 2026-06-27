import { db } from "./firebaseAdmin";

const MONITORS = "monitors";
const MAINTENANCE = "maintenance";
const HISTORY_LIMIT = 50;
const STALE_MS = 60 * 1000; // re-check any monitor not checked in the last 60s

export function requireAdmin(req) {
  const token = req.headers.get("x-admin-token");
  return token && token === process.env.ADMIN_TOKEN;
}

// Is this monitor currently inside an active maintenance window?
function isUnderMaintenance(monitorId, maintenanceWindows) {
  const now = Date.now();
  return maintenanceWindows.some((m) => {
    const start = new Date(m.startTime).getTime();
    const end = new Date(m.endTime).getTime();
    return (
      (!m.monitorIds?.length || m.monitorIds.includes(monitorId)) &&
      now >= start &&
      now <= end
    );
  });
}

const STATUS_EMOJI = { up: "🟢", down: "🔴", maintenance: "🛠️" };
const STATUS_COLOR = { up: 0x16a34a, down: 0xdc2626, maintenance: 0x2563eb };

async function sendDiscordAlert(monitor, oldStatus, newStatus, result) {
  const url = monitor.webhookUrl || process.env.DISCORD_WEBHOOK_URL;
  if (!url) return;

  const title = `${STATUS_EMOJI[newStatus] || "ℹ️"} ${monitor.name} is now ${newStatus.toUpperCase()}`;
  const fields = [
    { name: "URL", value: monitor.url, inline: false },
    { name: "Previous", value: oldStatus || "unknown", inline: true },
    { name: "Current", value: newStatus, inline: true },
  ];
  if (result) {
    fields.push({ name: "Status code", value: String(result.statusCode || "n/a"), inline: true });
    fields.push({ name: "Response time", value: `${result.responseTime}ms`, inline: true });
    if (result.error) fields.push({ name: "Error", value: result.error, inline: false });
  }

  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          { title, color: STATUS_COLOR[newStatus] ?? 0x9ca3af, fields, timestamp: new Date().toISOString() },
        ],
      }),
    });
  } catch (e) {
    console.error("Discord webhook failed:", e.message);
  }
}

// Always a plain GET request - no other HTTP methods are supported.
async function checkOne(monitor, timeoutMs = 10000) {
  const started = Date.now();
  let statusCode = 0;
  let ok = false;
  let error = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(monitor.url, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; StatusPageMonitor/1.0; +https://vercel.com)",
        Accept: "*/*",
      },
    });
    clearTimeout(timer);
    statusCode = res.status;
    const expected = (monitor.expectedStatus ?? "200")
      .toString()
      .split(",")
      .map((s) => s.trim());
    ok = expected.includes(String(statusCode));
  } catch (e) {
    error = e.message;
    ok = false;
  }

  return {
    timestamp: Date.now(),
    statusCode,
    responseTime: Date.now() - started,
    ok,
    error,
  };
}

async function checkAndUpdate(doc, monitor, maintenanceWindows) {
  const underMaintenance = isUnderMaintenance(monitor.id, maintenanceWindows);
  const result = await checkOne(monitor);

  const history = Array.isArray(monitor.history) ? monitor.history : [];
  history.push(result);
  while (history.length > HISTORY_LIMIT) history.shift();

  const status = underMaintenance ? "maintenance" : result.ok ? "up" : "down";
  const oldStatus = monitor.status;

  await doc.ref.update({
    status,
    lastChecked: result.timestamp,
    lastResponseTime: result.responseTime,
    lastStatusCode: result.statusCode,
    history,
  });

  if (oldStatus && oldStatus !== status) {
    await sendDiscordAlert(monitor, oldStatus, status, result);
  }

  return { id: monitor.id, name: monitor.name, status };
}

// Checks every monitor right now, regardless of when it was last checked.
// Used by the admin panel's "Check now" button.
export async function runAllChecks() {
  const [monitorsSnap, maintenanceSnap] = await Promise.all([
    db.collection(MONITORS).get(),
    db.collection(MAINTENANCE).get(),
  ]);
  const maintenanceWindows = maintenanceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const results = [];
  for (const doc of monitorsSnap.docs) {
    const monitor = { id: doc.id, ...doc.data() };
    results.push(await checkAndUpdate(doc, monitor, maintenanceWindows));
  }
  return results;
}

// Checks only monitors that haven't been checked recently. This is what powers the
// status page - no cron job needed. A check simply runs whenever a visitor loads the
// page and that monitor's data is older than STALE_MS.
async function checkStaleMonitors(monitorDocs, maintenanceWindows) {
  const now = Date.now();
  await Promise.all(
    monitorDocs.map(async (doc) => {
      const monitor = { id: doc.id, ...doc.data() };
      const isStale = !monitor.lastChecked || now - monitor.lastChecked > STALE_MS;
      if (isStale) {
        await checkAndUpdate(doc, monitor, maintenanceWindows);
      }
    })
  );
}

export async function getPublicData() {
  const [monitorsSnap, maintenanceSnap] = await Promise.all([
    db.collection(MONITORS).orderBy("name").get(),
    db.collection(MAINTENANCE).orderBy("startTime", "desc").get(),
  ]);
  const maintenanceWindows = maintenanceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  await checkStaleMonitors(monitorsSnap.docs, maintenanceWindows);

  // Re-fetch since checkStaleMonitors may have just updated some monitors.
  const freshSnap = await db.collection(MONITORS).orderBy("name").get();
  const monitors = freshSnap.docs.map((d) => {
    const m = { id: d.id, ...d.data() };
    const history = m.history || [];
    const upCount = history.filter((h) => h.ok).length;
    const uptimePct = history.length ? Math.round((upCount / history.length) * 1000) / 10 : 100;
    return {
      id: m.id,
      name: m.name,
      url: m.url,
      status: m.status || "unknown",
      lastChecked: m.lastChecked || null,
      lastResponseTime: m.lastResponseTime || null,
      uptimePct,
      history: history.slice(-50),
    };
  });

  const maintenance = maintenanceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const now = Date.now();
  const activeMaintenance = maintenance.filter(
    (m) => now >= new Date(m.startTime).getTime() && now <= new Date(m.endTime).getTime()
  );
  const upcomingMaintenance = maintenance.filter((m) => new Date(m.startTime).getTime() > now);

  let overall = "operational";
  if (activeMaintenance.length) overall = "maintenance";
  if (monitors.some((m) => m.status === "down")) overall = "down";

  return { monitors, activeMaintenance, upcomingMaintenance, overall };
}
