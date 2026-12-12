import { withDatabase } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { getShowWithSeats } from "@/lib/store";

export const GET = withDatabase(async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const data = await getShowWithSeats(id);
  if (!data.show) {
    return NextResponse.json({ error: "Show not found." }, { status: 404 });
  }
  return NextResponse.json(data);
});
