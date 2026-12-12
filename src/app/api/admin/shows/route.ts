import { withDatabase } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  generateAuditoriumSeatMap,
  generateSreeLeelaMahalSeatMap,
} from "@/lib/seat-map";
import {
  listAllShows,
  upsertAdminShow,
  deleteAdminShow,
  type CatalogShow,
} from "@/lib/store";

async function requireAdmin() {
  const session = await auth();
  if (
    !session?.user ||
    (session.user.role !== "ADMIN" && session.user.role !== "ORGANISER")
  ) {
    return null;
  }
  return session;
}

export const GET = withDatabase(async function GET() {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }
  const shows = await listAllShows(false);
  return NextResponse.json({ shows });
});

export const POST = withDatabase(async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  const body = await req.json();
  if (!body.eventId || !body.venueName || !body.startTime) {
    return NextResponse.json(
      { error: "eventId, venueName, and startTime are required." },
      { status: 400 }
    );
  }

  const rows = Number(body.rows || 10);
  const cols = Number(body.cols || 14);
  const seatMap = Array.isArray(body.seatMap)
    ? body.seatMap
    : body.preset === "sree_leela_mahal"
    ? generateSreeLeelaMahalSeatMap()
    : generateAuditoriumSeatMap(rows, cols, {
        aisleAfterCol: body.aisleAfterCol
          ? Number(body.aisleAfterCol)
          : Math.floor(cols / 2),
      });

  const show: CatalogShow = {
    id: body.id || `show_${Date.now()}`,
    eventId: body.eventId,
    screenId: body.screenId || `scr_${Date.now()}`,
    venueName: body.venueName,
    venueCity: body.venueCity || "Visakhapatnam, Andhra Pradesh",
    screenName: body.screenName || "Main Auditorium",
    format: body.format || "2D",
    startTime: body.startTime,
    basePrice: Number(body.secondClassPrice ?? body.basePrice ?? 0),
    vipPrice: Number(body.firstClassPrice ?? body.vipPrice ?? 0),
    reclinerPrice: Number(body.firstClassPrice ?? body.reclinerPrice ?? 0),
    firstClassPrice: body.firstClassPrice ? Number(body.firstClassPrice) : undefined,
    secondClassPrice: body.secondClassPrice ? Number(body.secondClassPrice) : undefined,
    blockedSeats: Array.isArray(body.blockedSeats) ? body.blockedSeats : [],
    unallocatedSeats: Array.isArray(body.unallocatedSeats)
      ? body.unallocatedSeats
      : [],
    published: Boolean(body.published ?? true),
    seatMap,
  };

  const saved = await upsertAdminShow(show);
  return NextResponse.json({ show: saved });
});

export const DELETE = withDatabase(async function DELETE(req: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id." }, { status: 400 });
  }
  const ok = await deleteAdminShow(id);
  return NextResponse.json({ ok });
});
