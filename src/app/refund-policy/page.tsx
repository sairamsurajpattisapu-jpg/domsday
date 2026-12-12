import { BRAND_CONFIG } from "@/config/brand";

export default function RefundPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-semibold text-[#F5F5F5]">Refund Policy</h1>
      <div className="surface-card mt-8 space-y-4 rounded-xl p-8 text-sm leading-relaxed text-[#A3A3A3]">
        <p>
          Refund eligibility for{" "}
          <strong className="text-[#F5F5F5]">{BRAND_CONFIG.name}</strong>{" "}
          screenings follows the specific event terms configured at checkout.
        </p>
        <p>
          If a Razorpay payment is debited after a seat reservation expires,
          the transaction is automatically refunded to the original payment
          method.
        </p>
      </div>
    </div>
  );
}
