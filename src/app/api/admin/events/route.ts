import { withDatabase } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  listEvents,
  upsertAdminEvent,
  deleteAdminEvent,
  type CatalogEvent,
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
  const events = await listEvents();
  return NextResponse.json({ events });
});

export const POST = withDatabase(async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }
  const body = (await req.json()) as Partial<CatalogEvent>;
  if (!body.title || !body.slug) {
    return NextResponse.json(
      { error: "Title and slug are required." },
      { status: 400 }
    );
  }

  const event: CatalogEvent = {
    id: body.id || `evt_${Date.now()}`,
    slug: body.slug,
    title: body.title,
    subtitle: body.subtitle ?? null,
    category: body.category || "Fan Show",
    language: body.language || "Telugu",
    durationMin: Number(body.durationMin || 150),
    rating: body.rating || "UA 13+",
    releaseDate: body.releaseDate || new Date().toISOString(),
    status: body.status || "NOW_SHOWING",
    isFeatured: Boolean(body.isFeatured),
    isFanShow: Boolean(body.isFanShow),
    fanShowMeta: body.fanShowMeta,
    posterUrl:
      body.posterUrl ||
      "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=900&q=80",
    bannerUrl:
      body.bannerUrl ||
      "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1800&q=80",
    trailerUrl: body.trailerUrl ?? null,
    synopsis: body.synopsis || "",
    cast: body.cast || [],
    tags: body.tags || [],
  };

  const saved = await upsertAdminEvent(event);
  return NextResponse.json({ event: saved });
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
  const ok = await deleteAdminEvent(id);
  return NextResponse.json({ ok });
});
