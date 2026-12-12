import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { appendScanLog, redeemGroupAttendeesAtomically } from "@/lib/store";

const STAFF_ROLES = new Set([
  "ADMIN",
  "ORGANISER",
  "GATE_SUPERVISOR",
  "SCANNER_STAFF",
]);

const GroupCheckInSchema = z.object({
  bookingId: z.string().min(1),
  ticketIds: z.array(z.string().min(1)).min(1).max(12),
  gateId: z.string().min(1).max(60).optional(),
  idempotencyKey: z.string().min(4).max(120).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user || !STAFF_ROLES.has(session.user.role)) {
      return NextResponse.json(
        { error: "Unauthorized. Staff scanner role required." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = GroupCheckInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid group check-in payload." },
        { status: 400 }
      );
    }

    const gateId = parsed.data.gateId || "Gate 1";
    const result = await redeemGroupAttendeesAtomically({
      bookingId: parsed.data.bookingId,
      ticketIds: parsed.data.ticketIds,
      scannerUserId: session.user.id,
      gateId,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    for (const t of result.admitted) {
      await appendScanLog({
        ticketId: t.id,
        bookingId: t.bookingId,
        ticketCode: t.ticketCode,
        credentialType: "GROUP",
        gateId,
        action: "ADMIT_GROUP_SELECTED",
        scannerUserId: session.user.id,
        result: "GENUINE",
        reason: `Group check-in admitted ${t.holderName} (${t.seatLabel})`,
      });
    }

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          status: "ALREADY_USED",
          message:
            result.error ||
            "Selected attendees were already checked in or revoked.",
          admitted: result.admitted,
          alreadyUsed: result.alreadyUsed,
          remainingValidCount: result.remainingValidCount,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      ok: true,
      status: "VALID_ADMISSION",
      message: `Admitted ${result.admitted.length} attendee(s) at ${gateId}. ${result.remainingValidCount} remaining.`,
      admitted: result.admitted,
      alreadyUsed: result.alreadyUsed,
      remainingValidCount: result.remainingValidCount,
    });
  } catch {
    return NextResponse.json(
      { error: "Group check-in failed." },
      { status: 500 }
    );
  }
}
