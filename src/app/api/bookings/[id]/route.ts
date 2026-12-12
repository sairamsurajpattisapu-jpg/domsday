import { NextRequest, NextResponse } from "next/server";
import { getArtworkConfig, getBookingWithTickets } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const [data, artwork] = await Promise.all([
    getBookingWithTickets(id),
    getArtworkConfig(),
  ]);
  if (!data.booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  return NextResponse.json(
    { ...data, artwork },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
