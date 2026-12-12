import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  verifyOpaqueAdmissionToken,
  verifyTicketToken,
} from "@/lib/ticket-crypto";
import {
  appendScanLog,
  findGroupPassByTokenHash,
  findTicketByAdmissionTokenHash,
  findTicketByCodeOrId,
  redeemTicketAtomically,
  type RuntimeTicket,
} from "@/lib/store";
import { formatTicketSeatDisplay } from "@/lib/ticket-design";

const STAFF_ROLES = new Set([
  "ADMIN",
  "ORGANISER",
  "GATE_SUPERVISOR",
  "SCANNER_STAFF",
]);

const ScanSchema = z.object({
  qrData: z.string().min(1),
  expectedShowId: z.string().optional(),
  gateId: z.string().max(60).optional(),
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
    const parsed = ScanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid scan payload." },
        { status: 400 }
      );
    }

    const raw = parsed.data.qrData.trim();
    const gateId = parsed.data.gateId || "Gate 1";
    let ticket: RuntimeTicket | null = null;

    // 1. Compact opaque token (`JC2.g...` or `JC2.i...` or legacy `JC2.d/p...`)
    if (raw.startsWith("JC2.")) {
      const verification = verifyOpaqueAdmissionToken(raw);
      if (!verification.valid || !verification.tokenHash) {
        await appendScanLog({
          ticketId: null,
          ticketCode: "UNKNOWN",
          gateId,
          scannerUserId: session.user.id,
          result: "FAKE_SIGNATURE",
          reason: verification.reason || "Invalid admission signature",
        });
        return NextResponse.json({
          status: "INVALID_TICKET",
          genuine: false,
          message: "INVALID TICKET — Cryptographic signature invalid.",
        });
      }

      // GROUP QR BRANCH: inspect group & return attendees for staff confirmation
      if (verification.credentialType === "GROUP") {
        const found = await findGroupPassByTokenHash(verification.tokenHash);
        if (!found) {
          await appendScanLog({
            ticketId: null,
            ticketCode: "UNKNOWN_GROUP",
            credentialType: "GROUP",
            gateId,
            scannerUserId: session.user.id,
            result: "NOT_FOUND",
            reason: "Group QR token not found",
          });
          return NextResponse.json({
            status: "INVALID_TICKET",
            genuine: false,
            message: "INVALID TICKET — Group pass not found in registry.",
          });
        }

        const { groupPass, booking, tickets } = found;
        if (
          process.env.NODE_ENV === "production" &&
          (verification.env === "dev" || groupPass.isTestTicket)
        ) {
          return NextResponse.json({
            status: "ADMISSION_DENIED",
            genuine: false,
            message:
              "ADMISSION DENIED — Staging test passes cannot grant production entry.",
          });
        }

        if (groupPass.revokedAt || booking.status === "REFUNDED") {
          await appendScanLog({
            ticketId: null,
            bookingId: booking.id,
            ticketCode: booking.bookingCode,
            credentialType: "GROUP",
            gateId,
            scannerUserId: session.user.id,
            result: "REVOKED",
            reason: groupPass.revokedReason || `Booking status ${booking.status}`,
          });
          return NextResponse.json({
            status: "ADMISSION_DENIED",
            genuine: false,
            message: "ADMISSION DENIED — Group pass revoked or refunded.",
          });
        }

        if (
          parsed.data.expectedShowId &&
          groupPass.showId !== parsed.data.expectedShowId
        ) {
          await appendScanLog({
            ticketId: null,
            bookingId: booking.id,
            ticketCode: booking.bookingCode,
            credentialType: "GROUP",
            gateId,
            scannerUserId: session.user.id,
            result: "WRONG_SHOW",
            reason: `Group pass is for show ${groupPass.showId}`,
          });
          return NextResponse.json({
            status: "ADMISSION_DENIED",
            genuine: false,
            message:
              "ADMISSION DENIED — Group pass belongs to a different screening.",
          });
        }

        const admittedCount = tickets.filter((t) => t.status === "USED").length;
        const remainingCount = tickets.filter(
          (t) => t.status === "VALID"
        ).length;

        if (remainingCount === 0) {
          await appendScanLog({
            ticketId: null,
            bookingId: booking.id,
            ticketCode: booking.bookingCode,
            credentialType: "GROUP",
            gateId,
            scannerUserId: session.user.id,
            result: "ALREADY_USED",
            reason: "Group pass already fully checked in (0 remaining)",
          });
          return NextResponse.json({
            status: "GROUP_ALREADY_CHECKED_IN",
            genuine: false,
            message: `GROUP ALREADY CHECKED IN — All ${tickets.length} attendees have already entered (0 remaining).`,
            group: {
              bookingId: booking.id,
              bookingCode: booking.bookingCode,
              totalAttendees: tickets.length,
              admittedCount,
              remainingCount: 0,
              attendees: tickets.map((t) => {
                const disp = formatTicketSeatDisplay(t.seatLabel, t.tier);
                return {
                  ticketId: t.id,
                  ticketCode: t.ticketCode,
                  holderName: t.holderName,
                  seatLabel: t.seatLabel,
                  seatDisplay: disp.seatNumber,
                  seatClassDisplay: disp.seatClass,
                  status: t.status,
                  usedAt: t.usedAt,
                  usedGate: t.usedGate || null,
                };
              }),
            },
          });
        }

        return NextResponse.json({
          status: "GROUP_PASS",
          genuine: true,
          message: `Booking ${booking.bookingCode} · ${remainingCount} of ${tickets.length} attendees remaining. Confirm present attendees below.`,
          group: {
            bookingId: booking.id,
            bookingCode: booking.bookingCode,
            totalAttendees: tickets.length,
            admittedCount,
            remainingCount,
            attendees: tickets.map((t) => {
              const disp = formatTicketSeatDisplay(t.seatLabel, t.tier);
              return {
                ticketId: t.id,
                ticketCode: t.ticketCode,
                holderName: t.holderName,
                seatLabel: t.seatLabel,
                seatDisplay: disp.seatNumber,
                seatClassDisplay: disp.seatClass,
                status: t.status,
                usedAt: t.usedAt,
                usedGate: t.usedGate || null,
              };
            }),
          },
        });
      }

      // INDIVIDUAL QR BRANCH
      ticket = await findTicketByAdmissionTokenHash(verification.tokenHash);
      if (
        process.env.NODE_ENV === "production" &&
        (verification.env === "dev" || ticket?.isTestTicket)
      ) {
        await appendScanLog({
          ticketId: ticket?.id ?? null,
          ticketCode: ticket?.ticketCode ?? "DEV_TEST",
          credentialType: "INDIVIDUAL",
          gateId,
          scannerUserId: session.user.id,
          result: "FAKE_SIGNATURE",
          reason: "Test ticket rejected by production scanner",
        });
        return NextResponse.json({
          status: "ADMISSION_DENIED",
          genuine: false,
          message:
            "ADMISSION DENIED — Staging test tickets cannot grant production entry.",
        });
      }

      if (!ticket) {
        await appendScanLog({
          ticketId: null,
          ticketCode: "UNKNOWN",
          credentialType: "INDIVIDUAL",
          gateId,
          scannerUserId: session.user.id,
          result: "NOT_FOUND",
          reason: "Opaque admission token not found",
        });
        return NextResponse.json({
          status: "INVALID_TICKET",
          genuine: false,
          message: "INVALID TICKET — Not found in registry.",
        });
      }
    } else if (raw.startsWith("XYZ1.")) {
      const verification = verifyTicketToken(raw);
      if (!verification.valid || !verification.payload) {
        await appendScanLog({
          ticketId: null,
          ticketCode: "UNKNOWN",
          gateId,
          scannerUserId: session.user.id,
          result: "FAKE_SIGNATURE",
          reason: verification.reason || "Invalid HMAC signature",
        });
        return NextResponse.json({
          status: "INVALID_TICKET",
          genuine: false,
          message: "INVALID TICKET — Cryptographic signature invalid.",
        });
      }

      ticket = await findTicketByCodeOrId(verification.payload.tid);
      if (
        process.env.NODE_ENV === "production" &&
        (verification.payload.env === "dev" || ticket?.isTestTicket)
      ) {
        return NextResponse.json({
          status: "ADMISSION_DENIED",
          genuine: false,
          message:
            "ADMISSION DENIED — Staging test tickets cannot grant production entry.",
        });
      }

      if (!ticket || ticket.nonce !== verification.payload.nonce) {
        await appendScanLog({
          ticketId: ticket?.id ?? null,
          ticketCode: verification.payload.tc,
          gateId,
          scannerUserId: session.user.id,
          result: "NOT_FOUND",
          reason: "Ticket record not found or nonce mismatch",
        });
        return NextResponse.json({
          status: "INVALID_TICKET",
          genuine: false,
          message: "INVALID TICKET — Not found in registry.",
        });
      }
    } else {
      ticket = await findTicketByCodeOrId(raw);
      if (!ticket) {
        await appendScanLog({
          ticketId: null,
          ticketCode: raw,
          credentialType: "CODE",
          gateId,
          scannerUserId: session.user.id,
          result: "NOT_FOUND",
          reason: "Manual ticket code not found",
        });
        return NextResponse.json({
          status: "INVALID_TICKET",
          genuine: false,
          message: "INVALID TICKET — Ticket code not found.",
        });
      }
      if (process.env.NODE_ENV === "production" && ticket.isTestTicket) {
        return NextResponse.json({
          status: "ADMISSION_DENIED",
          genuine: false,
          message:
            "ADMISSION DENIED — Staging test tickets cannot grant production entry.",
        });
      }
    }

    if (
      parsed.data.expectedShowId &&
      ticket.showId !== parsed.data.expectedShowId
    ) {
      await appendScanLog({
        ticketId: ticket.id,
        bookingId: ticket.bookingId,
        ticketCode: ticket.ticketCode,
        credentialType: "INDIVIDUAL",
        gateId,
        scannerUserId: session.user.id,
        result: "WRONG_SHOW",
        reason: `Ticket is for show ${ticket.showId}`,
      });
      return NextResponse.json({
        status: "ADMISSION_DENIED",
        genuine: false,
        ticket,
        message: "ADMISSION DENIED — Ticket belongs to a different screening.",
      });
    }

    const redemption = await redeemTicketAtomically(
      ticket.id,
      session.user.id,
      gateId
    );
    if (!redemption.ok) {
      if (redemption.reason === "REVOKED") {
        await appendScanLog({
          ticketId: ticket.id,
          bookingId: ticket.bookingId,
          ticketCode: ticket.ticketCode,
          credentialType: "INDIVIDUAL",
          gateId,
          scannerUserId: session.user.id,
          result: "REVOKED",
          reason: `Ticket status is ${ticket.status}`,
        });
        return NextResponse.json({
          status: "ADMISSION_DENIED",
          genuine: false,
          ticket: redemption.ticket,
          message: "ADMISSION DENIED — Ticket has been cancelled or revoked.",
        });
      }
      if (redemption.reason === "ALREADY_USED") {
        const usedTicket = redemption.ticket || ticket;
        await appendScanLog({
          ticketId: ticket.id,
          bookingId: ticket.bookingId,
          ticketCode: ticket.ticketCode,
          credentialType: "INDIVIDUAL",
          gateId,
          scannerUserId: session.user.id,
          result: "ALREADY_USED",
          reason: `Duplicate scan at ${gateId}. Previously used at ${usedTicket.usedAt} (${usedTicket.usedGate || "Gate 1"})`,
        });
        return NextResponse.json({
          status: "ALREADY_USED",
          genuine: false,
          ticket: usedTicket,
          message: `ALREADY CHECKED IN — Redeemed at ${new Date(
            usedTicket.usedAt!
          ).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (${
            usedTicket.usedGate || "Gate 1"
          }).`,
        });
      }
    }

    const checkedIn = redemption.ticket!;
    await appendScanLog({
      ticketId: ticket.id,
      bookingId: ticket.bookingId,
      ticketCode: ticket.ticketCode,
      credentialType: "INDIVIDUAL",
      gateId,
      action: "ADMIT_SINGLE",
      scannerUserId: session.user.id,
      result: "GENUINE",
      reason: `Admitted ${ticket.holderName} for Seat ${ticket.seatLabel} at ${gateId}`,
    });

    return NextResponse.json({
      status: "VALID_ADMISSION",
      genuine: true,
      ticket: checkedIn,
      message: `VALID ADMISSION — Checked in at ${gateId}.`,
    });
  } catch {
    return NextResponse.json(
      { error: "Scanner verification failed." },
      { status: 500 }
    );
  }
}
