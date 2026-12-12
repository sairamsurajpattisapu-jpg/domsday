"use client";

import { useEffect, useRef, useState, use } from "react";
import QRCode from "qrcode";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  QrCode,
  Share2,
  Wallet,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  Ticket,
  ChevronDown,
} from "lucide-react";
import { CollectibleTicket } from "@/components/CollectibleTicket";
import type {
  ArtworkConfig,
  RuntimeBooking,
  RuntimeGroupPass,
  RuntimeMessageDelivery,
  RuntimeTicket,
} from "@/lib/store";
import {
  formatShowDateTimeIST,
  formatTicketSeatDisplay,
} from "@/lib/ticket-design";

export default function BookingConfirmationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [booking, setBooking] = useState<RuntimeBooking | null>(null);
  const [tickets, setTickets] = useState<RuntimeTicket[]>([]);
  const [groupPass, setGroupPass] = useState<RuntimeGroupPass | null>(null);
  const [groupQrImage, setGroupQrImage] = useState<string>("");
  const [deliveries, setDeliveries] = useState<RuntimeMessageDelivery[]>([]);
  const [passMode, setPassMode] = useState<"INDIVIDUAL" | "GROUP">("INDIVIDUAL");
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [artwork, setArtwork] = useState<ArtworkConfig | null>(null);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [activeIdx, setActiveIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [walletStatus, setWalletStatus] = useState<string | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);

  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    async function load() {
      const res = await fetch(`/api/bookings/${id}`);
      if (!res.ok) return;
      const data = await res.json();
      setBooking(data.booking);
      setTickets(data.tickets || []);
      setGroupPass(data.groupPass || null);
      setDeliveries(data.deliveries || []);
      setArtwork(data.artwork || null);

      const imgs: Record<string, string> = {};
      for (const t of data.tickets || []) {
        imgs[t.id] = await QRCode.toDataURL(t.qrPayload, {
          width: 420,
          margin: 4,
          errorCorrectionLevel: "M",
          color: { dark: "#080A09", light: "#FFFFFF" },
        });
      }
      setQrImages(imgs);

      if (data.groupPass?.qrPayload) {
        const gImg = await QRCode.toDataURL(data.groupPass.qrPayload, {
          width: 420,
          margin: 4,
          errorCorrectionLevel: "M",
          color: { dark: "#080A09", light: "#FFFFFF" },
        });
        setGroupQrImage(gImg);
      }
    }
    load();
  }, [id]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setQrModalOpen(false);
        setDownloadMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!booking) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-[#858D87]">
        Loading your cinema passes...
      </div>
    );
  }

  if (booking.status !== "PAID") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="surface-card rounded-xl p-8">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
          <h1 className="mt-4 text-xl font-semibold text-[#F5F5F2]">
            Payment {booking.status}
          </h1>
          <p className="mt-2 text-sm text-[#858D87]">
            Admission passes are issued only after server-side payment
            verification.
          </p>
          <Link
            href="/events"
            className="btn-secondary mt-6 inline-block rounded-lg px-5 py-2.5 text-xs"
          >
            Return to Events
          </Link>
        </div>
      </div>
    );
  }

  const currentTicket = tickets[activeIdx] ?? null;
  const currentSeat = currentTicket
    ? formatTicketSeatDisplay(currentTicket.seatLabel, currentTicket.tier)
    : null;
  const showMeta = currentTicket
    ? formatShowDateTimeIST(currentTicket.showTime)
    : null;

  function goToTicket(idx: number) {
    if (idx < 0 || idx >= tickets.length) return;
    setActiveIdx(idx);
    setFlipped(false);
    setWalletStatus(null);
  }

  async function handleAddToGoogleWallet() {
    if (!currentTicket) return;
    setWalletLoading(true);
    setWalletStatus(null);
    try {
      const res = await fetch("/api/wallet/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: currentTicket.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.saveUrl) {
        setWalletStatus(
          data.error || "Google Wallet is not configured for this environment."
        );
      } else {
        window.open(data.saveUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setWalletStatus("Could not reach Google Wallet service.");
    } finally {
      setWalletLoading(false);
    }
  }

  async function handleShareCollectible() {
    if (!currentTicket) return;
    const shareText = `${currentTicket.eventTitle} — Vizag Fan Show · JAI CINEMA VIZAG · 20 December 2026`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${currentTicket.eventTitle} — Collectible Pass`,
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fallback to collectible download
      }
    }
    window.location.href = `/api/tickets/${currentTicket.id}/download?format=collectible`;
  }

  async function handleResendWhatsApp() {
    if (!booking) return;
    setResending(true);
    setResendStatus(null);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/resend`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setResendStatus(
          data.error || "WhatsApp delivery is not configured yet."
        );
      } else {
        setResendStatus("Pass package dispatched via WhatsApp.");
      }
    } catch {
      setResendStatus("Could not reach WhatsApp delivery service.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Refined Confirmation Reveal */}
      <div className="mb-8 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#23332B] bg-[#10271C]/60 px-3.5 py-1 text-xs text-[#39C878]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Booking {booking.bookingCode}</span>
        </div>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#F0F1E9] sm:text-4xl">
          You&apos;re in.
        </h1>
        <p className="mt-1 text-sm text-[#B0B8B2]">
          Your cinema {tickets.length === 1 ? "pass is" : "passes are"} ready.{" "}
          {currentTicket?.eventTitle || "Avengers: Doomsday"} &mdash; Vizag Fan
          Show
        </p>

        {/* Dual-Pass Mode Toggle (1 Group QR + N Individual QRs) */}
        {groupPass && tickets.length > 0 && (
          <div className="mt-5 inline-flex rounded-xl border border-[#292929] bg-[#101311] p-1 text-xs">
            <button
              type="button"
              onClick={() => setPassMode("INDIVIDUAL")}
              className={`rounded-lg px-4 py-2 font-medium transition ${
                passMode === "INDIVIDUAL"
                  ? "bg-[#174D32] text-[#F0F1E9]"
                  : "text-[#858D87] hover:text-[#F0F1E9]"
              }`}
            >
              Individual Passes ({tickets.length})
            </button>
            <button
              type="button"
              onClick={() => setPassMode("GROUP")}
              className={`rounded-lg px-4 py-2 font-medium transition ${
                passMode === "GROUP"
                  ? "bg-[#174D32] text-[#F0F1E9]"
                  : "text-[#858D87] hover:text-[#F0F1E9]"
              }`}
            >
              Group QR Pass (All {tickets.length})
            </button>
          </div>
        )}
      </div>

      {/* GROUP PASS VIEW */}
      {passMode === "GROUP" && groupPass && (
        <div className="mx-auto mb-10 max-w-2xl rounded-2xl border border-[#A99B73]/45 bg-[#0B110E] p-6 shadow-2xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#23332B] pb-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#A99B73]">
                JAI CINEMA VIZAG &middot; GROUP ADMISSION PASS
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#F0F1E9]">
                {currentTicket?.eventTitle || "Avengers: Doomsday"}
              </h2>
              <p className="mt-0.5 text-xs text-[#C5CBC8]">
                {currentTicket?.venueName} &middot; {showMeta?.dateFormatted} &middot;{" "}
                {showMeta?.timeIST}
              </p>
            </div>
            <span className="rounded-md border border-[#23332B] bg-[#10271C] px-3 py-1 font-mono text-xs text-[#39C878]">
              {booking.bookingCode}
            </span>
          </div>

          <div className="mt-6 grid items-center gap-6 sm:grid-cols-12">
            <div className="flex flex-col items-center sm:col-span-5">
              <div className="rounded-2xl bg-white p-3.5">
                {groupQrImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={groupQrImage}
                    alt={`Group Admission QR for Booking ${booking.bookingCode}`}
                    className="h-48 w-48 object-contain"
                  />
                ) : (
                  <div className="flex h-48 w-48 items-center justify-center text-xs text-neutral-500">
                    Generating QR...
                  </div>
                )}
              </div>
              <p className="mt-2.5 text-center text-[11px] text-[#858D87]">
                1 paid ticket = 1 admission. Staff confirms present attendees at
                gate.
              </p>
            </div>

            <div className="space-y-3 sm:col-span-7">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-[#A99B73]">
                  Attendees ({tickets.length})
                </span>
                <span className="font-mono text-[#B0B8B2]">
                  {tickets.filter((t) => t.status === "VALID").length} Remaining
                </span>
              </div>

              <div className="space-y-2">
                {tickets.map((t, i) => {
                  const disp = formatTicketSeatDisplay(t.seatLabel, t.tier);
                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-[#23332B] bg-[#080A09] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#F0F1E9]">
                          {i + 1}. {t.holderName}
                        </p>
                        <p className="text-[11px] text-[#858D87]">
                          {disp.seatClass} &middot; Seat{" "}
                          <span className="font-mono text-[#39C878]">
                            {disp.seatNumber}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                          t.status === "VALID"
                            ? "bg-[#10271C] text-[#39C878]"
                            : "bg-amber-950/60 text-amber-300"
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {currentTicket && (
                  <a
                    href={`/api/tickets/${currentTicket.id}/download?format=group-pdf`}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Group PDF
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleResendWhatsApp}
                  disabled={resending}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs"
                >
                  {resending ? "Sending..." : "Resend via WhatsApp"}
                </button>
              </div>
              {resendStatus && (
                <p className="text-xs text-amber-200">{resendStatus}</p>
              )}
              {deliveries.length > 0 && (
                <p className="text-[11px] text-[#858D87]">
                  Last delivery status: {deliveries[0].status}
                  {deliveries[0].lastError ? ` — ${deliveries[0].lastError}` : ""}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Ticket Collection Switcher */}
      {passMode === "INDIVIDUAL" && tickets.length > 1 && (
        <div className="mb-7">
          <div className="flex items-center justify-between gap-2 text-xs text-[#858D87]">
            <span>
              Pass {activeIdx + 1} of {tickets.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={activeIdx === 0}
                onClick={() => goToTicket(activeIdx - 1)}
                aria-label="Previous pass"
                className="rounded-lg border border-[#292929] bg-[#171B18] p-1.5 text-[#F0F1E9] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={activeIdx === tickets.length - 1}
                onClick={() => goToTicket(activeIdx + 1)}
                aria-label="Next pass"
                className="rounded-lg border border-[#292929] bg-[#171B18] p-1.5 text-[#F0F1E9] disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
            {tickets.map((t, i) => {
              const disp = formatTicketSeatDisplay(t.seatLabel, t.tier);
              const isSelected = i === activeIdx;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => goToTicket(i)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition ${
                    isSelected
                      ? "border-[#39C878] bg-[#10271C] text-[#F0F1E9]"
                      : "border-[#292929] bg-[#101311] text-[#B0B8B2] hover:border-[#3c4640]"
                  }`}
                >
                  <span className="font-mono text-xs font-bold text-[#39C878]">
                    {disp.seatNumber}
                  </span>
                  <span className="max-w-[140px] truncate text-xs font-medium">
                    {t.holderName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {passMode === "INDIVIDUAL" && currentTicket && currentSeat && (
        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* LEFT: Central Collectible Pass with touch swipe */}
          <div
            className="lg:col-span-6"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || tickets.length <= 1) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const delta = endX - touchStartX.current;
              touchStartX.current = null;
              if (delta < -48 && activeIdx < tickets.length - 1) {
                goToTicket(activeIdx + 1);
              } else if (delta > 48 && activeIdx > 0) {
                goToTicket(activeIdx - 1);
              }
            }}
          >
            <CollectibleTicket
              key={currentTicket.id}
              ticket={currentTicket}
              qrDataUrl={qrImages[currentTicket.id] || ""}
              flipped={flipped}
              onFlip={() => setFlipped((f) => !f)}
              onOpenQr={() => setQrModalOpen(true)}
              artwork={artwork}
            />
          </div>

          {/* RIGHT: Restrained Hierarchical Action Panel */}
          <div className="space-y-5 lg:col-span-6">
            <div className="surface-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-widest text-[#A99B73]">
                    Pass Details
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-[#F0F1E9]">
                    {currentTicket.holderName}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#B0B8B2]">
                    {currentSeat.seatClass} &middot; Seat{" "}
                    <span className="font-mono font-semibold text-[#39C878]">
                      {currentSeat.seatNumber}
                    </span>
                  </p>
                </div>
                <span className="rounded-md border border-[#23332B] bg-[#10271C] px-2.5 py-1 font-mono text-[11px] text-[#39C878]">
                  {currentTicket.isTestTicket
                    ? `${currentTicket.status} · TEST`
                    : currentTicket.status}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-y border-[#292929] py-3.5 text-xs">
                <div>
                  <p className="text-[#858D87]">Ticket ID</p>
                  <p className="mt-0.5 font-mono text-[#F0F1E9]">
                    {currentTicket.ticketCode}
                  </p>
                </div>
                <div>
                  <p className="text-[#858D87]">Showtime</p>
                  <p className="mt-0.5 text-[#F0F1E9]">
                    {showMeta?.dateFormatted} &middot; {showMeta?.timeIST}
                  </p>
                </div>
              </div>

              {/* Primary Action */}
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                className="btn-primary mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold"
              >
                <QrCode className="h-4 w-4" />
                View Admission QR
              </button>

              {/* Secondary Actions */}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleAddToGoogleWallet}
                  disabled={walletLoading}
                  className="btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <Wallet className="h-4 w-4 text-[#A99B73]" />
                  {walletLoading ? "Preparing..." : "Add to Google Wallet"}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setDownloadMenuOpen((o) => !o)}
                    className="btn-secondary flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs"
                  >
                    <Download className="h-4 w-4 text-[#39C878]" />
                    Download Pass
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                  </button>

                  {downloadMenuOpen && (
                    <div className="absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-xl border border-[#292929] bg-[#101311] shadow-2xl">
                      <a
                        href={`/api/tickets/${currentTicket.id}/download?format=png`}
                        onClick={() => setDownloadMenuOpen(false)}
                        className="block px-4 py-2.5 text-xs text-[#F0F1E9] hover:bg-[#171B18]"
                      >
                        Admission Pass PNG (1200×1800)
                      </a>
                      <a
                        href={`/api/tickets/${currentTicket.id}/download?format=pdf`}
                        onClick={() => setDownloadMenuOpen(false)}
                        className="block border-t border-[#292929] px-4 py-2.5 text-xs text-[#F0F1E9] hover:bg-[#171B18]"
                      >
                        Print-Ready Ticket PDF
                      </a>
                      <a
                        href={`/api/tickets/${currentTicket.id}/download?format=collectible&includeName=1`}
                        onClick={() => setDownloadMenuOpen(false)}
                        className="block border-t border-[#292929] px-4 py-2.5 text-xs text-[#B0B8B2] hover:bg-[#171B18]"
                      >
                        Collectible Poster PNG (No QR)
                      </a>
                      {tickets.length > 1 && (
                        <a
                          href={`/api/tickets/${currentTicket.id}/download?format=pdf-all`}
                          onClick={() => setDownloadMenuOpen(false)}
                          className="block border-t border-[#292929] px-4 py-2.5 text-xs font-medium text-[#39C878] hover:bg-[#171B18]"
                        >
                          Download All {tickets.length} Tickets (PDF)
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleShareCollectible}
                  className="btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <Share2 className="h-4 w-4" />
                  Share Collectible
                </button>

                <Link
                  href="/my-tickets"
                  className="btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <Ticket className="h-4 w-4" />
                  View All Tickets
                </Link>
              </div>

              {walletStatus && (
                <p className="mt-3 rounded-lg border border-amber-800/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  {walletStatus}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Admission Mode (Distraction-Free High-Contrast QR) */}
      {qrModalOpen && currentTicket && currentSeat && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full-Screen Admission QR"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#080A09] px-4 py-6 sm:justify-center"
        >
          <div className="flex w-full max-w-md items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#A99B73]">
              Gate Admission Mode
            </span>
            <button
              type="button"
              onClick={() => setQrModalOpen(false)}
              aria-label="Close full-screen admission QR"
              className="rounded-full border border-[#292929] bg-[#171B18] p-2 text-[#F0F1E9] hover:border-[#39C878]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="my-auto w-full max-w-sm rounded-2xl border border-[#23332B] bg-[#101311] p-6 text-center shadow-2xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#858D87]">
              {currentTicket.eventTitle} &mdash; Vizag Fan Show
            </p>
            <h2 className="mt-2 text-xl font-semibold text-[#F0F1E9]">
              {currentTicket.holderName}
            </h2>
            <p className="mt-1 text-sm text-[#B0B8B2]">
              {currentSeat.seatClass} &middot; Seat{" "}
              <span className="font-mono font-bold text-[#39C878]">
                {currentSeat.seatNumber}
              </span>
            </p>

            {/* Isolated High-Contrast QR */}
            <div className="mx-auto mt-5 inline-block rounded-2xl bg-white p-4">
              {qrImages[currentTicket.id] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrImages[currentTicket.id]}
                  alt={`Admission QR for ${currentTicket.holderName}`}
                  className="h-60 w-60 object-contain"
                />
              )}
            </div>

            <div className="mt-4 flex items-center justify-center gap-3 text-xs">
              <span className="font-mono text-[#B0B8B2]">
                {currentTicket.ticketCode}
              </span>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  currentTicket.status === "VALID"
                    ? "bg-[#10271C] text-[#39C878]"
                    : "bg-amber-950/60 text-amber-300"
                }`}
              >
                {currentTicket.status}
              </span>
            </div>

            {tickets.length > 1 && (
              <div className="mt-5 flex items-center justify-between border-t border-[#292929] pt-4">
                <button
                  type="button"
                  disabled={activeIdx === 0}
                  onClick={() => goToTicket(activeIdx - 1)}
                  className="btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <span className="font-mono text-xs text-[#858D87]">
                  {activeIdx + 1} / {tickets.length}
                </span>
                <button
                  type="button"
                  disabled={activeIdx === tickets.length - 1}
                  onClick={() => goToTicket(activeIdx + 1)}
                  className="btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs disabled:opacity-35"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#858D87]">
            Increase screen brightness if scanning under bright lobby lighting.
          </p>
        </div>
      )}
    </div>
  );
}
