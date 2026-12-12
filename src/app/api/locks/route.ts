import { databaseUnavailable, unavailableResponse } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/redis";
import { createSeatLock } from "@/lib/store";

const LockSchema = z.object({
  showId: z.string().min(1),
  seats: z.array(z.string().min(2).max(20)).min(1).max(6),
  sessionId: z.string().min(4).max(100),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rl = await checkRateLimit(`lock:${ip}`, 20, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many seat lock requests. Please slow down." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = LockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid seat selection. Maximum 6 seats per booking." },
        { status: 400 }
      );
    }

    const session = await auth();
    const res = await createSeatLock({
      showId: parsed.data.showId,
      seatLabels: Array.from(new Set(parsed.data.seats)),
      sessionId: parsed.data.sessionId,
      userId: session?.user?.id ?? null,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 409 });
    }

    return NextResponse.json({ lock: res.lock });
  } catch (error) {
    if (databaseUnavailable(error)) return unavailableResponse();
    return NextResponse.json(
      { error: "Failed to lock seats." },
      { status: 500 }
    );
  }
}
