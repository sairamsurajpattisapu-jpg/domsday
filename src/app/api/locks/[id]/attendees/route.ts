import { databaseUnavailable, unavailableResponse } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { CheckoutAttendeesPayloadSchema } from "@/lib/attendee-validation";
import { saveLockAttendees } from "@/lib/store";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = CheckoutAttendeesPayloadSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid attendee details.";
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    const result = await saveLockAttendees({
      lockId: id,
      purchaserName: parsed.data.purchaserName,
      purchaserPhone: parsed.data.purchaserPhone,
      purchaserEmail: parsed.data.purchaserEmail,
      attendees: parsed.data.attendees,
    });

    if (!result.ok || !result.lock) {
      return NextResponse.json(
        { error: result.error || "Could not save attendee details." },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, lock: result.lock });
  } catch (error) {
    if (databaseUnavailable(error)) return unavailableResponse();
    return NextResponse.json(
      { error: "Failed to save attendee details." },
      { status: 500 }
    );
  }
}
