import { databaseUnavailable, unavailableResponse } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getRazorpayClient, isRazorpayConfigured } from "@/lib/razorpay";
import { CheckoutAttendeesPayloadSchema } from "@/lib/attendee-validation";
import {
  createOrGetPendingBooking,
  getLockById,
  getShowWithSeats,
  saveBookingConsent,
  saveLockAttendees,
} from "@/lib/store";

const OrderSchema = z.object({
  lockId: z.string().min(1),
  holderName: z.string().min(1).max(100).optional(),
  purchaserName: z.string().optional(),
  purchaserPhone: z.string().optional(),
  purchaserEmail: z.string().optional(),
  termsAccepted: z.boolean().optional(),
  marketingOptIn: z.boolean().optional(),
  attendees: z
    .array(
      z.object({
        seatLabel: z.string().min(1),
        attendeeName: z.string().min(1),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = OrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid checkout payload." }, { status: 400 });
    }

    const session = await auth();
    const userId = session?.user?.id || "guest_session";

    let lock = await getLockById(parsed.data.lockId);
    if (!lock || lock.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Seat lock expired or invalid. Please reselect seats." },
        { status: 409 }
      );
    }

    // If purchaser/attendees are submitted with order creation, validate & persist them first
    if (parsed.data.attendees) {
      const attParsed = CheckoutAttendeesPayloadSchema.safeParse({
        purchaserName: parsed.data.purchaserName || "",
        purchaserPhone: parsed.data.purchaserPhone || "",
        purchaserEmail: parsed.data.purchaserEmail || "",
        attendees: parsed.data.attendees,
      });
      if (!attParsed.success) {
        const msg =
          attParsed.error.issues[0]?.message ||
          "Complete purchaser and attendee names before payment.";
        return NextResponse.json({ error: msg }, { status: 400 });
      }
      const saved = await saveLockAttendees({
        lockId: lock.id,
        purchaserName: attParsed.data.purchaserName,
        purchaserPhone: attParsed.data.purchaserPhone,
        purchaserEmail: attParsed.data.purchaserEmail,
        attendees: attParsed.data.attendees,
      });
      if (!saved.ok || !saved.lock) {
        return NextResponse.json(
          { error: saved.error || "Attendee validation failed." },
          { status: 409 }
        );
      }
      lock = saved.lock;
    }

    // Server-side enforcement: every reserved seat must have an attendee name persisted on the lock
    const missingSeat = lock.seats.find(
      (s) => !lock.attendeesBySeat?.[s.label]?.trim()
    );
    if (!lock.purchaserName?.trim() || !lock.purchaserPhone?.trim() || missingSeat) {
      return NextResponse.json(
        {
          error: missingSeat
            ? `Attendee full name is required for seat ${missingSeat.label} before payment.`
            : "Purchaser name and verified mobile number are required before payment.",
        },
        { status: 400 }
      );
    }

    if (!parsed.data.termsAccepted) {
      return NextResponse.json(
        {
          error:
            "You must accept the Terms, Privacy Policy, Refund Policy, and Venue Property-Damage Provision before payment.",
        },
        { status: 400 }
      );
    }

    const { show } = await getShowWithSeats(lock.showId);
    const isDemoShow = Boolean(show?.isDemoInventory);

    // Never permit real live payments against demonstration inventory
    if (isDemoShow && process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Demonstration inventory is disabled in production." },
        { status: 403 }
      );
    }

    const amountPaise = lock.grandTotal * 100;
    let razorpayOrderId = `order_dev_${Date.now()}`;
    const rzp = !isDemoShow ? getRazorpayClient() : null;

    if (rzp) {
      const order = await rzp.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt: `lock_${lock.id}`,
        notes: {
          lockId: lock.id,
          showId: lock.showId,
          seats: lock.seats.map((s) => s.label).join(","),
        },
      });
      razorpayOrderId = order.id;
    }

    const booking = await createOrGetPendingBooking({
      lockId: lock.id,
      userId,
      razorpayOrderId,
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Could not initialize booking." },
        { status: 500 }
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    await saveBookingConsent({
      bookingId: booking.id,
      userId,
      termsVersion: "2026-12-v1",
      privacyVersion: "2026-12-v1",
      propertyDamageAck: true,
      marketingOptIn: Boolean(parsed.data.marketingOptIn),
      ipAddress: ip,
    });

    return NextResponse.json({
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      razorpayOrderId,
      amountPaise,
      currency: "INR",
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_placeholder",
      simulationMode: !isRazorpayConfigured(),
      devTestMode: isDemoShow && process.env.NODE_ENV !== "production",
    });
  } catch (error) {
    if (databaseUnavailable(error)) return unavailableResponse();
    return NextResponse.json(
      { error: "Failed to create Razorpay order." },
      { status: 500 }
    );
  }
}
