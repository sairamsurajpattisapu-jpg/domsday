import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getUserTickets } from "@/lib/store";

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id || "guest_session";
  const tickets = await getUserTickets(userId);
  return NextResponse.json({ tickets });
}
