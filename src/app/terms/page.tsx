import { BRAND_CONFIG } from "@/config/brand";

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-semibold text-[#F5F5F5]">
        Terms, Entry Rules &amp; Property-Damage Policy
      </h1>
      <p className="mt-2 text-xs text-[#858D87]">
        Version: 2026-12-v1 &middot; Subject to legal review prior to public launch
      </p>

      <div className="surface-card mt-8 space-y-6 rounded-xl p-8 text-sm leading-relaxed text-[#B0B8B2]">
        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">
            1. Admission &amp; Single-Use Entitlements
          </h2>
          <p className="mt-2">
            By purchasing tickets on{" "}
            <strong className="text-[#F5F5F2]">{BRAND_CONFIG.domain}</strong>,
            you agree to single-use cryptographic gate verification. Each paid
            ticket grants exactly one admission entitlement, whether presented via
            a Group QR Pass or an Individual QR Pass.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">
            2. Seat Reservations &amp; Checkout
          </h2>
          <p className="mt-2">
            Selected seats are held for 10 minutes during checkout. Unpaid
            reservations expire automatically and seats return to inventory.
          </p>
        </section>

        <section id="property-damage">
          <h2 className="text-base font-semibold text-[#F5F5F2]">
            3. Venue Conduct &amp; Property-Damage Provision
          </h2>
          <p className="mt-2">
            All attendees must follow venue rules and instructions from
            authorized event personnel. Any attendee who intentionally or
            negligently damages venue property, seating, equipment, fixtures, or
            other assets may be held responsible in accordance with applicable
            law. The organizer may document incidents, contact relevant
            individuals, seek compensation for substantiated losses where legally
            permitted, and report suspected unlawful conduct to the appropriate
            authorities.
          </p>
        </section>
      </div>
    </div>
  );
}
