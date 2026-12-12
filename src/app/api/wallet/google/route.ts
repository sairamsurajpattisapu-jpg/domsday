import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { getArtworkConfig, getTicketById } from "@/lib/store";
import { BRAND_CONFIG } from "@/config/brand";
import { formatTicketSeatDisplay } from "@/lib/ticket-design";

const WalletSchema = z.object({
  ticketId: z.string().min(1),
});

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export async function POST(req: NextRequest) {
  try {
    const enabled = process.env.GOOGLE_WALLET_ENABLED === "true";
    const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID || "";
    const serviceEmail = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL || "";
    const privateKeyRaw = process.env.GOOGLE_WALLET_PRIVATE_KEY || "";

    if (!enabled || !issuerId || !serviceEmail || !privateKeyRaw) {
      return NextResponse.json(
        {
          available: false,
          error:
            "Google Wallet is not configured yet. Set GOOGLE_WALLET_ENABLED, GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL, and GOOGLE_WALLET_PRIVATE_KEY.",
        },
        { status: 503 }
      );
    }

    const body = await req.json();
    const parsed = WalletSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid ticketId." },
        { status: 400 }
      );
    }

    const ticket = await getTicketById(parsed.data.ticketId);
    if (!ticket) {
      return NextResponse.json(
        { error: "Ticket not found." },
        { status: 404 }
      );
    }

    if (ticket.status === "CANCELLED" || ticket.status === "REVOKED") {
      return NextResponse.json(
        { error: "Cancelled or revoked tickets cannot be added to Wallet." },
        { status: 409 }
      );
    }

    if (ticket.isTestTicket && process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Test tickets cannot be added to production Google Wallet." },
        { status: 403 }
      );
    }

    const classSuffix = ticket.isTestTicket
      ? "jai_cinema_doomsday_vizag_dev"
      : "jai_cinema_doomsday_vizag";
    const classId = `${issuerId}.${classSuffix}`;
    // Deterministic objectId guarantees idempotency across repeated requests
    const objectId = `${issuerId}.${ticket.id}`;

    const eventTicketClass = {
      id: classId,
      issuerName: BRAND_CONFIG.name,
      reviewStatus: "UNDER_REVIEW",
      eventName: {
        defaultValue: {
          language: "en-US",
          value: `${ticket.eventTitle} — Vizag Fan Show`,
        },
      },
      venue: {
        name: {
          defaultValue: {
            language: "en-US",
            value: ticket.venueName,
          },
        },
        address: {
          defaultValue: {
            language: "en-US",
            value: "Visakhapatnam, Andhra Pradesh, India",
          },
        },
      },
      dateTime: {
        start: ticket.showTime,
      },
      hexBackgroundColor: "#0B1511",
    };

    const { seatClass, seatNumber } = formatTicketSeatDisplay(
      ticket.seatLabel,
      ticket.tier
    );
    const artwork = await getArtworkConfig();

    const eventTicketObject: Record<string, unknown> = {
      id: objectId,
      classId,
      state: ticket.status === "USED" ? "COMPLETED" : "ACTIVE",
      ticketHolderName: ticket.holderName,
      ticketNumber: ticket.ticketCode,
      confirmationCode: ticket.bookingCode,
      seatInfo: {
        seat: {
          defaultValue: { language: "en-US", value: seatNumber },
        },
        section: {
          defaultValue: {
            language: "en-US",
            value: seatClass,
          },
        },
      },
      barcode: {
        type: "QR_CODE",
        value: ticket.qrPayload,
        alternateText: ticket.ticketCode,
      },
    };
    if (artwork.walletHeroImage?.startsWith("https://")) {
      eventTicketObject.heroImage = {
        sourceUri: { uri: artwork.walletHeroImage },
      };
    }

    const claims = {
      iss: serviceEmail,
      aud: "google",
      typ: "savetowallet",
      iat: Math.floor(Date.now() / 1000),
      origins: [BRAND_CONFIG.url],
      payload: {
        eventTicketClasses: [eventTicketClass],
        eventTicketObjects: [eventTicketObject],
      },
    };

    const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const payload = base64Url(JSON.stringify(claims));
    const privateKey = privateKeyRaw.replace(/\\n/g, "\n");
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(`${header}.${payload}`);
    const signature = signer.sign(privateKey, "base64url");

    const saveUrl = `https://pay.google.com/gp/v/save/${header}.${payload}.${signature}`;
    return NextResponse.json({ available: true, saveUrl });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate Google Wallet pass." },
      { status: 500 }
    );
  }
}
