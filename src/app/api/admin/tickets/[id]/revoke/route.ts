import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { revokeAndReissueTicket } from "@/lib/store";

const RevokeSchema = z.object({
  reason: z.string().trim().min(3, "Reason is required.").max(200),
});

export async function POST(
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
    const parsed = RevokeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Reason is required." },
        { status: 400 }
      );
    }

    const res = await revokeAndReissueTicket({
      ticketId: id,
      adminUserId: session.user.id,
      reason: parsed.data.reason,
    });
    if (!res.ok || !res.ticket) {
      return NextResponse.json(
        { error: res.error || "Could not reissue ticket." },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, ticket: res.ticket });
  } catch {
    return NextResponse.json(
      { error: "Failed to reissue credential." },
      { status: 500 }
    );
  }
}
