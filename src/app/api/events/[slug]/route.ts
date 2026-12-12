import { withDatabase } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { getEventBySlug } from "@/lib/store";

export const GET = withDatabase(async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const data = await getEventBySlug(slug);
  if (!data.event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  return NextResponse.json(data);
});
