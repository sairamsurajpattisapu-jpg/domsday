"use client";

import { useEffect, useState, use, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Lock,
  AlertTriangle,
  ArrowLeft,
  Eye,
  X,
  Sparkles,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { SeatMap2D } from "@/components/SeatMap2D";
import {
  SeatViewOverlay,
  type SeatViewMode,
} from "@/components/SeatViewOverlay";
import { getSeatPrice, type SeatDefinition } from "@/lib/seat-map";
import type { CatalogEvent, CatalogShow } from "@/lib/store";

export default function SeatSelectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: showId } = use(params);
  const router = useRouter();

  const [show, setShow] = useState<CatalogShow | null>(null);
  const [event, setEvent] = useState<CatalogEvent | null>(null);
  const [soldSeats, setSoldSeats] = useState<string[]>([]);
  const [lockedSeats, setLockedSeats] = useState<string[]>([]);
  const [blockedSeats, setBlockedSeats] = useState<string[]>([]);
  const [unallocatedSeats, setUnallocatedSeats] = useState<string[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [ticketQty, setTicketQty] = useState<number>(1);
  const [focusedSeat, setFocusedSeat] = useState<SeatDefinition | null>(null);
  const [showSeatView, setShowSeatView] = useState(false);
  const [viewMode, setViewMode] = useState<SeatViewMode>(null);
  const [autoPreview, setAutoPreview] = useState(true);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  useEffect(() => {
    try {
      const savedMode = sessionStorage.getItem("doomsday_seat_view_mode");
      if (savedMode === "2d" || savedMode === "3d") {
        setViewMode(savedMode);
      }
      const savedAuto = sessionStorage.getItem("doomsday_auto_preview");
      if (savedAuto === "false") {
        setAutoPreview(false);
      }
    } catch {
      // sessionStorage optional
    }
  }, []);

  function handleSelectViewMode(mode: "2d" | "3d") {
    setViewMode(mode);
    try {
      sessionStorage.setItem("doomsday_seat_view_mode", mode);
    } catch {
      // ignore
    }
  }

  function handleToggleAutoPreview(next: boolean) {
    setAutoPreview(next);
    try {
      sessionStorage.setItem("doomsday_auto_preview", String(next));
    } catch {
      // ignore
    }
  }
  const [loading, setLoading] = useState(true);
  const [availabilityWarning, setAvailabilityWarning] = useState<string | null>(
    null
  );
  const [inventoryStale, setInventoryStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locking, setLocking] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const loadAvailability = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(`/api/shows/${showId}/seats`, {
          signal,
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 404) {
            setShow(null);
          } else {
            setInventoryStale(true);
            setAvailabilityWarning(
              `Availability sync returned HTTP ${res.status}. Retry before reserving.`
            );
          }
          setLoading(false);
          return;
        }
        const data = await res.json();
        setShow(data.show);
        setEvent(data.event);
        setInventoryStale(false);
        setAvailabilityWarning(null);
        const nextSold: string[] = data.soldSeats || [];
        const nextLocked: string[] = data.lockedSeats || [];
        const nextBlocked: string[] = data.blockedSeats || [];
        const nextUnalloc: string[] = data.unallocatedSeats || [];
        setSoldSeats(nextSold);
        setLockedSeats(nextLocked);
        setBlockedSeats(nextBlocked);
        setUnallocatedSeats(nextUnalloc);

        setSelectedSeats((prev) => {
          const unavailable = new Set([
            ...nextSold,
            ...nextLocked,
            ...nextBlocked,
            ...nextUnalloc,
          ]);
          const filtered = prev.filter((s) => !unavailable.has(s));
          if (filtered.length !== prev.length) {
            setError(
              "A selected seat was just reserved by another customer. Please choose another seat."
            );
          }
          return filtered;
        });
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setInventoryStale(true);
        setAvailabilityWarning(
          "Live availability connection interrupted. Preserving last known layout."
        );
      } finally {
        setLoading(false);
      }
    },
    [showId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAvailability(controller.signal);

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      loadAvailability(controller.signal);
    }, 8000);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [loadAvailability]);

  const unavailableSet = useMemo(
    () =>
      new Set([
        ...soldSeats,
        ...lockedSeats,
        ...blockedSeats,
        ...unallocatedSeats,
      ]),
    [soldSeats, lockedSeats, blockedSeats, unallocatedSeats]
  );

  function isSeatUnavailable(s: SeatDefinition) {
    return s.tier === "UNAVAILABLE" || unavailableSet.has(s.label);
  }

  function handleSeatToggle(seat: SeatDefinition) {
    setError(null);
    if (isSeatUnavailable(seat)) return;

    const alreadySelected = selectedSeats.includes(seat.label);
    setFocusedSeat(seat);
    if (!alreadySelected && autoPreview) {
      setShowSeatView(true);
    }

    setSelectedSeats((prev) => {
      if (prev.includes(seat.label)) {
        const next = prev.filter((s) => s !== seat.label);
        setAnnouncement(`Removed ${seat.displayLabel}. ${next.length} selected.`);
        return next;
      }

      if (ticketQty > 1 && show && prev.length === 0) {
        const rowSeats = show.seatMap
          .filter((s) => s.section === seat.section && s.row === seat.row)
          .sort((a, b) => a.col - b.col);
        const startIdx = rowSeats.findIndex((s) => s.label === seat.label);
        if (startIdx >= 0) {
          const group: string[] = [];
          for (
            let i = startIdx;
            i < rowSeats.length && group.length < ticketQty;
            i++
          ) {
            const candidate = rowSeats[i];
            if (isSeatUnavailable(candidate)) break;
            if (
              i > startIdx &&
              candidate.gridCol - rowSeats[i - 1].gridCol > 1
            ) {
              break;
            }
            group.push(candidate.label);
          }
          if (group.length > 0) {
            setAnnouncement(
              `Selected ${group.length} seats starting at ${seat.displayLabel}.`
            );
            return group;
          }
        }
      }

      if (prev.length >= 6) {
        setError("Maximum 6 seats allowed per booking.");
        return prev;
      }
      const next = [...prev, seat.label];
      setAnnouncement(`Selected ${seat.displayLabel}. ${next.length} selected.`);
      return next;
    });
  }

  function handleFindBestAvailable() {
    if (!show) return;
    setError(null);
    const qty = Math.max(1, Math.min(6, ticketQty));

    // Group seats by section+row+block and evaluate contiguous windows
    const rows = new Map<string, SeatDefinition[]>();
    for (const s of show.seatMap) {
      const key = `${s.section}:${s.row}:${s.block}`;
      const list = rows.get(key) ?? [];
      list.push(s);
      rows.set(key, list);
    }

    let bestGroup: SeatDefinition[] | null = null;
    let bestScore = Infinity;

    for (const group of rows.values()) {
      group.sort((a, b) => a.col - b.col);
      for (let i = 0; i <= group.length - qty; i++) {
        const slice = group.slice(i, i + qty);
        if (slice.some(isSeatUnavailable)) continue;
        // Ensure strictly contiguous columns
        let contiguous = true;
        for (let k = 1; k < slice.length; k++) {
          if (slice[k].gridCol - slice[k - 1].gridCol > 1) {
            contiguous = false;
            break;
          }
        }
        if (!contiguous) continue;

        const avgCol =
          slice.reduce((sum, s) => sum + s.gridCol, 0) / slice.length;
        const centerDist = Math.abs(avgCol - 15);
        // Prefer mid-to-front First Class & upper Second Class (z around 2..6)
        const avgZ =
          slice.reduce((sum, s) => sum + s.worldZ, 0) / slice.length;
        const depthScore = Math.abs(avgZ - 3.5) * 0.45;
        const score = centerDist + depthScore;

        if (score < bestScore) {
          bestScore = score;
          bestGroup = slice;
        }
      }
    }

    if (!bestGroup) {
      setError(
        `No contiguous group of ${qty} available seats found in a single block. Try selecting seats individually.`
      );
      return;
    }

    setSelectedSeats(bestGroup.map((s) => s.label));
    setFocusedSeat(bestGroup[0]);
    setAnnouncement(
      `Found ${qty} best available seats starting at ${bestGroup[0].displayLabel}.`
    );
  }

  async function handleConfirmLock() {
    if (selectedSeats.length === 0) return;
    setLocking(true);
    setError(null);

    try {
      let sessionId = localStorage.getItem("jai_session_id");
      if (!sessionId) {
        sessionId = `sess_${Math.random().toString(36).slice(2, 12)}`;
        localStorage.setItem("jai_session_id", sessionId);
      }

      const res = await fetch("/api/locks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          showId,
          seats: selectedSeats,
          sessionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reserve selected seats.");
        setLocking(false);
        await loadAvailability();
        return;
      }
      router.push(`/checkout/${data.lock.id}`);
    } catch {
      setError("Network error while reserving seats.");
      setLocking(false);
    }
  }

  const selectedSeatObjects = useMemo(() => {
    if (!show) return [];
    return selectedSeats
      .map((lbl) => show.seatMap.find((s) => s.label === lbl))
      .filter((s): s is SeatDefinition => Boolean(s));
  }, [show, selectedSeats]);

  const groupedSeats = useMemo(() => {
    const fc = selectedSeatObjects.filter((s) => s.section === "FIRST_CLASS");
    const sc = selectedSeatObjects.filter((s) => s.section === "SECOND_CLASS");
    return { fc, sc };
  }, [selectedSeatObjects]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-sm text-[#B0B8B2]">
        Loading auditorium seating...
      </div>
    );
  }

  if (!show || !event) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-xl border border-[#262c28] bg-[#101311] p-8">
          <h1 className="text-lg font-semibold text-[#F5F5F2]">
            Booking Opens Soon
          </h1>
          <p className="mt-2 text-sm text-[#858D87]">
            This showtime is not currently open for seat selection.
          </p>
          <Link
            href="/events"
            className="mt-6 inline-block rounded-lg border border-[#262c28] bg-[#171B18] px-5 py-2.5 text-xs text-[#F5F5F2]"
          >
            Back to Events
          </Link>
        </div>
      </div>
    );
  }

  const pricing = {
    firstClassPrice: show.firstClassPrice,
    secondClassPrice: show.secondClassPrice,
    basePrice: show.basePrice,
    vipPrice: show.vipPrice,
    reclinerPrice: show.reclinerPrice,
  };

  const subtotal = selectedSeatObjects.reduce(
    (sum, s) => sum + getSeatPrice(s.tier, pricing),
    0
  );
  const convenienceFee = Math.round(subtotal * 0.05);
  const taxAmount = Math.round(convenienceFee * 0.18);
  const grandTotal = subtotal + convenienceFee + taxAmount;

  return (
    <div className="min-h-screen bg-[#080A09] pb-28 lg:pb-10">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Focused Sticky Transactional Header */}
      <div className="sticky top-16 z-30 border-b border-[#262c28] bg-[#101311]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href={`/events/${event.slug}`}
              aria-label="Back to event"
              className="rounded-lg border border-[#262c28] bg-[#171B18] p-2 text-[#B0B8B2] hover:text-[#F5F5F2]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-[#F5F5F2] sm:text-lg">
                  {event.title}
                </h1>
                {show.isDemoInventory && (
                  <span className="rounded bg-[#C99B54]/20 px-2 py-0.5 font-mono text-[10px] font-medium text-[#C99B54]">
                    DEV STAGING
                  </span>
                )}
              </div>
              <p className="text-xs text-[#858D87]">
                {show.venueName} &middot;{" "}
                {new Date(show.startTime).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}{" "}
                &middot; 06:00 PM IST &middot; {show.format}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-[#262c28] bg-[#171B18] px-2.5 py-1 text-xs">
              <span className="text-[#858D87]">Qty:</span>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTicketQty(n)}
                  className={`h-6 w-6 rounded font-mono text-xs transition ${
                    ticketQty === n
                      ? "bg-[#39C878] font-bold text-[#080A09]"
                      : "text-[#B0B8B2] hover:text-[#F5F5F2]"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleFindBestAvailable}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262c28] bg-[#171B18] px-3 py-1.5 text-xs font-medium text-[#F5F5F2] transition hover:border-[#39C878]/60"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#39C878]" />
              Best Available
            </button>

            <button
              type="button"
              onClick={() => {
                if (!focusedSeat && show.seatMap.length > 0) {
                  const fallback =
                    selectedSeatObjects[0] ||
                    show.seatMap.find((s) => s.row === "M" && s.col === 12) ||
                    show.seatMap[0];
                  setFocusedSeat(fallback);
                }
                setShowSeatView(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#39C878]/50 bg-[#153D29]/70 px-3 py-1.5 text-xs font-medium text-[#39C878] transition hover:bg-[#153D29]"
            >
              <Eye className="h-3.5 w-3.5" />
              View From Seat
            </button>
          </div>
        </div>
      </div>

      {/* Main Wide Booking Workspace */}
      <div className="mx-auto max-w-[1600px] px-4 pt-5 sm:px-6">
        {availabilityWarning && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E57373]/40 bg-[#171B18] px-4 py-2.5 text-xs text-[#E57373]">
            <span>{availabilityWarning}</span>
            <button
              type="button"
              onClick={() => loadAvailability()}
              className="rounded border border-[#E57373]/40 px-3 py-1 text-[#F5F5F2] hover:bg-[#202421]"
            >
              Retry Sync
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* 75% Left: Spacious 2D SVG Auditorium */}
          <div className="lg:col-span-9">
            <SeatMap2D
              seats={show.seatMap}
              soldSeats={soldSeats}
              lockedSeats={lockedSeats}
              blockedSeats={blockedSeats}
              unallocatedSeats={unallocatedSeats}
              selectedSeats={selectedSeats}
              pricing={pricing}
              onSeatToggle={handleSeatToggle}
            />
          </div>

          {/* 25% Right: Clean Sticky Transactional Summary */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-24 space-y-4">
              <div className="rounded-xl border border-[#262c28] bg-[#101311] p-5">
                <div className="flex items-center justify-between border-b border-[#262c28] pb-3">
                  <h2 className="text-sm font-semibold text-[#F5F5F2]">
                    Booking Summary
                  </h2>
                  {selectedSeats.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeats([]);
                        setFocusedSeat(null);
                      }}
                      className="text-xs text-[#858D87] hover:text-[#F5F5F2]"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {error && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E57373]/40 bg-[#171B18] p-2.5 text-xs text-[#E57373]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {selectedSeatObjects.length === 0 ? (
                  <p className="py-6 text-xs text-[#858D87]">
                    Select up to 6 seats from the auditorium map or use{" "}
                    <strong className="text-[#F5F5F2]">Best Available</strong>.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {/* Grouped by Category */}
                    {groupedSeats.fc.length > 0 && (
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#B0B8B2]">
                          <span>
                            First Class ({groupedSeats.fc.length})
                          </span>
                          <span className="font-mono text-[#F5F5F2]">
                            ₹
                            {groupedSeats.fc.reduce(
                              (sum, s) => sum + getSeatPrice(s.tier, pricing),
                              0
                            )}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {groupedSeats.fc.map((s) => (
                            <span
                              key={s.id}
                              className="inline-flex items-center gap-1 rounded bg-[#153D29] px-2 py-0.5 font-mono text-[11px] font-medium text-[#39C878]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setFocusedSeat(s);
                                  setShowSeatView(true);
                                }}
                                title="View from this seat"
                              >
                                {s.row}
                                {s.col}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${s.displayLabel}`}
                                onClick={() => handleSeatToggle(s)}
                                className="text-[#B0B8B2] hover:text-white"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {groupedSeats.sc.length > 0 && (
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#B0B8B2]">
                          <span>
                            Second Class ({groupedSeats.sc.length})
                          </span>
                          <span className="font-mono text-[#F5F5F2]">
                            ₹
                            {groupedSeats.sc.reduce(
                              (sum, s) => sum + getSeatPrice(s.tier, pricing),
                              0
                            )}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {groupedSeats.sc.map((s) => (
                            <span
                              key={s.id}
                              className="inline-flex items-center gap-1 rounded bg-[#153D29] px-2 py-0.5 font-mono text-[11px] font-medium text-[#39C878]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setFocusedSeat(s);
                                  setShowSeatView(true);
                                }}
                                title="View from this seat"
                              >
                                {s.row}
                                {s.col}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${s.displayLabel}`}
                                onClick={() => handleSeatToggle(s)}
                                className="text-[#B0B8B2] hover:text-white"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Fee & Tax Breakdown */}
                    <div className="space-y-1.5 border-t border-[#262c28] pt-3 text-xs text-[#858D87]">
                      <div className="flex justify-between">
                        <span>Tickets Subtotal</span>
                        <span className="font-mono tabular-nums text-[#F5F5F2]">
                          ₹{subtotal}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Booking Fee</span>
                        <span className="font-mono tabular-nums text-[#F5F5F2]">
                          ₹{convenienceFee}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>GST (18% on fee)</span>
                        <span className="font-mono tabular-nums text-[#F5F5F2]">
                          ₹{taxAmount}
                        </span>
                      </div>
                    </div>

                    {/* Prominent Total & Single Primary Continue */}
                    <div className="border-t border-[#262c28] pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-[#B0B8B2]">
                          Total Payable
                        </span>
                        <span className="font-mono text-xl font-bold tabular-nums text-[#F5F5F2]">
                          ₹{grandTotal}
                        </span>
                      </div>
                      <button
                        onClick={handleConfirmLock}
                        disabled={
                          selectedSeats.length === 0 || locking || inventoryStale
                        }
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#39C878] py-3 text-sm font-semibold text-[#080A09] transition hover:bg-[#2eb86b] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Lock className="h-4 w-4" />
                        {locking
                          ? "Reserving..."
                          : `Continue (${selectedSeats.length})`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Immersive 2D/3D Seat View Overlay (Desktop & Mobile) */}
      <SeatViewOverlay
        open={showSeatView}
        seats={show.seatMap}
        focusedSeat={focusedSeat}
        selectedSeats={selectedSeatObjects}
        eventTitle={event.title}
        viewMode={viewMode}
        onSelectMode={handleSelectViewMode}
        autoPreview={autoPreview}
        onToggleAutoPreview={handleToggleAutoPreview}
        onFocusSeat={(s) => setFocusedSeat(s)}
        onClose={() => setShowSeatView(false)}
        onContinueBooking={handleConfirmLock}
        locking={locking}
        totalPayable={grandTotal}
      />

      {/* Mobile Sticky Bottom Bar + Expandable Summary */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#262c28] bg-[#101311]/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        {mobileSummaryOpen && selectedSeatObjects.length > 0 && (
          <div className="mb-3 space-y-2 border-b border-[#262c28] pb-3 text-xs">
            <div className="flex justify-between text-[#B0B8B2]">
              <span>
                Seats:{" "}
                {selectedSeatObjects
                  .map((s) => `${s.row}${s.col}`)
                  .join(", ")}
              </span>
              <span className="font-mono text-[#F5F5F2]">₹{subtotal}</span>
            </div>
            <div className="flex justify-between text-[#858D87]">
              <span>Booking Fee + GST</span>
              <span className="font-mono text-[#F5F5F2]">
                ₹{convenienceFee + taxAmount}
              </span>
            </div>
          </div>
        )}

        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileSummaryOpen((o) => !o)}
            className="flex items-center gap-1.5 text-left"
          >
            <div>
              <div className="text-[11px] text-[#858D87]">
                {selectedSeats.length} seat
                {selectedSeats.length === 1 ? "" : "s"}
              </div>
              <div className="font-mono text-base font-bold tabular-nums text-[#F5F5F2]">
                ₹{grandTotal}
              </div>
            </div>
            {selectedSeats.length > 0 &&
              (mobileSummaryOpen ? (
                <ChevronDown className="h-4 w-4 text-[#858D87]" />
              ) : (
                <ChevronUp className="h-4 w-4 text-[#858D87]" />
              ))}
          </button>

          <div className="flex items-center gap-2">
            {focusedSeat && (
              <button
                type="button"
                onClick={() => setShowSeatView(true)}
                className="rounded-lg border border-[#39C878]/50 bg-[#153D29]/70 px-3 py-2 text-xs font-medium text-[#39C878]"
              >
                Seat View
              </button>
            )}
            <button
              onClick={handleConfirmLock}
              disabled={selectedSeats.length === 0 || locking || inventoryStale}
              className="rounded-lg bg-[#39C878] px-5 py-2.5 text-sm font-semibold text-[#080A09] disabled:opacity-40"
            >
              {locking ? "Reserving..." : "Continue"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
