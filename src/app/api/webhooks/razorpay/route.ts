import { databaseUnavailable, unavailableResponse } from "@/lib/availability";
import { NextRequest, NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { confirmBookingAndIssueTickets } from "@/lib/store";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  try {
    const event = JSON.parse(rawBody);
    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id && payment?.id) {
        await confirmBookingAndIssueTickets({
          razorpayOrderId: payment.order_id,
          razorpayPaymentId: payment.id,
          holderName: payment.notes?.holderName || "Verified Guest",
        });
      }
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    if (databaseUnavailable(error)) return unavailableResponse();
    return NextResponse.json({ error: "Malformed webhook." }, { status: 400 });
  }
}
