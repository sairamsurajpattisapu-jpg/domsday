import { databaseUnavailable, unavailableResponse } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";
import { confirmBookingAndIssueTickets, releaseLockById } from "@/lib/store";

const VerifySchema = z.object({
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
  holderName: z.string().min(1).max(100).optional(),
  lockId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payment verification payload." },
        { status: 400 }
      );
    }

    const validSig = verifyRazorpayPaymentSignature({
      orderId: parsed.data.razorpayOrderId,
      paymentId: parsed.data.razorpayPaymentId,
      signature: parsed.data.razorpaySignature,
    });

    if (!validSig) {
      if (parsed.data.lockId) {
        await releaseLockById(parsed.data.lockId);
      }
      return NextResponse.json(
        { error: "Razorpay signature verification failed. Seats released." },
        { status: 400 }
      );
    }

    const session = await auth();
    const holderName =
      parsed.data.holderName || session?.user?.name || "Multiverse Guest";

    const result = await confirmBookingAndIssueTickets({
      razorpayOrderId: parsed.data.razorpayOrderId,
      razorpayPaymentId: parsed.data.razorpayPaymentId,
      holderName,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    return NextResponse.json({
      ok: true,
      booking: result.booking,
      tickets: result.tickets,
    });
  } catch (error) {
    if (databaseUnavailable(error)) return unavailableResponse();
    return NextResponse.json(
      { error: "Payment verification error." },
      { status: 500 }
    );
  }
}
