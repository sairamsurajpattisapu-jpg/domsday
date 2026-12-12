import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { maskPhone } from "@/lib/attendee-validation";
import { listAdminBookings } from "@/lib/store";
import { formatTicketSeatDisplay } from "@/lib/ticket-design";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (
    !session?.user ||
    (session.user.role !== "ADMIN" && session.user.role !== "ORGANISER")
  ) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const statusFilter = req.nextUrl.searchParams.get("status") || "ALL";
  const format = req.nextUrl.searchParams.get("format") || "json";

  const data = await listAdminBookings();
  const bookingById = new Map(data.bookings.map((b) => [b.id, b]));

  const enrichedTickets = data.tickets
    .map((t) => {
      const b = bookingById.get(t.bookingId);
      const seatDisp = formatTicketSeatDisplay(t.seatLabel, t.tier);
      return {
        ...t,
        seatDisplay: seatDisp.seatNumber,
        seatClassDisplay: seatDisp.seatClass,
        purchaserName: b?.purchaserName || t.holderName,
        purchaserPhoneMasked: maskPhone(b?.purchaserPhone),
        paymentStatus: b?.status || "PAID",
      };
    })
    .filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.holderName.toLowerCase().includes(q) ||
        t.bookingCode.toLowerCase().includes(q) ||
        t.ticketCode.toLowerCase().includes(q) ||
        t.seatLabel.toLowerCase().includes(q) ||
        t.seatDisplay.toLowerCase().includes(q) ||
        t.purchaserName.toLowerCase().includes(q)
      );
    });

  if (format === "csv") {
    const header = [
      "Ticket ID",
      "Booking Ref",
      "Attendee Name",
      "Seat",
      "Class",
      "Purchaser Name",
      "Purchaser Mobile (Masked)",
      "Payment Status",
      "Admission Status",
      "Admission Timestamp",
    ];
    const rows = enrichedTickets.map((t) => [
      t.ticketCode,
      t.bookingCode,
      t.holderName,
      t.seatDisplay,
      t.seatClassDisplay,
      t.purchaserName,
      t.purchaserPhoneMasked,
      t.paymentStatus,
      t.status,
      t.usedAt || "",
    ]);
    const csv = [header, ...rows]
      .map((cols) =>
        cols
          .map((c) => `"${String(c).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="jai-cinema-attendees.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json(
    {
      bookings: data.bookings.map((b) => ({
        ...b,
        purchaserPhoneMasked: maskPhone(b.purchaserPhone),
      })),
      tickets: enrichedTickets,
      groupPasses: data.groupPasses,
      deliveries: data.deliveries,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
