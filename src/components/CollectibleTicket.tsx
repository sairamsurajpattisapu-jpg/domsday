"use client";

import { useEffect, useState } from "react";
import { QrCode, RotateCw } from "lucide-react";
import type { ArtworkConfig, RuntimeTicket } from "@/lib/store";
import {
  AUTHORITATIVE_PASS_META,
  formatCollectibleSerial,
  formatShowDateTimeIST,
  formatTicketSeatDisplay,
} from "@/lib/ticket-design";

interface CollectibleTicketProps {
  ticket: RuntimeTicket;
  qrDataUrl: string;
  flipped: boolean;
  onFlip: () => void;
  onOpenQr?: () => void;
  artwork?: Partial<ArtworkConfig> | null;
}

export function CollectibleTicket({
  ticket,
  qrDataUrl,
  flipped,
  onFlip,
  onOpenQr,
  artwork,
}: CollectibleTicketProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const { seatClass, seatNumber } = formatTicketSeatDisplay(
    ticket.seatLabel,
    ticket.tier
  );
  const { dateUpper, dateFormatted, timeIST } = formatShowDateTimeIST(
    ticket.showTime
  );
  const serialLabel = formatCollectibleSerial(ticket.serialNumber);
  const frontArtwork = artwork?.ticketFrontArtwork || artwork?.eventPoster || null;
  const backArtwork = artwork?.ticketBackArtwork || null;
  const isPremium =
    ticket.tier === "FIRST_CLASS" ||
    ticket.tier === "VIP" ||
    ticket.tier === "RECLINER";

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reducedMotion || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 6).toFixed(2)),
      ry: Number((px * 6).toFixed(2)),
    });
  }

  function handlePointerLeave() {
    setTilt({ rx: 0, ry: 0 });
  }

  return (
    <div
      className="mx-auto w-full max-w-[360px]"
      style={{ perspective: "1300px" }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onFlip}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onFlip();
          }
        }}
        aria-label={`Collectible cinema pass for ${ticket.holderName}, ${seatClass} ${seatNumber}. Activate to flip between collectible front and admission QR back.`}
        style={{
          transformStyle: "preserve-3d",
          transform: reducedMotion
            ? `rotateY(${flipped ? 180 : 0}deg)`
            : `rotateX(${flipped ? 0 : tilt.rx}deg) rotateY(${
                flipped ? 180 : tilt.ry
              }deg)`,
          transition: reducedMotion
            ? "none"
            : "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="relative aspect-[2/3] w-full cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39C878] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080A09]"
      >
        {/* FRONT SIDE — COLLECTIBLE PASS (NO ADMISSION QR) */}
        <div
          style={{ backfaceVisibility: "hidden" }}
          className={`absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl bg-[#080A09] shadow-[0_24px_60px_rgba(0,0,0,0.75)] ${
            isPremium
              ? "border border-[#D4B475]/60"
              : "border border-[#C5CBC8]/30"
          }`}
        >
          {/* Full-bleed artwork or Doctor Doom architectural fallback */}
          {frontArtwork ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={frontArtwork}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-60"
            />
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 360 540"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <radialGradient id="doomCardGlow" cx="50%" cy="35%" r="68%">
                  <stop offset="0%" stopColor="#174D32" stopOpacity="0.82" />
                  <stop offset="48%" stopColor="#10271C" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#080A09" stopOpacity="0.98" />
                </radialGradient>
                <linearGradient id="foilDiagonal" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#C5CBC8" stopOpacity="0.18" />
                  <stop offset="50%" stopColor="#A99B73" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#080A09" stopOpacity="0" />
                </linearGradient>
              </defs>
              <rect width="360" height="540" fill="url(#doomCardGlow)" />
              <polygon
                points="180,0 360,240 180,390 0,240"
                fill="url(#foilDiagonal)"
              />
              <circle
                cx="180"
                cy="195"
                r="134"
                fill="none"
                stroke="#A99B73"
                strokeOpacity="0.24"
                strokeWidth="1"
              />
              <circle
                cx="180"
                cy="195"
                r="96"
                fill="none"
                stroke="#C5CBC8"
                strokeOpacity="0.18"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <polygon
                points="180,99 263,243 97,243"
                fill="none"
                stroke="#C5CBC8"
                strokeOpacity="0.14"
                strokeWidth="1"
              />
            </svg>
          )}

          {/* Controlled dark vignette for typography legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(8,10,9,0.75) 0%, rgba(8,10,9,0.32) 38%, rgba(8,10,9,0.88) 76%, rgba(8,10,9,0.98) 100%)",
            }}
          />

          {/* Fine metallic inner frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#C5CBC8]/15"
          />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between px-5 pt-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.26em] text-[#F0F1E9]">
                {AUTHORITATIVE_PASS_META.organizer}
              </p>
              <p className="text-[9px] tracking-[0.28em] text-[#A99B73]">
                PRESENTS
              </p>
            </div>
            <div className="text-right">
              <span
                className={`inline-block rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest ${
                  isPremium
                    ? "border border-[#D4B475]/40 bg-[#A99B73]/15 text-[#E5C98B]"
                    : "border border-[#C5CBC8]/25 bg-[#C5CBC8]/10 text-[#C5CBC8]"
                }`}
              >
                {isPremium ? "PREMIUM ADMISSION" : "GENERAL ADMISSION"}
              </span>
              <p className="mt-0.5 font-mono text-[10px] tracking-wider text-[#C5CBC8]">
                {serialLabel}
              </p>
              {ticket.isTestTicket && (
                <p className="mt-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-amber-300">
                  TEST PASS
                </p>
              )}
            </div>
          </div>

          {/* Centerpiece Title & Screening Details */}
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 text-center">
            <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-[#A99B73]">
              {AUTHORITATIVE_PASS_META.eventTitle}
            </p>
            <h2 className="mt-2.5 font-display text-[32px] font-semibold leading-[1.03] tracking-tight text-[#F0F1E9] drop-shadow-sm sm:text-[34px]">
              {ticket.eventTitle.toUpperCase()}
            </h2>
            <div className="mt-4 h-px w-16 bg-gradient-to-r from-transparent via-[#A99B73]/70 to-transparent" />
            <p className="mt-3.5 text-[11px] font-medium tracking-[0.22em] text-[#F0F1E9]">
              {dateUpper} &middot; {timeIST}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-[#C5CBC8]">
              {AUTHORITATIVE_PASS_META.venueShort}
            </p>
            <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.24em] text-[#39C878]">
              {AUTHORITATIVE_PASS_META.language.toUpperCase()} &bull;{" "}
              {AUTHORITATIVE_PASS_META.format}
            </p>
          </div>

          {/* Perforated Stub Divider with Side Notches */}
          <div className="relative z-10 flex items-center">
            <div className="-ml-3 h-6 w-6 rounded-full border border-[#A99B73]/30 bg-[#080A09]" />
            <div className="mx-1.5 flex-1 border-t border-dashed border-[#C5CBC8]/25" />
            <div className="-mr-3 h-6 w-6 rounded-full border border-[#A99B73]/30 bg-[#080A09]" />
          </div>

          {/* Stub Footer — Personalized Attendee + Seat */}
          <div className="relative z-10 flex items-end justify-between gap-3 px-5 pb-4 pt-2.5">
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.24em] text-[#8C9490]">
                Attendee
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold tracking-wide text-[#F0F1E9]">
                {ticket.holderName}
              </p>
              <p className="mt-0.5 text-[10px] text-[#C5CBC8]">{seatClass}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[9px] uppercase tracking-[0.24em] text-[#8C9490]">
                Seat
              </p>
              <p className="mt-0.5 font-mono text-xl font-bold leading-none text-[#39C878]">
                {seatNumber}
              </p>
            </div>
          </div>
        </div>

        {/* BACK SIDE — STRUCTURED EDITORIAL ADMISSION & QR */}
        <div
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
          }}
          className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl border border-[#23332B] bg-[#0B110E] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
        >
          {backArtwork && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={backArtwork}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
            />
          )}

          {/* Header */}
          <div className="relative z-10 flex items-center justify-between border-b border-[#23332B] pb-2.5">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.22em] text-[#F0F1E9]">
                ADMISSION CREDENTIAL
              </p>
              <p className="text-[10px] text-[#8C9490]">
                {AUTHORITATIVE_PASS_META.organizer}
              </p>
            </div>
            <span
              className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                ticket.status === "VALID"
                  ? "bg-[#10271C] text-[#39C878]"
                  : "bg-amber-950/60 text-amber-300"
              }`}
            >
              {ticket.isTestTicket ? `${ticket.status} · TEST` : ticket.status}
            </span>
          </div>

          {/* Editorial Metadata Grid */}
          <div className="relative z-10 my-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-left text-[11px]">
            <div className="col-span-2">
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Attendee
              </p>
              <p className="truncate text-xs font-semibold text-[#F0F1E9]">
                {ticket.holderName}
              </p>
            </div>

            <div className="col-span-2">
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Event
              </p>
              <p className="truncate font-medium text-[#F0F1E9]">
                {ticket.eventTitle} &mdash; Vizag Fan Show
              </p>
            </div>

            <div className="col-span-2">
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Venue
              </p>
              <p className="truncate text-[#C5CBC8]">{ticket.venueName}</p>
            </div>

            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Date
              </p>
              <p className="text-[#F0F1E9]">{dateFormatted}</p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Showtime
              </p>
              <p className="text-[#F0F1E9]">{timeIST}</p>
            </div>

            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Language / Format
              </p>
              <p className="text-[#C5CBC8]">
                {AUTHORITATIVE_PASS_META.language} &bull;{" "}
                {AUTHORITATIVE_PASS_META.format}
              </p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Admit
              </p>
              <p className="text-[#C5CBC8]">
                {AUTHORITATIVE_PASS_META.admitLabel}
              </p>
            </div>

            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Class
              </p>
              <p className="font-medium text-[#F0F1E9]">{seatClass}</p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Seat
              </p>
              <p className="font-mono font-bold text-[#39C878]">{seatNumber}</p>
            </div>

            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Ticket ID
              </p>
              <p className="font-mono text-[10px] text-[#C5CBC8]">
                {ticket.ticketCode}
              </p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-[#8C9490]">
                Booking Ref
              </p>
              <p className="font-mono text-[10px] text-[#C5CBC8]">
                {ticket.bookingCode}
              </p>
            </div>
          </div>

          {/* High-contrast isolated QR block */}
          <div className="relative z-10 flex items-center justify-between gap-3 rounded-xl border border-[#23332B] bg-[#080A09] p-2.5">
            <div className="shrink-0 rounded-lg bg-white p-2">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt={`Admission QR for ${ticket.holderName}, Seat ${seatNumber}`}
                  className="h-24 w-24 object-contain"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center text-[10px] text-neutral-500">
                  QR...
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A99B73]">
                Admission QR
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-[#C5CBC8]">
                Single-use cryptographic gate pass. Present at theatre entry.
              </p>
              {onOpenQr && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenQr();
                  }}
                  className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#174D32] px-2.5 py-1 text-[10px] font-medium text-[#F0F1E9] hover:bg-[#1e6441]"
                >
                  <QrCode className="h-3 w-3" />
                  Full-Screen QR
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Explicit flip helper below pass */}
      <div className="mt-3 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onFlip}
          className="inline-flex items-center gap-1.5 text-xs text-[#B0B8B2] transition hover:text-[#F0F1E9]"
        >
          <RotateCw className="h-3.5 w-3.5 text-[#A99B73]" />
          {flipped ? "Show Collectible Front" : "Flip for Admission Details"}
        </button>
      </div>
    </div>
  );
}
