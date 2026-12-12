import { NextRequest, NextResponse } from "next/server";
import {
  getArtworkConfig,
  getBookingWithTickets,
  getTicketById,
} from "@/lib/store";
import {
  generateAdmissionPassPng,
  generateCollectiblePng,
  generateCombinedTicketsPdf,
  generateDoomsdayTicketPdf,
  generateGroupPassPdf,
  type GroupPassRenderData,
  type TicketRenderData,
} from "@/lib/ticket-generator";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const format = req.nextUrl.searchParams.get("format") || "pdf";
  const includeName = req.nextUrl.searchParams.get("includeName") === "1";

  const [ticket, artwork] = await Promise.all([
    getTicketById(id),
    getArtworkConfig(),
  ]);

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  if (ticket.status === "CANCELLED" || ticket.status === "REVOKED") {
    return NextResponse.json(
      { error: "Cancelled tickets cannot be downloaded." },
      { status: 409 }
    );
  }

  const frontArt = artwork.ticketFrontArtwork || artwork.eventPoster || null;
  const renderData: TicketRenderData = {
    ticketCode: ticket.ticketCode,
    serialNumber: ticket.serialNumber,
    bookingCode: ticket.bookingCode,
    eventTitle: ticket.eventTitle,
    venueName: ticket.venueName,
    screenName: ticket.screenName,
    showTimeIso: ticket.showTime,
    seatLabel: ticket.seatLabel,
    tier: ticket.tier,
    priceInr: ticket.price,
    holderName: ticket.holderName,
    qrPayload: ticket.qrPayload,
    isTestTicket: ticket.isTestTicket,
    frontArtworkDataUrl: frontArt,
  };

  if (format === "collectible") {
    const png = await generateCollectiblePng(renderData, { includeName });
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="jai-cinema-doomsday-collectible.png"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (format === "png") {
    const png = await generateAdmissionPassPng(renderData);
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="${ticket.ticketCode}-${ticket.seatLabel}.png"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (format === "group-pdf") {
    const { booking, tickets, groupPass } = await getBookingWithTickets(
      ticket.bookingId
    );
    if (!groupPass) {
      return NextResponse.json(
        { error: "Group pass not found." },
        { status: 404 }
      );
    }
    const groupData: GroupPassRenderData = {
      bookingCode: booking?.bookingCode || ticket.bookingCode,
      eventTitle: ticket.eventTitle,
      venueName: ticket.venueName,
      showTimeIso: ticket.showTime,
      qrPayload: groupPass.qrPayload,
      isTestTicket: groupPass.isTestTicket,
      attendees: tickets.map((t) => ({
        holderName: t.holderName,
        seatLabel: t.seatLabel,
        tier: t.tier,
        status: t.status,
      })),
    };
    const pdfBytes = await generateGroupPassPdf(groupData);
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${groupData.bookingCode}-group-pass.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (format === "pdf-all") {
    const { booking, tickets, groupPass } = await getBookingWithTickets(
      ticket.bookingId
    );
    const activeTickets = tickets.filter(
      (t) => t.status !== "CANCELLED" && t.status !== "REVOKED"
    );
    const items: TicketRenderData[] = activeTickets.map((t) => ({
      ticketCode: t.ticketCode,
      serialNumber: t.serialNumber,
      bookingCode: t.bookingCode,
      eventTitle: t.eventTitle,
      venueName: t.venueName,
      screenName: t.screenName,
      showTimeIso: t.showTime,
      seatLabel: t.seatLabel,
      tier: t.tier,
      priceInr: t.price,
      holderName: t.holderName,
      qrPayload: t.qrPayload,
      isTestTicket: t.isTestTicket,
      frontArtworkDataUrl: frontArt,
    }));
    const groupData: GroupPassRenderData | null = groupPass
      ? {
          bookingCode: booking?.bookingCode || ticket.bookingCode,
          eventTitle: ticket.eventTitle,
          venueName: ticket.venueName,
          showTimeIso: ticket.showTime,
          qrPayload: groupPass.qrPayload,
          isTestTicket: groupPass.isTestTicket,
          attendees: activeTickets.map((t) => ({
            holderName: t.holderName,
            seatLabel: t.seatLabel,
            tier: t.tier,
            status: t.status,
          })),
        }
      : null;
    const pdfBytes = await generateCombinedTicketsPdf(items, groupData);
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${booking?.bookingCode || ticket.bookingCode}-all-passes.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const pdfBytes = await generateDoomsdayTicketPdf(renderData);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${ticket.ticketCode}-${ticket.seatLabel}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
