import { NextResponse } from "next/server";
import { db } from "../../../lib/firebaseAdmin";
import { requireAdmin } from "../../../lib/monitor";

export async function GET(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const snap = await db.collection("monitors").orderBy("name").get();
  const monitors = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ monitors });
}

export async function POST(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json();
  if (!body.name || !body.url) {
    return NextResponse.json({ error: "name and url are required" }, { status: 400 });
  }
  const doc = await db.collection("monitors").add({
    name: body.name,
    url: body.url,
    method: body.method || "GET",
    expectedStatus: body.expectedStatus || "200",
    webhookUrl: body.webhookUrl || "",
    status: "unknown",
    history: [],
    createdAt: Date.now(),
  });
  return NextResponse.json({ id: doc.id });
}

export async function PATCH(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json();
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const { id, ...fields } = body;
  delete fields.history; // history is only ever updated by the checker
  await db.collection("monitors").doc(id).update(fields);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req) {
  if (!requireAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await db.collection("monitors").doc(id).delete();
  return NextResponse.json({ ok: true });
}
