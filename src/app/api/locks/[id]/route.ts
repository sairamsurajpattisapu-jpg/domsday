import { NextRequest, NextResponse } from "next/server";
import { getLockById, releaseLockById, getShowWithSeats } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const lock = await getLockById(id);
  if (!lock) {
    return NextResponse.json({ error: "Lock not found." }, { status: 404 });
  }
  const { show, event } = await getShowWithSeats(lock.showId);
  return NextResponse.json({ lock, show, event });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await releaseLockById(id);
  return NextResponse.json({ ok: true });
}
