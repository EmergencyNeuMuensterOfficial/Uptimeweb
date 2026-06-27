import { NextResponse } from "next/server";
import { runAllChecks } from "../../../lib/monitor";

// Vercel Cron calls this on schedule. You can also hit it from an external
// pinger (e.g. cron-job.org) with ?secret=YOUR_CRON_SECRET if you need
// checks more frequent than your Vercel plan's cron allows.
export async function GET(req) {
  const secret = req.nextUrl.searchParams.get("secret");
  const isVercelCron = req.headers.get("user-agent")?.includes("vercel-cron");
  if (!isVercelCron && secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const results = await runAllChecks();
  return NextResponse.json({ ok: true, checked: results.length, results });
}
