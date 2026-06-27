import { NextResponse } from "next/server";
import { db } from "../../../lib/firebaseAdmin";
import { requireAdmin } from "../../../lib/monitor";

export async function GET(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const snap = await db.collection("maintenance").orderBy("startTime", "desc").get();
  const maintenance = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ maintenance });
}

export async function POST(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json();
  if (!body.title || !body.startTime || !body.endTime) {
    return NextResponse.json({ error: "title, startTime, endTime required" }, { status: 400 });
  }
  const doc = await db.collection("maintenance").add({
    title: body.title,
    description: body.description || "",
    monitorIds: body.monitorIds || [],
    startTime: body.startTime,
    endTime: body.endTime,
    createdAt: Date.now(),
  });
  return NextResponse.json({ id: doc.id });
}

export async function DELETE(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await db.collection("maintenance").doc(id).delete();
  return NextResponse.json({ ok: true });
}
