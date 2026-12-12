import { withDatabase } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { listEvents, listPromotions } from "@/lib/store";

export const GET = withDatabase(async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const events = await listEvents({
    status: sp.get("status") || undefined,
    language: sp.get("language") || undefined,
    category: sp.get("category") || undefined,
    venue: sp.get("venue") || undefined,
    date: sp.get("date") || undefined,
    q: sp.get("q") || undefined,
    fanShowsOnly: sp.get("fanShowsOnly") === "true",
  });
  const promotions = await listPromotions();
  return NextResponse.json({ events, promotions });
});
