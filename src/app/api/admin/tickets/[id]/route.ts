import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { AttendeeNameSchema } from "@/lib/attendee-validation";
import { correctTicketAttendeeName } from "@/lib/store";

const NameCorrectionSchema = z.object({
  updatedName: AttendeeNameSchema,
  reason: z.string().trim().min(3, "Correction reason is required.").max(200),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (
    !session?.user ||
    (session.user.role !== "ADMIN" && session.user.role !== "ORGANISER")
  ) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = NameCorrectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid correction request." },
        { status: 400 }
      );
    }

    const res = await correctTicketAttendeeName({
      ticketId: id,
      updatedName: parsed.data.updatedName,
      adminUserId: session.user.id,
      reason: parsed.data.reason,
    });

    if (!res.ok || !res.ticket) {
      return NextResponse.json(
        { error: res.error || "Could not update attendee name." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, ticket: res.ticket });
  } catch {
    return NextResponse.json(
      { error: "Failed to update attendee name." },
      { status: 500 }
    );
  }
}
