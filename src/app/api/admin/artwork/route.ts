import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getArtworkConfig, updateArtworkConfig } from "@/lib/store";

const ArtworkPatchSchema = z.object({
  ticketFrontArtwork: z.string().max(4_000_000).nullable().optional(),
  ticketBackArtwork: z.string().max(4_000_000).nullable().optional(),
  eventPoster: z.string().max(4_000_000).nullable().optional(),
  eventWordmark: z.string().max(4_000_000).nullable().optional(),
  walletHeroImage: z.string().max(4_000_000).nullable().optional(),
  organizerLogo: z.string().max(4_000_000).nullable().optional(),
});

export async function GET() {
  const session = await auth();
  if (
    !session?.user ||
    (session.user.role !== "ADMIN" && session.user.role !== "ORGANISER")
  ) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }
  const artwork = await getArtworkConfig();
  return NextResponse.json({ artwork });
}

export async function PUT(req: NextRequest) {
  const session = await auth();
  if (
    !session?.user ||
    (session.user.role !== "ADMIN" && session.user.role !== "ORGANISER")
  ) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = ArtworkPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid artwork payload." },
        { status: 400 }
      );
    }
    const artwork = await updateArtworkConfig(parsed.data);
    return NextResponse.json({ ok: true, artwork });
  } catch {
    return NextResponse.json(
      { error: "Failed to update artwork configuration." },
      { status: 500 }
    );
  }
}
