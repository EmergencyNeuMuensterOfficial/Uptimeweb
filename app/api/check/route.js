import { NextResponse } from "next/server";
import { runAllChecks } from "../../../lib/monitor";
import { requireAdmin } from "../../../lib/monitor";

// Manual "check now" trigger from the admin panel. The status page itself
// also self-checks stale monitors on every visit, so this is just for
// forcing an immediate recheck after adding/editing a monitor.
export async function POST(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const results = await runAllChecks();
  return NextResponse.json({ ok: true, checked: results.length, results });
}
