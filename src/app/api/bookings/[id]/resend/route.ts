import { NextRequest, NextResponse } from "next/server";
import { dispatchBookingWhatsAppNotification, getBookingWithTickets } from "@/lib/store";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { booking } = await getBookingWithTickets(id);
  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (booking.status !== "PAID") {
    return NextResponse.json(
      { error: "Only paid bookings can be dispatched." },
      { status: 409 }
    );
  }
  if (!booking.purchaserPhone) {
    return NextResponse.json(
      { error: "No verified mobile number associated with this booking." },
      { status: 400 }
    );
  }

  const delivery = await dispatchBookingWhatsAppNotification(id, "RESEND");
  if (!delivery || delivery.status === "FAILED") {
    return NextResponse.json(
      {
        ok: false,
        delivery,
        error:
          delivery?.lastError ||
          "WhatsApp delivery failed or provider credentials are not configured.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true, delivery });
}
