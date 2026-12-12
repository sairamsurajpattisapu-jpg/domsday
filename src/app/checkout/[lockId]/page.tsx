"use client";

import { useEffect, useState, use, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession, signIn } from "next-auth/react";
import Script from "next/script";
import {
  Clock,
  ShieldCheck,
  CreditCard,
  AlertTriangle,
  Phone,
  UserCheck,
  Users,
  Check,
} from "lucide-react";
import type { CatalogEvent, CatalogShow, RuntimeLock } from "@/lib/store";
import {
  formatTicketSeatDisplay,
  formatShowDateTimeIST,
} from "@/lib/ticket-design";
import {
  normalizeAttendeeName,
  PurchaserPhoneSchema,
  PurchaserEmailSchema,
} from "@/lib/attendee-validation";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export default function CheckoutPage({
  params,
}: {
  params: Promise<{ lockId: string }>;
}) {
  const { lockId } = use(params);
  const router = useRouter();
  const { data: session, update: updateSession } = useSession();

  const [lock, setLock] = useState<RuntimeLock | null>(null);
  const [show, setShow] = useState<CatalogShow | null>(null);
  const [event, setEvent] = useState<CatalogEvent | null>(null);

  // Purchaser details
  const [purchaserName, setPurchaserName] = useState("");
  const [purchaserPhone, setPurchaserPhone] = useState("+91");
  const [purchaserEmail, setPurchaserEmail] = useState("");

  // Keyed strictly by canonical seatLabel (e.g. "FC-F-13")
  const [attendeesBySeat, setAttendeesBySeat] = useState<Record<string, string>>(
    {}
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  // Consent state (unchecked by default)
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState<number>(600);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline Phone OTP state (preserves booking context)
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);

  const hydratedRef = useRef(false);

  useEffect(() => {
    async function load() {
      const res = await fetch(`/api/locks/${lockId}`);
      if (!res.ok) {
        setError("Seat reservation not found or expired.");
        return;
      }
      const data = await res.json();
      const loadedLock: RuntimeLock = data.lock;
      setLock(loadedLock);
      setShow(data.show);
      setEvent(data.event);

      if (!hydratedRef.current) {
        hydratedRef.current = true;
        if (loadedLock.purchaserName) {
          setPurchaserName(loadedLock.purchaserName);
        } else if (session?.user?.name) {
          setPurchaserName(session.user.name);
        }
        if (loadedLock.purchaserPhone) {
          setPurchaserPhone(loadedLock.purchaserPhone);
        } else if (session?.user?.phone) {
          setPurchaserPhone(session.user.phone);
        }
        if (loadedLock.purchaserEmail) {
          setPurchaserEmail(loadedLock.purchaserEmail);
        } else if (session?.user?.email) {
          setPurchaserEmail(session.user.email);
        }
        if (loadedLock.attendeesBySeat) {
          setAttendeesBySeat(loadedLock.attendeesBySeat);
        }
      }

      const diff = Math.max(
        0,
        Math.floor(
          (new Date(loadedLock.expiresAt).getTime() - Date.now()) / 1000
        )
      );
      setSecondsLeft(diff);
    }
    load();
  }, [lockId, session?.user?.email, session?.user?.name, session?.user?.phone]);

  useEffect(() => {
    if (!lock) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          fetch(`/api/locks/${lockId}`, { method: "DELETE" });
          setError("Seat reservation expired. Seats have been released.");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lock, lockId]);

  const persistAttendees = useCallback(
    async (
      nextPurchaserName: string,
      nextPhone: string,
      nextEmail: string,
      nextBySeat: Record<string, string>
    ) => {
      if (!lock) return;
      const pName = normalizeAttendeeName(nextPurchaserName);
      if (!pName) return;
      const phoneCheck = PurchaserPhoneSchema.safeParse(nextPhone);
      if (!phoneCheck.success) return;

      const attendeesPayload = lock.seats.map((s) => ({
        seatLabel: s.label,
        attendeeName: normalizeAttendeeName(nextBySeat[s.label] || ""),
      }));
      if (attendeesPayload.some((a) => !a.attendeeName)) return;

      setSaveState("saving");
      try {
        const res = await fetch(`/api/locks/${lock.id}/attendees`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            purchaserName: pName,
            purchaserPhone: phoneCheck.data,
            purchaserEmail: nextEmail.trim(),
            attendees: attendeesPayload,
          }),
        });
        if (res.ok) {
          setSaveState("saved");
        } else {
          setSaveState("idle");
        }
      } catch {
        setSaveState("idle");
      }
    },
    [lock]
  );

  // Debounced auto-save whenever purchaser or attendee inputs are complete
  useEffect(() => {
    if (!lock) return;
    const handle = setTimeout(() => {
      persistAttendees(
        purchaserName,
        purchaserPhone,
        purchaserEmail,
        attendeesBySeat
      );
    }, 450);
    return () => clearTimeout(handle);
  }, [
    lock,
    purchaserName,
    purchaserPhone,
    purchaserEmail,
    attendeesBySeat,
    persistAttendees,
  ]);

  function validateForm(): boolean {
    if (!lock) return false;
    const nextErrors: Record<string, string> = {};

    const cleanPurchaser = normalizeAttendeeName(purchaserName);
    if (!cleanPurchaser) {
      nextErrors.purchaserName = "Purchaser full name is required.";
    } else if (cleanPurchaser.length > 80) {
      nextErrors.purchaserName = "Purchaser name must be 80 characters or fewer.";
    }

    const phoneRes = PurchaserPhoneSchema.safeParse(purchaserPhone);
    if (!phoneRes.success) {
      nextErrors.purchaserPhone =
        phoneRes.error.issues[0]?.message || "Valid Indian mobile (+91) required.";
    }

    if (purchaserEmail.trim()) {
      const emailRes = PurchaserEmailSchema.safeParse(purchaserEmail);
      if (!emailRes.success) {
        nextErrors.purchaserEmail = "Enter a valid email address.";
      }
    }

    for (const seat of lock.seats) {
      const val = normalizeAttendeeName(attendeesBySeat[seat.label] || "");
      if (!val) {
        nextErrors[`seat:${seat.label}`] = "Attendee full name is required.";
      } else if (val.length > 80) {
        nextErrors[`seat:${seat.label}`] = "Name must be 80 characters or fewer.";
      }
    }

    if (!termsAccepted) {
      nextErrors.termsAccepted =
        "Please accept the Terms, Privacy Policy, Refund Policy & Venue Rules.";
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSendOtp() {
    setOtpBusy(true);
    setError(null);
    const res = await fetch("/api/auth/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: purchaserPhone }),
    });
    const data = await res.json();
    setOtpBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not send OTP.");
      return;
    }
    setOtpSent(true);
    if (data.devOtp) setDevOtpHint(data.devOtp);
  }

  async function handleVerifyOtp() {
    setOtpBusy(true);
    setError(null);
    const res = await signIn("phone-otp", {
      phone: purchaserPhone,
      otp,
      name: normalizeAttendeeName(purchaserName) || "Jai Cinema Guest",
      redirect: false,
    });
    setOtpBusy(false);
    if (res?.error) {
      setError("Invalid or expired OTP.");
      return;
    }
    await updateSession();
  }

  async function handleRazorpayCheckout() {
    if (!lock || secondsLeft <= 0) return;
    if (!validateForm()) {
      setError("Please complete all required purchaser and attendee fields.");
      return;
    }

    setPaying(true);
    setError(null);

    const attendeesPayload = lock.seats.map((s) => ({
      seatLabel: s.label,
      attendeeName: normalizeAttendeeName(attendeesBySeat[s.label] || ""),
    }));

    try {
      const orderRes = await fetch("/api/checkout/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lockId: lock.id,
          purchaserName: normalizeAttendeeName(purchaserName),
          purchaserPhone: purchaserPhone.replace(/[\s-]/g, "").trim(),
          purchaserEmail: purchaserEmail.trim(),
          termsAccepted,
          marketingOptIn,
          attendees: attendeesPayload,
          holderName: attendeesPayload[0]?.attendeeName || normalizeAttendeeName(purchaserName),
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        setError(orderData.error || "Could not create Razorpay order.");
        setPaying(false);
        return;
      }

      if (orderData.devTestMode) {
        const verifyRes = await fetch("/api/checkout/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            razorpayOrderId: orderData.razorpayOrderId,
            razorpayPaymentId: `pay_dev_${Date.now()}`,
            razorpaySignature: `dev_test_sig_${Date.now()}`,
            holderName: normalizeAttendeeName(purchaserName),
            lockId: lock.id,
          }),
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok) {
          setError(verifyData.error || "Test payment verification failed.");
          setPaying(false);
          return;
        }
        router.push(`/bookings/${verifyData.booking.id}`);
        return;
      }

      if (orderData.simulationMode || !window.Razorpay) {
        setError(
          "Razorpay live keys are not configured. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and NEXT_PUBLIC_RAZORPAY_KEY_ID in .env to process real payments."
        );
        setPaying(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: "JAI CINEMA",
        description: `${event?.title || "Event"} (${lock.seats
          .map((s) => formatTicketSeatDisplay(s.label, s.tier).seatNumber)
          .join(", ")})`,
        order_id: orderData.razorpayOrderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/checkout/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              holderName: normalizeAttendeeName(purchaserName),
              lockId: lock.id,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyRes.ok) {
            router.push(`/bookings/${verifyData.booking.id}`);
          } else {
            setError(
              verifyData.error ||
                "Payment verification pending or failed. Please contact support if debited."
            );
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
          },
        },
        theme: { color: "#174D32" },
      });
      rzp.open();
    } catch {
      setError("Checkout error.");
      setPaying(false);
    }
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const showMeta = show ? formatShowDateTimeIST(show.startTime) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-8 sm:px-6 lg:pb-14">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" />

      {show?.isDemoInventory && (
        <div className="mb-5 rounded-lg border border-amber-700/50 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
          <strong>DEVELOPMENT TEST CHECKOUT:</strong> Test-mode order &amp;
          signature verification active. No real money is charged.
        </div>
      )}

      <div className="surface-card mb-6 flex items-center justify-between rounded-xl px-5 py-3.5">
        <div className="flex items-center gap-2 text-sm text-[#B0B8B2]">
          <Clock className="h-4 w-4 text-[#39C878]" />
          <span>Seats Reserved</span>
          {saveState === "saved" && (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-[#174D32] bg-[#10271C] px-2 py-0.5 text-[11px] text-[#39C878]">
              <Check className="h-3 w-3" /> Saved
            </span>
          )}
        </div>
        <span className="font-mono text-base font-semibold tabular-nums text-[#F5F5F2]">
          {mins}:{secs}
        </span>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-red-900/60 bg-red-950/30 p-4 text-sm text-red-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {lock && show && event && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* LEFT: Purchaser & Individual Attendee Collection */}
          <div className="space-y-6 lg:col-span-7">
            {/* Section 1: Booking Purchaser Information */}
            <section className="surface-card rounded-xl p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#39C878]">
                <UserCheck className="h-3.5 w-3.5" />
                <span>Booking Purchaser</span>
              </div>
              <p className="mt-1 text-xs text-[#858D87]">
                Used for booking confirmation, OTP verification, and order receipts.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="purchaser-name"
                    className="block text-xs font-medium text-[#B0B8B2]"
                  >
                    Purchaser Full Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    id="purchaser-name"
                    type="text"
                    value={purchaserName}
                    onChange={(e) => {
                      setPurchaserName(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, purchaserName: "" }));
                    }}
                    placeholder="e.g. Karthikeya Rao"
                    className="mt-1.5 w-full rounded-lg border border-[#292929] bg-[#101311] px-3.5 py-2.5 text-sm text-[#F5F5F2] placeholder-[#858D87] focus:border-[#39C878] focus:outline-none"
                  />
                  {fieldErrors.purchaserName && (
                    <p className="mt-1 text-xs text-red-400">
                      {fieldErrors.purchaserName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="purchaser-phone"
                    className="block text-xs font-medium text-[#B0B8B2]"
                  >
                    Mobile Number (+91) <span className="text-red-400">*</span>
                  </label>
                  <input
                    id="purchaser-phone"
                    type="tel"
                    value={purchaserPhone}
                    onChange={(e) => {
                      setPurchaserPhone(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, purchaserPhone: "" }));
                    }}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full rounded-lg border border-[#292929] bg-[#101311] px-3.5 py-2.5 text-sm text-[#F5F5F2] placeholder-[#858D87] focus:border-[#39C878] focus:outline-none"
                  />
                  {fieldErrors.purchaserPhone && (
                    <p className="mt-1 text-xs text-red-400">
                      {fieldErrors.purchaserPhone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="purchaser-email"
                    className="block text-xs font-medium text-[#B0B8B2]"
                  >
                    Email Address <span className="text-[#858D87]">(Optional)</span>
                  </label>
                  <input
                    id="purchaser-email"
                    type="email"
                    value={purchaserEmail}
                    onChange={(e) => {
                      setPurchaserEmail(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, purchaserEmail: "" }));
                    }}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-lg border border-[#292929] bg-[#101311] px-3.5 py-2.5 text-sm text-[#F5F5F2] placeholder-[#858D87] focus:border-[#39C878] focus:outline-none"
                  />
                  {fieldErrors.purchaserEmail && (
                    <p className="mt-1 text-xs text-red-400">
                      {fieldErrors.purchaserEmail}
                    </p>
                  )}
                </div>
              </div>

              {/* Inline Phone OTP verification (if not yet signed in) */}
              {!session?.user && (
                <div className="mt-4 rounded-lg border border-[#292929] bg-[#101311] p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#F5F5F2]">
                    <span className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-[#39C878]" />
                      Verify Mobile Number (OTP)
                    </span>
                    {!otpSent && (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={otpBusy}
                        className="btn-secondary rounded-md px-3 py-1 text-xs"
                      >
                        Send OTP
                      </button>
                    )}
                  </div>
                  {otpSent && (
                    <div className="mt-2.5 space-y-2">
                      {devOtpHint && (
                        <div className="font-mono text-xs text-[#39C878]">
                          Dev OTP: <strong>{devOtpHint}</strong>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={otp}
                          onChange={(e) => setOtp(e.target.value)}
                          placeholder="6-digit OTP"
                          className="flex-1 rounded-lg border border-[#292929] bg-[#171B18] px-3 py-2 text-xs text-[#F5F5F2]"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyOtp}
                          disabled={otpBusy}
                          className="btn-primary rounded-lg px-4 py-2 text-xs"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Section 2: Individual Attendee Collection */}
            <section className="surface-card rounded-xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F2]">
                    <Users className="h-4 w-4 text-[#39C878]" />
                    Who is attending?
                  </h2>
                  <p className="mt-0.5 text-xs text-[#858D87]">
                    Personalize each cinema pass with the attendee&apos;s name.
                  </p>
                </div>
                <span className="rounded-full border border-[#292929] bg-[#101311] px-2.5 py-1 font-mono text-xs text-[#B0B8B2]">
                  {lock.seats.length} {lock.seats.length === 1 ? "Pass" : "Passes"}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {lock.seats.map((seat, idx) => {
                  const display = formatTicketSeatDisplay(seat.label, seat.tier);
                  const errKey = `seat:${seat.label}`;
                  const inputId = `attendee-${seat.label}`;
                  const canUsePurchaser = Boolean(normalizeAttendeeName(purchaserName));

                  return (
                    <div
                      key={seat.label}
                      className="rounded-lg border border-[#292929] bg-[#101311] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="rounded bg-[#171B18] px-2 py-0.5 font-mono text-[#B0B8B2]">
                            Ticket {idx + 1} of {lock.seats.length}
                          </span>
                          <span className="font-semibold text-[#F5F5F2]">
                            Seat {display.seatNumber}
                          </span>
                          <span className="text-[#858D87]">
                            &middot; {display.seatClass}
                          </span>
                        </div>
                        {canUsePurchaser && (
                          <button
                            type="button"
                            onClick={() => {
                              const clean = normalizeAttendeeName(purchaserName);
                              setAttendeesBySeat((prev) => ({
                                ...prev,
                                [seat.label]: clean,
                              }));
                              setFieldErrors((prev) => ({
                                ...prev,
                                [errKey]: "",
                              }));
                            }}
                            className="text-xs font-medium text-[#39C878] hover:underline"
                          >
                            Use my name for this ticket
                          </button>
                        )}
                      </div>

                      <label
                        htmlFor={inputId}
                        className="mt-2.5 block text-[11px] font-medium uppercase tracking-wider text-[#858D87]"
                      >
                        Attendee Full Name <span className="text-red-400">*</span>
                      </label>
                      <input
                        id={inputId}
                        type="text"
                        value={attendeesBySeat[seat.label] ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAttendeesBySeat((prev) => ({
                            ...prev,
                            [seat.label]: val,
                          }));
                          setFieldErrors((prev) => ({ ...prev, [errKey]: "" }));
                        }}
                        placeholder={`Full name for Seat ${display.seatNumber}`}
                        maxLength={80}
                        className="mt-1 w-full rounded-lg border border-[#292929] bg-[#080A09] px-3 py-2 text-sm text-[#F5F5F2] placeholder-[#858D87] focus:border-[#39C878] focus:outline-none"
                      />
                      {fieldErrors[errKey] && (
                        <p className="mt-1 text-xs text-red-400">
                          {fieldErrors[errKey]}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT: Sticky Booking Summary */}
          <aside className="lg:col-span-5">
            <div className="surface-card sticky top-24 rounded-xl p-5 sm:p-6">
              <p className="text-xs font-medium uppercase tracking-wider text-[#39C878]">
                Booking Summary
              </p>
              <h1 className="mt-1 text-xl font-semibold text-[#F5F5F2]">
                {event.title}
              </h1>
              <p className="mt-1 text-xs text-[#B0B8B2]">
                {show.venueName} &middot; {showMeta?.dateFormatted} &middot;{" "}
                {showMeta?.timeIST}
              </p>

              <div className="mt-5 space-y-2.5 border-y border-[#292929] py-4 text-sm">
                {lock.seats.map((s) => {
                  const display = formatTicketSeatDisplay(s.label, s.tier);
                  const attName = normalizeAttendeeName(
                    attendeesBySeat[s.label] || ""
                  );
                  return (
                    <div
                      key={s.label}
                      className="flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="font-medium text-[#F5F5F2]">
                          {display.seatClass} &mdash; {display.seatNumber}
                        </p>
                        <p className="text-xs text-[#858D87]">
                          {attName || "Attendee name pending"}
                        </p>
                      </div>
                      <span className="font-mono text-[#F5F5F2]">
                        ₹{s.price}
                      </span>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between pt-2 text-xs text-[#858D87]">
                  <span>Booking Fee</span>
                  <span className="font-mono text-[#F5F5F2]">
                    ₹{lock.convenienceFee ?? 0}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#858D87]">
                  <span>Taxes (GST)</span>
                  <span className="font-mono text-[#F5F5F2]">
                    ₹{lock.taxAmount ?? 0}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between text-base font-semibold">
                <span className="text-[#B0B8B2]">Total Payable</span>
                <span className="font-mono text-2xl tabular-nums text-[#F5F5F2]">
                  ₹{lock.grandTotal ?? lock.totalAmount}
                </span>
              </div>

              {/* Mandatory Terms & Property-Damage Consent (unchecked by default) */}
              <div className="mt-4 space-y-2.5 rounded-lg border border-[#292929] bg-[#101311] p-3.5 text-xs">
                <label className="flex cursor-pointer items-start gap-2.5 text-[#B0B8B2]">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => {
                      setTermsAccepted(e.target.checked);
                      setFieldErrors((prev) => ({ ...prev, termsAccepted: "" }));
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-[#292929] accent-[#39C878]"
                  />
                  <span>
                    I accept the{" "}
                    <a
                      href="/terms"
                      target="_blank"
                      className="text-[#39C878] underline"
                    >
                      Terms &amp; Event Entry Rules
                    </a>
                    ,{" "}
                    <a
                      href="/privacy-policy"
                      target="_blank"
                      className="text-[#39C878] underline"
                    >
                      Privacy Policy
                    </a>
                    ,{" "}
                    <a
                      href="/refund-policy"
                      target="_blank"
                      className="text-[#39C878] underline"
                    >
                      Cancellation &amp; Refund Policy
                    </a>
                    , and the{" "}
                    <a
                      href="/terms#property-damage"
                      target="_blank"
                      className="text-[#39C878] underline"
                    >
                      Venue Property-Damage Provision
                    </a>
                    . <span className="text-red-400">*</span>
                  </span>
                </label>
                {fieldErrors.termsAccepted && (
                  <p className="text-xs text-red-400">
                    {fieldErrors.termsAccepted}
                  </p>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 text-[#858D87]">
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#292929] accent-[#39C878]"
                  />
                  <span>
                    Optional: Send me future Jai Cinema Vizag premiere updates
                    via WhatsApp.
                  </span>
                </label>
              </div>

              <button
                onClick={handleRazorpayCheckout}
                disabled={paying || secondsLeft <= 0 || lock.status !== "ACTIVE"}
                className="btn-primary mt-5 hidden w-full items-center justify-center gap-2 rounded-lg py-3.5 text-sm disabled:opacity-40 lg:flex"
              >
                <CreditCard className="h-4 w-4" />
                {paying
                  ? "Processing..."
                  : show.isDemoInventory
                  ? `Complete Test Payment (₹${lock.grandTotal ?? lock.totalAmount})`
                  : `Pay ₹${lock.grandTotal ?? lock.totalAmount}`}
              </button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#858D87]">
                <ShieldCheck className="h-4 w-4 text-[#39C878]" />
                Server-verified Razorpay checkout.
              </p>
            </div>
          </aside>

          {/* Mobile Sticky Bottom Pay Bar */}
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#292929] bg-[#080A09]/95 px-4 py-3 backdrop-blur lg:hidden">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-[#858D87]">
                  {lock.seats.length} {lock.seats.length === 1 ? "Pass" : "Passes"}
                </p>
                <p className="font-mono text-lg font-semibold text-[#F5F5F2]">
                  ₹{lock.grandTotal ?? lock.totalAmount}
                </p>
              </div>
              <button
                onClick={handleRazorpayCheckout}
                disabled={paying || secondsLeft <= 0 || lock.status !== "ACTIVE"}
                className="btn-primary flex flex-1 items-center justify-center gap-2 rounded-lg py-3 text-sm disabled:opacity-40"
              >
                <CreditCard className="h-4 w-4" />
                {paying
                  ? "Processing..."
                  : show.isDemoInventory
                  ? `Complete Test Payment`
                  : `Pay ₹${lock.grandTotal ?? lock.totalAmount}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
