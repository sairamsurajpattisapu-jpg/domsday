import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAdminStats } from "@/lib/store";

export async function GET() {
  const session = await auth();
  if (
    !session?.user ||
    (session.user.role !== "ADMIN" && session.user.role !== "ORGANISER")
  ) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  const stats = await getAdminStats();
  return NextResponse.json(stats);
}
